# Triggers Reference

Complete documentation for the `TriggerDefinition` and `QuestTrigger` components. Each trigger is an entity holding one of them; `QuestTrigger` also has `tags` and `definitionId`. Authored triggers are `TriggerDefinition`; `QuestTrigger` holds quest-owned triggers. `describe TriggerDefinition` gives the exact field schema, including the full condition and effect unions.

## Fields

| Field | | Description |
|-------|---|-------------|
| `name` / `Name.name` | ✅ | Display name, on the trigger itself or in the `Name` component on the same entity; `describe TriggerDefinition` shows which. Names may repeat; keep them distinct, since logs go by name |
| `conditions` | ✅ | All must pass for the trigger to fire |
| `effects` | ✅ | Applied when all conditions pass |
| `recurring` | ✅ | If true, can fire every turn; if false/omitted, fires once |
| `scope` | ✅ | `'player'` targets only the players who satisfy the conditions; omitted = `'party'`, every player. See Per-Player Trigger Scoping |
| `phase` | ✅ | `'planning'` evaluates a purely mechanical trigger in the Planning phase, before the story is written; `'state'` is accepted but has no effect. See Phase Partitioning |
| `script` | ✅ | JavaScript executed after conditions pass, before effects apply. See trigger-scripts-reference.md |
| `tags` | ✅ | `QuestTrigger` only. Free-form labels |
| `conditions[].embeddingId` | ❌ | Auto-generated for semantic conditions |

### Legend

- ✅ **Predefine-able**: authored; the engine keeps it
- ❌ **Engine-managed**: leave it out

## References

Every field that points at a world record holds that record's entity id (`find <Component>` lists them), never its name. Names are used only for `attribute` (an `AttributeSettings.attributeNames` entry), the `npc-relationship-stage` value (a `RelationshipStages` stage name), the `action-success-level` value (a `SuccessLevelSettings` tier name) and `trackId` (a key of `GameplayMusicSettings.tracks`). A `regex` condition value is a pattern, not a reference. The string conditions that hold a record (`party-*`, `npc-realm` / `npc-region` / `npc-location` / `npc-area`, `npc-type`, `story-start`) compare against the id under `equals` / `notEquals`, and against that record's display name under `contains` / `notContains` / `regex`. See Cross-References for the full map.

## Conditions

### Semantic Conditions (AI-Evaluated)

```typescript
interface SemanticCondition {
  type: 'story' | 'action'          // story = recent narrative, action = current player action
  query: string                     // Natural language query for semantic matching
  embeddingId?: string              // Auto-generated
}
```

### String Conditions

```typescript
interface StringCondition {
  type: 'story-text' | 'action-text' | 'party-realm' | 'party-region' | 'party-location' | 'party-area'
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string
}
```

### Status Conditions

```typescript
interface QuestStatusCondition {
  type: 'quest-status'
  questId: string                   // Quest id
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string                     // Compared against: 'hidden' | 'planned' | 'available' | 'expired' | 'accepted' | 'completed' | 'abandoned' | 'rejected'
}

interface NarrativeEventStatusCondition {
  type: 'narrative-event-status'
  eventId: string                   // NarrativeEvent id
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string                     // Compared against: 'inactive' | 'active' | 'stopped' | 'completed'
}
```

Status conditions compare the quest's or narrative event's **current status** as a string, using the same operators as other string conditions. Use them to gate content on quest progression (`quest-status equals 'completed'`) or to branch on whether a narrative event has played out (`narrative-event-status equals 'completed'`).

### Number Conditions

```typescript
interface NumberCondition {
  type: 'player-level' | 'game-tick' | 'player-resource' | 'skill-value' | 'npc-health' | 'npc-health-percent'
  operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
  value: number
  resource?: string                 // Required for player-resource: Resource id
  skill?: string                    // Required for skill-value: Skill id
  npc?: string                      // Required for npc-health / npc-health-percent: NPC id or selector. See NPC Selectors
}
```

- `skill-value` compares the character's skill **level**, not its XP. A character who lacks the skill reads as level 0. It is evaluated per player (see Per-Player Trigger Scoping).
- `npc-health` compares the NPC's absolute current HP. An unmet boss whose stats have not yet scaled is read at its resolved values, so the check does not fire early on placeholder numbers. There is no separate death condition: `npc-health equals 0` is the death check. Zero stays true on later turns, so use `recurring: false` for a one-time defeat; pairing with `phase: 'planning'` lands the payoff after this turn's combat damage but before narration.
- `npc-health-percent` compares current/max HP as 0-100 (0 when max is 0). The value is not rounded, so fractional percents can fail `equals`; prefer range operators.

