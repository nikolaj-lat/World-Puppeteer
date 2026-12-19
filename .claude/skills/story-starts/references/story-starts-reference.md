# Story Starts Reference

Complete documentation for the `StoryStart` component and the components that carry a story start's name, description and starting items. `describe StoryStart`, `describe Name`, `describe Description` and `describe StartingItems` give the exact field schemas.

## Where Each Field Lives

| Field | Component |
|-------|-----------|
| Name | `Name.name` |
| Description | `Description.text` |
| Starting items | `StartingItems.items` |

All of them sit on the story start's own entity. `Name` and `Description` are required on a story start; `StartingItems` is optional.

## StoryStart Fields

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name |
| `Description.text` | ✅ | Player-facing selection text |
| `storyStart` | ✅ | Opening narrative for AI to expand |
| `authoredOpening` | ✅ | A fixed opening scene used instead of the AI-written one (see Authored Opening) |
| `locations` | ✅ | Location ids |
| `locationAreas` | ✅ | Area ids, or `[]` for any area. With an authored opening, entry *i* is the area for `locations[i]` (see Location Selection) |
| `startingQuests` | ✅ | Quest ids; quests not already accepted become `available` at start |
| `firstQuest` | ✅ | Text describing the opening quest; on turn 0 the AI quest generator must create and offer it |
| `storyVideoId` | ✅ | Saved video id, or `trailer` for the world's trailer; a skippable clip plays when the story starts |
| `StartingItems.items` | ✅ | Additional starting items (see Starting Item) |
| `startingPartyNPCs` | ✅ | NPC ids that join the party at start |
| `isDefault` | ✅ | Used when the host does not pick a start (otherwise the first entry) |
| `questGenerationGuidance` | ✅ | Per-story-start quest generation guidance |
| `allowPlayerInput` | ❌ | Deleted from every start except the built-in "Write Your Own", where it is forced on |

### Legend

- ✅ **Predefine-able**: authored; the engine keeps it
- ❌ **Engine-managed**: leave it out

`allowPlayerInput` is engine-controlled: only the built-in story start named exactly "Write Your Own" keeps it (forced on, with an empty `storyStart`).

