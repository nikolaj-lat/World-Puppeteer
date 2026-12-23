# Premade Characters Reference

Complete documentation for the `PremadeCharacter` component and the companion components that can carry a premade's name, texts, portrait and voice. Field types come from `describe PremadeCharacter` and `describe <Component>`; references hold entity ids.

Display order in the character creation UI follows each premade's `Order` component (`order`, ascending).

## Where Each Field Lives

| On `PremadeCharacter` | Or in a companion component |
|-----------------------|-----------------------------|
| `name` | `Name.name` |
| `description` | `Description.text` |
| `generatedAppearance` | `Appearance.text` |
| `portraitUrl` | `Image.url` |
| `portraitFocusX`, `portraitFocusY`, `portraitZoom` | `Portrait`, same field names |
| `voiceTag`, `worldVoiceId` | `Voice`, same field names |

All of them sit on the premade's own entity. `describe PremadeCharacter` shows which fields it has in a world; a field it lacks belongs in the companion component, and the database refuses it on `PremadeCharacter`. `gender`, `attributes`, `traits`, `backstory`, `replacesNpc` and `generatedBackground` are always on `PremadeCharacter`. `Name` is required where `PremadeCharacter` lacks `name`; the other companion components are optional, and an absent one means the same as its fields omitted. Sections below use the plain field names wherever they live.

Of `Portrait`, a premade uses only the three crop fields. Voyage drops `portraits`, `cutoutUrl` and `cutoutSourceUrl` from a premade on save.

## Fields

| Field | | Notes |
|-------|---|-------|
| `name` | ✅ | Character name |
| `gender` | ✅ | Normalized to "male" \| "female" \| "non-binary" |
| `description` | ✅ | Shown at selection; the turn-1 lore retrieval query; the last fallback for the character's background |
| `attributes` | ✅ | Attribute values keyed by attribute name |
| `traits` | ✅ | Trait ids |
| `backstory` | ✅ | Shown at selection after `description`; the character's background when `generatedBackground` is absent |
| `portraitUrl` | ✅ | Image URL for the character portrait (player generates if absent) |
| `portraitFocusX` | ✅ | Horizontal crop focus for an authored portrait. 0..100, defaults to 50 (centered). Generated portraits ignore it |
| `portraitFocusY` | ✅ | Vertical crop focus for an authored portrait. 0..100, defaults to 0 (top). Generated portraits ignore it |
| `portraitZoom` | ✅ | Zoom level for the portrait crop. 100..300, defaults to 100 (no zoom). Generated portraits ignore it |
| `generatedBackground` | ✅ | The character's background: the story AI's `Background:` every turn and the seeded background memory. Never shown at selection |
| `generatedAppearance` | ✅ | AI-written portrait-only appearance prompt from the character generator; gameplay-relevant appearance belongs in the background |
| `voiceTag` | ✅ | Voice tag for speech synthesis when no worldVoiceId applies |
| `worldVoiceId` | ✅ | WorldVoice id; overrides the generic voiceTag pick. Works whether or not the voice is exposed in character creation |
| `replacesNpc` | ✅ | NPC id; NPC removed on selection |

### Legend

- ✅ **Predefine-able**: Can be set in config, used directly

## Required When Customization Is Disabled

When `CharacterCreationSettings.customizationEnabled` is `false`, players can only pick a premade, so the world must hold at least one.

## Locked Premades

When `CharacterCreationSettings.premadeCustomizationEnabled` is `false`, a player who picks a premade plays it as authored and can't change it before play. With `customizationEnabled` off, every premade is played as authored whatever this says.

## replacesNpc Behavior

When a player selects a premade character with `replacesNpc` set, the engine removes the matching NPC from the game so the same character isn't represented twice.

### Authorization

A `replacesNpc` value from the client is only honored if it exactly matches a premade the client actually selected. This prevents a tampered client from deleting arbitrary NPCs.

### Removal scope

When authorized, the engine:

1. Deletes the NPC from the game state
2. Removes the NPC from the party members
3. Removes the NPC from the scene NPCs

Both timing paths are covered:

| Timing | Behavior |
|--------|----------|
| Game start | NPC filtered during initialization, never appears in the initial state |
| Mid-game join | NPC removed from live state, party, and scene when the joining player selects this premade |

### Silent failure modes

- Unauthorized claim: if the player's selected character doesn't match a premade whose `replacesNpc` has that value, the claim is rejected.

## Initialization Lifecycle

When a player selects a premade character:

### 1. Authorization

The engine checks the selection against the world's premade characters; a claim that does not match an authored premade is rejected.

### 2. Character Creation

A `Player` record is built from the premade fields:
- `name`, `gender` copy over directly; `gender` is normalized to `"male"`, `"female"`, or `"non-binary"`
- `attributes` are applied to the base attribute map (falling back to defaults for any attribute not set); unknown attribute keys are silently ignored
- `traits` are resolved against the world's Trait entities and applied via the normal trait application pipeline (stat modifiers, starting items, unlocked abilities); `excludedBy` mutual-exclusion rules are bypassed for premades (the engine sets traits directly, so normally-conflicting traits can coexist)
- `portraitUrl` is used as-is (skipped portrait-generation AI task)

### 3. How the background texts reach the AI

The story AI sees one character background on each turn, opening turn included: the `Background:` line, set once at game start from the character's stored background. The same text is stored as the character's background memory.

Assuming the player does NOT customize, the stored background is:

| Condition | Stored background |
|-----------|-------------------|
| `generatedBackground` set | `generatedBackground` |
| else `backstory` set | `backstory` |
| else | `description` |

`description` is also the query that pulls world-lore memories into the opening-scene prompt. The selection popup shows `description` and `backstory`, never `generatedBackground`.

If the player DOES customize, all three are ignored. An AI-generated profile (seeded from the player's edits in the CreateCharacter screens) replaces them as the character's `Background:`.

### 4. NPC Removal

If authorized, the replaced NPC is removed as described above.

### 5. Party Join

The new player character is added to the game and appended to the party members.

## Interactions with Other Systems

| System | Interaction |
|--------|-------------|
| Character background AI | Only runs when the player hits "Customize" and "Generate" in character creation. When skipped, the character's `Background:` is taken from `generatedBackground`, else `backstory`, else `description` |
| Portrait generation AI | Skipped when `portraitUrl` is predefined |
| Trait application | Runs normally — stat modifiers, starting items, and unlocked abilities from `traits` are applied to the player |
| Starting items | Global `ItemSettings.startingItems` + trait-granted items still apply |
| Story starts | Premade characters are compatible with any story start; `startingPartyNPCs` on the story start is independent of `replacesNpc` |

## Cross-References

| Field | References |
|-------|------------|
| `attributes` keys | `AttributeSettings.attributeNames` (world setting) |
| `traits` | Trait ids |
| `replacesNpc` | NPC id |
| `worldVoiceId` | WorldVoice id |
