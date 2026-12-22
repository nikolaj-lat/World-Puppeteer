---
name: triggers
description: Schema and rules for creating triggers
context: fork
agent: triggers
---

# Triggers

Triggers are `TriggerDefinition` entities, created and edited with the World Puppeteer tools (`find`, `get`, `create`, `set`). `describe TriggerDefinition` gives the full field schema, including every condition and effect type. `QuestTrigger` holds quest-owned triggers; author new triggers as `TriggerDefinition`. A trigger's name sits either on the trigger itself (`name`) or in the `Name` component (`name`) on the same entity: `describe TriggerDefinition` shows which, and if it lacks `name`, the name goes in `Name`, in the same `create`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` / `Name.name` | Display name. Names may repeat; keep them distinct, since logs go by name |
| `conditions` | Array of condition objects (see format below) |
| `effects` | Array of effect objects (see format below) |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `recurring` | Set to `true` only when trigger should fire every turn conditions are met |
| `scope` | Set to `'player'` only when effects should target the specific players who satisfy the conditions (multiplayer). Omit for normal party-wide triggers |
| `phase` | Set to `'planning'` only on a purely mechanical trigger whose effects must land before this turn's story (react to combat damage or skill-check results in the same turn's narration). Omit otherwise |
| `script` | Only when declarative conditions/effects can't express the logic (branching, derived math, cross-trigger coordination). See [trigger-scripts-reference.md](references/trigger-scripts-reference.md) |

**Trigger-script gotchas:** a `story` effect on **tick 0 does not change the opening** — put opening narration in the story-start text or fire at tick >= 1. Scripts go only in the top-level `script` field; never invent JS condition/effect types. Full details in the reference.

## Never Include

Omit these fields (auto-set or unused):
- `embeddingId` (auto-generated for semantic conditions)

## References Are Ids

Every field that points at a world record holds that record's entity id, never its name: `npc`, `resource`, `skill`, `item`, `questId`, `eventId`, `objectiveId`, `location`, `area`, `region`, `entity` (known-entity), and the `value` of `party-*`, `npc-realm` / `npc-region` / `npc-location` / `npc-area`, `npc-type`, `story-start`, `player-traits`, `quests-completed`, `quest-init` / `quest-accept` / `quest-plan`, `player-abilities`. Look ids up with `find <Component>`. A `regex` value is a pattern, not a reference; `contains` / `notContains` / `regex` on a record-holding condition match the record's display name instead of its id.

Names, not ids: `attribute` (an `AttributeSettings.attributeNames` entry), the `npc-relationship-stage` value (a `RelationshipStages` stage name), the `action-success-level` value (a `SuccessLevelSettings` tier name), and `trackId` (a key of `GameplayMusicSettings.tracks`).

## Condition Format

All conditions in a trigger must pass for effects to fire.

### Semantic Conditions (AI-Evaluated)

| Type | Description | Required Fields |
|------|-------------|-----------------|
| `story` | Query matches recent story narrative | `query` |
| `action` | Query matches player's current action | `query` |

Format: `{ type: 'story' | 'action', query: 'natural language description' }`

### Mechanical Conditions (Code-Evaluated)

**String conditions** (`party-realm`, `party-region`, `party-location`, `party-area`, `story-text`, `action-text`, `npc-realm`, `npc-region`, `npc-location`, `npc-area`, `npc-type`, `time-of-day`, `story-start`):
```typescript
{ type: '...', operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex', value: 'string' }
// For npc-*, also include: npc. An unresolved NPC matches no operator, notEquals/notContains included; off-stage, npc-realm/npc-region match nothing and npc-location/npc-area read ''
// npc-type compares the NPC's NPCType id
// time-of-day value: dawn | morning | noon | afternoon | evening | night | midnight (empty until the clock first advances)
// story-start value: the StoryStart id the game began with
```

**Number conditions** (`player-level`, `game-tick`, `day`, `player-resource`, `npc-relationship`, `skill-value`, `player-item`, `npc-health`, `npc-health-percent`):
```typescript
{ type: '...', operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual', value: number }
// For player-resource, also include: resource (Resource id)
// For npc-relationship, npc-health, npc-health-percent, also include: npc
// For skill-value, also include: skill (Skill id). Compares skill level; a character without the skill reads as 0
// For player-item, also include: item (ItemDefinition id). Per player, copies carried (equipped or not); none reads as 0
// day: the party's day count, starting at 1
// npc-health is absolute current HP (equals 0 = the death check); npc-health-percent is current/max as 0-100, unrounded
```

