#!/usr/bin/env node
'use strict';

/*
 * Remote engine validation of a merged world config via POST /validate.
 *
 * Usage:
 *   node .claude/scripts/api/remote-validate.js [config.json] [--stage draft|publish] [--json]
 *
 * With no file argument the current tabs are merged in memory.
 * Exit codes: 0 = ran (regardless of findings; check the JSON), 3 = remote
 * unavailable (off toggle, missing key, network, rate limit) - callers fall
 * back to local-only validation.
 * JSON shape: { available, stage, valid, errors: [{code,message,path}], warnings: [...] }
 */

const fs = require('fs');
const { apiRequest, isConfigured, loadState } = require('./shared');
const { CREATOR_ROOTS, mergeTabs, projectToCreatorSurface } = require('./tabs');
const { IdLayerError, deflate, loadSnapshot, scanScripts } = require('./entity-store');

function isDisabled() {
  if ((process.env.WP_REMOTE_VALIDATE || '').toLowerCase() === 'off') return 'WP_REMOTE_VALIDATE=off';
  if (loadState().remoteValidation === 'off') return 'state remoteValidation off';
  return null;
}

async function main() {
  const args = process.argv.slice(2);
  const jsonOut = args.includes('--json');
  const stageIdx = args.indexOf('--stage');
  const stage = stageIdx >= 0 ? args[stageIdx + 1] : 'draft';
  const fileArg = args.find((a) => !a.startsWith('--') && a !== stage);

  const emit = (result, exitCode) => {
    // configured = a key exists in secrets.env; callers use it to decide whether
    // a non-running remote is worth mentioning at all
    result.configured = isConfigured();
    if (jsonOut) console.log(JSON.stringify(result));
    else {
      if (!result.available) console.log(`remote validation unavailable: ${result.reason}`);
      else {
        console.log(`remote ${result.stage} validation: ${result.valid ? 'VALID' : `${result.errors.length} error(s)`}, ${result.warnings.length} warning(s)`);
        for (const issue of result.errors) console.log(`  ERROR ${issue.code} ${issue.path}: ${issue.message}`);
        for (const issue of result.warnings) console.log(`  warn  ${issue.code} ${issue.path}: ${issue.message}`);
      }
    }
    // exitCode, never process.exit(): exit() can truncate large piped stdout
    // before it flushes, handing callers unparseable JSON.
    process.exitCode = exitCode;
  };

  const disabled = isDisabled();
  if (disabled) return emit({ available: false, reason: disabled }, 3);
  if (!isConfigured()) return emit({ available: false, reason: 'no API key configured (see SETUP.md)' }, 3);

  let initialGameState;
  // Findings from the local entity store layer, merged into the remote result.
  const layerWarnings = [];
  try {
    // Project so leftovers from an old faithful pull (runtime roots, derived
    // triggers) never reach the wire; also keeps the payload lean.
    if (fileArg) {
      initialGameState = JSON.parse(fs.readFileSync(fileArg, 'utf8'));
    } else {
      const { projected, renamedRoots } = projectToCreatorSurface(mergeTabs());
      // stderr so --json stdout stays parseable
      for (const { from, to } of renamedRoots) {
        console.error(`WARNING: tabs hold "${from}", renamed by the engine to "${to}"; it was left out of this validation. Move its entries into "${to}".`);
      }
      // The server stores V38 components: validate the document a push would
      // send, written by the same layer push uses. The snapshot supplies the
      // version pair and the ids that already exist on Voyage.
      const sidecar = loadSnapshot();
      if (!sidecar) return emit({ available: false, reason: 'no last-sync snapshot in .creator-api.json; run pull first' }, 3);
      try {
        const skeleton = { ...sidecar.versions, entities: {} };
        const { igs, warnings } = deflate(projected, skeleton, { creatorRoots: CREATOR_ROOTS, snapshot: sidecar });
        initialGameState = igs;
        for (const w of warnings) layerWarnings.push({ code: 'wp_entity_store', path: w.path, message: w.message });
        for (const f of scanScripts(projected)) layerWarnings.push({ code: 'wp_script_ref', path: f.path, message: f.message });
      } catch (err) {
        if (!(err instanceof IdLayerError)) throw err;
        return emit({
          available: true,
          stage,
          valid: false,
          errors: err.problems.map((p) => ({ code: 'wp_entity_store', path: p.path, message: p.message })),
          warnings: [],
        }, 0);
      }
    }
  } catch (err) {
    return emit({ available: false, reason: `could not read config: ${err.message}` }, 3);
  }

  try {
    const response = await apiRequest({
      method: 'POST',
      path: '/validate',
      body: { stage, world: { initialGameState } },
      idempotent: false,
      timeoutMs: 30_000,
    });
    const data = response.json?.data ?? {};
    // V38 reports a reference to an id that does not exist as a warning and
    // still calls the document valid, but that reference is broken in play.
    // Local validate.js defers its own reference errors to this verdict, so
    // promote these to errors here (the edit hook and push both block on them).
    const isBrokenRef = (w) => w?.code === 'game-state.invariant.invalid-reference';
    const remoteWarnings = data.warnings ?? [];
    const promoted = remoteWarnings.filter(isBrokenRef);
    const errors = [...(data.errors ?? []), ...promoted];
    emit({
      available: true,
      stage: data.stage ?? stage,
      valid: Boolean(data.valid) && promoted.length === 0,
      errors,
      warnings: [...layerWarnings, ...remoteWarnings.filter((w) => !isBrokenRef(w))],
    }, 0);
  } catch (err) {
    emit({ available: false, reason: err.message }, 3);
  }
}

main();
