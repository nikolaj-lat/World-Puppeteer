#!/usr/bin/env node
'use strict';

/*
 * Pull the pinned world's live draft into tabs/.
 *
 * Usage:
 *   node .claude/scripts/api/pull.js [shortId-or-world-link] [--repin]
 *
 * Accepts a full world link (https://voyage.io/world/<shortId>/<slug>) or a
 * bare shortId; the first pull pins the world in .creator-api.json.
 *
 * Behavior (never blocks):
 * - Fresh checkout (no tab files): pulls straight through, no backup.
 * - Tabs hold a world: the merged tabs are backed up to config-backups/ first,
 *   then overwritten; the backup path is printed loudly.
 * - Local already matches remote: reports "in sync" and changes nothing.
 * - A shortId different from the pinned one requires --repin.
 * - Tab writes are atomic (temp dir + swap).
 */

const { execFileSync } = require('child_process');
const path = require('path');
const { apiRequest, canonicalJson, orderedJson, loadState, saveState, sha256, PROJECT_ROOT } = require('./shared');
const { backupMergedTabs, mergeTabs, projectToCreatorSurface, splitIntoTabs, tabsAreEmpty } = require('./tabs');
const { IdLayerError, diffSnapshots, inflate, loadSnapshot, roundTripCheck, saveSnapshot } = require('./entity-store');

/**
 * Unwrap the V38 component store into the id-keyed shape tabs hold.
 * Refuses (exit 1, tabs untouched) when the store does not round-trip losslessly.
 */
function inflateOrExit(initialGameState) {
  try {
    const diffs = roundTripCheck(initialGameState);
    if (diffs.length) {
      console.error('Refusing to pull: the entity store layer could not round-trip this world losslessly:');
      for (const d of diffs.slice(0, 40)) console.error(`  ${d}`);
      process.exit(1);
    }
    return inflate(initialGameState);
  } catch (err) {
    if (!(err instanceof IdLayerError)) throw err;
    console.error('Refusing to pull: the entity store layer rejected this world:');
    for (const p of err.problems.slice(0, 40)) console.error(`  ${p.path}: ${p.message}`);
    process.exit(1);
  }
}

function printStoreReport(report, idChanges) {
  console.log(`Entity store: heroesVersion ${report.versions.heroesVersion}, compatibilityRevision ${report.versions.compatibilityRevision}.`);
  if (report.foreignEntities.length) console.log(`  Kept on the server, outside tabs: ${report.foreignEntities.length} server-managed entit${report.foreignEntities.length === 1 ? 'y' : 'ies'}.`);
  if (report.archivedEntities.length) console.log(`  Kept on the server, outside tabs: ${report.archivedEntities.length} archived record(s).`);
  for (const [label, list] of [['Renamed in Studio', idChanges.renamed], ['Created in Studio', idChanges.created], ['Deleted in Studio', idChanges.removed]]) {
    if (list.length) console.log(`  ${label}: ${list.join('; ')}`);
  }
  if (report.scriptFindings.length) {
    console.log('  WARNING: trigger scripts name records that are stored under a different id:');
    for (const f of report.scriptFindings.slice(0, 20)) console.log(`    ${f.path}: ${f.message}`);
  }
}