### Item Condition

```typescript
interface PlayerItemCondition {
  type: 'player-item'
  item: string                      // ItemDefinition id
  operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
  value: number
}
```

- Counts, per player, how many of the item that player carries: every inventory copy made from the definition, equipped or not, summed across stacks. A player who holds none reads as `0`, so `equals 0` matches the players who lack it.
- Evaluated per player: the trigger passes when any player matches, and it takes part in `scope: 'player'` targeting and `satisfyingPlayers` effect targets.

### Clock and Story Start Conditions

```typescript
interface TimeOfDayCondition {
  type: 'time-of-day'
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string                     // 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'midnight'
}

interface DayCondition {
  type: 'day'
  operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
  value: number
}

interface StoryStartCondition {
  type: 'story-start'
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string                     // StoryStart id
}
```

- `time-of-day` compares the party's current time of day. The story advances it each turn through the seven values above; it is an empty string until the first advance, unless the story start's authored opening or a `time-of-day` effect sets it.
- `day` compares the party's day count. It starts at 1 (or the authored opening's `day`) and the story advances it as time passes; a `day` effect can also set or shift it.
- `story-start` compares the story start the game began with.

### Action Success Level Condition

```typescript
interface ActionSuccessLevelCondition {
  type: 'action-success-level'
  operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
  value: string                     // A success tier name from the world's SuccessLevelSettings; stock ladder: 'Critical Failure' | 'Failure' | 'Mixed Results' | 'Basic Success' | 'Success' | 'Great Success' | 'Critical Success'
}
```

Compares the tier the player's action resolved to this turn against the tier `value` names. Tiers are ordered by their score bands, lowest to highest (see `SuccessLevelSettings` in the settings reference), so on the stock ladder `greaterThan 'Failure'` means Mixed Results or better. `equals` and `notEquals` compare tier identity; the range operators compare band order. Names match ignoring case and surrounding or repeated spacing, so `'critical success'` and `'Critical Success'` name the same stock tier.

- Evaluated **per player** against that player's own action outcome, and player-scoped: it participates in `scope: 'player'` targeting and `satisfyingPlayers` effect targets.
- A trivial action the engine resolves as simple, an impossible action, and a player with no evaluated action this turn, match **no** operator, `notEquals` included.
- A `value` that names no tier in the world's ladder leaves the condition inactive: it matches no operator until a tier with that name exists. Renaming a tier therefore silences every condition that used the old name.
- An `action-success-level` condition sends the trigger to the Planning phase (see Phase Partitioning) and is rejected when authored alongside a `story` or `story-text` condition: skill-check results are a Planning fact and this turn's story does not exist yet. Put the story check on a separate trigger.

### NPC Relationship Conditions

```typescript
interface NpcRelationshipCondition {
  type: 'npc-relationship'
  npc: string                       // NPC id, or a selector (anySceneNPC / anyPartyNPC). See NPC Selectors
  operator: 'equals' | 'notEquals' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual'
  value: number
}

interface NpcRelationshipStageCondition {
  type: 'npc-relationship-stage'
  npc: string                       // NPC id, or a selector (anySceneNPC / anyPartyNPC). See NPC Selectors
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string                     // Compared against the NPC's current relationship stage NAME
}
```

`npc-relationship` compares each player's relationship score with the NPC; it passes when any player's matches. A missing score reads as `0`; an id that matches no NPC never matches. `npc-relationship-stage` compares the stage name each player's score resolves to from the world's `RelationshipStages` names (or the engine's default ladder when the world doesn't author one); a score that matches no world stage reads as the default ladder's stage for that score. With a selector, either condition passes when any NPC in the set matches, each NPC checked the same way.

### NPC State Conditions

```typescript
interface NpcBooleanCondition {
  type: 'npc-in-scene' | 'npc-in-party' | 'npc-in-combat'
  npc: string                       // NPC id, or a selector (anySceneNPC / anyPartyNPC)
  operator: 'equals' | 'notEquals'
  value: boolean
}

interface NpcStringCondition {
  type: 'npc-realm' | 'npc-region' | 'npc-location' | 'npc-area' | 'npc-type'
  npc: string                       // NPC id, or a selector (anySceneNPC / anyPartyNPC)
  operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'regex'
  value: string
}
```