**Name uniqueness:** keep story start display names unique. Story starts can be referenced from elsewhere in the config (for example from a trait's `unlockedBy` or `excludedBy`) by id or by name; a name shared with another definition resolves to nothing, while an exact id always resolves.

## Starting Item

| Field | Notes |
|-------|-------|
| `item` | ItemDefinition id |
| `quantity` | Whole number of items to grant |

Used by `StartingItems.items` to specify additional inventory items. Quantities must be whole numbers; fractional or absurdly large quantities are silently dropped.

## Initialization Lifecycle

When a game starts with a story start, fields are processed in this order:

### 1. Quest Registration

```
All world config quests -> registered ('hidden' unless the quest authors a starting status)
      |
startingQuests quests -> quests not already accepted become 'available'
      |
firstQuest -> on turn 0, the AI quest generator creates and offers the opening quest
```

**Key difference:**
- `startingQuests`: Quest ids - quests not already accepted become `'available'` at start
- `firstQuest`: Text describing the opening quest; on turn 0 the AI quest generator must create and offer it. Freeform guidance for AI quest generation goes in `questGenerationGuidance`

### 2. Location Selection

```
locations array provided?
    |-- Yes -> Pick random location from array
    |          |-- Filter locationAreas to those in chosen location
    |              |-- Pick random area from filtered list
    |-- No -> Pick random region
               |-- Pick random non-hidden location in region
                   |-- Pick random area in location
```

**locationAreas behavior:**
- Empty `[]` or omitted: ALL areas in the location are valid
- Non-empty array: Only listed areas (that exist in location) are candidates
- One area is randomly selected from valid candidates
- `locationAreas` cannot have more entries than `locations`

**With an authored opening:** one of the existing `locations` is picked at random, and `locationAreas` pairs with it by position: entry *i* is the starting area for `locations[i]`, and a blank or missing entry means any area of that location.

**Hidden starting locations:** when every listed location is hidden, the party still starts at one of them. The party's current location is always visible while the party is there; once the party leaves, it is hidden again unless something reveals it.

**Default start:** when the host does not pick a story start, the entry with `isDefault: true` is used; if none is flagged, the first entry is used.

### 3. Party NPC Setup

For each NPC id in `startingPartyNPCs`:
1. Find the NPC in game state
2. Move NPC to starting location/area
3. Add to the party
4. Mark the NPC known (appears in journal)

### 4. Starting Items

Items are added in priority order (all sources combined):
1. `ItemSettings.startingItems` (world setting) - Global starting items
2. Trait starting items - From selected traits (deduplicated)
3. Story start starting items - Story-specific items
4. Skill starting items - From learned skills

Each source's starting items are its `startingItems` field where its type component has one, otherwise its `StartingItems.items`.

All items are automatically equipped if valid slots are available. Late-joining players receive starting items too, in the same order.

### 5. Party State

After processing, the party starts at the chosen location and area, in that location's region and realm, at the location's map coordinates. The clock and mood start as:

| Value | Without authored opening | With authored opening |
|-------|--------------------------|-----------------------|
| Day | 1 | `authoredOpening.day` if set, else 1 |
| Time of day | Empty until the clock first advances; the AI reads an empty clock as morning | `authoredOpening.timeOfDay` if set |
| Music mood | Peaceful | Peaceful; the opening scene plays the authored `musicTrack` and `soundAmbience`, and silence for whichever is omitted |

### 6. Initial Narrative

Without an authored opening, the AI writes the opening scene from:
- `storyStart.storyStart` text as the base narrative
- Starting party NPCs included in context
- Current location and area details
- Player character backgrounds
- Narrator style configuration

With a usable authored opening, its text is shown as the opening scene instead (see Authored Opening).

## Authored Opening

`authoredOpening` replaces the AI-written opening scene with fixed text and an authored scene setup. It applies to authored story starts only; the player-written "Write Your Own" start always generates its opening.

| Field | | Notes |
|-------|---|-------|
| `text` | ✅ | The opening scene, shown to players word for word as written, with any voice tags left as plain text |
| `sceneNPCs` | ✅ | NPC ids placed in the opening scene at the starting location and area, and marked known to the party. Separate from `startingPartyNPCs` (scene NPCs are present, not party members) |
| `locationOpenings` | ✅ | Per-location text overrides: entries of `location` (a Location id from `locations`) and `text`. When the party starts at that location, its entry's text is used instead of `text`. One entry per location |
| `day` | ✅ | Starting day, a positive whole number |
| `timeOfDay` | ✅ | Starting time of day: `dawn`, `morning`, `noon`, `afternoon`, `evening`, `night` or `midnight` |
| `musicTrack` | ✅ | Key of a track in `GameplayMusicSettings.tracks` to play in the opening scene. Omitted or unknown: no music |
| `soundAmbience` | ✅ | An ambient sound from the platform's sound library to play in the opening scene. Omitted: no ambience |
| `fallback` | ⚠️ | What happens when the authored opening can't be used. `generate` (the default): the AI writes the opening as if no authored opening existed, and players see a notice. `error`: game creation fails instead |

**Text resolution:** the starting location's `locationOpenings` entry wins; a blank entry falls back to `text`; when both are blank, the opening is generated.

**When an authored opening can't be used** (and `fallback` applies):
- A scene NPC is missing or dead
- The starting location has no region, or the location has no authored areas
- A complex location uses a basic detail type
- A listed starting area isn't part of its location

## questGenerationGuidance

Optional per-story-start guidance for the quest generation AI. Layers on top of the world-level `questGenerationGuidance` in the `StorySettings` world setting:

- If both are set, world-level guidance is included as compatible context, and the story-start guidance steers quest and arc generation for this campaign.
- If only the story-start guidance is set, only that is used.
- If only world-level guidance is set, only that is used.

Use this when one story-start has a distinctly different tone, scope, or quest cadence from the rest of the world.

## Cross-References

| Field | References |
|-------|------------|
| `locations` | Location ids (`find` Location) |
| `locationAreas` | Area ids whose `Area.parentLocation` is one of `locations` |
| `startingQuests` | Quest ids (`find` Quest) |
| `firstQuest` | none (prose) |
| `StartingItems.items[].item` | ItemDefinition ids (`find` ItemDefinition) |
| `startingPartyNPCs` | NPC ids (`find` NPC) |
| `authoredOpening.sceneNPCs` | NPC ids (`find` NPC) |
| `authoredOpening.locationOpenings[].location` | Location ids listed in `locations` |
| `authoredOpening.musicTrack` | A key of `GameplayMusicSettings.tracks` (world setting) |
| (referenced by) `story-start` trigger condition | StoryStart id |
