---
name: settings
description: Schema and rules for editing settings
context: fork
agent: settings
---

# Settings

Each settings group is its own component on the entity `world`: `get world` for the current values and versions, then `set world` with `{ <Component>: { <field>: value } }`. Given fields replace, the rest stay. `describe <Component>` shows the fields. Voice presets are separate `WorldVoice` entities (`find WorldVoice`, `create`, `set`).

## New Worlds Start Empty

A new world starts with every required setting at its emptiest value (empty text, 0, `false`, empty lists), and Voyage refuses to save it until the settings are filled. Fill every settings component before the first push. Beyond sensible values everywhere, Voyage requires:

- `SuccessLevelSettings`: at least two tiers, with `firstSuccessfulTierId` naming one of them
- `ItemSettings.tiers`: at least one item tier
- `RelationshipStages`: stages covering every score from -100 to 100, with no gaps
- `GameplayMusicSettings` (optional): when present, at least one track
- `ProgressionSettings`: `startingCharacterLevelUpRequirement`, `maxCharacterLevel`, the `...EveryLevels` and `...PerGrant` counts, `maxAttributeValue` and `locationDiscoveryXP` as positive whole numbers
- `CharacterCreationSettings.customizationEnabled` on, or at least one `PremadeCharacter`

## Power Level Framework

Characters progress through four power levels based on skill proficiency:

| Power Level | Skill Range | Experience |
|-------------|-------------|------------|
| I | 1-10 | Fails almost every roll - training arc |
| II | 10-30 | Fails most rolls - underdog experience |
| III | 30-40 | Succeeds most rolls - capable hero |
| IV | 40-60 | Succeeds almost always - master |

The balanced values below support this progression curve.

## Required Fields by Component

### AttributeSettings

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `startingAttributeValue` | `0` | Traits determine attributes, not point-buy |
| `startingAttributePoints` | `0` | No point allocation |
| `maxStartingAttribute` | `0` | No hard cap (traits handle limits) |
| `attributeBonusModifier` | `2.5` | Each attribute point = +2.5 to checks |
| `lowAttributeThreshold` | `8` | Below this grants weakness traits |

### SkillSettings

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `trainingCooldown` | `10` | Ticks between training opportunities |
| `skillBonusModifier` | `1` | Each skill level = +1 to checks |
| `maxSkillLevel` | `999` | Effectively uncapped |
| `maxSkillSuccessLevel` | `999` | Cap on the absolute contribution any single skill, attribute, ability, random roll, or context modifier can make to a success check |
| `startingXPToLevelUpSkill` | `50` | Fast early progression |
| `additionalXPRequiredPerSkillLevel` | `50` | Consistent XP increase per level |
| `baseXPFromSkillUpgrade` | `100` | Bonus XP when skills level up |
| `charXPPerSkillLevel` | `100` | Character XP from skill progression |
| `baseChanceToLearnNewSkill` | `1` | Use 1 if world allows learning new skills, 0 if fixed |
| `skillLearningBonusModifier` | `1` | Use 1 if world allows learning new skills, 0 if fixed |
| `xpFromNewSkill` | `200` | Character XP when learning a new skill |
| `newSkillGenerationEnabled` | `true` | Allow the AI to invent skills not in the config; `false` restricts characters to predefined skills |

#### skillXPRewards

| Field | Balanced Value |
|-------|----------------|
| `skillXPRewards.small` | `50` |
| `skillXPRewards.medium` | `100` |
| `skillXPRewards.large` | `150` |
| `skillXPRewards.huge` | `200` |

### LocationSettings

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `regionSize` | `100` | 100km regions. Every location's `x`/`y` must sit within half the region size of the origin (within 50km at the balanced value) |
| `simpleRadius` | `5` | Map radius of AI-generated locations |
| `complexRadius` | `10` | Other bound of the radius range for locations in AI-generated regions |
| `avgTravelDistance` | `40` | Default distance of a travel move and distance covered per turn |
| `minTravelDistance` | `20` | Encounter-free distance beyond the current location's edge |
| `regionLocationCount` | `0` | Designer defines per world |
| `newRegionGenerationEnabled` | `true` | AI pre-generates neighbouring regions; `false` keeps the world to authored regions |
| `encountersEnabled` | `false` | Enable random wilderness encounters during travel |
| `regionMapBorderFeatheringEnabled` | `false` | Feathered border / rounded frame treatment on region map images. Defaults to `false`; set `true` to enable |
| `imageVariants` | omit | Where LocationSettings has it. Other versions of location art by time of day or story state (see Image Variants) |

#### Image Variants

Day and night versions are built in and need no entry. Add a variant only for a lasting change that alters how many places look. A single place that changes once is a `location-image` trigger effect.