- `npc-in-scene` checks whether the NPC is in the current scene; `npc-in-party` whether it is a party member.
- `npc-in-combat` is true when the NPC either takes a combat action this turn or is targeted by one, from any attacker. It is the same signal that starts combat music. It describes this turn only: it goes false again on the first turn nobody swings.
- An `npc-in-combat` condition sends the trigger to the Planning phase (see Phase Partitioning) so its effects reach this turn's narration. Adding a `story` or `story-text` condition to the same trigger moves it to the State phase instead, where the fight has already been narrated; keep the story check on a separate trigger when you want the combat-phase timing.
- `npc-location` / `npc-area` compare the NPC's stored Location and Area ids. After a `moveAway` the stored value is an empty string: `equals ''` matches, `contains` never does.
- `npc-realm` / `npc-region` derive from the NPC's current location (the location resolves to its region, the region to its realm). When the NPC is off-stage or the chain does not resolve, the condition matches no operator, `notEquals` / `notContains` included.
- `npc-type` compares the NPC's `type`, so `value` is an NPCType id rather than a type's display name. An NPC whose type resolves to nothing compares against its raw stored `type` value.

### Boolean Conditions

```typescript
interface BooleanCondition {
  type: 'known-entity'
  operator: 'equals' | 'notEquals'
  value: boolean
  entity: string                    // NPC, Faction, Realm, Region, or Location id
}
```

### Array Conditions

```typescript
interface ArrayCondition {
  type: 'player-traits' | 'quests-completed'
  operator: 'contains' | 'notContains'
  value: string | number | boolean  // player-traits: Trait id; quests-completed: Quest id
}
```

### Read Conditions (from triggerWritable)

```typescript
interface ReadCondition {
  type: 'read-string' | 'read-number' | 'read-boolean' | 'read-array'
  key: string                       // Key in triggerWritable storage
  operator: '...'                   // Operators match the data type
  value: '...'                      // Value type matches the data type
}
```

`triggerWritable` storage holds any JSON-serializable value (strings, numbers, booleans, arrays, plain objects, nested combinations) — `write-*` effects produce the typed shapes, but trigger scripts can persist arbitrary nested objects. The four `read-*` types still strict-typecheck the stored value: `read-number` on an object returns `0`, `read-array` on a string returns `[]`, etc.

## NPC Selectors

The `npc` field of every NPC condition and effect accepts an NPC id or a reserved selector:

- **Conditions** take `anySceneNPC` or `anyPartyNPC`: the condition passes when **any** NPC in that set matches.
- **Effects** take `allSceneNPCs` or `allPartyNPCs`: the effect fans out to **every** NPC in the set.
- **Effects** also take `satisfyingNPCs`: the NPCs that passed every `anySceneNPC` / `anyPartyNPC` condition on the same trigger, captured when the conditions were checked (a condition naming one NPC gates the trigger without narrowing the set). It needs at least one such condition; when the conditions pass on different NPCs and none passes them all, the trigger stays unfired and keeps its one-shot slot.
- `npc-portrait` takes an NPC id only.

Selector behavior:

- A selector in the wrong slot (an effect selector in a condition, or the reverse) is a validation error; at runtime it resolves to nothing.
- Effect fan-out skips downed and dead NPCs. `npc-health` effects are the exception: they include downed NPCs (so a group heal can revive them) and skip only the fully dead.
- Condition selectors apply no death filter, so `anySceneNPC` with `npc-health equals 0` can notice a death.

## Effects

### Story Effect

```typescript
interface StoryEffect {
  type: 'story'
  instruction: string               // Injected into story generation context
}
```

Identical instruction text is deduplicated: when two triggers fire with the same `story` instruction, the AI receives it once. Duplicating an effect for emphasis does not work — write a stronger instruction instead.

### Quest Effects

```typescript
interface QuestProgressEffect {
  type: 'quest-progress'
  questId: string                   // Quest id. Marks the quest's main objective as satisfied, with a player-visible status line
}

interface QuestCompleteEffect {
  type: 'quest-complete'
  questId: string                   // Marks the quest's main objective as satisfied with NO player-visible status line
}

interface QuestInitEffect {
  type: 'quest-init'
  operator: 'set'
  value: string                     // Quest id to make available
}

interface QuestAcceptEffect {
  type: 'quest-accept'
  operator: 'set'
  value: string                     // Quest id to accept as the party's active quest
}

interface QuestPlanEffect {
  type: 'quest-plan'
  operator: 'set'
  value: string                     // Quest id of a hidden quest to reserve as planned
}
```

`quest-progress` and `quest-complete` are siblings: both mark the quest's main objective as satisfied, so the quest completes on the same turn if it is accepted. The difference is presentation — `quest-progress` shows a player-visible status line; `quest-complete` is silent. Use `quest-complete` when a narrative event or other effect already communicates the completion.

