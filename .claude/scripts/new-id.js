#!/usr/bin/env node
'use strict';

/*
 * Print fresh entity ids for new records (8 characters from [A-Za-z0-9_-],
 * the form Voyage gives new entities), unused anywhere in the tabs or the
 * last-sync snapshot in .creator-api.json.
 *
 * Usage: node .claude/scripts/new-id.js [count]
 */

const crypto = require('crypto');
const { mergeTabs } = require('./api/tabs');
const { NEW_ID, SECTIONS, loadSnapshot } = require('./api/entity-store');

function takenIds() {
  const taken = new Set();
  const tabs = mergeTabs();
  for (const section of SECTIONS) {
    for (const [id, rec] of Object.entries(tabs[section] ?? {})) {
      taken.add(id);
      for (const field of ['areas', 'objectives']) {
        if (rec && typeof rec[field] === 'object' && !Array.isArray(rec[field])) for (const cid of Object.keys(rec[field])) taken.add(cid);
      }
    }
  }
  const snap = loadSnapshot();
  for (const m of Object.values(snap?.sections ?? {})) for (const id of Object.keys(m)) taken.add(id);
  for (const m of Object.values(snap?.areas ?? {})) for (const id of Object.keys(m)) taken.add(id);
  for (const m of Object.values(snap?.objectives ?? {})) for (const id of Object.keys(m)) taken.add(id);
  return taken;
}

const count = Math.max(1, Math.min(200, Number.parseInt(process.argv[2] ?? '1', 10) || 1));
const taken = takenIds();
const out = [];
while (out.length < count) {
  const id = crypto.randomBytes(6).toString('base64url');
  if (NEW_ID.test(id) && !taken.has(id)) { taken.add(id); out.push(id); }
}
console.log(out.join('\n'));
