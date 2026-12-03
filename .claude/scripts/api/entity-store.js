'use strict';

/*
 * Entity-store layer for Voyage's V38 component store.
 *
 * The server keeps every authored record in initialGameState.entities:
 *   entities[id] = { id, components: { <Type>: record, Template?, Order?, Archived? } }
 * One record component names the type. Order ({order: n}) is the record's
 * position in its world list; Template and Archived are decided by the server.
 * Areas and quest objectives are child entities without Order; their parent's
 * `areas` / `objectives` map lists them, in order.
 *
 * Tabs mirror the store: every section is an object keyed by entity id, the
 * record's `name` lives inside it, and every reference holds an id. inflate()
 * unwraps the store into that shape; deflate() wraps tabs back into it against
 * a base document (the fetched remote, or a skeleton for remote validation).
 * Nothing is translated, so the layer never needs to know reference fields.
 *
 * The sync state file (.creator-api.json, gitignored, machine-written) keeps a
 * snapshot of the last sync under `snapshot`: the version pair, and id -> name
 * for every record, area and objective. It guards the version pair, tells new
 * keys from existing ones, and reports Studio-side changes.
 */

const { canonicalJson, loadState, saveState } = require('./shared');

const SNAPSHOT_SCHEMA = 2;
const VERSION_ROOTS = ['heroesVersion', 'compatibilityRevision'];
const MARKERS = new Set(['Template', 'Order', 'Archived']);

// Record component -> tab section, in a stable order.
const SECTION_OF = {
  Realm: 'realms',
  Region: 'regions',
  Location: 'locations',
  Faction: 'factions',
  NPC: 'npcs',
  WorldLore: 'worldLore',
  ItemDefinition: 'itemTypes',
  NPCType: 'npcTypes',
  Resource: 'resourceSettings',
  Skill: 'skills',
  Ability: 'abilities',
  StoryStart: 'storyStarts',
  GameMode: 'gameModes',
  Trait: 'traits',
  TraitCategory: 'traitCategories',
  PremadeCharacter: 'premadeCharacters',
  Quest: 'quests',
  Arc: 'arcs',
  QuestTrigger: 'questTriggers',
  TriggerDefinition: 'triggerDefinitions',
  NarrativeEvent: 'narrativeEvents',
  WorldVoice: 'worldVoices',
};
const COMPONENT_OF = Object.fromEntries(Object.entries(SECTION_OF).map(([c, s]) => [s, c]));
const SECTIONS = Object.values(SECTION_OF);
// Child components: owned through a map on the parent record, no Order.
const CHILDREN = {
  Area: { parent: 'Location', field: 'areas' },
  Objective: { parent: 'Quest', field: 'objectives' },
};
const CHILD_OF_PARENT = Object.fromEntries(Object.entries(CHILDREN).map(([c, v]) => [v.parent, { component: c, field: v.field }]));
// World definitions: the server marks them Template on save. POST /validate
// does not, and without the marker it treats every reference to one as
// missing, so new definitions carry Template {} (a save ignores a sent value).
const DEFINITIONS = new Set([
  'ItemDefinition', 'NPCType', 'Resource', 'Skill', 'Ability', 'StoryStart', 'GameMode', 'Trait',
  'TraitCategory', 'PremadeCharacter', 'Quest', 'Arc', 'QuestTrigger', 'TriggerDefinition', 'NarrativeEvent', 'WorldVoice',
]);
// Server-managed components: preserved verbatim, never in tabs.
const FOREIGN = new Set(['Party', 'PlayerCharacter']);
// Records whose tab copy carries `id` equal to its key (the store holds none).
const ID_IN_RECORD = new Set(['arcs', 'Objective']);
// Old list roots that a current-format upload must not carry.
const LIST_ROOTS = new Set([...SECTIONS, 'unassignedAreas', 'parties', 'characters']);
const NEW_ID = /^[A-Za-z0-9_-]{8}$/;

const RESERVED_PREFIX = '__generated_quest_progress__';
const GENERATED_QUEST_PROGRESS_NAME = 'Quest progress';

