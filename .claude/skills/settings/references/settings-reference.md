# Settings Reference

Every settings group is its own component on the entity `world` (`get world`, `set world`). Voice presets are `WorldVoice` entities. `describe <Component>` gives the field schema; this file describes what each field does.

### Legend

- ✅ **Predefine-able**: Can be set in config, used directly
- ⚠️ **Calculated default**: Has fallback logic if not predefined

## AttributeSettings

| Field | | Notes |
|-------|---|-------|
| `attributeNames` | ✅ | Thematic attribute names for the world |
| `startingAttributeValue` | ✅ | Base attribute value (balanced: 0) |
| `startingAttributePoints` | ✅ | Points to allocate at creation (balanced: 0) |
| `maxStartingAttribute` | ✅ | Hard cap at creation (balanced: 0) |
| `attributeBonusModifier` | ✅ | Multiplier for attribute bonus to checks (balanced: 2.5) |
| `lowAttributeThreshold` | ✅ | Below this grants weakness traits (balanced: 8) |
| `lowAttributeTraits` | ✅ | Weakness descriptions keyed by attribute (required; use `{}` for none) |
| `attributeStatModifiers` | ✅ | Keyed by attribute name; each a list of `{ variable, amount }`: `variable` is a Resource id (`find Resource`), `amount` the bonus to that resource's max and value per attribute point (required; use `{}` for none). Character creation looks the resource up by id |
| `attributeDamageModifiers` | ✅ | Optional. Per-point % bonus to OUTGOING damage, keyed by attribute. Use positive values; negative values are ignored |
| `attributeDamageReductionModifiers` | ✅ | Optional. Per-point % reduction to INCOMING damage, keyed by attribute. Use positive values; negative values are ignored |

## SkillSettings

| Field | | Notes |
|-------|---|-------|
| `trainingCooldown` | ✅ | Ticks between training (balanced: 10) |
| `skillBonusModifier` | ✅ | Multiplier for skill level to checks (balanced: 1) |
| `maxSkillLevel` | ✅ | Maximum skill level (balanced: 999) |
| `maxSkillSuccessLevel` | ✅ | Maximum absolute contribution any single skill, attribute, ability, random roll, or context modifier can make to a success check (balanced: 999) |
| `startingXPToLevelUpSkill` | ✅ | XP for first skill level (balanced: 50) |
| `additionalXPRequiredPerSkillLevel` | ✅ | Additional XP per level (balanced: 50) |
| `baseXPFromSkillUpgrade` | ✅ | Bonus XP on skill level-up (balanced: 100) |
| `charXPPerSkillLevel` | ✅ | Character XP from skill progression (balanced: 100) |
| `baseChanceToLearnNewSkill` | ✅ | Learning success rate 0-1 (balanced: 1) |
| `skillLearningBonusModifier` | ✅ | Attribute contribution to learning (balanced: 1) |
| `xpFromNewSkill` | ✅ | Character XP awarded when learning a new skill (balanced: 200) |
| `skillTypeDifficultyBonus` | ✅ | Bonus by skill type; a type missing from the record counts as 0 |
| `skillXPRewards` | ✅ | XP amounts by impact size: `small` (balanced: 50), `medium` (100), `large` (150), `huge` (200) |
| `newSkillGenerationEnabled` | ✅ | Allow AI to invent skills beyond the config (default: true) |

## LocationSettings

| Field | | Notes |
|-------|---|-------|
| `regionSize` | ✅ | Region size in km (balanced: 100). Location x/y must stay within half this value of the origin; farther placements are flagged as off the map |
| `simpleRadius` | ✅ | Map radius of AI-generated locations (balanced: 5) |
| `complexRadius` | ✅ | Other bound of the radius range for locations in AI-generated regions (balanced: 10) |
| `regionLocationCount` | ✅ | Locations per region (world-specific) |
| `avgTravelDistance` | ✅ | Default distance of a travel move and distance covered per turn (balanced: 40) |
| `minTravelDistance` | ✅ | Encounter-free distance beyond the current location's edge (balanced: 20) |
| `newRegionGenerationEnabled` | ✅ | Whether the engine pre-generates adjacent regions as players approach boundaries (default: true). Set false to keep the world bounded to predefined regions only |
| `encountersEnabled` | ✅ | Whether random wilderness encounters can interrupt travel between locations (default: false) |
| `regionMapBorderFeatheringEnabled` | ✅ | Whether region map images use the feathered border and rounded frame treatment (default: false) |
| `imageVariants` | ✅ | Where LocationSettings has it. Alternate versions of location and area art, in priority order. See Image Variants |

