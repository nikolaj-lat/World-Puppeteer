#!/usr/bin/env node
'use strict';

/*
 * Push the merged tabs to the pinned world as a full draft replace.
 *
 * Usage:
 *   node .claude/scripts/api/push.js            # report: validation + diff, no write
 *   node .claude/scripts/api/push.js --confirm  # perform the PUT (only after human go-ahead)
 *
 * Flow: merge tabs -> remote publish-stage validate -> local validate (wp-only
 * errors block; mirror findings defer to remote) -> fetch remote + diff report
 * (local changes since last sync AND remote drift that would be overwritten)
 * -> with --confirm: PUT with If-Match, re-read, verify, update state.
 * A 412 means the remote moved mid-flight: pull, reconcile, push again. Never
 * bypass it.
 */

const path = require('path');
const { execFileSync } = require('child_process');
const { apiRequest, canonicalJson, orderedJson, loadState, saveState, sha256, PROJECT_ROOT } = require('./shared');
const { CREATOR_ROOTS, diffPaths, mergeTabs, projectToCreatorSurface, stripEngineMaintained } = require('./tabs');
const { IdLayerError, SECTIONS, deflate, diffSnapshots, inflate, loadSnapshot, roundTripCheck, saveSnapshot, scanScripts, sectionOrder } = require('./entity-store');

function refuseIdLayer(context, err) {
  if (!(err instanceof IdLayerError)) throw err;
  console.error(`Refusing to push: ${context}:`);
  for (const p of err.problems.slice(0, 40)) console.error(`  ${p.path}: ${p.message}`);
  process.exit(1);
}

/** Unwrap a fetched V38 store after proving the round trip is lossless. */
function inflateRemote(initialGameState) {
  try {
    const diffs = roundTripCheck(initialGameState);
    if (diffs.length) {
      console.error('Refusing to push: the entity store layer could not round-trip the remote world losslessly:');
      for (const d of diffs.slice(0, 40)) console.error(`  ${d}`);
      process.exit(1);
    }
    return inflate(initialGameState);
  } catch (err) {
    return refuseIdLayer('the entity store layer rejected the remote world', err);
  }
}