// Accepts a bare shortId or a pasted world/studio link and returns the shortId.
function resolveShortId(arg) {
  if (!arg) return arg;
  if (!/^https?:\/\//.test(arg)) return arg;
  try {
    const segments = new URL(arg).pathname.split('/').filter(Boolean);
    const anchor = segments.findIndex((s) => s === 'world' || s === 'studio');
    const candidate = anchor >= 0 ? segments[anchor + 1] : segments[segments.length - 1];
    if (candidate) return candidate;
  } catch { /* fall through */ }
  console.error(`Could not extract a world shortId from: ${arg}`);
  process.exit(1);
}

async function main() {
  const args = process.argv.slice(2);
  const repin = args.includes('--repin');
  const argShortId = resolveShortId(args.find((a) => !a.startsWith('--')));
  const state = loadState();
  const shortId = argShortId || state.shortId;

  if (!shortId) {
    console.error('No world pinned. Usage: node .claude/scripts/api/pull.js <shortId-or-world-link>');
    process.exit(1);
  }
  if (state.shortId && argShortId && argShortId !== state.shortId && !repin) {
    console.error(`Refusing: this checkout is pinned to ${state.shortId} but you asked for ${argShortId}.`);
    console.error('Pass --repin to deliberately switch this checkout to a different world.');
    process.exit(1);
  }

  const response = await apiRequest({ method: 'GET', path: `/worlds/${encodeURIComponent(shortId)}` });
  const world = response.json?.data?.world ?? response.json?.data;
  if (!world || typeof world.initialGameState !== 'object') {
    console.error('Unexpected world response shape; aborting without touching tabs.');
    process.exit(1);
  }

  // V38 keeps records in a component store; tabs hold it id-keyed, and
  // The sync state file keeps a snapshot of this sync (versions, id -> name).
  const { surface, snapshot, report } = inflateOrExit(world.initialGameState);
  const previousSnapshot = loadSnapshot();
  const idChanges = diffSnapshots(previousSnapshot?.shortId === shortId ? previousSnapshot : null, snapshot);
  const writeSnapshot = () => {
    saveSnapshot(snapshot, shortId);
    printStoreReport(report, idChanges);
  };

  // The stored draft is a complete GameState; tabs only ever hold the creator
  // surface. Runtime roots stay on the server (push preserves them), and
  // engine-derived quest progress triggers are dropped (regenerated on save).
  const { projected: remoteState, droppedRoots, strippedTriggers } = projectToCreatorSurface(surface);
  const remoteHash = sha256(canonicalJson(remoteState));
  const localIsEmpty = tabsAreEmpty();
  const localProjected = localIsEmpty ? null : projectToCreatorSurface(mergeTabs()).projected;
  const localHash = localIsEmpty ? null : sha256(canonicalJson(localProjected));
  // canonicalJson sorts keys, so an order-only change (e.g. story starts
  // reordered in Studio) hashes identically. Compare stored order too.
  const orderMatches = !localIsEmpty && orderedJson(localProjected) === orderedJson(remoteState);

  if (localHash === remoteHash && orderMatches) {
    saveState({ shortId, lastSyncedAt: new Date().toISOString(), lastSyncedHash: remoteHash, lastSyncedOrderHash: sha256(orderedJson(remoteState)) });
    console.log(`In sync with ${shortId} ("${world.title}"). Nothing changed.`);
    writeSnapshot();
    return;
  }

  if (localHash === remoteHash && !orderMatches) {
    console.log('Content matches Voyage but key order differs (e.g. story start order); rewriting tabs to match.');
  }

  if (!localIsEmpty) {
    const backupPath = backupMergedTabs('pre-pull');
    console.log(`NOTE: tabs held a world; merged copy backed up to ${path.relative(PROJECT_ROOT, backupPath)} before overwriting.`);
  }

  splitIntoTabs(remoteState);
  execFileSync('node', [path.join(__dirname, '..', 'build.js')], { cwd: PROJECT_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  saveState({ shortId, lastSyncedAt: new Date().toISOString(), lastSyncedHash: remoteHash, lastSyncedOrderHash: sha256(orderedJson(remoteState)) });
  console.log(`Pulled ${shortId} ("${world.title}") into tabs/ and rebuilt config.json.`);
  writeSnapshot();
  if (droppedRoots.length > 0) {
    console.log(`Left on the server (runtime/system state, preserved by push): ${droppedRoots.join(', ')}`);
  }
  if (strippedTriggers > 0) {
    console.log(`Dropped ${strippedTriggers} engine-derived quest progress trigger(s); the engine regenerates them from each quest's completionCondition on save.`);
  }
}

main().catch((err) => {
  console.error(`pull failed: ${err.message}`);
  process.exit(1);
});