### Image Variants

At most 12 entries. The first variant in the list that matches is shown; when none does, the base image is. The built-in `night` (evening, night, midnight) and `day` (dawn to afternoon) come after the listed ones, unless an entry with that key replaces them.

| Field | | Notes |
|-------|---|-------|
| `key` | ✅ | Lowercase letters, digits, `-` and `_`, starting with a letter or digit; unique. `none` is reserved |
| `name` | ✅ | Display name. Stands in for `promptGuidance` when a variant other than day and night has none |
| `enabled` | ⚠️ | Default `true` |
| `scope` | ⚠️ | `outdoor` (default) skips places whose `outdoor` is `false`; `all` applies everywhere |
| `match` | ⚠️ | `all` (default) or `any` of the rules. The whole `timeOfDay` list counts as one rule |
| `timeOfDay` | ✅ | Times the variant matches, each at most once |
| `conditions` | ✅ | At most 8 conditions in the trigger format (see below) |
| `description` | ✅ | What must be true in the story. The narrator judges it each turn; enough on its own, whatever the rules say. At most 6 enabled variants may have one |
| `promptGuidance` | ✅ | How the image differs from the base art |
| `autoGenerate` | ⚠️ | Default `true`. `false` limits the variant to places with a `manual` image |

**Conditions:** `game-tick`, `day`, `time-of-day`, `party-realm`, `party-region`, `party-location`, `party-area`, `story-start`, `quest-status`, `narrative-event-status`, `read-string`, `read-number`, `read-boolean`, `read-array`. Voyage refuses every other type and the `regex` operator, since a variant reads the shared world and not the story text, an NPC or one player.

**Showing and drawing:** a `location-image-variant-set` trigger effect wins over every rule until `location-image-variant-clear`. A place can override each variant (see the locations reference). New versions are drawn only when the game's host has turned that on, and for `outdoor` variants only at places marked `outdoor: true` or with the variant set to `auto`; versions that already exist, and `manual` images, show to everyone. The built-in day and night skip a location whose image a trigger changes with `location-image`, unless they have guidance.

## ItemSettings

| Field | | Notes |
|-------|---|-------|
| `currencyName` | ✅ | Thematic currency name (world-specific) |
| `startingItems` | ✅ | Items at character creation (balanced: `[]`). Each `{ item, quantity }`: `item` is an `ItemDefinition` id |
| `itemCategories` | ✅ | Item categories; `ItemDefinition.category` names one |
| `itemSlots` | ✅ | Each `{ slot, category, quantity }`: slot name, a category from `itemCategories`, max items in the slot |
| `tiers` | ✅ | Required. The world's item tiers, keyed by a stable tier id (lowercase letters, digits, `_` or `-`, starting with a letter). Items name a tier by this id. See Item Tiers |
| `tierGenerationEnabled` | ⚠️ | Whether the AI assigns tiers and estimated values to items it creates (default: true). A player's own item-tier preference takes precedence. Off, the AI keeps creating items without tiers or values; authored tiers stay |
| `imageGenerationEnabled` | ✅ | Whether the engine generates images for items that have no authored image (default: true). A player's own item-image preference takes precedence |

### Item Tiers

Each entry of `ItemSettings.tiers`:

| Field | | Notes |
|-------|---|-------|
| `displayName` | ✅ | Player-facing tier name shown with the item; distinct across tiers |
| `color` | ✅ | Six-digit hex color shown with the item; visually distinct across tiers |
| `description` | ✅ | What items of this tier are, relative to the world. The AI receives it when classifying and creating items |
| `rarityGuidance` | ✅ | How available items of this tier are and where they turn up. The AI receives it |
| `generationAllowed` | ✅ | Whether the AI may assign this tier to new items. `false` keeps the tier for creator-placed items only |
| `valueRange` | ✅ | `{ min, max }`: whole-number value per item in world currency. An item's `estimatedValue` sits inside it; AI-assigned values are clamped into it |
| `bonusPolicy` | ✅ | Optional limits on AI-generated and refined bonuses for items of this tier (below) |