**Action outcome condition** (`action-success-level`):
```typescript
{ type: 'action-success-level', operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual', value: 'tier name' }
// value names a tier from the world's SuccessLevelSettings (stock ladder, lowest to highest: Critical Failure, Failure, Mixed Results, Basic Success, Success, Great Success, Critical Success), matched ignoring case and spacing
// Ordinal over the tiers' score-band order, per player, this turn's action. Simple actions, impossible actions, players with no evaluated action, and a value naming no tier match nothing, notEquals included. Rejected alongside story / story-text conditions: put the story check on a separate trigger
```

**NPC relationship stage condition** (`npc-relationship-stage`):
```typescript
{ type: 'npc-relationship-stage', npc: '<NPC id>', operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex', value: 'stage name' }
// Compares the stage each player's score with the NPC resolves to in the world's RelationshipStages (passes when any player's matches); a score matching no world stage reads as the default ladder's stage; a missing score reads as 0
```

**Boolean conditions** (`known-entity`, `npc-in-scene`, `npc-in-party`, `npc-in-combat`):
```typescript
{ type: 'known-entity', operator: 'equals' | 'notEquals', value: boolean, entity: '<entity id>' }
{ type: 'npc-in-scene' | 'npc-in-party' | 'npc-in-combat', operator: 'equals' | 'notEquals', value: boolean, npc: '<NPC id>' }
// npc-in-combat covers attacking or being attacked this turn, and describes this turn only
```

**NPC selectors:** every `npc` field takes an NPC id, or `anySceneNPC` / `anyPartyNPC` in conditions (passes if any NPC in the set matches) and `allSceneNPCs` / `allPartyNPCs` / `satisfyingNPCs` in effects (the first two fan out; `satisfyingNPCs` reaches only the NPCs that passed every `anySceneNPC`/`anyPartyNPC` condition and needs at least one; `npc-portrait` takes an NPC id only). Voyage refuses a selector in the wrong slot. The database can't check ids in these fields; Voyage's validator flags a bad one in the edit's `broke`.

**Array conditions** (`player-traits`, `quests-completed`):
```typescript
{ type: '...', operator: 'contains' | 'notContains', value: '<Trait or Quest id>' }
```

**Read conditions** (`read-string`, `read-number`, `read-boolean`, `read-array`):
```typescript
{ type: '...', key: 'triggerWritableKey', operator: '...', value: '...' }
```

**Status conditions** (`quest-status`, `narrative-event-status`):
```typescript
{ type: 'quest-status', questId: '<Quest id>', operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex', value: 'string' }
// Quest statuses: hidden | planned | available | expired | accepted | completed | abandoned | rejected

{ type: 'narrative-event-status', eventId: '<NarrativeEvent id>', operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex', value: 'string' }
// Event statuses: inactive | active | stopped | completed
```

## Effect Format

### Story Effect

```typescript
{ type: 'story', instruction: 'Text injected into story generation' }
```

### Quest Effects

```typescript
{ type: 'quest-progress', questId: '<Quest id>' }  // Marks main objective satisfied, shows a status line
{ type: 'quest-complete', questId: '<Quest id>' }  // Same, but silent — no player-visible status line
{ type: 'quest-init', operator: 'set', value: '<Quest id>' }  // Makes a hidden or planned quest available
{ type: 'quest-accept', operator: 'set', value: '<Quest id>' }  // Accepts an authored quest (hidden/planned/available) as the party's active quest
{ type: 'quest-plan', operator: 'set', value: '<Quest id>' }  // Moves a hidden quest to planned: invisible, reserved against AI quest generation
{ type: 'quest-objective-reveal', questId: '<Quest id>', objectiveId: '<Objective id>' }  // Activates an authored objective, makes it the active objective
{ type: 'quest-objective-complete', questId: '<Quest id>', objectiveId: '<Objective id>' }  // Completes the objective, advances next step
```

### Next-Step Effects

```typescript
{ type: 'quest-next-step-set', questId: '<Quest id>', text: 'guidance', source: 'objective' | 'narrative-event' }
{ type: 'quest-next-step-clear', questId: '<Quest id>' }
{ type: 'party-next-step-set', text: 'guidance', source: 'objective' | 'narrative-event' }  // Party-wide guidance; with source 'objective' it only applies when there is an accepted active quest
{ type: 'party-next-step-clear' }
```