function runJson(script, args) {
  try {
    const out = execFileSync('node', [script, ...args], { cwd: PROJECT_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return JSON.parse(out);
  } catch (err) {
    if (err.stdout) {
      try { return JSON.parse(err.stdout); } catch { /* fall through */ }
    }
    return null;
  }
}

function sectionDiffSummary(labelA, a, labelB, b) {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  const changed = [];
  for (const key of [...keys].sort()) {
    // canonical (key-sorted) comparison for content, plus a stored-order
    // comparison so a pure reorder (e.g. story start order) is reported too
    const left = a?.[key] === undefined ? undefined : canonicalJson(a[key]);
    const right = b?.[key] === undefined ? undefined : canonicalJson(b[key]);
    if (left !== right) {
      changed.push(`  ${key}: ${left === undefined ? 'absent' : `${left.length} chars`} (${labelA}) -> ${right === undefined ? 'absent' : `${right.length} chars`} (${labelB})`);
    } else if (left !== undefined && JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
      changed.push(`  ${key}: key order differs (${labelA}) -> (${labelB})`);
    }
  }
  return changed;
}

async function main() {
  const confirm = process.argv.includes('--confirm');
  const state = loadState();
  if (!state.shortId) {
    console.error('No world pinned; run pull first (it writes .creator-api.json).');
    process.exit(1);
  }

  // Tabs should only hold the creator surface; project anyway so leftovers
  // from an old faithful pull (runtime roots, derived triggers) never ship.
  const { projected: candidate, droppedRoots, renamedRoots, strippedTriggers } = projectToCreatorSurface(mergeTabs());
  // A renamed root (e.g. triggers -> triggerDefinitions) still holds authored
  // content; the engine ignores the old name, so pushing would silently lose it.
  if (renamedRoots.length > 0) {
    for (const { from, to } of renamedRoots) {
      console.error(`Refusing to push: tabs still hold "${from}", which the engine renamed to "${to}" and now ignores.`);
    }
    console.error('Move those entries into the new root (or re-pull) and try again.');
    process.exit(1);
  }
  if (droppedRoots.length > 0 || strippedTriggers > 0) {
    console.log(`NOTE: ignoring non-creator content found in tabs (${[...droppedRoots, strippedTriggers > 0 ? `${strippedTriggers} engine-derived trigger(s)` : ''].filter(Boolean).join(', ')}). Re-pull to clean tabs up.`);
  }
  const candidateHash = sha256(canonicalJson(candidate));
  // Order-sensitive hash: canonicalJson sorts keys, which hides reorders
  const candidateOrderHash = sha256(orderedJson(candidate));

  // 1. Remote publish-stage validation (authoritative). No file argument:
  //    remote-validate merges the tabs itself, byte-identical to `candidate`.
  const remote = runJson(path.join(__dirname, 'remote-validate.js'), ['--stage', 'publish', '--json']);
  const remoteAvailable = remote?.available === true;
  if (remoteAvailable && remote.errors.length > 0) {
    console.error(`Remote publish-stage validation failed with ${remote.errors.length} error(s):`);
    for (const issue of remote.errors) console.error(`  ${issue.code} ${issue.path}: ${issue.message}`);
    process.exit(1);
  }
  if (!remoteAvailable) console.log(`NOTE: remote validation unavailable (${remote?.reason ?? 'unknown'}); relying on local validation only.`);

  // 2. Local validation. When remote is reachable and clean, mirror-category
  //    findings defer to it; wp-only findings always block.
  // No file argument: validate.js merges the tabs directory itself.
  const local = runJson(path.join(__dirname, '..', 'validate.js'), ['--json']);
  if (!local) {
    console.error('Local validator produced no parseable output; fix that before pushing.');
    process.exit(1);
  }
  const blockingLocal = (local.errors ?? []).filter((e) => !remoteAvailable || e.category !== 'mirror');
  if (blockingLocal.length > 0) {
    console.error(`Local validation failed with ${blockingLocal.length} blocking error(s):`);
    for (const issue of blockingLocal.slice(0, 40)) console.error(`  ${issue.path}: ${issue.message}`);
    process.exit(1);
  }

  // 3. Fetch remote for etag + drift report. All comparisons run on the
  //    creator surface: runtime roots change every play session and must not
  //    read as drift.
  const response = await apiRequest({ method: 'GET', path: `/worlds/${encodeURIComponent(state.shortId)}` });
  const world = response.json?.data?.world ?? response.json?.data;
  const etag = response.headers.get('etag');
  const remoteInflated = inflateRemote(world.initialGameState);
  const remoteCreator = projectToCreatorSurface(remoteInflated.surface).projected;

  // The snapshot of the last sync carries the version pair the tabs were
  // pulled at; a push against a moved schema is refused until a fresh pull.
  const sidecar = loadSnapshot();
  if (!sidecar) {
    console.error('Refusing to push: no last-sync snapshot in .creator-api.json. Run pull first.');
    process.exit(1);
  }
  if (sidecar.shortId !== state.shortId) {
    console.error(`Refusing to push: the last-sync snapshot belongs to ${sidecar.shortId}, but this checkout is pinned to ${state.shortId}. Run pull first.`);
    process.exit(1);
  }
  let deflated;
  try {
    deflated = deflate(candidate, world.initialGameState, { creatorRoots: CREATOR_ROOTS, snapshot: sidecar });
  } catch (err) {
    refuseIdLayer('the entity store layer could not write the tabs', err);
  }
  // The snapshot is the last synced state, so a snapshot diff against the
  // remote shows what Studio changed since; the report shows these lines only
  // when the remote drifted from the last-synced hash (or no baseline exists).
  const studioIdChanges = diffSnapshots(sidecar, remoteInflated.snapshot);
  const scriptFindings = scanScripts(candidate);
  const remoteHash = sha256(canonicalJson(remoteCreator));
  const remoteOrderHash = sha256(orderedJson(remoteCreator));

  if (remoteHash === candidateHash && remoteOrderHash === candidateOrderHash) {
    saveState({ lastSyncedAt: new Date().toISOString(), lastSyncedHash: candidateHash, lastSyncedOrderHash: candidateOrderHash });
    console.log('Remote already matches local tabs. Nothing to push.');
    return;
  }

  const baseKnown = Boolean(state.lastSyncedHash);
  // Drift includes order-only changes made in Studio (e.g. reordered story
  // starts) when an order baseline is known; a push would silently undo them.
  const remoteDrifted = baseKnown && (remoteHash !== state.lastSyncedHash
    || (Boolean(state.lastSyncedOrderHash) && remoteOrderHash !== state.lastSyncedOrderHash));
  console.log(`World: ${state.shortId} ("${world.title}")`);
  console.log(`Local changes vs remote (section level):`);
  const changes = sectionDiffSummary('remote', remoteCreator, 'local', candidate);
  console.log(changes.length ? changes.join('\n') : '  (none at section level)');
  if (remoteDrifted) {
    console.log('\nWARNING: the remote has drifted since the last sync (edits made outside WP).');
    console.log('Pushing will overwrite that drift. Server revision history retains it.');
  } else if (!baseKnown) {
    console.log('\nNOTE: no last-synced baseline recorded; treat the diff above as the full picture.');
  }

  console.log(`\nEntity ids (heroesVersion ${world.initialGameState.heroesVersion}, compatibilityRevision ${world.initialGameState.compatibilityRevision}):`);
  const idLines = [['Created', deflated.created], ['Removed', deflated.removed], ['Renamed', deflated.renamed]];
  for (const [label, list] of idLines) if (list.length) console.log(`  ${label}: ${list.join('; ')}`);
  if (idLines.every(([, list]) => list.length === 0)) console.log('  (no records created, removed or renamed)');
  if (remoteDrifted || !baseKnown) {
    for (const [label, list] of [['renamed', studioIdChanges.renamed], ['created', studioIdChanges.created], ['deleted', studioIdChanges.removed]]) {
      if (list.length) console.log(`  Studio ${label} since the last sync (pushing ${label === 'deleted' ? 're-creates' : label === 'created' ? 'removes' : 'reverts'} these): ${list.join('; ')}`);
    }
  }
  for (const w of deflated.warnings) console.log(`  WARNING ${w.path}: ${w.message}`);
  for (const f of scriptFindings) console.log(`  WARNING ${f.path}: ${f.message}`);

  if (!confirm) {
    console.log('\nDry run. Relay this report for a human go-ahead, then re-run with --confirm.');
    process.exit(2);
  }

  // 4. Full replace: world metadata preserved; deflate keeps runtime/system
  //    roots and non-creator entities from the fresh remote document and
  //    replaces creator roots, indexes and their entities with the tabs (tabs
  //    are canonical, so a creator record absent from tabs is removed).
  await apiRequest({
    method: 'PUT',
    path: `/worlds/${encodeURIComponent(state.shortId)}`,
    body: { world: { ...world, initialGameState: deflated.igs } },
    etag,
  });

  // 5. Verify by re-reading (creator surface only; the save funnel is allowed
  //    to touch runtime roots and to re-derive quest progress triggers).
  const verify = await apiRequest({ method: 'GET', path: `/worlds/${encodeURIComponent(state.shortId)}` });
  const verifiedWorld = verify.json?.data?.world ?? verify.json?.data;
  let verifiedInflated;
  try {
    verifiedInflated = inflate(verifiedWorld.initialGameState);
  } catch (err) {
    console.error('Push completed, but the stored world no longer passes the entity store layer; run pull and inspect it:');
    for (const p of err.problems ?? [{ path: '', message: err.message }]) console.error(`  ${p.path}: ${p.message}`);
    process.exit(1);
  }
  // Every sent record must be stored, in the sent order (quest progress
  // triggers are re-derived by the engine, so that list is exempt).
  const sentOrder = sectionOrder(deflated.igs);
  const storedOrder = sectionOrder(verifiedWorld.initialGameState);
  const orderDrift = SECTIONS.filter((sec) => sec !== 'questTriggers'
    && sentOrder[sec].join('\u0000') !== storedOrder[sec].join('\u0000'));
  if (orderDrift.length) console.error(`WARNING: stored ids or their order differ from what was sent in: ${orderDrift.join(', ')}`);
  saveSnapshot(verifiedInflated.snapshot, state.shortId);
  const verifiedCreator = projectToCreatorSurface(verifiedInflated.surface).projected;
  const verifiedHash = sha256(canonicalJson(verifiedCreator));
  if (verifiedHash !== candidateHash) {
    // The save funnel stamps engine bookkeeping (embedding ids, quest and narrative
    // event runtime fields, lore ticks) onto authored records. Compare without
    // those so only authored differences are reported, by path.
    const authoredDiff = diffPaths(stripEngineMaintained(candidate), stripEngineMaintained(verifiedCreator));
    if (authoredDiff.length === 0) {
      saveState({ lastSyncedAt: new Date().toISOString(), lastSyncedHash: candidateHash, lastSyncedOrderHash: sha256(orderedJson(verifiedCreator)) });
      console.log('Pushed and verified. The stored copy differs only in engine bookkeeping fields; run pull to bring those into tabs.');
      return;
    }
    console.error('Push completed but the stored creator content differs from what was sent at these authored paths:');
    for (const line of authoredDiff) console.error(`  ${line}`);
    console.error('Some of this can be legitimate (the save funnel fills in defaults); run pull to reconcile tabs with the stored result.');
    process.exitCode = 1;
    return;
  }
  saveState({ lastSyncedAt: new Date().toISOString(), lastSyncedHash: candidateHash, lastSyncedOrderHash: sha256(orderedJson(verifiedCreator)) });
  console.log('Pushed and verified.');
}

main().catch((err) => {
  if (err.status === 412) {
    console.error('Push rejected: the remote changed under you (412 revision_conflict).');
    console.error('Run pull, reconcile the drift, then push again. Never retry blindly.');
  } else {
    console.error(`push failed: ${err.message}`);
  }
  process.exit(1);
});