| `bonusPolicy` field | | Notes |
|-------|---|-------|
| `initialMaximumPicks` | ⚠️ | Most bonus picks a newly generated equippable item of this tier can carry. When omitted: 2 for a tier with id `artisan`, 3 for `special`, 4 for `legendary`, otherwise 1 |
| `refinedMaximumPicks` | ✅ | Turns on refinement for this tier: an owned equippable item can gain one bonus pick at a time through play, up to this total, with at most two picks per bonus type. At least `initialMaximumPicks`. Needs `generationAllowed` and tier generation on. Omitted = no refinement |
| `allowedBonuses` | ✅ | Optional allow-list of at most 100 `{ type, variable, min?, max? }`, `max` no lower than `min`. Generated and refined bonuses must match an entry's type and target, with a per-pick value inside `min`/`max` when set. `variable` follows the item bonus rules: a Resource id, a Skill id, an attribute name, or `damage` / `armor` |

A pick is one bonus entry; the engine merges picks with the same type and target into one entry and records the count in the bonus's `pickCount`. Bonuses that don't fit the policy are dropped from generated items. Non-equippable items get no bonuses. Authored items keep exactly what the creator wrote.

## CombatSettings

| Field | | Notes |
|-------|---|-------|
| `tierXPRewards` | ✅ | XP for defeating an NPC, keyed by NPC tier: `trivial`, `weak`, `average`, `strong`, `elite`, `boss`, `mythic`. Each player receives the tier's XP × (1 + 0.1 × (NPC level − player level)), rounded, at least 1: +10% per level the NPC is above the player, −10% per level below. An NPC without a tier pays the `average` reward |
| `abilityTiers` | ✅ | Tiers for AI-learned abilities, each `{ id, name, cooldown, bonus, guidance? }`: unique id and name, cooldown in whole turns, bonus to skill checks (at most `maxSkillSuccessLevel`), and guidance on when the tier fits. When a character learns an ability, the AI picks a tier using the guidance and the significance of the event, and the ability gets that tier's fixed cooldown and bonus. Requires `defaultTierId` |
| `defaultTierId` | ✅ | `id` of the tier used when the AI is unsure or names a tier that doesn't exist. Requires `abilityTiers` |
| `abilityLearningInterval` | ⚠️ | Minimum turns between a character's learned abilities. Falls back to `abilityCooldown` when unset |
| `abilityCooldown` | ✅ | Without valid `abilityTiers` / `defaultTierId`, the cooldown of every AI-learned ability (one Standard tier). Also the learning interval when `abilityLearningInterval` is unset. Does NOT affect predefined abilities (balanced: 0) |
| `abilityBonus` | ✅ | Without valid `abilityTiers` / `defaultTierId`, the bonus of every AI-learned ability (one Standard tier, capped at `maxSkillSuccessLevel`). Does NOT scale predefined abilities, which use their own authored bonus (balanced: 10) |
| `npcDailyHealingAmount` | ✅ | NPC healing per day (balanced: 999) |
| `damageTypes` | ✅ | Available damage types (world-specific). Use lowercase ASCII: matching against vulnerabilities/resistances/immunities is case-sensitive and unnormalized, so "Fire" ≠ "fire" and mismatches fail silently |
| `damageTypePresentation` | ✅ | UI presentation keyed by a `damageTypes` entry (required; use `{}` for none). Each `{ emoji }`: emoji shown next to the damage type in combat UI. Emoji characters only; text is rejected |

## OtherSettings

| Field | | Notes |
|-------|---|-------|
| `npcHealthPerLevel` | ✅ | NPC HP per level (balanced: 10) |
| `npcMinHealth` | ✅ | NPC base HP (balanced: 0) |
| `visualNovelModeByDefault` | ✅ | Applied once when a player first enters the game; unset lets the player's own device preference decide |
| `alwaysRunNPCIntents` | ✅ | `true` or unset: NPCs decide their actions every turn. `false`: NPCs decide actions only on combat turns. Fixed for a game once it starts; a game that started combat-only stays that way, and the platform can start a game combat-only even when the world says `true` |

