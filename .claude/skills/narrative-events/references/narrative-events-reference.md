# Narrative Events Reference

Complete documentation for the `NarrativeEvent` component.

Narrative events are cinematic, multi-turn scripted sequences the narrator plays out beat by beat. Each event is an entity holding `NarrativeEvent`; `describe NarrativeEvent` gives the exact field schema.

## Fields

| Field | | Description |
|-------|---|-------------|
| `Name.name` | ✅ | Display name of the event. The entity needs a `Name` component |
| `beats` | ✅ | The scripted beats/outline the narrator plays out |
| `targetTurns` | ✅ | Optional pacing target, in active turns |
| `onCompleteEffects` | ✅ | Applied when the event completes; same effect objects as triggers |
| `storyVideoId` | ✅ | Saved video id or `trailer`. A skippable clip plays when the event becomes active |

✅ = authored; the engine keeps the value.

Runtime state (status, active-turn count, completion tick, starting location) is engine-managed and not part of the component. Status is one of `inactive | active | stopped | completed`.

## Event Lifecycle

```
inactive -> active -> completed
              ^  \
              |   stopped
              |      |
              +------+  (auto-resume)
```

| Status | Description | How to Reach |
|--------|-------------|--------------|
| `inactive` | Event exists but has never started | Default at creation |
| `active` | Beats are being played out each turn | A trigger's `narrative-event-start` effect fires |
| `stopped` | Player disengaged mid-event; can auto-resume | AI judges disengagement during an active event |
| `completed` | Intended outcome happened, all material beats expressed | AI judges completion, or the hard turn cap is reached |

## Starting an Event

There is exactly one start mechanism: a trigger with effect `narrative-event-start`, whose `eventId` is the event's entity id.

- Only ONE event can be active at a time. A start effect that fires while another event is active is **silently ignored** — the start is not queued.
- Starting captures the party's current location as the event's starting location (used to judge disengagement).
- A stopped event resumes rather than restarts (see Resuming and Restarting).

## While Active

Each turn an event is active:

- The event's beats are injected into story generation and NPC behavior
- The story gets extra length allowance
- NO new generated quests are offered until the event ends
- The active-turn count increments

**Player-agency rule**: the narrator will not force unresolved beats if the player refuses, leaves, or disengages. Beats are an outline, not a railroad.

## Pacing (targetTurns)

With `targetTurns: N`, the narrator is told: "aim to complete within N active turns; this is turn X of N — make steady progress each turn".

- **Hard safety valve**: the event is force-completed after 2×N active turns
- Without `targetTurns` there is no forced cap — the event runs until the AI judges it complete or stopped

## Completion vs Stop

The AI judges the event each turn it is active:

| Outcome | When | Result |
|---------|------|--------|
| **Complete** | The intended outcome has clearly happened AND all material beats are expressed | Status `completed`, "Narrative Event Completed" status update shown, `onCompleteEffects` applied |
| **Stop** | The player temporarily disengages — leaves the starting location, defers, shifts focus | Status `stopped`, no effects run, no status update |

- Arguing, fighting, or investigating **within** the event is engagement, not disengagement — the event stays active
- If both completion and stop would apply on the same turn, completion wins

## Resuming and Restarting

- A **stopped** event auto-resumes — preserving its turn count — when the conditions of any trigger carrying its `narrative-event-start` effect become true again with no other event active
- A **completed** event can only be restarted by a `recurring` trigger; restarting resets the turn count

## onCompleteEffects

`onCompleteEffects` takes the same effect objects as trigger effects, sharing the full trigger effect vocabulary: every effect type and its fields are documented in the triggers reference (see the triggers skill), so consult that rather than duplicating semantics here. They do NOT count against a trigger's effect cap.

An event's `onCompleteEffects` is a plain effect list; trigger-style conditions have no counterpart here. NPC and player effects follow the same rules as in triggers: the `npc` field holds an NPC id, `npc-portrait` takes a Latitude-hosted image URL or a key of the NPC's `portraits`, and `npc-placement` with `moveTo` requires both `location` and `area` (ids).

Common uses:

- `quest-objective-reveal` / `quest-objective-complete`: advance a quest as the event resolves
- `quest-next-step-set` / `party-next-step-set`: point the player at what comes next
- `player-resource` / `player-traits`: grant rewards or consequences
- `player-level` / `player-experience` / `player-skill` / `player-attribute`: progression rewards
- `npc-health` / `npc-in-party` / `npc-portrait` / `npc-placement`: change NPC state as the event resolves
- `narrative-event-start`: chain into a follow-up event (only starts if no other event is active)
- `quest-plan`: reserve a follow-up quest's storyline (invisible, shapes AI quest generation)
- `quest-init`: put a follow-up quest on offer (moves it from hidden or planned to available)
- `quest-accept`: accept a follow-up predefined quest outright

## Interactions with Quests and Triggers

- **Quests can complete off events**: a quest's completion condition can be `{type: 'narrative-event-completed', eventId}` with the event's id — the quest's main objective is satisfied when the event completes (see the quests skill)
- **Triggers can branch on event state**: the `narrative-event-status` condition compares the event's status (`inactive | active | stopped | completed`) with string operators

## Cross-References

| Field | Referenced By |
|-------|---------------|
| Event id (`eventId`) | `narrative-event-start` effects in `TriggerDefinition` / `QuestTrigger` |
| Event id (`eventId`) | `narrative-event-status` conditions in `TriggerDefinition` / `QuestTrigger` |
| Event id (`eventId`) | `Quest.completionCondition` of type `narrative-event-completed` |
| `onCompleteEffects[]` fields | Same references as trigger effects — see the triggers reference Cross-References table |