- `quest-init` moves a hidden or planned quest to `available`; a quest in any other status keeps its status.
- `quest-accept` accepts a predefined (authored) quest from `hidden`, `planned`, or `available`: the quest is fully initialized and becomes the party's active quest. The value references an authored quest; a quest that concluded and was offered again starts a fresh run when accepted.
- `quest-plan` moves a hidden quest to `planned`: invisible to players and reserved against AI quest generation, including its arc. A quest in any other status keeps its status.

Every quest reference in these effects (`questId` or `value`) holds the quest's id.

### Quest Objective Effects

```typescript
interface QuestObjectiveRevealEffect {
  type: 'quest-objective-reveal'
  questId: string
  objectiveId: string               // Id of an Objective listed in the quest's objectives
}

interface QuestObjectiveCompleteEffect {
  type: 'quest-objective-complete'
  questId: string
  objectiveId: string
}
```

- `quest-objective-reveal` sets the authored objective active, makes it the quest's active objective, and sets the quest's next step to the objective's text. A status update is shown if the quest is visible to the player.
- `quest-objective-complete` marks the objective completed and advances the quest's next step to the next active objective (or clears it if none remains).

### Next-Step Effects

```typescript
interface QuestNextStepSetEffect {
  type: 'quest-next-step-set'
  questId: string
  text: string                      // The next-step guidance to show
  source: 'objective' | 'narrative-event'
}

interface QuestNextStepClearEffect {
  type: 'quest-next-step-clear'
  questId: string
}

interface PartyNextStepSetEffect {
  type: 'party-next-step-set'
  text: string
  source: 'objective' | 'narrative-event'
}

interface PartyNextStepClearEffect {
  type: 'party-next-step-clear'
}
```

- `quest-next-step-set` / `quest-next-step-clear` directly set or clear a quest's next-step guidance. Setting also updates the party-wide next step when that quest is the accepted active quest.
- `party-next-step-set` / `party-next-step-clear` set or clear the party-wide guidance shown when no quest is active — useful for steering the player before any quest is visible. With `source: 'objective'`, `party-next-step-set` writes only to the accepted active quest and is a no-op when there is none; `source: 'narrative-event'` writes the party-wide guidance whether or not a quest is accepted, so use it for guidance that should show before any quest is accepted.

### Narrative Event Effects

```typescript
interface NarrativeEventStartEffect {
  type: 'narrative-event-start'
  eventId: string                   // NarrativeEvent id
}
```

Starts (or resumes) a narrative event — the only way an event can begin. Silently ignored if another event is already active. A completed event can only be restarted by a recurring trigger. See the narrative-events skill for full event behavior.

### Location Effects

```typescript
interface LocationEffect {
  type: 'party-realm' | 'party-region' | 'party-location' | 'party-area'
  operator: 'set'
  value: string                     // Realm, Region, Location or Area id
}
```

Setting `party-location` automatically cascades:
- Updates `currentCoordinates` to location's x,y
- Sets `currentRegion` to location's region (unless explicitly set)
- Sets `currentRealm` to region's realm (unless explicitly set)
- Sets `currentLocationArea` to first area (unless explicitly set)

### Location Record Effects

```typescript
interface LocationHiddenEffect {
  type: 'location-hidden'
  location: string                  // Location id
  operator: 'set' | 'toggle'
  value?: boolean                   // Optional for 'set'; set without a value means true
}

interface LocationMoveEffect {
  type: 'location-move'
  location: string                  // Location id
  operator: 'set' | 'add'           // set: x/y are coordinates; add: x/y are offsets from the current position
  x?: number                        // Omitted keeps the current x
  y?: number                        // Omitted keeps the current y
  region?: string                   // Region id the coordinates are measured in; omitted = the location's current region
}

interface LocationImageEffect {
  type: 'location-image'
  location: string                  // Location id
  area?: string                     // Area id in that location; omitted targets the location itself
  operator: 'set'
  value: string                     // https image URL hosted on official Latitude image infrastructure
}
```

- `location-hidden` sets the location's `hidden` flag (see the locations reference): a hidden location leaves the map, travel, discovery and the AI's world context until revealed. Hiding the location the party is standing in is skipped.
- `location-move` repositions the location. Coordinates past the region's edge carry it into the neighboring region of the same realm in that direction, wrapped into that region's frame; when no region exists there, the move is skipped. Parties and NPCs at the location travel with it, keeping their position within it, and a party's current region and realm follow. A move that would put any of them off the map is skipped.
- `location-image` replaces the establishing-shot image of the location, or of the given area. The URL must be https on official Latitude image hosting; any other URL, or an area outside the location, is skipped. A new image starts uncropped; re-applying the URL already shown keeps the existing crop.