Player HP scaling lives on the health `Resource` (`isHealth: true`): `maxValue` is the level-1 maximum and `gainPerLevel` is the per-level growth. See the Resource fields in the ai-instructions reference.

## ProgressionSettings

Required. Controls character XP, level-ups, and what each level-up grants. Validation surfaces errors for bad values; if an invalid value slips into a saved config anyway, the engine silently falls back to that field's default when the game loads.

| Field | | Notes |
|-------|---|-------|
| `startingCharacterLevelUpRequirement` | ✅ | XP required to reach level 2 (balanced: 500) |
| `extraRequiredXPPerCharacterLevel` | ✅ | Additional XP added per subsequent level; 0 = flat curve (balanced: 100) |
| `maxCharacterLevel` | ✅ | Leveling stops at this level (balanced: 999) |
| `abilityPointEveryLevels` | ✅ | Grant ability points every N levels (balanced: 1) |
| `abilityPointsPerGrant` | ✅ | Ability points per grant (balanced: 1) |
| `attributePointEveryLevels` | ✅ | Grant attribute points every N levels (balanced: 5) |
| `attributePointsPerGrant` | ✅ | Attribute points per grant (balanced: 1) |
| `maxAttributeValue` | ✅ | Cap on any attribute raised by spending points (balanced: 999) |
| `traitPickEveryLevels` | ✅ | Grant trait picks every N levels (balanced: 10) |
| `traitPicksPerGrant` | ✅ | Trait picks per grant (balanced: 1) |
| `locationDiscoveryXP` | ✅ | XP each party member gains on first entering an area (balanced: 10) |
| `levelUpTraitPool` | ✅ | `Trait` ids offered on level-up trait picks (balanced: `[]`) |
| `milestoneTitles` | ✅ | Titles granted at exact levels, each `{ levelGranted, title }`: level at which the title is granted (unique positive integer) and the displayed title (non-blank). Balanced: Initiate@1, Adept@10, Veteran@20, Expert@30, Master@40, Legend@50 |

### XP Curve

Reaching level 2 requires `startingCharacterLevelUpRequirement` XP; each later level adds `extraRequiredXPPerCharacterLevel` on top of the previous requirement (`0` gives a flat curve — the only field allowed to be 0). Leveling stops entirely at `maxCharacterLevel`.

### XP Sources

Characters gain XP from quest completion, major story events (party-wide), skill level-ups, and location discovery — every party member gains `locationDiscoveryXP` the first time the party enters each area (scaled up in NG+).

### Level-Up Grants

On each level-up, the new level L is checked against each grant interval:

- If L is a multiple of `abilityPointEveryLevels`, grant `abilityPointsPerGrant` ability points. The defaults (1/1) reproduce the classic one-ability-point-per-level behavior.
- If L is a multiple of `attributePointEveryLevels`, grant `attributePointsPerGrant` attribute points — capped so banked points never exceed what could still be spent under `maxAttributeValue`.
- If L is a multiple of `traitPickEveryLevels`, grant `traitPicksPerGrant` trait picks — capped by how many eligible pool traits remain.

### Spending Points and Picks

Players spend attribute points in the Stats tab (batch spend; the spend is rejected if any attribute would exceed `maxAttributeValue`), unlock traits from `levelUpTraitPool` in the Traits tab (the offered list is filtered by trait requirements, unlockedBy, and excludedBy; effects apply immediately, just like starting traits), and choose a displayed title.

**GOTCHA**: an empty `levelUpTraitPool` (the default) means no trait picks are ever granted, regardless of `traitPickEveryLevels`. See the traits skill for authoring the pool traits themselves.

### Milestone Titles

Titles are granted only when a level is hit exactly — a skipped milestone level is not back-granted later. A newly earned title is auto-selected and the player is prompted about it. Removing a title from the config retroactively hides it from players who already earned it. `levelGranted` values must be unique positive integers and titles must be non-blank.