// Engine-generated quest progress triggers: the reserved prefix, or a trigger
// named "Quest progress" with one condition (the quest's completionCondition)
// and one quest-progress effect. Sync strips them from tabs and leaves them out
// of every push; the server regenerates them.
function isGeneratedQuestProgress(id, trigger) {
  const name = typeof trigger?.name === 'string' ? trigger.name : String(id);
  if (String(id).startsWith(RESERVED_PREFIX) || name.startsWith(RESERVED_PREFIX)) return true;
  return name === GENERATED_QUEST_PROGRESS_NAME
    && Array.isArray(trigger?.conditions) && trigger.conditions.length === 1
    && Array.isArray(trigger?.effects) && trigger.effects.length === 1
    && trigger.effects[0]?.type === 'quest-progress';
}

class IdLayerError extends Error {
  constructor(problems) {
    super(problems.map((p) => (typeof p === 'string' ? p : `${p.path}: ${p.message}`)).join('\n'));
    this.problems = problems.map((p) => (typeof p === 'string' ? { path: '(entity store)', message: p } : p));
  }
}

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** The record's display label: name, else title, else label, else null. */
function labelOf(rec) {
  for (const k of ['name', 'title', 'label']) if (typeof rec?.[k] === 'string' && rec[k] !== '') return rec[k];
  return null;
}
const show = (rec, id) => (labelOf(rec) && labelOf(rec) !== id ? `${labelOf(rec)} (${id})` : id);

/** The record component name of an entity, or problems if it has none or several. */
function recordComponent(ent) {
  const types = Object.keys(ent?.components ?? {}).filter((c) => !MARKERS.has(c));
  return types.length === 1 ? types[0] : null;
}

// ---------------------------------------------------------------------------
// Shape: parse a store into typed entries, refusing what the layer cannot carry.

function parseStore(igs) {
  const problems = [];
  if (!isPlainObject(igs?.entities)) throw new IdLayerError(['initialGameState has no entities store']);
  for (const v of VERSION_ROOTS) if (typeof igs[v] !== 'number') problems.push(`missing ${v}`);
  const E = igs.entities;
  const byType = {};
  const childOwner = new Map(); // child id -> parent id
  const foreign = [];
  const archived = [];
  for (const [key, ent] of Object.entries(E)) {
    if (!isPlainObject(ent) || !isPlainObject(ent.components)) { problems.push({ path: `entities.${key}`, message: 'not an { id, components } entity' }); continue; }
    if (ent.id !== undefined && ent.id !== key) problems.push({ path: `entities.${key}`, message: `id "${ent.id}" differs from its key` });
    const extra = Object.keys(ent).filter((k) => k !== 'id' && k !== 'components');
    if (extra.length) problems.push({ path: `entities.${key}`, message: `fields beside components: ${extra.join(', ')}` });
    const type = recordComponent(ent);
    if (!type) { problems.push({ path: `entities.${key}`, message: 'needs exactly one record component' }); continue; }
    if (FOREIGN.has(type)) { foreign.push(key); continue; }
    if (has(ent.components, 'Archived')) { archived.push(key); continue; }
    if (!SECTION_OF[type] && !CHILDREN[type]) { problems.push({ path: `entities.${key}`, message: `unsupported component ${type}; teach entity-store.js about it before syncing` }); continue; }
    (byType[type] ??= []).push(key);
  }
  // Children must be listed by exactly one parent of the right type.
  for (const [parentType, { component, field }] of Object.entries(CHILD_OF_PARENT)) {
    for (const pid of byType[parentType] ?? []) {
      const list = E[pid].components[parentType][field];
      if (list === undefined) continue;
      if (!isPlainObject(list) || !Object.values(list).every((x) => x === true)) { problems.push({ path: `entities.${pid}.${field}`, message: 'expected an {id: true} map' }); continue; }
      for (const cid of Object.keys(list)) {
        if (recordComponent(E[cid]) !== component) problems.push({ path: `entities.${pid}.${field}.${cid}`, message: `lists ${cid}, which is not a ${component} entity` });
        else if (childOwner.has(cid)) problems.push({ path: `entities.${cid}`, message: `listed by both ${childOwner.get(cid)} and ${pid}` });
        else childOwner.set(cid, pid);
      }
    }
    for (const cid of byType[component] ?? []) {
      if (!childOwner.has(cid)) problems.push({ path: `entities.${cid}`, message: `${component} not listed by any ${parentType}` });
    }
  }
  if (problems.length) throw new IdLayerError(problems);
  // World-list order: Order first, ascending; ties and missing Order keep key order.
  const position = new Map(Object.keys(E).map((k, i) => [k, i]));
  const orderOf = (id) => E[id].components.Order?.order;
  for (const type of Object.keys(SECTION_OF)) {
    (byType[type] ??= []).sort((a, b) => {
      const oa = orderOf(a); const ob = orderOf(b);
      if (oa !== undefined && ob !== undefined && oa !== ob) return oa - ob;
      if ((oa === undefined) !== (ob === undefined)) return oa === undefined ? 1 : -1;
      return position.get(a) - position.get(b);
    });
  }
  return { byType, childOwner, foreign, archived };
}

