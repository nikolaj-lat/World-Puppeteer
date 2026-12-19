# Quests Reference

Complete documentation for the `Quest` and `Objective` components. Each quest is an entity holding `Quest`; each objective is its own entity holding `Objective`, owned by the quest that lists it. `describe Quest` / `describe Objective` give the exact field schema.

## Quest Fields

A quest's name is the `Name` component (`name`) on the quest's entity, which a quest requires. A quest has either `destination` or `questLocation`/`spatialRelationship`; `describe Quest` shows which.

| Field | | Description |
|-------|---|-------------|
| `Name.name` | ✅ | Quest display name. Names may repeat; references use the id, so keep names distinct |
| `questSource` | ✅ | Where the quest originates (NPC, location, etc.). Name the giver here and in `questDesignBrief`; the giver itself is engine-assigned |
| `questStatement` | ✅ | One-sentence quest description |
| `mainObjective` | ✅ | Primary goal text shown in quest log |
| `completionCondition` | ✅ | How quest completion is detected (see below); omit for quests completed only by explicit effects |
| `status` | ⚠️ | Starting status (default `hidden`); see Starting Status below |
| `questDesignBrief` | ✅ | Free-form design guidance for AI quest generation |
| `detailType` | ✅ | `basic` (the AI fills in details on accept) or `detailed` (authored as is). With `destination`, it must match `destination.kind` (see Destinations) |
| `destination` | ⚠️ | Where Quest has it. Where the quest takes place (see Destinations); omitted = `{ kind: 'tracking' }` |
| `spatialRelationship` | ✅ | Where Quest has it. Where to generate the location; `basic` only, required there |
| `questLocation` | ⚠️ | Where Quest has it. Location id; `detailed` only. Omitted = locationless quest (see Quest Step Phases) |
| `objectives` | ✅ | Authored objective ladder: `{ <Objective id>: true }`, in ladder order |
| `activeObjectiveId` | ✅ | Currently highlighted objective's id (normally managed by trigger effects) |
| `nextStep` | ✅ | `{ text, source: 'objective' \| 'narrative-event' }`: short guidance shown on the quest UI (normally managed by trigger effects) |
| `onCompleteEffects` | ✅ | Applied once when the quest completes; same effect objects as triggers (see below) |
| `conclusive` | ❌ | Whether completing the quest concludes its parent arc; arc bookkeeping on generated quests |

## Objective Fields

| Field | | Description |
|-------|---|-------------|
| `text` | ✅ | Imperative objective text shown to the player |
| `status` | ✅ | `hidden`, `active` or `completed`; typically authored `hidden` and revealed via triggers |

### Legend

- ✅ **Predefine-able**: authored; the engine keeps it
- ⚠️ **Calculated default**: has fallback logic if not authored
- ❌ **Engine-managed**: leave it out

## Completion Conditions

`completionCondition` is an optional object with one of two forms:

| Form | Meaning |
|------|---------|
| `{ "type": "story", "query": "[what done looks like]" }` | The query is a natural-language description of what "done" looks like, matched semantically against the story. Drives the auto-generated completion trigger (see below). |
| `{ "type": "narrative-event-completed", "eventId": "[NarrativeEvent id]" }` | The quest completes (if accepted) when the referenced narrative event reaches completed status (see the narrative-events skill). |

`completionCondition` is optional, and omitting it is a first-class choice for trigger-driven quests. A quest without one completes only through explicit effects: `quest-progress` reaching completion, or `quest-complete`, fired by triggers, narrative events, or another quest's `onCompleteEffects`. There is no AI-judged fallback.

## Starting Status

`status` is the quest's starting status, authored like any other starting value (default `hidden`). Play moves it on from there. An authored world can begin a quest only at one of these four values; the later lifecycle statuses are reached through play:

| Value | At world start |
|-------|----------------|
| `hidden` | Invisible; the default |
| `planned` | Invisible, but reserves its storyline (see Planned Quests below) |
| `available` | The quest is on offer at turn 0 |
| `accepted` | The quest is fully accepted at turn 0: target location revealed, quest phase set, party guidance active |

When several quests start `accepted`, all stay accepted and the last one becomes the active quest.

## Planned Quests and Duplicate Avoidance

`planned` sits between `hidden` and `available`: the quest is invisible to players, but it reserves its storyline. The AI quest generator treats a planned quest as "do not duplicate", and if the planned quest has an arc, no new quest is generated for that arc while it stands. Standing `available` offers discourage duplicate generation the same way.