### Constraints

Every numeric field must be a positive whole number, except `extraRequiredXPPerCharacterLevel` which may be 0 (non-negative). `levelUpTraitPool` entries must be ids of existing traits.

## CharacterCreationMusic

| Field | | Notes |
|-------|---|-------|
| `value` | ✅ | Background music played on the character-creation screen: `'fantasy'` (the default) or `'nonfantasy'`. Ignored when `GameplayMusicSettings` is set |

## ImageModelSource

| Field | | Notes |
|-------|---|-------|
| `value` | ✅ | Image model used for every generated image (portraits, location/area images, region maps). One of: `falai-gpt-image-2-5-flare-low`, `falai-gpt-image-2-5-flare-medium`, `google-nano-banana-lite`, `google-nano-banana-pro`, `falai-nano-banana-3`, `falai-flux-2-dev` |

Optional; pins which image-generation model renders the world's images while editing it. Games created from the world start with this choice as their default, but each game can be created with its own image-model selection. Leave it unset (or set to an unrecognized name) to fall back to the platform default model.

## WorldVoice

One entity per voice preset; NPCs and premade characters reference it by id in `worldVoiceId`.

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name shown to players, in the `Name` component on the same entity (required) |
| `voiceTag` | ✅ | One of the character voice tags (trimmed). Picks the base voice |
| `instructions` | ✅ | Free-text delivery guidance layered on the base voice |
| `speed` | ✅ | Playback speed; clamped to 0.5-2, omit for the base voice default |
| `effects` | ✅ | Audio effects chain; omit any sub-effect you do not use (see below) |
| `exposeInCharacterCreation` | ✅ | `true` lets players pick this preset for their own character at character creation. NPC and premade assignment works either way |
| `tags` | ✅ | Descriptive phrases for automatic voice matching (trimmed). When the story creates a new NPC that hasn't spoken yet, the engine gives it the preset whose tags all appear, words in order, in the NPC's gender, type name, its NPC type's `tags`, or its visual tags; the base voice must also suit the NPC (no male/female conflict, child voices only for children). Among several matches, the most tags wins, then the preset fewest NPCs already use, then catalog order. Presets without tags never match automatically |

| Sub-effect | Fields | Ranges |
|-----------|--------|--------|
| `pitch` | `enabled`, `semitones` | -12..12 semitones |
| `reverb` | `enabled`, `space` (`room` / `hall` / `cavern`), `mix` | mix is the wet/dry balance 0-1 |
| `echo` | `enabled`, `delayMs`, `feedback`, `mix` | delayMs 40-1000, feedback 0-0.85, mix 0-1 |
| `eq` | `enabled`, `highPass` / `lowPass` (`enabled`, `frequency`), `lowShelf` / `highShelf` (`enabled`, `frequency`, `gainDb`), `bell1` / `bell2` (`enabled`, `frequency`, `gainDb`, `q`) | Six fixed bands: cuts outside, shelves inside, two bells in the middle. Band gainDb -15..15, q 0.3-8 |
| `distortion` | `enabled`, `drive` | 0 (clean) to 1 |
| `output` | `enabled`, `gainDb`, `compressor` | gainDb -12..12 |

Only presets with `exposeInCharacterCreation: true` appear as choices when players build their own character.

The engine sanitizes every preset on load: the name and `voiceTag` are trimmed, `speed` and every effect parameter are clamped into the ranges above, a missing or non-numeric parameter falls back to its default rather than failing, and an effect with `enabled: false` is kept but inactive. The catalog size is capped, so keep it to voices the world actually uses.

## SuccessLevelSettings

Required.

| Field | | Notes |
|-------|---|-------|
| `firstSuccessfulTierId` | ✅ | `id` of the lowest tier that counts as a success; it and every higher band succeed |
| `tiers` | ✅ | Contiguous whole-number score bands; list order does not matter, bands do |
| `tiers[].id` | ✅ | Unique key, referenced by `firstSuccessfulTierId` |
| `tiers[].name` | ✅ | Player-facing outcome name, unique ignoring case and surrounding spaces. `action-success-level` trigger conditions name tiers by this |
| `tiers[].minScore` | ✅ | Lowest adjusted score in the band; omitted only on the lowest tier |
| `tiers[].maxScore` | ✅ | Highest adjusted score in the band; omitted only on the highest tier. The next tier starts one point higher |
| `tiers[].prompt` | ✅ | Narration note for this outcome; `{{characterName}}` is replaced with the acting character's name |
| `tiers[].imageUrl` | ✅ | Optional image shown with the result, on official Latitude image hosting |