```typescript
{
  key: "[lowercase-slug]",              // "day" or "night" replaces that built-in; never "none"
  name: "[display name]",
  scope: "outdoor" | "all",             // Default "outdoor": skips enclosed places
  match: "all" | "any",                 // How the rules combine, default "all"; timeOfDay counts as one rule
  timeOfDay: ["dawn" | "morning" | "noon" | "afternoon" | "evening" | "night" | "midnight"],
  conditions: [[condition]],            // Trigger conditions that read the shared world (see the reference)
  description: "[what must be true]",   // The narrator judges it each turn
  promptGuidance: "[how the image differs from the base art]"
}
```

- Order is priority: the first variant that matches shows. Put rare, dramatic variants above common ones
- Use rules when a trigger condition can express it, `description` only when it takes judgement
- A variant with neither shows only while a `location-image-variant-set` trigger effect holds it
- Write `promptGuidance` as a visual change (light, weather, damage), never as story

### ItemSettings

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `startingItems` | `[]` | Starting items come from traits |
| `tiers` | per world | At least one tier; see Item Tiers below |
| `tierGenerationEnabled` | `true` | Let the AI classify and price the items it creates |
| `imageGenerationEnabled` | `true` | Generate images for items without an authored image |

#### Item Tiers

- One entry per rarity band, lowest to highest, keyed by a stable lowercase id
- `displayName` and `color`: distinct per tier
- `description`: what the tier means relative to this world; `rarityGuidance`: where and how often such items turn up
- `valueRange`: per-item value in `currencyName`; bands rise with the tier
- `generationAllowed: false` on the top tier, so only creator-placed items reach it
- `bonusPolicy.initialMaximumPicks`: rises with the tier; add `refinedMaximumPicks` only on tiers whose gear should grow through play; `allowedBonuses` only to fence AI bonuses to specific targets (Resource / Skill ids, attribute names, `damage` / `armor`)

### CombatSettings

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `tierXPRewards` | see table below | XP for defeating an NPC, keyed by tier, scaled ±10% per level of difference between NPC and player |
| `abilityTiers` | per world | Optional tiers for AI-learned abilities (`{ id, name, cooldown, bonus, guidance }`); include with `defaultTierId` when learned abilities should vary in strength |
| `defaultTierId` | per world | With `abilityTiers`: the `id` of the everyday tier |
| `abilityLearningInterval` | omit | Turns between a character's learned abilities; set only when it should differ from `abilityCooldown`, which it falls back to |
| `abilityCooldown` | `0` | Cooldown for AI-learned abilities when no `abilityTiers` are set; does not affect predefined abilities |
| `abilityBonus` | `10` | Bonus for AI-learned abilities when no `abilityTiers` are set; does not scale predefined abilities |
| `npcDailyHealingAmount` | `999` | NPCs fully heal daily |

#### tierXPRewards

| Field | Balanced Value |
|-------|----------------|
| `tierXPRewards.trivial` | `50` |
| `tierXPRewards.weak` | `100` |
| `tierXPRewards.average` | `200` |
| `tierXPRewards.strong` | `300` |
| `tierXPRewards.elite` | `400` |
| `tierXPRewards.boss` | `800` |
| `tierXPRewards.mythic` | `2000` |

### OtherSettings (NPC health)

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `npcHealthPerLevel` | `10` | NPC HP per level |
| `npcMinHealth` | `0` | NPC base HP; below 1 counts as 1 |
| `alwaysRunNPCIntents` | `false` | NPCs decide actions only on combat turns; `true` runs NPC intents every turn |

> Player HP scaling lives on the health `Resource` (`isHealth: true`; its `maxValue` and `gainPerLevel`), not in `OtherSettings`. See the ai-instructions skill for the Resource fields.

### ProgressionSettings

Required. Character XP and level-up configuration lives here.

| Field | Balanced Value | Notes |
|-------|----------------|-------|
| `startingCharacterLevelUpRequirement` | `500` | Base XP for first level |
| `extraRequiredXPPerCharacterLevel` | `100` | +100 XP per level; `0` = flat curve (only field allowed to be 0) |
| `maxCharacterLevel` | `999` | Effectively uncapped |
| `abilityPointEveryLevels` | `1` | Grant ability points every N levels |
| `abilityPointsPerGrant` | `1` | Ability points per grant (1/1 = one per level) |
| `attributePointEveryLevels` | `5` | Grant attribute points every N levels |
| `attributePointsPerGrant` | `1` | Attribute points per grant |
| `maxAttributeValue` | `999` | Cap on attributes raised by spending points |
| `traitPickEveryLevels` | `10` | Grant trait picks every N levels |
| `traitPicksPerGrant` | `1` | Trait picks per grant |
| `locationDiscoveryXP` | `10` | XP per party member on first entering an area |
| `levelUpTraitPool` | `[]` | Trait ids offered on level-up picks (`find Trait`). **Empty means no trait picks are ever granted** (see the traits skill) |
| `milestoneTitles` | defaults | `{ levelGranted, title }[]`: titles granted when a level is hit exactly; levels unique positive integers, titles non-blank |