To make a future quest shape and deduplicate AI generation, author it `planned` (via `status` or a `quest-plan` trigger effect); `hidden` keeps a quest purely invisible, without feeding duplicate avoidance.

A planned or hidden quest can still accumulate objective progress silently, with no player-facing quest toasts.

## Quest References

Every quest reference holds the quest's entity id: `quest-plan` / `quest-init` / `quest-accept` effect values, `questId` on `quest-*` effects and the `quest-status` condition, and `StoryStart.startingQuests`. Look ids up with `find Quest`.

## Quest Lifecycle

```
Definition -> hidden -> planned -> available -> accepted -> completed
                                       |  \         |
                                       |   rejected |
                                       |       abandoned
                                       |
                                    expired
```

| Status | Description | How to Reach |
|--------|-------------|--------------|
| `hidden` | Quest exists but invisible to player; can accumulate objective progress silently | Default at creation |
| `planned` | Invisible to players, but reserves its storyline against duplicate AI generation | Authored `status: 'planned'` or a `quest-plan` effect |
| `available` | Quest can be discovered/offered | Authored `status: 'available'`, story start, or a `quest-init` effect |
| `accepted` | Player actively pursuing | Player accepts the offer, authored `status: 'accepted'`, or a `quest-accept` effect |
| `rejected` | Player declined the offer | Player rejects the offer |
| `completed` | Objectives achieved | Completion trigger fires, quest progress reaches completion, or the referenced narrative event completes |
| `abandoned` | Player gave up | Player abandons quest |
| `expired` | Time limit exceeded, party left, or giver gone | See expiry conditions below |

### Status Transitions via Effects

- `quest-plan` moves `hidden` to `planned`, and nothing else: quests in any other status keep their status.
- `quest-init` moves `hidden` or `planned` to `available`. Quests in any other status keep their status.
- `quest-accept` (predefined, authored quests only) moves `hidden`, `planned`, or `available` to `accepted`.

Re-accepting a concluded quest (`completed`, `abandoned`, `rejected`, `expired`) is a fresh run: objectives reset to hidden and the terminal history is cleared. Progress made before first acceptance, while the quest was `hidden`, `planned`, or `available`, is kept.

A quest a trigger or effect chain just planned, offered, or accepted this turn suppresses the AI's generated quest for that turn: authored quest chains win over ambient generation.

### Quest Acceptance

When an `available` quest is offered, the player either accepts or rejects it as a single step. Acceptance and rejection are immediate (no separate "pending" state).

### Expiry Conditions

An `available` quest with an expiry lapses to `expired` when any of these become true:

- The expiry tick is reached
- The party leaves the location where the quest was offered
- The quest giver dies, becomes incapacitated, or is no longer near the party

A standing offer without an expiry stays valid indefinitely and keeps discouraging duplicate AI generation.

## Quest Step Phases

Once accepted, quests track progress through phases:

| Phase | Description |
|-------|-------------|
| `goToLocation` | Player must reach the quest's location (any area within it) |
| `goToArea` | Player must reach a specific area within the location |
| `completeObjectives` | Player is at the correct location/area, working on objectives |

Phase auto-advances when the player reaches the required location or area.

**Phase initialization logic (with `spatialRelationship`):**
- **Local quests** (`existingLocalArea`, `newLocalArea`): Start at `goToArea` phase (player already at location)
- **Remote quests with area navigation** (`existingLocationNewAreas`): Start at `goToLocation`, then transition to `goToArea` once at location
- **Other remote quests** (`nearbyNewLocation`, `distantNewLocation`): Start at `goToLocation`, then skip directly to `completeObjectives` once at location

Phases are runtime-only; the engine initializes them from the quest's `spatialRelationship`.

An authored `basic` quest with a blank `questLocation` counts as already at the location: it skips the travel phases and advances to `completeObjectives` immediately.

A `detailed` quest without a `questLocation` behaves the same way: it skips travel, starts directly in objective mode (`completeObjectives`), and shows its `mainObjective` as the current step; no location is revealed on accept. `spatialRelationship` applies to `basic` quests only.

**Phase initialization logic (with `destination`):**
- `tracking`: starts at `completeObjectives`
- `existing`: starts at `goToLocation` unless the party is already there, then `goToArea` when `area` is set and the party isn't in it, then `completeObjectives`
- `newLocation`: no phase until the AI has created the location on accept; then as `existing`

### Travel Difficulty and Movement Locks