### Narrative Event Effects

```typescript
{ type: 'narrative-event-start', eventId: '<NarrativeEvent id>' }  // Starts (or resumes) a narrative event; ignored if another event is active
```

### Location Effects

```typescript
{ type: 'party-realm' | 'party-region' | 'party-location' | 'party-area', operator: 'set', value: '<Realm/Region/Location/Area id>' }
{ type: 'location-hidden', location: '<Location id>', operator: 'set' | 'toggle', value?: boolean }  // Hides or reveals the location; set without value means true; the party's current location is never hidden
{ type: 'location-move', location: '<Location id>', operator: 'set' | 'add', x?: number, y?: number, region?: '<Region id>' }  // set = coordinates, add = offsets; occupants move with it; past the edge it enters the neighboring region, or the move is skipped
{ type: 'location-image', location: '<Location id>', area?: '<Area id>', operator: 'set', value: 'httpsImageUrl' }  // Replaces the establishing shot; Latitude-hosted https URL only
```

### Clock Effects

```typescript
{ type: 'time-of-day', operator: 'set', value: 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'midnight' }
{ type: 'day', operator: 'add' | 'subtract' | 'set', value: number }  // Never drops below day 1
```

### Resource Effects

```typescript
{ type: 'player-resource', resource: '<Resource id>', operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide', value: number }
// Optional: target: 'allPlayers' | 'satisfyingPlayers' — which players the effect applies to
// Healing a living near-death or dying player clears that state. In permadeath games a dead player cannot be revived this way (health is forced back to 0)
```

### Entity Knowledge Effects

```typescript
{ type: 'known-entity', entity: '<entity id>', operator: 'set' | 'toggle', value?: boolean }
```

### Trait Effects

```typescript
{ type: 'player-traits', operator: 'set' | 'add' | 'remove', value: '<Trait id>' | ['<Trait id>', '<Trait id>'] }
// Optional: target: 'allPlayers' | 'satisfyingPlayers' — which players the effect applies to
// Applies the trait's modifiers and abilities, but does NOT grant the trait's startingItems
```

### Ability and Item Effects

```typescript
{ type: 'player-abilities', operator: 'add' | 'remove', value: '<Ability id>' }  // Unlocks (no ability point, no cooldown) or removes the ability
{ type: 'item-add' | 'item-remove', item: '<ItemDefinition id>', quantity?: number }  // quantity defaults to 1; removal takes unequipped copies first
// Optional on both: target: 'allPlayers' | 'satisfyingPlayers'
// An item the turn's story already granted or took is not moved twice
```

### Player Progression Effects

```typescript
{ type: 'player-level' | 'player-experience', operator: 'add' | 'subtract' | 'set', value: number }
{ type: 'player-skill', skill: '<Skill id>', operator: 'add' | 'subtract' | 'set', value: number }
{ type: 'player-attribute', attribute: 'attributeName', operator: 'add' | 'subtract' | 'set', value: number }
// value: whole number >= 0. Optional: target: 'allPlayers' | 'satisfyingPlayers'
// Levels/skills/attributes clamp to the world's ranges; player-skill adds a missing skill when the result is above 0; player-attribute applies as a bonus to existing attributes
```

### NPC Relationship Effect

```typescript
{ type: 'npc-relationship', npc: '<NPC id>', operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide', value: number }
// Result clamps to -100..100 and rounds to a whole number
```

### NPC State Effects

```typescript
{ type: 'npc-health', npc: '<NPC id>', operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide', value: number }  // Clamps 0..max HP; healing revives the downed; set 0 kills
{ type: 'npc-in-party', npc: '<NPC id>', operator: 'set' | 'toggle', value?: boolean }  // set without value means true; a downed or dead NPC stays out
{ type: 'npc-portrait', npc: '<NPC id>', operator: 'set', value: 'httpsImageUrl' | '<portrait key>' }  // Latitude-hosted https image URL, or a key of that NPC's portraits; NPC id only, no selector
{ type: 'npc-placement', npc: '<NPC id>', operation: 'moveHere' | 'moveAway' }  // Into the party's scene / off-stage (last-seen recorded)
{ type: 'npc-placement', npc: '<NPC id>', operation: 'moveTo', location: '<Location id>', area: '<Area id>' }  // moveTo requires both location and area
```