### Clock Effects

```typescript
interface TimeOfDayEffect {
  type: 'time-of-day'
  operator: 'set'
  value: 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night' | 'midnight'
}

interface DayEffect {
  type: 'day'
  operator: 'add' | 'subtract' | 'set'
  value: number
}
```

- `time-of-day` sets the party's time of day.
- `day` sets or shifts the party's day count; the result never drops below 1.

### Resource Effects

```typescript
interface ResourceEffect {
  type: 'player-resource'
  resource: string                  // Resource id
  operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide'
  value: number
  target?: 'allPlayers' | 'satisfyingPlayers'  // Which players the effect applies to. See Per-Player Trigger Scoping
}
```

Resource effects interact with the death model: positive healing on a living near-death or dying player clears that state. In permadeath games a dead player cannot be revived by a resource effect; health is forced back to 0. Outside permadeath, a resource effect that raises health above 0 counts as explicit healing and revives the player.

### Entity Knowledge Effects

```typescript
interface KnownEntityEffect {
  type: 'known-entity'
  entity: string                    // NPC, Faction, Realm, Region, or Location id
  operator: 'set' | 'toggle'
  value?: boolean                   // Optional for 'set'; set without a value means true
}
```

### Trait Effects

```typescript
interface TraitEffect {
  type: 'player-traits'
  operator: 'set' | 'add' | 'remove'
  value: string | string[]          // Trait id(s)
  target?: 'allPlayers' | 'satisfyingPlayers'  // Which players the effect applies to. See Per-Player Trigger Scoping
}
```

When adding/removing traits, the trait's attribute/skill/resource modifiers are automatically applied/removed. If a granted trait has skill modifiers for a skill the player doesn't have yet, that skill is created on the player so the bonus always takes effect. Trigger-granted traits do NOT grant the trait's `startingItems`; only permanent acquisition paths (character creation, level-up picks) hand out starting items. Adding a trait also grants its abilities; removing it does not take them back. Modifiers are reconciled as net deltas, so repeated add/remove never double-applies.

### Ability Effects

```typescript
interface PlayerAbilitiesEffect {
  type: 'player-abilities'
  operator: 'add' | 'remove'
  value: string                     // Ability id
  target?: 'allPlayers' | 'satisfyingPlayers'  // Which players the effect applies to. See Per-Player Trigger Scoping
}
```

- `add` unlocks the ability for each targeted player without spending an ability point; it arrives ready to use, with no cooldown running. A player who already has it is unchanged.
- `remove` takes the unlocked ability away from each targeted player.

### Item Effects

```typescript
interface ItemEffect {
  type: 'item-add' | 'item-remove'
  item: string                      // ItemDefinition id
  quantity?: number                 // Default 1
  target?: 'allPlayers' | 'satisfyingPlayers'  // Which players the effect applies to. See Per-Player Trigger Scoping
}
```

- `item-add` gives each targeted player that many copies built from the definition and reports the gain in an inventory status line.
- `item-remove` takes up to that many from each targeted player, unequipped copies first; a player who holds fewer loses what they have.
- When this turn's story already handed out or took the same item (a quest reward named in the narration, for instance), the effect applies only the remainder, so the item is not granted or taken twice.

### Player Progression Effects

```typescript
interface PlayerValueEffect {
  type: 'player-level' | 'player-experience' | 'player-skill' | 'player-attribute'
  operator: 'add' | 'subtract' | 'set'
  value: number                     // Whole number >= 0
  skill?: string                    // Required for player-skill: Skill id
  attribute?: string                // Required for player-attribute: an attribute name from AttributeSettings.attributeNames
  target?: 'allPlayers' | 'satisfyingPlayers'  // Which players the effect applies to. See Per-Player Trigger Scoping
}
```

Omitted `target` means all players, or the satisfying players on a `scope: 'player'` trigger; an explicit target always wins.

- `player-level` grants or removes character levels by adjusting XP where possible. Raising a level grants the XP needed to reach it, so normal level-up rewards (ability points and the like) fire. Relative operators apply against the level projected from XP already queued this turn. The result clamps between 1 and the world's max character level. Lowering below the character's current level writes the level down directly and trims XP; rewards already granted stay granted.
- `player-experience` operates on the character's total effective XP (banked plus queued this turn), floored at 0. Level-ups resolve at end of turn through normal progression.
- `player-skill` sets or shifts the skill's level, clamped between 0 and the world's max skill level; the skill's in-progress XP resets to 0 on every application. A character without the skill gains it at the resulting level when that level is above 0.
- `player-attribute` matches `attribute` against the character's own attributes and clamps the result between 0 and the world's max attribute value. The change applies as a bonus, so attribute-to-stat modifiers propagate: an attribute wired to health raises both health value and max. It adjusts attributes the character already has, and the character's attribute points stay as they were.

