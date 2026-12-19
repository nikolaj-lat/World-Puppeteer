# AI Instructions Reference

Documentation for the world settings and entities the ai-instructions skill edits. World settings are components on the entity `world` (`get world`, `set world`); game modes and resources are entities of their own. `describe <Component>` gives each field schema.

| Component | Kind | Holds |
|-----------|------|-------|
| `AiInstructions` | world setting | `value`: `{ <task>: { <key>: text } }` |
| `NarratorStyle` | world setting | `value`: the narrator voice |
| `StorySettings` | world setting | `worldBackground`, `questGenerationGuidance` |
| `ImagePromptConfiguration` | world setting | per-entity-type image instructions |
| `Death` | world setting | `permadeath`, `instructions` |
| `GameMode` | entity, one per mode | see GameMode |
| `Resource` | entity, one per resource | see Resources |

## AiInstructions

`value` is a task-keyed object where each task contains instruction key-value pairs. `set` replaces `value` as a whole, so start from the current `value` (`get world`) and change only the keys you mean to.

### Processing Order

1. Load base instructions for the task
2. Load world config overrides for the task
3. For editable keys: use the override if the key is present (an empty string `""` blanks that section; it does not fall back), otherwise use the default
4. Keys whose name matches an engine-owned (non-editable) section are stripped on save and ignored
5. Add any remaining keys from world config as custom sections (appended after the built-in ones)
6. Concatenate all non-empty instructions

### Editable Keys

| Task | Editable Keys |
|------|---------------|
| `generateStory` | `How to Use the Narrator`, `Turn Structure`, `Turn Boundaries and Endings`, `Player Agency`, `Combat Narration`, `Victory and Downtime`, `Character Behavior`, `Style Principles`, `custom` |
| `generateInitialStart` | `Opening Structure`, `Style Principles`, `custom` |
| `generateActionInfo` | `impact`, `custom` |
| `generateCharacterBackground` | `prompt`, `custom` |
| `generateDialogue` | `Style, Tone, and Length`, `custom` |
| `generateConversationStarters` | `Conversation Starter Guidance`, `custom` |
| `generateNpcChatSummary` | `Summary Guidance`, `custom` |
| `generateNPCIntents` | `core_principles`, `when_to_generate`, `what_is_not_action`, `description_economy`, `summary_established_beats`, `action_format`, `story_driver`, `combat_tactics`, `custom` |
| `generateNewNPC` | `custom` |
| `generateNPCDetails` | `character_creator_instructions`, `personality_archetype_information`, `style`, `cliche_avoidance`, `hidden_info`, `personality`, `faction_affiliation`, `abilities`, `basic_info`, `custom` |
| `generateNPCUpdates` | `relationship_initialization`, `relationship_change_updates`, `party_management`, `custom` |
| `generateLocationDetails` | `custom` |
| `generateRegionDetails` | `custom` |
| `generateEncounters` | `custom` |
| `ItemGenerationAndUsage` | `custom` |
| `summarization` | `custom` |
| `generateLearnedAbilities` | `ability_tier`, `custom` |

Keys are case-sensitive and must match exactly. Setting an editable key to `""` blanks that section rather than restoring the default. Keys that collide with an engine-owned section name are stripped on save; any other key is appended as a custom section.

### Reserved section names

Each task also has prompt sections the engine writes itself; only the keys in the table above are editable. The engine-owned names are reserved: a config key that happens to use one is stripped on save and never reaches the prompt. If a custom key disappears after saving, it collided with a reserved name; rename it.

### generateStory

Main story narration for game turns.

