# World Background Reference

Complete documentation for the `worldBackground` field of the `StorySettings` world setting (entity `world`). `describe StorySettings` gives the exact field schema.

## Fields

| Field | | Notes |
|-------|---|-------|
| `StorySettings.worldBackground` | ✅ | Core world premise. Included in the story prompt and many other AI tasks |

### Legend

- ✅ Authorable

## How worldBackground is Used

The `worldBackground` string is included in the story prompt and many other AI tasks. It provides essential context that shapes:

- **Narrative tone**: How the AI writes story text
- **World rules**: What exists or doesn't exist
- **Setting boundaries**: Genre expectations and constraints
- **Atmospheric cues**: Mood and emotional register

Unlike `WorldLore` entries (which are retrieved via semantic search when relevant), `worldBackground` is included in the story prompt and many other AI tasks.

## Relationship to Other Settings

| Setting | Purpose | Contents |
|---------|---------|-------------|
| `worldBackground` | Core premise | Essential setting facts |
| `NarratorStyle` | Voice/tone override | Narrative style requirements |
| `WorldLore` | Detailed background info | History, lore, details retrieved when relevant |
| `AiInstructions` | Per-task behavior | Instructions for specific AI tasks |

## Tasks That Use worldBackground

| Task | How It's Used |
|------|---------------|
| `generateStory` | Main narrative generation context |
| `generateNPCIntents` | NPC action choices |
| `generateNPCDetails` | NPC details |
| `generateNewQuests` | New quests |
| `generateLocationDetails` | Location details |
| `generateRegionDetails` | Region details |
| `generateCharacterBackground` | Character background |
| Item and scene image generation | Image prompts |

## Cross-References

| Field | References |
|-------|------------|
| `StorySettings.worldBackground` | Included in the story prompt and many other AI tasks |
| Related: `NarratorStyle` | Separate world setting on entity `world` |
| Related: `WorldLore` | Separate entities for detailed lore |
| Related: `AiInstructions` | Separate world setting for task customization |