### Music Effects

```typescript
{ type: 'music-track-set', trackId: 'trackId' }  // Overrides music with a track from GameplayMusicSettings.tracks
{ type: 'music-track-clear' }  // Clears the override, returning music to AI selection
```

### Image Variant Effects

```typescript
{ type: 'location-image-variant-set', variantKey: '<variant key>' }  // Holds one image variant everywhere: a key of LocationSettings.imageVariants, 'day' or 'night'
{ type: 'location-image-variant-clear' }  // Releases it, returning to the variants' own rules
```

Only where `TriggerDefinition` lists them. Pair every set with a trigger that clears it.

### Game Ending Effects

```typescript
{ type: 'win-game' | 'lose-game' | 'end-game', endScope?: 'game' | 'players', othersOutcome?: 'won' | 'lost' | 'ended' }
// Ends the game with outcome won/lost/ended. endScope 'players' ends only the players who satisfy the trigger; default 'game' ends the whole game
// othersOutcome (game scope only): outcome for everyone who did NOT satisfy the trigger
// With endScope 'players', players whose game already ended are skipped. On a scope: 'player' trigger, the trigger's fire count is not used up, so it can still fire for other players later
```

### Write Effects (to triggerWritable)

```typescript
{ type: 'write-string' | 'write-number' | 'write-boolean' | 'write-array', key: 'keyName', operator: '...', value: '...' }
```

A key is only a matching string, so nothing refuses a typo. `overview` lists every key only one side holds: a key nothing writes can never change, and a key nothing reads does nothing. `read` on a trigger shows the triggers that read the keys it writes. A key a trigger script reads or writes shows here as one-sided; check the scripts before calling it a typo.

## Phase Partitioning

Each trigger evaluates in exactly one phase; first matching row wins:

| Trigger has | Phase |
|-------------|-------|
| `action` or `action-text` condition | Planning (with the actions, before story) |
| `story` or `story-text` condition | State (after story) |
| `action-success-level` or `npc-in-combat` condition | Planning (mechanics: after outcomes and combat damage, before story) |
| `phase: 'planning'` | Planning (mechanics, before story) |
| Anything else | State (after story) |

Planning-phase `story` effects reach this turn's narration; State effects shape the next turn. `phase: 'planning'` requires a purely mechanical trigger (`story-text` / `action-text` count as mechanical); mixing it with semantic `story` / `action` conditions is rejected. Details in the reference.

## Per-Player Scoping

Omitting `scope` (or setting `'party'`) keeps the default: effects apply to every player. With `scope: 'player'`:

- The engine works out which players individually satisfy the player-scoped mechanical conditions (`player-level`, `player-resource`, `skill-value`, `player-traits`, `player-item`, `action-success-level`, `action-text`, and the player's own `npc-relationship` / `npc-relationship-stage`); for semantic conditions the AI attributes which players the story text supports
- `player-resource` / `player-traits` / `player-abilities` / `item-add` / `item-remove` and the player progression effects apply only to those players (unless `target: 'allPlayers'` is set); story effects address them by name
- If the trigger fired but no players are targetable, it is suppressed — no effects run and a one-shot trigger keeps its slot

Scoping does not change whether the trigger fires: a mechanical player condition still fires when at least one player satisfies it.

## Important Gotchas

- **Turn 0**: `story` effects on tick 0 do NOT affect initial story. Use the story start's `storyStart` text or tick 1+ triggers
- **Recurring**: Without `recurring: true`, triggers fire only once ever
- **Identical story instructions deduplicate**: two triggers firing with the same `story` instruction text produce ONE instruction to the AI — duplicating an effect for emphasis does not work
- **Host / DM input**: `action` and `action-text` conditions only evaluate real player inputs — host and DM story directions are ignored
- **Missing skills and items read as 0**: `skill-value` on a character without the skill and `player-item` on a player without the item compare against 0
- **Missing subjects match nothing**: an NPC condition whose NPC is absent or unresolved (off-stage: `npc-realm`/`npc-region` match nothing, `npc-location`/`npc-area` read `''`), and `action-success-level` on a simple or unevaluated action, or naming a tier the world does not define, all match no operator, `notEquals` included

## Reference

For detailed documentation, see [triggers-reference.md](references/triggers-reference.md).
