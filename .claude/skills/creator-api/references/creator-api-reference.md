# Creator API Reference: V38 Entity Store

How `.claude/scripts/api/entity-store.js` maps the server's V38 component store to id-keyed tabs.

## Server Layout (V38)

| Element | Shape |
|---------|-------|
| `initialGameState.entities` | `{ [id]: { id, components } }`, every authored record. A field beside `components` is rejected |
| Record component | Exactly one per entity, named for its type (`NPC`, `Location`, `Quest`, ...). It holds the record's fields and no `id` |
| `Order` marker | `{ order: n }`: the record's position in its world list. Records with `Order` sort first, ascending |
| `Template` marker | `{}` on world definitions, set by the server on save; a sent value is ignored by a save. `POST /validate` does not add it and treats a definition without it as missing |
| `Archived` marker | Server-decided; hides the record |
| `Location.areas`, `Quest.objectives` | `{ [childId]: true }` in order; the `Area` / `Objective` records are entities without `Order`. Every `Area` must be listed by a location |
| Ids | Immutable. New entities get random 8-character ids from `[A-Za-z0-9_-]`; older ones may equal an old name (legacy) |
| References | Hold the target's id |
| `heroesVersion`, `compatibilityRevision` | Engine version pair; copied from the server, never written by the layer |
| Old list roots (`npcs`, `locations`, `premadeCharacters`, ...) | Rejected with 400 in a current-format document |

### Components

| Component | Tab section | World definition (`Template`) | In tabs |
|-----------|-------------|-------------------------------|---------|
| `Realm`, `Region`, `Location`, `Faction`, `NPC`, `WorldLore` | `realms`, `regions`, `locations`, `factions`, `npcs`, `worldLore` | no | yes |
| `ItemDefinition`, `NPCType`, `Resource`, `Skill`, `Ability` | `itemTypes`, `npcTypes`, `resourceSettings`, `skills`, `abilities` | yes | yes |
| `StoryStart`, `GameMode`, `Trait`, `TraitCategory`, `PremadeCharacter` | `storyStarts`, `gameModes`, `traits`, `traitCategories`, `premadeCharacters` | yes | yes |
| `Quest`, `Arc`, `QuestTrigger`, `TriggerDefinition`, `NarrativeEvent`, `WorldVoice` | `quests`, `arcs`, `questTriggers`, `triggerDefinitions`, `narrativeEvents`, `worldVoices` | yes | yes |
| `Area` | `locations[*].areas` | no | yes, nested |
| `Objective` | `quests[*].objectives` | no | yes, nested |
| `Party`, `PlayerCharacter` | none | no | no; preserved verbatim |
| Any entity with `Archived` | none | | no; preserved verbatim |
| Any other component | none | | refused until the layer is taught it |

## Tab Shape

| Element | Shape |
|---------|-------|
| Section | `{ [entityId]: record }`, records in `Order` order |
| Record | The record component's fields. `name` (or `title` / `label`) is the display name |
| `locations[*].areas` | `{ [areaId]: areaRecord }` in the location's order |
| `quests[*].objectives`, `arcs` | Each record also carries `id` equal to its key; the layer strips it on push |
| References | Ids, exactly as stored |
| Engine-derived quest progress triggers | Stripped on pull, never pushed (ids or names starting `__generated_quest_progress__`, and single-condition triggers named "Quest progress" with one `quest-progress` effect) |

## Push Mechanics (deflate)

| Step | Rule |
|------|------|
| Wrap | Each record becomes `{ id, components: { [Type]: record } }`; children become entities listed in their parent's map |
| Markers | `Template` and `Archived` are copied from the stored entity; a new world definition gets `Template: {}` |
| Order | Stored values are kept while the tab order agrees with them and new records come last (new ones get max + 1 onward); otherwise the list is renumbered 0..n-1 by tab position |
| New keys | Must match `^[A-Za-z0-9_-]{8}$`, must not equal the record's name, and must be unused across the store and tabs |
| Existing keys | Any id the stored world (or the snapshot, for remote validation) already holds |
| Removed | Stored records absent from tabs, except server-managed, archived and engine-derived ones |
| Renamed | Stored records whose `name` differs from the tab record's |
| Other roots | Creator roots come from tabs; non-creator roots are kept from the stored document; old list roots are never sent |

## Integrity Checks

| Check | When | Failure |
|-------|------|---------|
| Shape: `{ id, components }`, `id` equals its key, one record component, children listed exactly once, versions present | pull, push, remote validation | Refuse |
| Round trip: deflate(inflate(remote)) reproduces every stored entity and root | every pull and push | Refuse |
| New-key rules | push, remote validation | Refuse |
| Script scan: string literals in trigger `script` equal to a record's name whose id differs | pull, push, remote validation | Warning `wp_script_ref` |
| Version pair: snapshot matches the server | push, remote validation | Refuse: pull first |
| Server `game-state.invariant.invalid-reference` | remote validation | Promoted to error |

## Snapshot: `snapshot` in `.creator-api.json`

The sync state file (project root, gitignored, machine-written) holds the last-sync snapshot under `snapshot`:

```
{
  "schema": 2,
  "shortId": "<world shortId>",
  "areas":      { "<locationId>": { "<areaId>": "<areaName>" } },
  "objectives": { "<questId>": { "<objectiveId>": "<objective text>" } },
  "sections":   { "<section>": { "<id>": "<name>" } },
  "versions":   { "heroesVersion": <n>, "compatibilityRevision": <n> }
}
```

| Writer | When |
|--------|------|
| `pull.js` | Every pull, from the stored document |
| `push.js` | After a verified push, from the re-read stored document |

| Reader | Use |
|--------|-----|
| `push.js`, `remote-validate.js` | Version guard; ids that already exist |
| `pull.js`, `push.js` | Studio-side created, deleted and renamed records since the last sync |
| `validate.js`, `new-id.js` | Which keys are existing ids; which ids are taken |

Keys are stored sorted. Before the first pull in a checkout there is no snapshot: push and remote validation refuse, and the local key rules for legacy ids are skipped.

## Push Report Fields

| Line | Meaning |
|------|---------|
| Created / Removed / Renamed | Records the push adds, deletes, or renames, as `section: Name (ID)` |
| Studio renamed / created / deleted since the last sync | Server-side changes the push would revert, remove, or re-create |

## Endpoints Known but Unused

| Endpoint | Purpose |
|----------|---------|
| `POST /worlds/{shortId}/entities` | Create one record (`{ component, data }`, plus `locationId` for an `Area`); the server assigns the id |
| `PATCH /worlds/{shortId}/order` | Reorder one world list without sending the document |
| `GET /worlds/{shortId}/revisions`, `.../revisions/{id}`, `.../restore` | Saved draft history and forward-only restore |
| `POST /worlds/{shortId}/version-upgrade` | Save an older world at the newer engine version, with the creator's approval |

## Environments

Alpha and Beta can run a newer engine than production. A draft saved there may not open or publish on production until production supports its version pair; publishing on production never downgrades it.