Travel to a quest location is simple by default. The narrator treats a move as **impossible** only when the destination's text explicitly establishes a lock: a boss guarding it, sealed access, a required access item, or authority clearance. Otherwise a move costs at most a skill check (when the party is restrained, in combat, or the destination is not yet established). A quest does not gate travel by itself; to make a quest location gated, state the lock in the location or area text and echo it in `questDesignBrief`.

## Objectives and Next Steps

`objectives` is an authored objective ladder. Objectives advance **exclusively through trigger effects** — no AI decides when an objective is revealed or completed:

- `quest-objective-reveal` sets an objective to `active`, makes it the quest's active objective, and sets the quest's next step to the objective's text.
- `quest-objective-complete` marks the objective `completed` and advances the next step to the next `active` objective (or clears it if none remains).

Revealing or completing an objective produces a player-visible status update when the quest is visible.

**Authoring objectives:** create each `Objective` entity with `create`, then `set` the quest's `objectives` to `{ <id>: true, ... }` in ladder order. `set` replaces the whole record, so include the ids already there when adding one. To delete an objective, take it out of `objectives` (and `activeObjectiveId`) first; `remove` refuses while the quest still refers to it. Effects name an objective by `questId` + `objectiveId`.

**Typical authoring pattern:** author objectives with `status: 'hidden'` and reveal them via triggers as the story progresses. An objective authored with `status: 'active'` is live from the start.

**`activeObjectiveId`** points at the currently highlighted objective. It is normally managed by the reveal/complete effects; set it yourself only to point at one of the quest's own objectives authored as initially `active`.

**`nextStep`** is short imperative guidance shown on the quest UI and injected into story and NPC prompts ("Next Step: ..."). It is normally managed by the objective effects and the `quest-next-step-set` / `quest-next-step-clear` trigger effects. Next steps with `source: 'narrative-event'` are auto-cleared when the driving narrative event completes or stops. An authored `nextStep` with `source: 'objective'` whose text matches no objective is dropped at load.

**Player-facing next-step display resolution order:** quest `nextStep` text → current objective text → travel-phase fallback → `mainObjective`.

## onCompleteEffects

`onCompleteEffects` on a quest definition is an array of effects using the exact same effect vocabulary as triggers, including the `npc-*` and `player-*` effects. Full effect semantics live in the triggers reference (see the triggers skill).

- They fire once, last in the completion sequence for that quest.
- They are party-scoped: per-player targeting via `satisfyingPlayers` resolves to nobody here, so use party-wide or named targets.
- Effects beyond the per-trigger cap are dropped at apply time.
- The story phase sees them, so their consequences can be narrated.

Common uses: reveal the next quest in a chain (`quest-plan`, `quest-init`, `quest-accept`), grant rewards (`player-resource`, `player-experience`), or start a narrative event (`narrative-event-start`).

## Detail Types

With `questLocation` and `spatialRelationship`:

| Type | Location Handling |
|------|-------------------|
| `basic` | AI generates via `spatialRelationship` |
| `detailed` | Uses exact `questLocation`; locationless (objective mode from the start) when omitted |

## Destinations

`destination` takes the place of `questLocation` and `spatialRelationship`:

| `kind` | Fields | Required `detailType` | Behavior |
|--------|--------|-----------------------|----------|
| `tracking` | `region` ⚠️ Region id, `name` ⚠️ text | `detailed` | No travel; objectives from the start |
| `existing` | `location` ✅ Location id, `area` ⚠️ Area id inside `location` | either | Travel to the location (and area), then objectives. `basic`: on accept the AI fills in giver, NPCs and statement, then the quest becomes `detailed` |
| `newLocation` | `region` ✅ Region id, `name` ✅ text | `basic` | On accept the AI creates a location named `name` in `region`, then travel. With no room for it in the region the quest becomes `tracking` |

A missing `destination` is `tracking`, so it needs `detailType: 'detailed'`. Voyage refuses any other `detailType` pairing (`invalid-choice`); the database refuses it first. Offering or accepting a quest reveals a hidden `existing` location. On accept the engine rechecks the destination: an `existing` one whose location or area is gone becomes `tracking`; a `newLocation` whose `name` matches a location in the same region becomes `existing` there, and one matching a location in another region or a region name becomes `tracking`.

## Spatial Relationships

Where Quest has it. For `basic` quests, defines where the AI generates the quest location:

| Relationship | Description |
|--------------|-------------|
| `existingLocalArea` | Current location, existing area |
| `newLocalArea` | Current location, new area created |
| `nearbyNewLocation` | New location generated nearby |
| `distantNewLocation` | New location generated far away |
| `existingLocationNewAreas` | Existing location, new areas added |