| Key | Purpose |
|-----|---------|
| `How to Use the Narrator` | What Narrator lines are for — setting the scene, describing new elements and outcomes, then getting out of the way |
| `Turn Structure` | How a turn is built: which beats it covers, how much happens, and how Narrator and Character lines alternate |
| `Turn Boundaries and Endings` | Where a turn stops and hands control back to the player; no resolving the player's next move for them |
| `Player Agency` | Respecting player intent: never overriding the player's stated action, speech, or decisions |
| `Combat Narration` | How to narrate attacks, hits, misses, and outcomes using the resolved mechanics |
| `Victory and Downtime` | How to handle scene resolution after combat or major story beats — pacing of cooldown, recovery, and transition |
| `Character Behavior` | How characters act, speak, and interact |
| `Style Principles` | Writing style, tone, and formatting |
| `custom` | World-specific additions (speech patterns, magic rules, etc.) |

### generateInitialStart

Opening scene for new games.

| Key | Purpose |
|-----|---------|
| `Opening Structure` | How to structure the opening narrative |
| `Style Principles` | Writing style for the opening |
| `custom` | World-specific additions |

The engine keeps the opening calm on its own (it will not raise the stakes or force problems into a quiet starting situation); write `Opening Structure` with that in mind rather than trying to override it.

### generateActionInfo

Assesses action difficulty and determines skill checks.

| Key | Purpose |
|-----|---------|
| `impact` | How to rate an action's impact, which the engine uses as a damage multiplier for the action's outcome |
| `custom` | World-specific additions |

The default `impact` text describes 50-90 as low impact, 100 as normal, 120-150 as high, and 150-200 as extreme. The engine honors impact values up to 600 (a 6x multiplier), so a world that wants truly devastating actions can override this section to rate them beyond the default text's range.

### generateCharacterBackground

Generates character backstory and appearance during character creation. An undefined `prompt` falls back to the built-in default. Set `prompt` to `""` (empty string) to blank the default without replacing it.

The generated `appearance` is a portrait-only prompt: it exists to feed the image generator (face, build, clothing, palette), not to carry story facts. Anything about a character's look that should matter in play (a missing hand, a faction brand, a famous scar) belongs in the background text, where the narrator reads it.

| Key | Purpose |
|-----|---------|
| `prompt` | The full character profile generator prompt — covers overall guidance, background, the portrait-only appearance, style, structure, context use, and any final notes in one block. Replaces the built-in default when set. |
| `custom` | World-specific additions (appended after `prompt`) |

### NPC chat tasks

Players can open a direct chat with an NPC in the scene. Three tasks power that chat. Creator text for them merges per section like every other task, so only the keys listed below (plus `custom`) persist on save.

### generateDialogue

Writes the NPC's replies in a direct chat.

| Key | Purpose |
|-----|---------|
| `Style, Tone, and Length` | How the NPC's chat replies should read: voice, tone, and how long each reply runs |
| `custom` | World-specific additions |

### generateConversationStarters

Writes the two short suggested openers shown when a chat begins, grounded in the recent story.

| Key | Purpose |
|-----|---------|
| `Conversation Starter Guidance` | What kinds of openers to suggest and how to phrase them |
| `custom` | World-specific additions |

### generateNpcChatSummary

Writes the summary spliced into the story when a chat ends.

| Key | Purpose |
|-----|---------|
| `Summary Guidance` | What the end-of-chat summary should capture and how it should read. Default: 2-3 concise third-person past-tense sentences focusing on key information exchanged and notable moments |
| `custom` | World-specific additions |

### generateNPCDetails

Generates NPC personality, abilities, and hidden info. Every built-in section is editable:

| Key | Purpose |
|-----|---------|
| `character_creator_instructions` | Overall role and goal of the NPC detail writer |
| `personality_archetype_information` | How to pick and blend personality archetypes |
| `style` | Prose style for the generated fields |
| `cliche_avoidance` | Patterns and tropes to avoid |
| `hidden_info` | What `hiddenInfo` must contain (background, personality, combat) |
| `personality` | How to write the personality summary |
| `faction_affiliation` | How faction membership shapes the NPC (factions are read-only context; the task never invents one) |
| `abilities` | How many abilities to generate and how to format them |
| `basic_info` | How to write the public-facing basic info |
| `custom` | World-specific additions |

### generateNPCUpdates

Applies NPC state changes after each turn: relationship shifts, party joins and departures, status changes.