The success ladder turns a player's skill-check score into a named outcome. The score (see Skill Check Formula) is adjusted down by 2 per 10 character levels, and the tier whose band contains the adjusted score is the outcome. The tier's `name` is the success level shown to players and recorded on the action, and its `prompt` is the note the narrator receives for that action. Simple actions (no check needed) and impossible actions do not use the ladder. NPC actions never use it either; they keep the engine's fixed bands (see NPC Success Rolls).

Every tier from `firstSuccessfulTierId` upward is a success; tiers below it are failures. Successful tiers also carry a strength from 0 (the first successful tier) to 1 (the highest tier), spaced evenly across the successful tiers; a ladder with a single successful tier gives it full strength. Strength is what combat reads:

| Action | Effect of a successful tier with strength `s` |
|---|---|
| Attack or heal | Base damage `8 + 20 × s` (rounded), before the level bonus and the usual multipliers. A simple action uses 16. Failures deal nothing |
| Evade or defend | Incoming damage reduced by `0.5 + 1.6 × s`, capped at 1.0, so any success from roughly a third of the way up the successful tiers fully nullifies the hit. A simple action fully nullifies |
| preventAttack or subdue | Full effect on any success |
| Buff | Buff potency `0.2 + 0.8 × s`; the damage boost granted by a buff intent is `0.1 + 0.4 × s` |
| Combat conflict | When a player's defend or evade contests an NPC attack, a player success with strength 0.5 or more turns the NPC's attack into a failure; a weaker success limits it to mixed results |

The highest tier is the critical outcome; the lowest failing tier is the critical failure.

Bands are whole numbers and contiguous: each tier starts one point above the previous tier's `maxScore`, with no gaps or overlaps, only the lowest tier omits `minScore`, and only the highest tier omits `maxScore`. Ids are unique, and names are unique ignoring case and surrounding spaces. During play the engine falls back to the stock ladder in place of a ladder that breaks these rules; an authored world must carry a valid ladder of its own.

Stock ladder:

| Tier | `id` | Band | Outcome |
|---|---|---|---|
| Critical Failure | `critical-failure` | up to -66 | failure |
| Failure | `failure` | -65 to -51 | failure |
| Mixed Results | `mixed-results` | -50 to -26 | success, strength 0 (first successful tier) |
| Basic Success | `basic-success` | -25 to -1 | success, strength 0.25 |
| Success | `success` | 0 to 24 | success, strength 0.5 |
| Great Success | `great-success` | 25 to 49 | success, strength 0.75 |
| Critical Success | `critical-success` | 50 and up | success, strength 1 |

Renaming a tier changes what `action-success-level` conditions must name; a condition naming a tier the ladder no longer has stays inactive (see the triggers reference).

## Skill Check Formula

```
successScore = totalBonus - totalDifficulty
adjustedScore = successScore - floor(characterLevel / 10) * 2   (placed on the success ladder)

totalBonus = floor(randomBonus + skillBonus + attributeBonus + abilityBonus + contextModifiers)
totalDifficulty = taskDifficulty + skillTypeDifficultyBonus[skill type]

Where:
  skillBonus = skillBonusModifier * effectiveSkillLevel
  attributeBonus = (effectiveAttribute - 10) * attributeBonusModifier
```

The attribute is the one linked by the relevant skill, taken from the world's skill definition or, failing that, the character's own skill entry. The link resolves against the character's attributes by exact key first, then ignoring case and spacing. A skill whose attribute matches none of the character's attributes contributes no attribute bonus at all.

## Combat Balance System

### Player HP Formula

```
Player HP at level L = health Resource maxValue
                     + gainPerLevel × (L - 1)
                     + milestoneHealthBonus
```