All numeric fields must be positive whole numbers except `extraRequiredXPPerCharacterLevel` (non-negative).

## World-Specific Fields

These must be configured per-world:

| Field | Guidance |
|-------|----------|
| `AttributeSettings.attributeNames` | Thematic attribute names for the world |
| `AttributeSettings.lowAttributeTraits` | See lowAttributeTraits format below |
| `AttributeSettings.attributeStatModifiers` | Only where narratively sensible. `{ "[attribute name]": [{ "variable": "[Resource id]", "amount": [per point] }] }`; `variable` is the Resource id, never its name |
| `AttributeSettings.attributeDamageModifiers` | Optional. Per-point % bonus to outgoing damage, keyed by attribute. Positive values only |
| `AttributeSettings.attributeDamageReductionModifiers` | Optional. Per-point % reduction to incoming damage, keyed by attribute. Positive values only |
| `SkillSettings.skillTypeDifficultyBonus` | Always include `"none": 0`, others creative |
| `ItemSettings.currencyName` | Thematic currency name |
| `ItemSettings.itemCategories` | Always include `"Armor"`, `"Consumable"`, plus world-specific |
| `ItemSettings.itemSlots` | World-specific |
| `CombatSettings.damageTypes` | Types that fit world theme |
| `CombatSettings.damageTypePresentation` | Required (use `{}` for none). Keyed by damage type, each entry `{ emoji }` sets the emoji shown for that damage type in the UI. Emoji characters only, no text |
| `OtherSettings.visualNovelModeByDefault` | Optional. `true`/`false` sets visual novel mode once when a player first enters the game. Leave unset to let each player's own device preference decide |
| `CharacterCreationMusic.value` | Optional. `"fantasy"` or `"nonfantasy"` background music for the character-creation screen. Defaults to `"fantasy"`. Ignored when `GameplayMusicSettings` is set |
| `ImageModelSource.value` | Optional. Pins which platform-provided image model renders all generated images (portraits, location/area images, region maps) while editing the world; games created from it start with this as their default but can pick their own. One of `falai-gpt-image-2-5-flare-low`, `falai-gpt-image-2-5-flare-medium`, `google-nano-banana-lite`, `google-nano-banana-pro`, `falai-nano-banana-3`, `falai-flux-2-dev`. Omit to use the platform default |
| `WorldVoice` entities | Optional. Reusable voice presets (see WorldVoice below) that NPCs and premade characters reference by `worldVoiceId` |
| `SuccessLevelSettings` | Required: the world's outcome ladder as named score bands with narration notes; `firstSuccessfulTierId` marks where failure turns into success. Start from the stock ladder in the reference (Critical Failure through Critical Success) and keep it unless the world wants different outcomes. Trigger `action-success-level` conditions name tiers by their `name` |

## WorldVoice

Optional voice presets, one entity each. Each preset pairs a display name (`Name.name`, the `Name` component on the same entity) with one of the character voice tags (`voiceTag`), plus optional delivery `instructions`, a `speed`, and audio `effects`. NPCs and premade characters point at a preset with `worldVoiceId`, which holds the preset's entity id. Set `exposeInCharacterCreation: true` on presets players may pick for their own character at character creation; presets without it can still be assigned to NPCs and premades. Give a preset `tags` (short phrases matching gender, NPC type names or visual traits) when NPCs the story creates should pick it up automatically; untagged presets are only assigned by hand.

`effects` is a partial object of sub-effects (`pitch`, `reverb`, `echo`, `eq`, `distortion`, `output`), each with an `enabled` flag plus its own parameters. Omit any sub-effect you do not use. The engine trims names and tags and clamps out-of-range values (speed to 0.5-2, pitch to -12..12 semitones, mixes to 0-1, and so on), and the catalog size is capped, so keep the list to voices the world actually uses.

## lowAttributeTraits Format

Each entry follows this structure: **"You have a weak [domain]. [What skill types this affects]. [Effect on learning and usage]."**

- Sentence 1: State the weakness plainly ("You have a weak X")
- Sentence 2: Name the skill types powered by this attribute and state the consequence
- Sentence 3: Describe the practical effect on learning and reliability
- Reference skill/ability type names, not individual skill names
- Not every attribute needs an entry; omit attributes where a low value doesn't make narrative sense

## Reference

For detailed documentation, see [settings-reference.md](references/settings-reference.md).
