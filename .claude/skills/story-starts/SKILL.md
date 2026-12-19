---
name: story-starts
description: Schema and rules for creating story starts
context: fork
agent: story-starts
---

# Story Starts

A story start is an entity with the `StoryStart` component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe StoryStart` gives the field schema.

## Where the Fields Go

A story start's name is in `Name`, its description in `Description`, its starting items in `StartingItems`, all on the same entity, in the same `create`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `Name.name` | Display name. Keep names unique: a story start referenced by a name shared with another definition resolves to nothing, an exact id always resolves |
| `Description.text` | One compelling sentence shown during character creation |
| `storyStart` | Opening narrative prompt for the AI (see format below) |
| `locations` | Location ids (`find` Location) - use one for specific starts, multiple for variety |
| `locationAreas` | Area ids of areas in the chosen locations (`find` Area with `where: { parentLocation: <id> }`), or `[]` to allow any area in the location |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `startingQuests` | Quest ids - when the story has immediate objectives for the player |
| `firstQuest` | Text describing an opening quest the AI must create and offer on turn 0 |
| `startingPartyNPCs` | NPC ids - when the player begins with companions |
| `isDefault` | Set `true` on exactly one story start. It is the start used when the host does not pick one; without it, the first entry is used |
| `questGenerationGuidance` | When this story start needs quest tone/scope distinct from the rest of the world |
| `StartingItems.items` | Optional. `{ item: <ItemDefinition id>, quantity }` entries granted on top of trait- and settings-based starting gear, for items specific to this story start. Usually leave to traits and settings and keep story starts narrative-focused; without any, leave the `StartingItems` component off |
| `authoredOpening` | Only when the creator wants a fixed, word-for-word opening scene instead of an AI-written one (see Authored Opening) |

## Authored Opening

- `text` is shown exactly as written: write it as finished narration, not a prompt
- Add a `locationOpenings` entry (`{ location: <Location id from locations>, text }`) for each starting location whose scene reads differently; one entry per location
- `sceneNPCs` (NPC ids) for characters present in the scene but not in the party; every one must be alive and exist
- With an authored opening, list `locationAreas` in the same order as `locations` (entry *i* is the area for `locations[i]`, blank for any area), and every listed area must belong to its location
- Set `day`, `timeOfDay` (`dawn` | `morning` | `noon` | `afternoon` | `evening` | `night` | `midnight`), `musicTrack` (a `GameplayMusicSettings.tracks` key) and `soundAmbience` only when the scene needs them; omitted music and ambience play nothing
- Leave `fallback` unset (an unusable opening is then generated instead of failing the game)

## Never Include

Omit these fields (engine-controlled):
- `allowPlayerInput` — the engine deletes it from every story start except the built-in one named exactly "Write Your Own", where it is forced on with an empty `storyStart`

## description Format

The description goes in `Description.text`.

One sentence that helps players choose this starting scenario. Focus on the hook, not mechanics.

Format: "[Situation] - [what makes this start interesting]"

## storyStart Format

The opening narrative prompt passed to the AI. This sets the scene and establishes the player's immediate situation. The AI expands this into the full opening story.

Three-part structure:
1. **Scene** - Where are we? What's the atmosphere?
2. **Situation** - What's happening right now?
3. **Hook** - What pulls the player forward?

## Location Selection Guidance

**Single location** - Use when the story demands a specific starting point:
```json
"locations": ["<locationId>"]
```

**Multiple locations** - Use for variety or "wanderer" style starts:
```json
"locations": ["<locationId>", "<locationId>", "<locationId>"]
```

## Quest Integration

**startingQuests vs firstQuest:**
- `startingQuests`: Quest ids (`find` Quest) - at game start, quests not already accepted are made `'available'`
- `firstQuest`: Text describing an opening quest the AI must create and offer on turn 0. Freeform guidance for AI quest generation goes in `questGenerationGuidance`

## Reference

For detailed documentation, see [story-starts-reference.md](references/story-starts-reference.md).