## Auto-Generated Triggers

For any quest with a `story`-type `completionCondition`, the system auto-generates a hidden completion trigger:

```typescript
{
  name: 'Quest progress',
  generatedFor: { kind: 'quest', id: questId },
  recurring: false,
  conditions: [{
    type: 'story',
    query: completionCondition.query,  // Used directly as the semantic trigger query
  }],
  effects: [{
    type: 'quest-progress',
    questId,
  }],
}
```

If the query is empty or whitespace, no trigger is generated — create the completion trigger yourself (a `TriggerDefinition`, via the triggers agent).

`narrative-event-completed` conditions build no trigger. Instead, the quest completes (if accepted) once the referenced narrative event completes.

## Making Quests Available

Quests start as `hidden` unless their authored `status` says otherwise (see Starting Status above). Ways to move them along:

**Via Story Start:** add the quest's id to the `StoryStart`'s `startingQuests`. At story start, quests listed here that are not already accepted are made `available`.

Note: the `StoryStart`'s `firstQuest` is text describing an opening quest for the AI to create; freeform guidance for AI quest generation goes in its `questGenerationGuidance`. See the story-starts skill.

**Via Trigger Effect:** `{ "type": "quest-init", "operator": "set", "value": "[Quest id]" }`.

## Trigger Effects and Conditions for Quests

Triggers can manipulate quests through these effects (full semantics in the triggers reference — see the triggers skill):

| Effect | Parameters | What it does |
|--------|------------|--------------|
| `quest-plan` | `operator: 'set'`, `value` (Quest id) | Moves a `hidden` quest to `planned`, reserving its storyline against duplicate AI generation |
| `quest-init` | `operator: 'set'`, `value` (Quest id) | Moves a `hidden` or `planned` quest to `available` (puts it on offer) |
| `quest-accept` | `operator: 'set'`, `value` (Quest id) | Accepts a `hidden`, `planned`, or `available` predefined quest outright |
| `quest-objective-reveal` | `questId`, `objectiveId` | Sets the objective `active`, makes it the quest's active objective, sets the quest's next step to its text |
| `quest-objective-complete` | `questId`, `objectiveId` | Marks the objective `completed`, advances the next step to the next active objective (or clears it) |
| `quest-next-step-set` | `questId`, `text`, `source` | Sets the quest's next step directly |
| `quest-next-step-clear` | `questId` | Clears the quest's next step |
| `quest-complete` | `questId` | Silently marks the quest's main objective done — same as `quest-progress` but with no player-visible status line; the quest then completes on the same turn if accepted |
| `party-next-step-set` | `text`, `source` | Party-level guidance shown before any quest is visible |
| `party-next-step-clear` | — | Clears party-level guidance |

The `quest-status` condition (`questId`, `operator`, `value`) compares against the quest's status (`hidden`, `planned`, `available`, `expired`, `accepted`, `completed`, `abandoned`, `rejected`).

Every one of these quest references holds the quest's entity id.

## Interaction with Narrative Events

While a narrative event is active, generated-quest creation is fully suppressed — the engine will not offer new generated quests mid-event. Authored quest triggers still fire normally.

## AI Task Usage

| Task | Reads | Writes |
|------|-------|--------|
| Game initialization | quests (definitions) | quests (instances) |
| `generateProblemDetails` | spatialRelationship or destination, questDesignBrief | questLocation, startingArea (with `destination`: destination, detailType `detailed`, giver and NPCs) |
| `generateNewQuests` | planned and available quests (duplicate avoidance) | Creates new Quest instances |
| Trigger effects | status | status, objectives, next-step changes |
| UI | All fields for quest log | - |

## Cross-References

| Field | References |
|-------|------------|
| `questLocation` | `Location` id |
| `destination.location`, `destination.area` | `Location` id, `Area` id inside that location |
| `destination.region` | `Region` id |
| `objectives` keys, `activeObjectiveId` | `Objective` ids |
| `completionCondition.eventId` | `NarrativeEvent` id (see the narrative-events skill) |
| `StoryStart.startingQuests` | `Quest` ids |
| `StoryStart.firstQuest` | none (prose; see the story-starts skill) |
| Quest ids | Referenced by trigger effects `quest-plan`, `quest-init`, `quest-accept`, `quest-objective-reveal`, `quest-objective-complete`, `quest-next-step-set`, `quest-next-step-clear`, `quest-complete` and condition `quest-status` (see the triggers skill) |
| `onCompleteEffects[]` fields | Same references as trigger effects — see the triggers reference Cross-References table |