// ---------------------------------------------------------------------------
// inflate: store -> { surface, snapshot, report }

function inflate(igs) {
  const { byType, foreign, archived } = parseStore(igs);
  const E = igs.entities;
  const surface = {};
  for (const [root, value] of Object.entries(igs)) {
    if (root === 'entities' || VERSION_ROOTS.includes(root) || LIST_ROOTS.has(root)) continue;
    surface[root] = clone(value);
  }
  const snapshot = { versions: {}, sections: {}, areas: {}, objectives: {} };
  for (const v of VERSION_ROOTS) snapshot.versions[v] = igs[v];

  for (const [type, section] of Object.entries(SECTION_OF)) {
    const out = {};
    snapshot.sections[section] = {};
    for (const id of byType[type]) {
      const rec = clone(E[id].components[type]);
      delete rec.id;
      const child = CHILD_OF_PARENT[type];
      if (child && isPlainObject(rec[child.field])) {
        const kids = {};
        const childSnap = type === 'Location' ? (snapshot.areas[id] = {}) : (snapshot.objectives[id] = {});
        for (const cid of Object.keys(rec[child.field])) {
          const crec = clone(E[cid].components[child.component]);
          delete crec.id;
          kids[cid] = ID_IN_RECORD.has(child.component) ? { id: cid, ...crec } : crec;
          childSnap[cid] = labelOf(crec) ?? (typeof crec.text === 'string' ? crec.text : null);
        }
        rec[child.field] = kids;
      }
      out[id] = ID_IN_RECORD.has(section) ? { id, ...rec } : rec;
      snapshot.sections[section][id] = labelOf(rec);
    }
    surface[section] = out;
  }
  const report = {
    versions: snapshot.versions,
    foreignEntities: foreign,
    archivedEntities: archived,
    scriptFindings: scanScripts(surface),
  };
  return { surface, snapshot, report };
}

// ---------------------------------------------------------------------------
// Trigger scripts compare ids at runtime. Flag string literals that equal a
// record's name when that record's id differs (the literal should be the id).

