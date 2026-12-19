---
name: ai-instructions
description: Schema and rules for editing AI instructions
context: fork
agent: ai-instructions
---

# AI Instructions

Instructions are world settings on the entity `world`: `AiInstructions` (`value`: `{ <task>: { <key>: text } }`), `NarratorStyle` (`value`), `ImagePromptConfiguration` and `Death`. `get world` for current values and versions, then `set world`; `set` replaces a component's `value` as a whole, so send the full task map with your changes in it. Game modes (`GameMode`) and resources (`Resource`) are entities: `find`, `create`, `set`. `describe <Component>` shows the fields.

## Approach

1. **Start with templates** - Copy the Starting Templates below as your base
2. **Customize for tone** - Adjust language to match your world (grimdark, comedic, epic, etc.)
3. **Add world-specific rules** - Use `custom` keys for setting-specific guidance

In a mod world, follow Mod Worlds below instead.

### World-Specific Additions

- **Magic system** rules and terminology
- **Combat style** preferences (gritty vs cinematic)
- **Technology level** constraints
- **Cultural details** that affect dialogue

### Mod Worlds

A mod's instructions are layered onto every world that adds it.

| Rule | Detail |
|------|--------|
| Never edit `custom` | Never add, change or remove a `custom` key. Every host world keeps its own `custom` text, which the mod's would collide with. A mod that already has `custom` text keeps it unless the creator asks. |
| Add named sections | Put the mod's guidance in new keys: `[task]["[Mod Name]: [Section Name]"]`. The prefix keeps them apart from host worlds' sections. |
| Leave defaults in place | Never copy the Starting Templates over existing sections, and never delete, rename or rewrite a section the mod isn't meant to change. |
| Report blockers | When the request can only be met by editing `custom` or a default section, stop and report that instead of editing. |

## Editable Keys by Task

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

Add any other key to a task to append additional guidance after the built-in sections. Three rules govern how a key is applied:

1. **Editable key set** replaces that built-in section with your text.
2. **Editable key set to `""`** blanks the section entirely. It doesn't fall back to the default, so use `""` (not a single space) when you want a built-in section gone. An undefined key keeps the default.
3. **Key matching a reserved engine section** (one the engine writes itself and does not list above) is stripped on save and never reaches the prompt. If a custom key disappears after saving, it collided with a reserved name: pick a different key name.

Prefer one named key per distinct concern over a single crowded `custom` section: the length limit applies to each key separately. Key names never reach the prompt. Only the values do, appended after the built-in sections in key order, so start a value with its own heading if the model should see one. `summarization` is the exception: Voyage puts `World-Specific Summary Instructions:` in front of every value there, so a heading of your own would be doubled.

For `generateCharacterBackground`, note that `prompt` produces a portrait-only `appearance` (what the image generator needs); anything about appearance that matters in play belongs in the background text.

## generateActionInfo

Assesses action difficulty and determines skill checks:
- Clarifying what counts as "simple" vs "easy" in your world's context
- Notes about world-specific action types
- Specific conditions or outcomes to specific actions

The `impact` section is editable: it guides how the AI rates an action's impact, which the engine uses as a damage multiplier. Override it to shift how hard actions hit in your world; see the reference for the value ranges.

## NPC chat tasks

