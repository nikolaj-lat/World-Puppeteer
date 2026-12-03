#!/usr/bin/env node
'use strict';

/*
 * Look up records in the id-keyed tabs: a name (or part of one) gives its id,
 * and an id gives its name. Areas print with their location; objectives with
 * their quest.
 *
 * Usage: node .claude/scripts/find-id.js <name-or-id> [--section <section>] [--exact]
 *   --section  limit to one tab section (locations, npcs, triggerDefinitions, ...)
 *   --exact    match the whole name (case-insensitive) instead of a substring
 * Output: one line per match, "<section>: <Name> (<id>)".
 */

const { mergeTabs } = require('./api/tabs');
const { SECTIONS, labelOf } = require('./api/entity-store');

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const section = flag('--section');
const exact = args.includes('--exact');
const query = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--section').join(' ');
if (!query) {
  console.error('Usage: node .claude/scripts/find-id.js <name-or-id> [--section <section>] [--exact]');
  process.exit(1);
}
if (section && !SECTIONS.includes(section)) {
  console.error(`Unknown section "${section}". Sections: ${SECTIONS.join(', ')}`);
  process.exit(1);
}

const q = query.toLowerCase();
const matches = (id, rec) => {
  if (id === query) return true;
  const name = (labelOf(rec) ?? '').toLowerCase();
  return exact ? name === q : name.includes(q);
};
const fmt = (id, rec) => {
  const name = labelOf(rec);
  return name && name !== id ? `${name} (${id})` : id;
};

const tabs = mergeTabs();
const lines = [];
for (const sec of section ? [section] : SECTIONS) {
  for (const [id, rec] of Object.entries(tabs[sec] ?? {})) {
    if (matches(id, rec)) lines.push(`${sec}: ${fmt(id, rec)}`);
    const children = sec === 'locations' ? ['areas', 'area in'] : sec === 'quests' ? ['objectives', 'objective in'] : null;
    if (children && rec && typeof rec[children[0]] === 'object') {
      for (const [cid, crec] of Object.entries(rec[children[0]])) {
        const label = labelOf(crec) ?? crec?.text;
        if (cid === query || (label && (exact ? label.toLowerCase() === q : label.toLowerCase().includes(q)))) {
          lines.push(`${children[1]} ${fmt(id, rec)}: ${label && label !== cid ? `${label} (${cid})` : cid}`);
        }
      }
    }
  }
}
if (!lines.length) {
  console.log(`No record matches "${query}".`);
  process.exit(2);
}
console.log(lines.join('\n'));
