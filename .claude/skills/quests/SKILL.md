---
name: quests
description: Schema and rules for creating quests
context: fork
agent: quests
---

# Quests

A quest is an entity holding the `Quest` component; each objective is its own entity holding `Objective`. Create with `create`, edit with `get` then `set`; `describe Quest` and `describe Objective` show the fields. Triggers, narrative events and story starts refer to a quest by its entity id.

A quest's name is the `Name` component (`name`) on the same entity, in the same `create`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `Name.name` | Display name. Keep it distinct from other quests so triggers and the creator can tell them apart; references use the id |
| `questSource` | Where the quest originates (NPC name, location, object) |
| `questStatement` | One-sentence description of the situation |
| `mainObjective` | What the player must accomplish (shown in quest log) |
| `questDesignBrief` | 2-4 sentence internal design guidance for the AI — drives NPC, location, and trigger generation for this quest |
| `detailType` | `basic` or `detailed`; see detailType Selection |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `completionCondition` | When the quest should complete off story matching or a narrative event: `{ "type": "story", "query": "[what done looks like]" }` or `{ "type": "narrative-event-completed", "eventId": "[NarrativeEvent id]" }`. Omit for trigger-driven quests that complete only through explicit `quest-progress` / `quest-complete` effects |
| `status` | When the quest should start the story as `planned`, `available`, or `accepted` instead of the default `hidden` |
| `destination` | Where Quest has it. Where the quest takes place; see Quest Destination. Omitted counts as `{ "kind": "tracking" }` |
| `spatialRelationship` | Where Quest has it. Required when `detailType: 'basic'` - defines where quest takes place |
| `questLocation` | Where Quest has it. For `detailed` quests with a specific location - the Location's id (`find Location`). Omit for a locationless detailed quest that starts directly in objective mode |
| `objectives` | Only when the quest has an authored objective ladder, revealed/completed via trigger effects. `{ "[Objective id]": true }` per objective, in ladder order |
| `activeObjectiveId` | Only to point at one of its objectives authored with status `active` (its id) |
| `nextStep` | Only for initial guidance - normally managed by objective and next-step trigger effects |
| `onCompleteEffects` | When completing the quest should change game state. Same effect objects as triggers, applied once when the quest completes |

## Never Include

Omit these fields (engine-managed):
- `conclusive` (arc bookkeeping on generated quests)

The quest giver is engine-assigned when the AI generates or details a quest. Name the giver in `questSource` and introduce them in `questDesignBrief`.

## detailType Selection

A quest has either `destination` or `questLocation`/`spatialRelationship`; `describe Quest` shows which.

### With `questLocation` and `spatialRelationship`

| Type | Use When | Location Handling |
|------|----------|-------------------|
| `basic` | Quest location should be AI-generated | Uses `spatialRelationship` to generate dynamically |
| `detailed` | Quest has a specific predefined location | Uses the Location referenced by `questLocation` |

Use `detailed` for hand-crafted narrative quests. Use `basic` for procedural or emergent quests.

A `basic` quest whose `questLocation` is blank counts as "already at the location" and advances straight to objectives instead of waiting for travel. A `detailed` quest without a `questLocation` skips travel the same way: it starts directly in objective mode with its `mainObjective` as the current step, and no location is revealed on accept.

### With `destination`

`detailType` follows the destination; the database refuses any other pairing:

| `destination.kind` | `detailType` | On accept |
|--------------------|--------------|-----------|
| `tracking` (or no destination) | `detailed` | No travel: starts directly in objective mode |
| `existing` | `detailed` for a hand-crafted quest, `basic` to have the AI flesh out its details (giver, NPCs) on accept | Travel to the location, then to the area if set, then objectives |
| `newLocation` | `basic` | The AI creates the named location in the region, then travel |

## Quest Destination

`destination` is one object:

| `kind` | Fields | Use When |
|--------|--------|----------|
| `tracking` | `region` (Region id) and `name` are optional hints | The quest has no place to travel to |
| `existing` | `location` (Location id, required), `area` (Area id inside that location, optional) | The quest happens at a location the world already has |
| `newLocation` | `region` (Region id, required), `name` (required) | The quest needs a place that doesn't exist yet; the AI creates it when the quest is accepted |

Offering or accepting a quest reveals its `existing` location when it starts hidden. On accept, a `newLocation` whose `name` matches an existing location in the same region becomes `existing` at that location; one matching a location elsewhere or a region becomes `tracking`. On accept, an `existing` destination whose location or area no longer exists becomes `tracking`.

## Gating Travel to Quest Locations

Travel to a quest location is treated as simple by default. The narrator only makes it **impossible** when the destination's text explicitly establishes a lock: a boss guarding it, sealed access, a required access item, or authority clearance. A destination that is merely unestablished or dangerous costs at most a skill check. If a quest is meant to gate an area, write the lock into the location or area text (and the quest's `questDesignBrief`) rather than relying on the quest alone.