Where `milestoneHealthBonus = floor(L / 5) × 5`. `maxValue` is level-1 HP; `gainPerLevel` accrues from level 2 onward.

Example at level 20 with balanced values (maxValue=80, gainPerLevel=10):
- Base: 80 + (10 × 19) = 270
- Milestone: floor(20/5) × 5 = 20
- Total: 290 HP

### Player Damage Formula

```
Player DPR = 16.4 + (2.5 × level) + milestoneDamageBonus
```

Where `milestoneDamageBonus = floor(level / 5) × 2`

NPC damage scales more simply: **+2.0 per level** with no milestone bonuses. So a high-level player out-scales an equal-level NPC slightly (2.5/level + milestones vs. a flat 2.0/level).

These are engine constants, not configurable. They determine how fast players deal damage at each level.

### NPC HP Formula

```
NPC HP = (npcHealthPerLevel × level + npcMinHealth) × tierHPModifier × healthMultiplier × difficultyHealthMultiplier
```

When an NPC has no authored `hpMax`, this is derived live whenever it's needed (not frozen at world load), so HP always reflects the game's current difficulty. An authored `hpMax` on an NPC with an authored `level` is used exactly as written; on a level-less NPC it only guarantees a minimum. See the npcs reference for details.

| Tier | HP Modifier |
|------|-------------|
| trivial | 0.15 |
| weak | 0.5 |
| average | 1.0 |
| strong | 1.25 |
| elite | 1.5 |
| boss | 1.7 |
| mythic | 1.85 |

### NPC Tier Damage Modifiers

Each tier also scales NPC damage output (engine constants, not configurable):

| Tier | Damage Modifier |
|------|-----------------|
| trivial | 0.65 |
| weak | 0.8 |
| average | 1.0 |
| strong | 1.12 |
| elite | 1.25 |
| boss | 1.4 |
| mythic | 1.55 |

### Milestone Bonuses

Players receive milestone bonuses every 5 character levels (engine constants):

| Milestone | HP Bonus | Damage Bonus |
|-----------|----------|--------------|
| Every 5 levels | +5 HP | +2 damage |

Example at level 25: 5 milestones = +25 HP, +10 damage on top of per-level scaling.

### Difficulty Multipliers

NPC stats scale by encounter difficulty (engine constants, not configurable):

| Difficulty | NPC Damage | NPC Health |
|------------|------------|------------|
| very easy | 0.7× | 0.5× |
| easy | 0.85× | 0.75× |
| medium | 1.0× | 1.0× |
| hard | 1.15× | 1.25× |
| very hard | 1.3× | 1.5× |

### Level-Differential Damage Reduction

When an attacker hits a target that is a **higher level than themselves**, outgoing damage is reduced. Each level of difference adds less than the last (5% for the first, diminishing by 10% per step), and the total plateaus at 27.5% once the gap reaches 10 levels.

| Levels target is above attacker | Damage reduction |
|---|---|
| 1 | 5.0% |
| 2 | 9.5% |
| 3 | 13.5% |
| 4 | 17.0% |
| 5 | 20.0% |
| 6 | 22.5% |
| 7 | 24.5% |
| 8 | 26.0% |
| 9 | 27.0% |
| 10+ | 27.5% (max) |

Hitting a target at the same or lower level applies no reduction.

### Impact

Every attack carries an impact value (100 = normal): 50-200 for player actions, 0-200 for NPC intents. The AI assigns it per attack based on how the action is described. It multiplies damage by `impact / 100`.

| Impact | Multiplier |
|---|---|
| 50 | 0.5× |
| 100 | 1.0× |
| 150 | 1.5× |
| 200 | 2.0× |

### Evasion

A character that takes a **defend / evade action on a turn** reduces the incoming damage of attacks against them that turn. For players the reduction is `0.5 + 1.6 × strength` of the resolved success tier, capped at 1.0 (see SuccessLevelSettings); a reduction of 1.0 fully nullifies the hit (it lands but deals 0), and a failed roll gives no reduction. This is an active, per-turn choice driven by the defend roll, not a passive stat.

### NPC Success Rolls