Players can open a direct chat with a scene NPC. Three tasks power it: `generateDialogue` (the NPC's chat replies, editable key `Style, Tone, and Length`), `generateConversationStarters` (the two suggested openers shown when a chat begins, editable key `Conversation Starter Guidance`), and `generateNpcChatSummary` (the summary spliced into the story when a chat ends, editable key `Summary Guidance`). These merge per section like every other task. See the reference for details.

## generateNPCIntents

Controls NPC intent generation — what NPCs decide to do each turn in combat and social scenes. Use the `custom` key to add world-specific guidance.

## generateNPCDetails

Controls how the engine fills in details for generated NPCs — hiddenInfo content and abilities. Every built-in section is editable (`character_creator_instructions`, `personality_archetype_information`, `style`, `cliche_avoidance`, `hidden_info`, `personality`, `faction_affiliation`, `abilities`, `basic_info`); override only the sections you need and use `custom` for world-specific additions.

## generateNPCUpdates

Controls how NPC state changes are applied after each turn. Three sections are editable: `relationship_initialization` (how the AI picks a starting relationship for an NPC whose definition omits one), `relationship_change_updates` (how relationship values move in response to the story), and `party_management` (when NPCs join, leave, or follow the party). Use `custom` for world-specific rules.

## generateNewNPC

Controls dynamic NPC generation during gameplay. Its built-in sections are engine-owned and can't be edited; add `custom` and/or your own named keys for world-specific guidance on what kinds of NPCs the engine should create on the fly.

## ItemGenerationAndUsage

World-specific guidance on how items are discovered, generated, obtained, used, consumed, equipped, transformed, and removed. Appended to the engine's item-update and item-definition prompts so the AI honors the world's economy and item rules. No built-in sections; add `custom` and/or your own named keys.

## NarratorStyle

Single string (`NarratorStyle.value`) defining the overall narrator voice. Applies to all narrative output.

## GameMode

Optional player-selectable modes, one `GameMode` entity each, with a name, a description, and `instructions` (required) plus optional `difficulty`, `askTheNarratorPrompt`, and `npcIntentInstructions`. The name and description go in `Name.name` and `Description.text` on the same entity. The mode the player picks at character creation layers its `instructions` on top of the narrator style for the whole game. `difficulty` (one of `very easy`/`easy`/`medium`/`hard`/`very hard`) presets the mechanical game difficulty for that mode. `npcIntentInstructions` layers mode-specific guidance onto NPC intent generation the same way `instructions` does for narration. Add modes only when a world genuinely wants distinct ways to play (action-focused vs. pure roleplay vs. hardcore); otherwise create none and the narrator uses default behavior. See the reference for the fields.

## ImagePromptConfiguration

Optional. Per-entity-type art-direction instructions (`npcs`, `locations`, `areas`, `regions`, `items`) injected into Voyage's in-game image generation — the image equivalent of `NarratorStyle`. Set a field to lock a consistent art style for that entity type; omit it to use the defaults. See the reference.

## Starting Templates

Use these as starting points for new worlds. Customize to fit your world's tone.

### generateStory - Victory and Downtime

```

## Victory and Downtime
If **Past Story Summary**, **Recent Story**, or this turn's resolved outcomes already show a party win (fight won, escape succeeded, debate or negotiation won, critical obstacle overcome) and the players are **resting, celebrating, or enjoying the victory**, focus the entire turn on celebration and do not narrate any new threat, rival, ticking clock, betrayal, or other escalation due to NPC actions or narration.
When players are resting, slow time down to a crawl. Let them enjoy the moment.
```

### generateInitialStart - Opening Structure

```
## Opening Structure
- First beat: NARRATOR sets the scene with brief description of place, who the PCs are, and what they're doing
- Where appropriate, briefly show the time of year, season and weather
- USE VISUAL AND AUDITORY DESCRIPTION ONLY
- Then begin an active, dialog-driven scene with clear interaction opportunities
- Weave in additional narration beats as needed
- When multiple PCs present, show them all in the opening scene
- Avoid portraying PC relationships except as stated in the starting situation
- Once you've set up the scene, stop narrating and let the player take over
```

## Resources

Character resources like health, one `Resource` entity each. Its name goes in the `Name` component and its description in `Description`, on the same entity, in the same `create`.

| Field | Value | Notes |
|-------|-------|-------|
| `Name.name` | | Display name; differs from every other resource's by more than letter case (the AI updates resources by name, ignoring case) |
| `Description.text` | | One player-facing line on what the resource represents, shown with its bar on the character sheet |
| `initialValue` | `0` | Starting value, always 0 |
| `maxValue` | usually `0` | Level-1 maximum (traits add to this) |
| `gainPerLevel` | `10` for health | Added to max per character level |
| `rechargeRate` | `1` | Amount restored per tick, always 1 |
| `restRechargeMultiplier` | `1` | Multiplier when resting, always 1 |
| `color` | | Hex color for UI |
| `isHealth` | | Only ONE resource has this |
| `usageInstructions` | | AI guidance for modifications |

**One and only one** resource must have `isHealth: true`. This is the health resource used for damage, death checks, and the health bar.

### usageInstructions

Provides AI guidance for when/how to modify each resource:

```
### Health Changes
- Small injuries: -1 to 15% player health
- Medium injuries: -5 to 25% player health
- Massive injuries: -15 to 50% player health
- Healing potions: +30 to +40
```

## Death

Character death and resurrection configuration (`Death` on the entity `world`).

| Field | Notes |
|-------|-------|
| `permadeath` | `true` = permanent death, game over; should always be `false` |
| `instructions` | Resurrection narrative (only used if `permadeath: false`) |

### permadeath: true

- Character death is permanent
- Game ends when all party members die

### permadeath: false

- Characters can be resurrected
- `instructions` guide the resurrection narrative

## Reference

For detailed documentation, see [ai-instructions-reference.md](references/ai-instructions-reference.md).