function scanScripts(surface) {
  const byName = new Map();
  for (const section of SECTIONS) {
    for (const [id, rec] of Object.entries(surface?.[section] ?? {})) {
      const name = labelOf(rec);
      if (name && name !== id && !byName.has(name)) byName.set(name, id);
      if (section === 'locations' && isPlainObject(rec?.areas)) {
        for (const [aid, area] of Object.entries(rec.areas)) {
          const an = labelOf(area);
          if (an && an !== aid && !byName.has(an)) byName.set(an, aid);
        }
      }
    }
  }
  const findings = [];
  for (const section of ['triggerDefinitions', 'questTriggers']) {
    for (const [key, trig] of Object.entries(surface?.[section] ?? {})) {
      if (typeof trig?.script !== 'string') continue;
      const re = /(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
      let m;
      while ((m = re.exec(trig.script)) !== null) {
        if (byName.has(m[2])) findings.push({ path: `${section}.${key}.script`, message: `'${m[2]}' is a name; the record's id is '${byName.get(m[2])}', and scripts compare ids` });
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// deflate: tabs surface + base store -> { igs, created, removed, renamed, warnings }

function alignOrder(obj, template) {
  if (!isPlainObject(template) || !isPlainObject(obj)) return obj;
  const out = {};
  for (const k of Object.keys(template)) if (has(obj, k)) out[k] = obj[k];
  for (const k of Object.keys(obj)) if (!has(out, k)) out[k] = obj[k];
  return out;
}

/**
 * @param surface   creator surface (tabs), id-keyed
 * @param base      store to write against: the fetched remote, or a skeleton
 *                  { heroesVersion, compatibilityRevision, entities: {} }
 * @param opts.creatorRoots  roots the creator owns (absent from tabs = removed)
 * @param opts.snapshot      last-sync snapshot: its versions must match base, and
 *                           its ids count as existing (for skeleton bases)
 */
function deflate(surface, base, { creatorRoots = null, snapshot = null } = {}) {
  const problems = [];
  const warnings = [];
  for (const v of VERSION_ROOTS) {
    if (typeof base?.[v] !== 'number') problems.push(`base document has no ${v}; refusing to invent version fields`);
    else if (snapshot?.versions?.[v] !== undefined && snapshot.versions[v] !== base[v]) {
      problems.push(`schema moved: the last sync saw ${v} ${snapshot.versions[v]} but Voyage has ${base[v]}; pull first`);
    }
  }
  if (problems.length) throw new IdLayerError(problems);

  const baseE = isPlainObject(base.entities) ? base.entities : {};
  const parsedBase = Object.keys(baseE).length ? parseStore(base) : { byType: {}, foreign: [], archived: [] };
  const known = new Set(Object.keys(baseE));
  for (const m of Object.values(snapshot?.sections ?? {})) for (const id of Object.keys(m)) known.add(id);
  for (const m of Object.values(snapshot?.areas ?? {})) for (const id of Object.keys(m)) known.add(id);
  for (const m of Object.values(snapshot?.objectives ?? {})) for (const id of Object.keys(m)) known.add(id);

  const used = new Map(); // id -> where
  const claim = (id, rec, where) => {
    if (used.has(id)) { problems.push({ path: where, message: `id ${id} is also used by ${used.get(id)}; every record needs its own id` }); return; }
    used.set(id, where);
    if (known.has(id)) return;
    if (!NEW_ID.test(id)) problems.push({ path: where, message: `new record ${show(rec, id)} needs an 8-character id from [A-Za-z0-9_-]; get one with node .claude/scripts/new-id.js` });
    else if (labelOf(rec) === id) problems.push({ path: where, message: `new record's id equals its name "${id}"; get an id with node .claude/scripts/new-id.js` });
  };

  const emitted = new Map(); // id -> entity
  const created = [];
  const renamed = [];
  const wrap = (id, type, rec, where, label) => {
    const baseEnt = baseE[id];
    const comps = { [type]: alignOrder(rec, baseEnt?.components?.[type]) };
    for (const m of ['Template', 'Archived']) if (baseEnt && has(baseEnt.components, m)) comps[m] = clone(baseEnt.components[m]);
    if (!baseEnt && DEFINITIONS.has(type)) comps.Template = {};
    const ent = { id, components: comps };
    if (!baseEnt) created.push(`${label}: ${show(rec, id)}`);
    else if (recordComponent(baseEnt) !== type) problems.push({ path: where, message: `id ${id} is a ${recordComponent(baseEnt)} on Voyage, not a ${type}` });
    else {
      const was = labelOf(baseEnt.components[type]);
      if (was !== labelOf(rec)) renamed.push(`${label}: ${was} -> ${labelOf(rec)} (${id})`);
    }
    emitted.set(id, ent);
    return ent;
  };
  const stripId = (rec, key, where) => {
    const out = clone(rec);
    if (out.id !== undefined && out.id !== key) problems.push({ path: `${where}.id`, message: `id "${out.id}" must equal its key "${key}"` });
    delete out.id;
    return out;
  };

  for (const [type, section] of Object.entries(SECTION_OF)) {
    const root = surface?.[section];
    if (root === undefined) continue;
    if (!isPlainObject(root)) { problems.push({ path: section, message: 'expected an object keyed by entity id' }); continue; }
    const ids = Object.keys(root);
    for (const id of ids) {
      const where = `${section}.${id}`;
      const src = root[id];
      if (!isPlainObject(src)) { problems.push({ path: where, message: 'expected a record object' }); continue; }
      claim(id, src, where);
      let rec = ID_IN_RECORD.has(section) ? stripId(src, id, where) : clone(src);
      delete rec.id;
      const child = CHILD_OF_PARENT[type];
      if (child && rec[child.field] !== undefined) {
        if (!isPlainObject(rec[child.field])) { problems.push({ path: `${where}.${child.field}`, message: 'expected an object keyed by entity id' }); continue; }
        const list = {};
        for (const [cid, csrc] of Object.entries(rec[child.field])) {
          const cwhere = `${where}.${child.field}.${cid}`;
          if (!isPlainObject(csrc)) { problems.push({ path: cwhere, message: 'expected a record object' }); continue; }
          claim(cid, csrc, cwhere);
          const crec = ID_IN_RECORD.has(child.component) ? stripId(csrc, cid, cwhere) : (() => { const c = clone(csrc); delete c.id; return c; })();
          wrap(cid, child.component, crec, cwhere, `${child.component.toLowerCase()} in ${show(src, id)}`);
          list[cid] = true;
        }
        rec = { ...rec, [child.field]: list };
      }
      wrap(id, type, rec, where, section);
    }
    // Order: keep the stored values while the tab order agrees with them and
    // new records come last; otherwise renumber the list by tab position.
    const baseOrder = (id) => baseE[id]?.components?.Order?.order;
    let consistent = true;
    let last = -Infinity;
    let seenNew = false;
    for (const id of ids) {
      const o = baseOrder(id);
      if (o === undefined) { seenNew = true; continue; }
      if (seenNew || o <= last) { consistent = false; break; }
      last = o;
    }
    const maxBase = Math.max(-1, ...(parsedBase.byType[type] ?? []).map((id) => baseOrder(id) ?? -1));
    let next = maxBase + 1;
    ids.forEach((id, i) => {
      const ent = emitted.get(id);
      if (!ent) return;
      let order;
      if (!consistent) order = i;
      else if (baseOrder(id) !== undefined) order = baseOrder(id);
      else order = next++;
      ent.components.Order = { order };
      const baseEnt = baseE[id];
      if (baseEnt) {
        const keys = Object.keys(baseEnt.components);
        ent.components = alignOrder(ent.components, Object.fromEntries(keys.map((k) => [k, true])));
      }
    });
  }
  if (surface?.unassignedAreas && Object.keys(surface.unassignedAreas).length) {
    problems.push({ path: 'unassignedAreas', message: 'every area must belong to a location; move these into a location\'s areas' });
  }
  if (problems.length) throw new IdLayerError(problems);

  const isGenerated = (id) => recordComponent(baseE[id]) === 'QuestTrigger' && isGeneratedQuestProgress(id, baseE[id].components.QuestTrigger);
  const removed = [];
  for (const [id, ent] of Object.entries(baseE)) {
    const type = recordComponent(ent);
    if (emitted.has(id) || FOREIGN.has(type) || has(ent.components, 'Archived') || isGenerated(id)) continue;
    const section = SECTION_OF[type] ?? type;
    removed.push(`${section}: ${show(ent.components[type], id)}`);
  }

  // Entities: base key order first, then new ones; foreign and archived kept.
  const entities = {};
  for (const [id, ent] of Object.entries(baseE)) {
    if (emitted.has(id)) entities[id] = emitted.get(id);
    else if (FOREIGN.has(recordComponent(ent)) || has(ent.components, 'Archived')) entities[id] = clone(ent);
  }
  for (const [id, ent] of emitted) if (!has(entities, id)) entities[id] = ent;

  // Top level: base key order. Creator roots come from the surface (tabs are
  // canonical, so a creator root absent from tabs is removed); other roots are
  // kept from the base; sections and old list roots never appear here.
  const isCreator = (k) => (creatorRoots ? creatorRoots.has(k) : has(surface, k));
  const out = {};
  const place = (k) => {
    if (k === 'entities') out.entities = entities;
    else if (VERSION_ROOTS.includes(k)) out[k] = base[k];
    else if (LIST_ROOTS.has(k)) { /* never sent */ }
    else if (has(surface, k)) out[k] = clone(surface[k]);
    else if (!isCreator(k)) out[k] = clone(base[k]);
  };
  for (const k of Object.keys(base)) place(k);
  for (const k of Object.keys(surface)) if (!has(out, k)) place(k);
  for (const k of ['entities', ...VERSION_ROOTS]) if (!has(out, k)) place(k);

  return { igs: out, created, removed, renamed, warnings };
}

// ---------------------------------------------------------------------------
// Round trip: deflate(inflate(R)) must reproduce R exactly. (Generated quest
// progress triggers survive inflate; projectToCreatorSurface strips them from
// tabs, and deflate never sends a base one that tabs leave out.)

function roundTripCheck(remoteIgs) {
  const { surface } = inflate(remoteIgs);
  const { igs: D } = deflate(surface, remoteIgs);
  const diffs = [];
  const R = remoteIgs.entities;
  const rk = Object.keys(R).sort();
  const dk = Object.keys(D.entities).sort();
  if (rk.join('\u0000') !== dk.join('\u0000')) {
    const missing = rk.filter((k) => !has(D.entities, k));
    const extra = dk.filter((k) => !has(R, k));
    diffs.push(`entity ids differ: missing ${missing.slice(0, 10).join(', ') || 'none'}; extra ${extra.slice(0, 10).join(', ') || 'none'}`);
  }
  for (const id of rk) {
    if (has(D.entities, id) && canonicalJson(D.entities[id]) !== canonicalJson(R[id])) diffs.push(`entities.${id}: content differs`);
  }
  for (const k of new Set([...Object.keys(remoteIgs), ...Object.keys(D)])) {
    if (k === 'entities') continue;
    if (canonicalJson(D[k] ?? null) !== canonicalJson(remoteIgs[k] ?? null)) diffs.push(`${k}: differs`);
  }
  return diffs;
}

// ---------------------------------------------------------------------------
// Last-sync snapshot, kept in the sync state file (.creator-api.json)

const sortKeys = (v) => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!isPlainObject(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
};

/** The last-sync snapshot, or null before the first pull. */
function loadSnapshot() {
  const snap = loadState().snapshot;
  return snap && snap.schema === SNAPSHOT_SCHEMA ? snap : null;
}

function saveSnapshot(snapshot, shortId) {
  const data = { schema: SNAPSHOT_SCHEMA, shortId, ...sortKeys(snapshot) };
  saveState({ snapshot: data });
  return data;
}

/** Records created, removed or renamed between two snapshots, as `section: Name (ID)`. */
function diffSnapshots(before, after) {
  const out = { renamed: [], created: [], removed: [] };
  if (!before || before.schema !== SNAPSHOT_SCHEMA) return out;
  const flat = (snap) => {
    const m = new Map();
    for (const [sec, ids] of Object.entries(snap?.sections ?? {})) for (const [id, name] of Object.entries(ids)) m.set(id, { label: sec, name });
    for (const [loc, ids] of Object.entries(snap?.areas ?? {})) for (const [id, name] of Object.entries(ids)) m.set(id, { label: `area in ${snap.sections?.locations?.[loc] ?? loc}`, name });
    for (const [q, ids] of Object.entries(snap?.objectives ?? {})) for (const [id, name] of Object.entries(ids)) m.set(id, { label: `objective in ${snap.sections?.quests?.[q] ?? q}`, name });
    return m;
  };
  const b = flat(before);
  const a = flat(after);
  const fmt = (id, name) => (name && name !== id ? `${name} (${id})` : id);
  for (const [id, { label, name }] of a) {
    if (!b.has(id)) out.created.push(`${label}: ${fmt(id, name)}`);
    else if (b.get(id).name !== name) out.renamed.push(`${label}: ${b.get(id).name} -> ${name} (${id})`);
  }
  for (const [id, { label, name }] of b) if (!a.has(id)) out.removed.push(`${label}: ${fmt(id, name)}`);
  return out;
}

/** Order-sorted ids per section of a store, for post-push verification. */
function sectionOrder(igs) {
  const { byType } = parseStore(igs);
  return Object.fromEntries(Object.entries(SECTION_OF).map(([type, sec]) => [sec, byType[type] ?? []]));
}

module.exports = {
  COMPONENT_OF,
  IdLayerError,
  NEW_ID,
  SECTIONS,
  SECTION_OF,
  deflate,
  diffSnapshots,
  inflate,
  isGeneratedQuestProgress,
  labelOf,
  loadSnapshot,
  roundTripCheck,
  saveSnapshot,
  scanScripts,
  sectionOrder,
};