| Key | Purpose |
|-----|---------|
| `relationship_initialization` | How the AI picks an absolute starting relationship (-100 to 100) for an NPC whose definition omits `initialRelationship`, inferred from background, personality, faction, history, and the current story. Authored `initialRelationship` values stay exactly as written |
| `relationship_change_updates` | When and how far relationship values move in response to what happened |
| `party_management` | When NPCs join, follow, or leave the party |
| `custom` | World-specific additions |

### generateLocationDetails

Generates location descriptions, areas, and paths.

### generateRegionDetails

Generates region descriptions and locations.

### generateEncounters

Generates wilderness encounter options.

### generateNPCIntents

Generates NPC intent decisions for what NPCs do on their turns. `combat_tactics` is how NPCs fight: using their abilities by name over generic attacks, fighting in character, varying tactics between turns, and ending a fight by surrendering, fleeing, bargaining or cheating rather than always to the death.

### generateNewNPC

Generates new NPCs dynamically during gameplay. Its built-in sections are engine-owned and none is editable; `custom` and named keys are appended after them.

### ItemGenerationAndUsage

World-specific guidance on items — how they are discovered, generated, obtained, used, consumed, equipped, transformed, and removed. Appended to the engine's item-update and item-definition prompts so the AI honors the world's economy, magic system, and item conventions when handling player inventory and creating new items mid-game. No built-in sections; add `custom` and/or your own named keys.

### summarization

Condenses past story into the running summary the narrator reads. No built-in sections; add `custom` and/or your own named keys to name what must never be dropped from summaries (standing oaths, faction standing, unresolved debts). Voyage puts `World-Specific Summary Instructions:` in front of each value.

### generateLearnedAbilities

Defines abilities characters learn mid-game. One editable built-in section, `ability_tier`: how the AI picks a tier from `CombatSettings.abilityTiers` for a newly learned ability (the tier sets its cooldown and bonus). Add `custom` and/or your own named keys for world rules on what can be learned and how learned abilities should be named and scoped.

## StorySettings

Story-level configuration that applies across all narrative tasks.

| Field | | Notes |
|-------|---|-------|
| `worldBackground` | ✅ | World background description (required; see the world-background skill) |
| `questGenerationGuidance` | ✅ | Guidance for AI quest and arc generation (optional) |

### questGenerationGuidance

Optional free-form text injected into `generateProblemDetails` and `generateNewQuests` AI tasks as "Creator quest generation guidance". Use this to steer the themes, tone, or constraints of AI-generated quests and arcs.

## NarratorStyle

`value` is a single string defining the overall narrator voice. Applies to all narrative output.

## GameMode

Player-selectable modes that re-shape how the story is told. The player picks one at character creation, and its `instructions` are injected into the narrator's storytelling for the whole game — layered on top of `NarratorStyle`. Use game modes for distinct ways to experience the same world (e.g. "Classic Adventure", "Pure Roleplay", "Hardcore Survival"), where each mode wants a different narrative emphasis or tone.

Each mode is a `GameMode` entity. Its name and description are the `Name` (`name`) and `Description` (`text`) components on the same entity, both required.

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name shown in the mode picker |
| `Description.text` | ✅ | One-line summary shown under the name |
| `instructions` | ✅ | Storytelling guidance injected into narration for this mode |
| `difficulty` | ✅ | Optional. Sets the DEFAULT mechanical difficulty for players who pick this mode. Use one of: `very easy`, `easy`, `medium`, `hard`, `very hard`. The player can still override it in Advanced Settings |
| `askTheNarratorPrompt` | ✅ | Optional message shown when the player asks the narrator for help. Falls back to a default help message if omitted |
| `npcIntentInstructions` | ✅ | Optional guidance layered onto NPC intent generation while this mode is selected, the intent-side counterpart of `instructions` |

**What a game mode does to narration:** when the player has a mode selected and that mode has `instructions`, those instructions are added to the narrator's prompt as an extra guidance block on top of the base narration and `NarratorStyle`. Defining and selecting a mode therefore *adds* instructions that wouldn't otherwise be present.

