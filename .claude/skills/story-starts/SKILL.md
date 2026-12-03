---
name: story-starts
description: Schema and rules for creating story starts
context: fork
agent: story-starts
---

# Story Starts

Edit `tabs/story-starts.json`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. The record's key is its entity ID, never the name. Keep names unique so creators can tell starts apart |
| `description` | One compelling sentence shown during character creation |
| `storyStart` | Opening narrative prompt for the AI (see format below) |
| `locations` | Array of location IDs - use one for specific starts, multiple for variety |
| `locationAreas` | Array of area IDs from those locations, or `[]` to allow any area in the location |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `startingQuests` | When the story has immediate objectives for the player |
| `firstQuest` | When you want AI-generated quest details on turn 0 |
| `startingPartyNPCs` | When the player begins with companions |
| `isDefault` | Set `true` on exactly one story start. It is the start used when the host does not pick one; without it, the first entry is used |
| `questGenerationGuidance` | When this story start needs quest tone/scope distinct from the rest of the world |
| `startingItems` | Optional. Items granted on top of trait- and settings-based starting gear, for items specific to this story start. Usually leave to traits and settings and keep story starts narrative-focused |

## Never Include

Omit these fields (engine-controlled):
- `allowPlayerInput` — the engine deletes it from every story start except the built-in one named exactly "Write Your Own", where it is forced on with an empty `storyStart`

## description Format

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
"locations": ["thornhaven"]
```

**Multiple locations** - Use for variety or "wanderer" style starts:
```json
"locations": ["thornhaven", "riverside-camp", "mountain-pass"]
```

## Quest Integration

**startingQuests vs firstQuest:**
- `startingQuests`: Array of quest IDs from `tabs/quests.json` - at game start, hidden quests are promoted to `'available'`; quests already accepted (e.g. via a quest's authored `status`) keep their status
- `firstQuest`: Freeform text instruction - on turn 0, forces AI to generate a quest matching this description

These are independent systems. Use `startingQuests` for predefined quests, use `firstQuest` for AI-generated opening quests.

## Schema

```typescript
interface StoryStart {
  name: string
  description: string
  storyStart: string
  locations: string[]
  locationAreas: string[]
  startingQuests?: string[]
  firstQuest?: string
  startingPartyNPCs?: string[]
  startingItems?: Array<{ item: string; quantity: number }>
  isDefault?: boolean
  questGenerationGuidance?: string
  allowPlayerInput?: boolean
}
```

## Keys, References and Renaming

- The record's key is its Voyage entity ID. For a new record, take a fresh ID from `node .claude/scripts/new-id.js` (pass a count for several); never use the name as the key.
- Every reference to another record holds that record's ID, never its name. Look IDs up with `node .claude/scripts/find-id.js "[name]"`; it also turns an ID back into a name.
- To rename a record, change its `name`. Never change its key.

## Reference

For detailed documentation, see [story-starts-reference.md](references/story-starts-reference.md).