### NPC Relationship Effect

```typescript
interface NpcRelationshipEffect {
  type: 'npc-relationship'
  npc: string                       // NPC id, or a selector (allSceneNPCs / allPartyNPCs). See NPC Selectors
  operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide'
  value: number
}
```

Adjusts every party player's relationship score with the NPC. The result is clamped to -100..100 and rounded to a whole number. An id that matches no NPC is a silent no-op. With a selector the effect fans out to each NPC the same way. Pair with `npc-relationship` / `npc-relationship-stage` conditions to gate content on the resulting score or stage.

### NPC Health Effect

```typescript
interface NpcHealthEffect {
  type: 'npc-health'
  npc: string                       // NPC id, or a selector (allSceneNPCs / allPartyNPCs)
  operator: 'set' | 'add' | 'subtract' | 'multiply' | 'divide'
  value: number
}
```

The result clamps between 0 and the NPC's max HP. Healing clears downed/dying state once HP goes positive; the fully dead stay dead. Damage applies exactly as written, so `set` 0 kills, with the death resolving later the same turn. A non-usable amount (for example divide by 0) is skipped. Selector fan-out for this effect includes downed NPCs, so a group heal can revive them; only the fully dead are skipped.

### NPC Party Effect

```typescript
interface NpcInPartyEffect {
  type: 'npc-in-party'
  npc: string                       // NPC id, or a selector (allSceneNPCs / allPartyNPCs)
  operator: 'set' | 'toggle'
  value?: boolean                   // Optional for 'set'; set without a value means true
}
```

Adds or removes the NPC from the party. Recruiting requires the NPC to be up: a downed or dead NPC stays out of the party.

### NPC Portrait Effect

```typescript
interface NpcPortraitEffect {
  type: 'npc-portrait'
  npc: string                       // NPC id only, no selector
  operator: 'set'
  value: string                     // https image URL on official Latitude image infrastructure, or a key of the NPC's portraits
}
```

Sets the NPC's portrait image. The value is a URL, or a key of the NPC's `portraits` whose URL is used; either way the URL must be https and hosted on official Latitude image infrastructure, and anything else is ignored at apply time. Setting a portrait also clears the NPC's derived dialogue cutout so the new face renders everywhere.

### NPC Placement Effect

```typescript
interface NpcPlacementEffect {
  type: 'npc-placement'
  npc: string                       // NPC id, or a selector (allSceneNPCs / allPartyNPCs)
  operation: 'moveHere' | 'moveAway' | 'moveTo'
  location?: string                 // Location id, required for moveTo
  area?: string                     // Area id, required for moveTo
}
```

No `operator` or `value`. Two valid shapes: `{ operation: 'moveHere' | 'moveAway' }` and `{ operation: 'moveTo', location, area }`; `moveTo` requires **both** `location` and `area`.

- `moveHere` brings the NPC into the party's current scene and marks it known.
- `moveAway` records where the NPC was last seen and takes it off-stage; the record survives, so the NPC can return later. While off-stage its stored location and area read as empty strings (see NPC State Conditions).
- `moveTo` places the NPC at the given location and area. `location` may be `Wilderness` (any letter case) to place the NPC outside every authored place. A location without areas ignores `area` and becomes the NPC's scene itself.
- A downed NPC stays where it is. If the party travels the same turn, the scene rebuilds afterwards and a `moveHere` may not survive the rebuild.

### Music Effects

```typescript
interface MusicTrackSetEffect {
  type: 'music-track-set'
  trackId: string                   // Key of GameplayMusicSettings.tracks
}

interface MusicTrackClearEffect {
  type: 'music-track-clear'
}
```

`music-track-set` sets a music override to that track family from the world's gameplay music settings. The override beats AI-selected music until cleared — by `music-track-clear` or by another `music-track-set`. The effect only applies when `trackId` exists in `GameplayMusicSettings.tracks`; an unknown id is ignored.

### Image Variant Effects

Where `TriggerDefinition` lists them.

```typescript
interface LocationImageVariantSetEffect {
  type: 'location-image-variant-set'
  variantKey: string                // key of a LocationSettings.imageVariants entry, 'day' or 'night'
}

interface LocationImageVariantClearEffect {
  type: 'location-image-variant-clear'
}
```

`location-image-variant-set` shows that variant wherever the party is, ahead of every variant's own rules, until `location-image-variant-clear` or another set. A place that has the variant `disabled`, or a variant that isn't enabled, falls back to the rules. It picks a version of the art and leaves the base image alone, unlike `location-image`.