**Default behavior (no game mode):** if a world defines no game modes, or the player has none selected, the narrator runs on its base narration instructions plus `NarratorStyle` only — no extra mode block is added. When the player asks the narrator for help and no `askTheNarratorPrompt` is set, a built-in default help message is shown.

**What `npcIntentInstructions` does:** while the mode is selected, this text is added to the NPC intent prompt on top of the base intent instructions and any `generateNPCIntents` overrides, so a mode can change how NPCs behave (aggression, how often bystanders act, how quickly scenes escalate) without touching the world-wide intent instructions. Omit it and NPC intents run on the world-wide instructions alone.

**What `difficulty` does:** it presets the game's mechanical difficulty for players who pick the mode. The five valid values are `very easy`, `easy`, `medium`, `hard`, and `very hard`, which scale NPC health and damage (e.g. `very easy` ≈ half NPC HP, `very hard` ≈ 1.5× NPC HP). Selecting the mode fills in this difficulty automatically; the player can still change it in Advanced Settings before starting. Use one of the five values — other strings are passed through but won't map to the difficulty display.

## ImagePromptConfiguration

Optional per-entity-type instructions that steer how Voyage generates images for your world. Each field is a free-text instruction block (like `NarratorStyle`, but for images) that is injected into the image-generation task for that entity type:

| Field | | Notes |
|-------|---|-------|
| `npcs` | ✅ | Art-direction instructions for NPC portraits |
| `locations` | ✅ | Art-direction instructions for location images |
| `areas` | ✅ | Art-direction instructions for area images |
| `regions` | ✅ | Art-direction instructions for region map images |
| `items` | ✅ | Art-direction instructions for item images |

Use it to lock a consistent art style, framing, palette, or rendering technique across all generated images of a given type. Leave a field blank or omit it to fall back to the default image instructions for that type. Which model renders the images is a separate choice, set by the `ImageModelSource` setting (see the settings skill).

## Resources

Character resources like health, mana, stamina. Each is a `Resource` entity; triggers, abilities and traits refer to it by id. The entity also needs a `Name` component; a `Description` component is optional.

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name |
| `Description.text` | ✅ | Player-facing description of the resource, shown with its bar on the character sheet. The AI's guidance for the resource comes from `usageInstructions` |
| `initialValue` | ✅ | Starting value (usually 0, traits add to this) |
| `maxValue` | ✅ | Level-1 maximum (usually 0, traits add to this) |
| `gainPerLevel` | ✅ | Amount added to max per character level |
| `rechargeRate` | ✅ | Amount restored per tick |
| `restRechargeMultiplier` | ✅ | Multiplier when resting |
| `color` | ✅ | Hex color for UI |
| `isHealth` | ✅ | Only ONE resource should have this |
| `usageInstructions` | ✅ | AI guidance for modifications |

### isHealth

Exactly one resource must have `isHealth: true`. This resource:
- Determines death/unconsciousness when at 0
- Receives damage from combat
- Displays as the health bar
- Uses special NPC calculation

### usageInstructions

AI guidance for when/how to modify each resource:

```
### Health Changes
- Small injuries: -1 to 15% player health
- Medium injuries: -5 to 25% player health
- Massive injuries: -15 to 50% player health
- Healing potions: +30 to +40
```

## Death

Character death and resurrection configuration.

| Field | | Notes |
|-------|---|-------|
| `permadeath` | ✅ | `true` = permanent death |
| `instructions` | ✅ | Resurrection narrative (if `permadeath: false`) |

### permadeath: true

- Character death is permanent
- Game ends when all party members die
- `instructions` field is ignored

### permadeath: false

- Characters can be resurrected
- `instructions` guide the resurrection narrative

## Cross-References

| Field | References |
|-------|------------|
| `Resource` ids | Used in triggers, abilities, trait modifiers, item `resource` bonuses, `AttributeSettings.attributeStatModifiers` |
| `Resource.isHealth` | Used by death system, combat |
