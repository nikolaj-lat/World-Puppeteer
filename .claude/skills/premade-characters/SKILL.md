---
name: premade-characters
description: Schema and rules for creating premade characters
context: fork
agent: premade-characters
---

# Premade Characters

Create and edit entities with the `PremadeCharacter` component through the World Puppeteer tools (`describe PremadeCharacter` for the field schema). References hold entity ids.

Premade characters are ready-to-play character options shown during character creation. They give players a curated on-ramp into the world — attributes, traits, and backstory pre-filled — versus rolling their own from scratch.

Display order matters in character creation: it follows each premade's `Order` component (`order`, ascending).

When the world disables character customization (`CharacterCreationSettings.customizationEnabled: false`), at least one premade character is required.

## Where the Fields Go

Some of a premade's fields sit either on `PremadeCharacter` itself or in companion components on the same entity. `describe PremadeCharacter` shows which fields it has in this world; whatever it lacks goes in the companion component, in the same `create`.

| Field | Companion component |
|-------|---------------------|
| `name` | `Name.name` |
| `description` | `Description.text` |
| `generatedAppearance` | `Appearance.text` |
| `portraitUrl` | `Image.url` |
| `portraitFocusX`, `portraitFocusY`, `portraitZoom` | `Portrait`, same field names |
| `voiceTag`, `worldVoiceId` | `Voice`, same field names |

`gender`, `traits`, `replacesNpc` and `generatedBackground` are always on `PremadeCharacter`. Use a companion component only for fields `PremadeCharacter` lacks.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Character name |
| `gender` | Character gender (normalized to `"male"`, `"female"`, or `"non-binary"`) |
| `description` | The character's public text: shown at selection, the turn-1 lore query, and the story AI's `Background:` every turn when no `generatedBackground` is set |
| `traits` | Trait ids (`find` Trait). Traits are how you shape the character's stats — attribute modifiers, skills, resource maxes, abilities, and starting items all come through traits |
| `portraitUrl` | Image URL for the character portrait. Always provide — avoids the cost and latency of a portrait generation on first play |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `replacesNpc` | Id of an NPC — when this premade is selected, that NPC is removed from the world |
| `worldVoiceId` | Id of a WorldVoice entity (`find` WorldVoice). Include when the world defines a curated voice for this character; it overrides the generic `voiceTag` pick |
| `voiceTag` | Voice tag for speech synthesis when no `worldVoiceId` applies (see the NPC voice previews) |
| `portraitFocusX`, `portraitFocusY`, `portraitZoom` | Optional crop/focus adjustments for an authored `portraitUrl`. Focus x/y run 0..100 (defaults x 50, y 0: top-centered), zoom 100..300 (100 = no zoom). Generated portraits ignore these |
| `generatedBackground` | The story AI's copy of the background: its `Background:` every turn and the seeded background memory. Include when the AI must know more than the player sees at selection (a hidden history, a true name); start it with the public text so nothing is lost |
| `generatedAppearance` | Portrait-only appearance prompt from the character generator. Include only when carrying over a generated profile |

## Never Include

- `backstory` — only a fallback slot: the public text goes in `description`, the AI's in `generatedBackground`. See "`description` vs `generatedBackground`" below.
- `attributes` — shape the character through `traits` instead. Trait `attributes` modifiers stack on top of the world's default baseline, so a well-designed trait set gives the same result without hard-coding numbers that can drift from world settings.

## replacesNpc Guidance

Use `replacesNpc` when a premade character *is* one of the world's existing NPCs — so selecting the premade removes that NPC from the world rather than leaving two copies running around.

- The value is the NPC's entity id.
- The NPC is removed at game start (filtered during initialization) and at mid-game join (removed from live state, party, and scene).

Only set `replacesNpc` for premades that are *canonically the same character* as the NPC. Don't use it to hide thematically similar NPCs.

## `description` vs `generatedBackground`

- **`description`** is what the player reads at selection; it also queries world lore for the opening turn.
- **`generatedBackground`** is what the story AI holds as the character's background every turn, and the seeded background memory. The player never sees it at selection.

When the two would be the same, set only `description`. When the AI needs more than the player should see up front, put the public part in `description` and the full text, public part first, in `generatedBackground`. Skip `backstory`.

## description Format

Write in third person. Any length. Without a `generatedBackground` this is both the selection text AND the character's ongoing `Background:` in story generation, so it needs to give the story AI enough grounding for how the character speaks, thinks, and fits the world. Lead with a hook (the first sentence or two is what sells the character in the selection list), then expand into history, motivation, and voice. A `generatedBackground` follows the same format.

## Reference

For detailed documentation, see [premade-characters-reference.md](references/premade-characters-reference.md).