## spatialRelationship Values

`basic` quests only - defines where the AI generates the quest location:

| Value | Description |
|-------|-------------|
| `existingLocalArea` | Current location, existing area |
| `newLocalArea` | Current location, new area created |
| `nearbyNewLocation` | New location generated nearby |
| `distantNewLocation` | New location generated far away |
| `existingLocationNewAreas` | Existing location, new areas added |

## mainObjective Format

Write as a player action in imperative form. Shown in the quest log UI.

Format: "[Verb] the [target]" or "[Verb] [what] from/in/at [where]"

## completionCondition Format

An optional object with one of two forms:

- `{ "type": "story", "query": "[what done looks like]" }` — the query is a natural-language description of what "done" looks like; the trigger system matches it semantically against the story. If the query is left empty, no auto-trigger is generated.
- `{ "type": "narrative-event-completed", "eventId": "[NarrativeEvent id]" }` — the quest completes when the referenced narrative event completes. No auto-trigger is generated. See the narrative-events skill.

Omitting `completionCondition` is a first-class choice for trigger-driven quests: the quest then completes only through explicit effects (`quest-progress` reaching completion, or `quest-complete`) fired by triggers, narrative events, or another quest's `onCompleteEffects`.

## Objectives and Next Steps

Objectives are owned child entities. Author each one first with `create` (`{ "Objective": { "text": "[imperative step]", "status": "hidden" } }`), then `set` the quest's `objectives` to `{ "[id]": true, ... }` in ladder order (`set` replaces the whole record, so include the existing ids when adding one). To delete an objective, drop it from the quest's `objectives` (and `activeObjectiveId`) first; `remove` refuses while the quest still refers to it. Author them typically `hidden`, and reveal/complete them via the `quest-objective-reveal` and `quest-objective-complete` trigger effects — objectives never advance on their own. An objective authored `active` is live from the start; point `activeObjectiveId` at it. `nextStep` is short imperative guidance shown on the quest UI and injected into prompts; it is normally managed automatically by objective effects and the `quest-next-step-set` / `quest-next-step-clear` effects, so only author it for initial guidance. See the reference doc and the triggers skill for full semantics.

## questStatement Format

One sentence describing the situation that creates the quest.

Format: "[Subject] [situation that creates urgency or motivation]"

## Starting Statuses and Making Quests Available

Quests start `hidden` unless `status` sets a different starting status. Only these four values can be authored; play moves the quest through the rest of its lifecycle:

| `status` | At world start |
|----------|----------------|
| `hidden` (default) | Invisible; activate later via story start or triggers |
| `planned` | Invisible, but reserves its storyline against duplicate AI quest generation |
| `available` | On offer from turn 0 |
| `accepted` | Fully accepted at turn 0 (location revealed, party guidance active) |

The AI quest generator avoids duplicating `planned` and `available` quests. To reserve a future quest's storyline, author it `planned` (via `status` or a `quest-plan` effect); `hidden` keeps it purely invisible. **Via Story Start** (recommended for starting quests): add the quest's id to the `StoryStart`'s `startingQuests`. Quests not already accepted are made `available` at start.

Note: the `StoryStart`'s `firstQuest` is text describing an opening quest the AI must create and offer on turn 0; to open with a predefined quest, use `startingQuests`. Freeform guidance for AI quest generation goes in its `questGenerationGuidance`. See the story-starts skill.

**Via Trigger** (for unlockable quests): a trigger effect `{ "type": "quest-init", "operator": "set", "value": "[Quest id]" }`.

Status-moving effects: `quest-plan` (hidden to planned), `quest-init` (hidden or planned to available), `quest-accept` (hidden, planned, or available to accepted; predefined quests only). See the reference doc and the triggers skill.

## Quest Lifecycle

```
Definition -> hidden -> planned -> available -> accepted -> completed
                                       |  \         |
                                       |   rejected |
                                       |       abandoned
                                       |
                                    expired
```

`quest-accept` can move a `hidden` or `planned` quest straight to `accepted`. Re-accepting a concluded quest (`completed`, `abandoned`, `rejected`, `expired`) starts a fresh run: objectives reset to hidden and the previous outcome is cleared, while progress made before first acceptance is kept. Hidden and planned quests can accumulate objective progress silently.

When an `available` quest is offered, the player accepts or rejects it as a single step. An `available` quest with an expiry lapses to `expired` when its expiry tick is reached, the party leaves the location where the quest was offered, or the quest giver dies/leaves the scene. A standing offer without an expiry stays valid indefinitely and keeps discouraging duplicate AI generation.

Quests with a `story`-type `completionCondition` auto-generate a completion trigger from the query. If the query is empty, no auto-trigger is created. Quests with a `narrative-event-completed` condition get no auto-trigger — they complete (if accepted) when the referenced narrative event completes.

## Reference

For detailed documentation, see [quests-reference.md](references/quests-reference.md).