An NPC attack's success level is fixed RNG each turn (NPCs have no skills or attributes to roll). NPC rolls use the engine's own fixed bands and names, independent of the world's `successLevelSettings`. An NPC's or NPC type's `successBonus` shifts the roll; these chances hold at 0:

| Outcome | Chance |
|---|---|
| critical success | 10% |
| great success | 20% |
| success | 40% |
| basic success | 30% |

Without a negative `successBonus`, an NPC attack drops below "basic success" only through **combat conflict**: when a player's defend or evade action succeeds against it, the attacking NPC's outcome is degraded. A player success with strength 0.5 or more (Success or better on the stock ladder) turns the NPC's attack into a failure; a weaker success limits it to mixed results. The conflict only touches the contested NPC intent, so an NPC's other actions that turn resolve normally.

### Encounter Health Budget

The engine targets **3.5 rounds** to kill (TTK) when sizing encounters:

```
Encounter HP Budget = 3.5 × (1 + (effectivePartySize − 1) × 0.55) × playerExpectedDPR
```

Where `effectivePartySize = playerCount + (npcAllyCount × 0.7)`

NPC allies count at 70% effectiveness. This determines total enemy HP the engine distributes across NPCs in a generated encounter.

## Skill XP Requirements

```
XP to reach skill level N = startingXPToLevelUpSkill + (N - 1) * additionalXPRequiredPerSkillLevel
```

With balanced values (50/50):
- Level 1: 50 XP
- Level 10: 500 XP
- Level 30: 1,500 XP

## Character Level XP Requirements

Both fields live in `progressionSettings`:

```
XP to reach character level N = startingCharacterLevelUpRequirement + (N - 2) * extraRequiredXPPerCharacterLevel
```

With balanced values (500/100):
- Level 2: 500 XP
- Level 5: 800 XP
- Level 10: 1,300 XP

Leveling stops at `maxCharacterLevel`.

## Power Level Success Rates

| Power Level | Skill Range | vs Medium (30) | vs Hard (60) |
|-------------|-------------|----------------|--------------|
| I | 1-10 | Fails most | Fails almost all |
| II | 10-30 | Sometimes | Rarely |
| III | 30-40 | Usually | Sometimes |
| IV | 40-60 | Almost always | Usually |

## Cross-References

| Field | References |
|-------|------------|
| `ItemSettings.itemCategories` | Used by `ItemDefinition.category` |
| `ItemSettings.itemSlots[].category` | Must match `itemCategories` values |
| `ItemSettings.startingItems[].item` | `ItemDefinition` id (`find ItemDefinition`) |
| `CombatSettings.damageTypes` | Used by NPC vulnerabilities/resistances/immunities and as the keys of `CombatSettings.damageTypePresentation` |
| `CombatSettings.tierXPRewards` keys | NPC `tier` values |
| `CombatSettings.defaultTierId` | An `abilityTiers[].id` in the same component |
| `ItemSettings.tiers` keys | Named by `ItemDefinition.tier` |
| `ItemSettings.tiers[].bonusPolicy.allowedBonuses[].variable` | `Resource` id, `Skill` id, `AttributeSettings.attributeNames` entry, or `damage` / `armor` |
| `LocationSettings.imageVariants[].key` | Named by `Location.imageVariants` and `Area.imageVariants` keys and the `location-image-variant-set` trigger effect |
| `LocationSettings.imageVariants[].conditions` | `Realm`, `Region`, `Location`, `Area`, `StoryStart`, `Quest` and `NarrativeEvent` ids |
| `WorldVoice` ids | Referenced by `NPC.worldVoiceId` or `Voice.worldVoiceId`, and by `PremadeCharacter.worldVoiceId` |
| `SuccessLevelSettings.tiers[].name` | Named by `action-success-level` trigger conditions (`TriggerDefinition`) |
| `SuccessLevelSettings.firstSuccessfulTierId` | A `tiers[].id` in the same component |
| `AttributeSettings.attributeNames` | Used in trait and skill attribute associations |
| `ProgressionSettings.levelUpTraitPool` | `Trait` ids (`find Trait`; see the traits skill) |
| `Resource` ids | Used by ability and trait resource modifiers, and by `attributeStatModifiers[].variable` |