### Game Ending Effects

```typescript
interface GameEndingEffect {
  type: 'win-game' | 'lose-game' | 'end-game'
  endScope?: 'game' | 'players'     // Default 'game'
  othersOutcome?: 'won' | 'lost' | 'ended'
}
```

Terminal effects that end the game with outcome `won` (`win-game`), `lost` (`lose-game`), or `ended` (`end-game`).

- **Game scope** (default): the whole game ends. With `othersOutcome`, the players satisfying the trigger get the effect's outcome and everyone else gets `othersOutcome`; without it, everyone shares the effect's outcome.
- **Player scope** (`endScope: 'players'`): only the players satisfying the trigger end; the rest keep playing. When every party player has a personal outcome, the game auto-ends — with the shared outcome if unanimous, otherwise `ended`.
- **First to land wins**: once a terminal effect has applied, later ending effects are ignored.
- **`scope: 'player'` triggers with `endScope: 'players'`** skip players who already ended, don't fire at all if no eligible player remains, and do NOT consume the trigger's global fire count — so a non-recurring per-player ending trigger can still fire for remaining players on later turns.
- **After ending**: ended players can't act, can't be resurrected, and don't block others' turns. A game-wide ending stops the world accepting turns.
- **Closing narration** is guided by the world's authored win/lose/end game instructions — paraphrased, not quoted verbatim. If story generation fails, a terse one-line fallback is shown.

### Write Effects (to triggerWritable)

```typescript
interface WriteEffect {
  type: 'write-string' | 'write-number' | 'write-boolean' | 'write-array'
  key: string                       // Key in triggerWritable storage
  operator: '...'                   // Operators match the data type
  value: '...'                      // Value type matches the data type
}
```

Write-number operators: `set`, `add`, `subtract`, `multiply`, `divide`
Write-array operators: `set`, `add`, `remove`
Write-string operators: `set`. Write-boolean operators: `set`, `toggle`

## Phase Partitioning

Every trigger evaluates in exactly one phase per turn. Planning runs before the story is written, so a Planning trigger's `story` effects reach this turn's narration; State runs after the story, so its effects shape the next turn. Planning has two slots: action triggers evaluate with the player actions, and mechanical Planning triggers evaluate after action outcomes and combat damage are resolved, still before the story is written.

Routing per trigger, first match wins:

| Trigger has | Phase |
|-------------|-------|
| Any `action` or `action-text` condition | Planning (with the actions) |
| Any `story` or `story-text` condition | State |
| Any `action-success-level` or `npc-in-combat` condition | Planning (mechanics: after outcomes and combat damage) |
| `phase: 'planning'` | Planning (mechanics) |
| Anything else | State |

- Omitting `phase` keeps the routing above. `phase: 'state'` is accepted but has no effect.
- `phase: 'planning'` puts a purely mechanical trigger in the Planning mechanics slot, so its effects land before this turn's story. Use it when combat damage, resource math, or skill-check outcomes must reach the same turn's narration.
- A planning trigger must be purely mechanical: `phase: 'planning'` combined with a semantic `story` or `action` condition is rejected when authoring (`story-text` and `action-text` count as mechanical and are allowed). A stored trigger that has both follows the routing table, so a `story` condition sends it to State.
- An `action-success-level` condition combined with a `story` or `story-text` condition is also rejected when authoring: skill-check results are a Planning fact and this turn's story does not exist yet. Put the story check on a separate trigger.

`action` / `action-text` conditions only evaluate real player inputs. Host and DM story directions are ignored by them.

## Evaluation Flow

1. **Filter**: Remove already-fired non-recurring triggers
2. **Mechanical check**: All mechanical conditions must pass
3. **Semantic check**: If has semantic conditions, AI evaluates them
4. **Fire**: If all conditions pass, effects are applied. Effects are filtered through the Effect schema and excess effects beyond the per-trigger cap are dropped at apply time — defense for malformed effects produced by trigger script writeback. Trigger count/size limits are enforced at both publish time and runtime, so a script edit that breaks a trigger's limits or the trigger count limits is rejected for that trigger, keeping the previous version.

## Per-Player Trigger Scoping

Triggers are party-wide by default: they fire for the party and their effects apply to every player. Setting `scope: 'player'` makes the trigger target only the specific players its conditions point at.

### Which players a player-scoped trigger targets

- **Mechanical eligibility**: the player-scoped mechanical conditions are `player-level`, `player-resource`, `skill-value`, `player-traits`, `player-item`, and `action-success-level`, plus `action-text` on a `scope: 'player'` trigger (matching the players whose own input matches). `npc-relationship` and `npc-relationship-stage` also narrow eligibility to the players whose relationship with the NPC matches. The engine computes which players individually satisfy ALL of these conditions on the trigger. A trigger with none of them treats all players as eligible.
- **Semantic attribution**: for semantic (`story` / `action`) conditions, the AI attributes which players the story text clearly supports, per condition. Attributions are intersected across conditions.
- **Final target** = eligible ∩ attributed.
- **Suppression**: if the trigger's conditions passed but no players are targetable, the trigger is suppressed entirely — it does not consume its one-shot slot, and no effects run.

### How effects apply

- On a **player-scoped** trigger, `player-resource`, `player-traits`, `player-abilities`, `item-add`, `item-remove`, and the player progression effects (`player-level`, `player-experience`, `player-skill`, `player-attribute`) apply to the satisfying players by default; `target: 'allPlayers'` forces everyone.
- On a **party-scoped** trigger, effects apply to everyone unless `target: 'satisfyingPlayers'` is set on the effect.
- `story` effects on a fired player-scoped trigger are annotated so narration addresses the specific players.

### Firing

Whether the trigger fires at all is the same as for a party-scoped trigger: a mechanical player condition still fires when at least one player satisfies it. Scoping only changes who the effects target.

## Cross-References

| Field | References |
|-------|------------|
| `conditions[].entity` (known-entity) | `NPC`, `Faction`, `Realm`, `Region`, `Location` id |
| `conditions[].value` (party-*) | `Realm`, `Region`, `Location`, `Area` ids |
| `conditions[].npc` (npc-relationship, npc-relationship-stage, npc-health, npc-health-percent, npc-in-scene, npc-in-party, npc-in-combat, npc-realm, npc-region, npc-location, npc-area, npc-type) | `NPC` id, or a selector (`anySceneNPC` / `anyPartyNPC`) |
| `conditions[].value` (npc-realm, npc-region, npc-location, npc-area) | `Realm`, `Region`, `Location`, `Area` ids |
| `conditions[].value` (npc-type) | `NPCType` id |
| `conditions[].value` (action-success-level) | A tier `name` in `SuccessLevelSettings.tiers`, or a stock ladder name when the world defines none |
| `conditions[].value` (npc-relationship-stage) | A stage `name` in `RelationshipStages` |
| `conditions[].skill` (skill-value) | `Skill` id |
| `conditions[].resource` | `Resource` id |
| `conditions[].value` (player-traits) | `Trait` id |
| `conditions[].value` (quests-completed) | `Quest` id |
| `conditions[].questId` (quest-status) | `Quest` id |
| `conditions[].eventId` (narrative-event-status) | `NarrativeEvent` id |
| `conditions[].item` (player-item) | `ItemDefinition` id |
| `conditions[].value` (story-start) | `StoryStart` id |
| `effects[].item` (item-add, item-remove) | `ItemDefinition` id |
| `effects[].value` (player-abilities) | `Ability` id |
| `effects[].location` (location-hidden, location-move, location-image) | `Location` id |
| `effects[].area` (location-image) | One of that location's `Area` ids |
| `effects[].region` (location-move) | `Region` id |
| `effects[].questId` | `Quest` id |
| `effects[].objectiveId` (quest-objective-*) | `Objective` id listed in that quest's `objectives` |
| `effects[].eventId` (narrative-event-start) | `NarrativeEvent` id |
| `effects[].value` (quest-init, quest-accept, quest-plan) | `Quest` id |
| `effects[].entity` | `NPC`, `Faction`, `Realm`, `Region`, `Location` id |
| `effects[].value` (party-*) | `Realm`, `Region`, `Location`, `Area` id |
| `effects[].npc` (npc-relationship, npc-health, npc-in-party, npc-placement) | `NPC` id, or a selector (`allSceneNPCs` / `allPartyNPCs` / `satisfyingNPCs`) |
| `effects[].npc` (npc-portrait) | `NPC` id only |
| `effects[].skill` (player-skill) | `Skill` id |
| `effects[].attribute` (player-attribute) | `AttributeSettings.attributeNames` |
| `effects[].location` / `effects[].area` (npc-placement moveTo) | `Location` id and one of its `Area` ids |
| `effects[].trackId` (music-track-set) | Key of `GameplayMusicSettings.tracks` (validated) |
| `effects[].variantKey` (location-image-variant-set) | `key` of a `LocationSettings.imageVariants` entry, `day` or `night` (validated) |
| `effects[].resource` | `Resource` id |
| `effects[].value` (player-traits) | `Trait` id |
