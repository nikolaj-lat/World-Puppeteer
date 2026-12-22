# Skills Reference

Complete documentation for the `Skill` component and the components a skill entity carries with it. Field types come from `describe <Component>`. `Name` and `Description` are required on a skill entity; `StartingItems` is optional.

## Fields

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name. Other records reference the skill by its id |
| `attribute` | ✅ | Attribute name from `AttributeSettings.attributeNames` |
| `type` | ✅ | Key from `SkillSettings.skillTypeDifficultyBonus` |
| `Description.text` | ✅ | Explanation of the skill |
| `StartingItems.items` | ✅ | Items granted at character creation to characters who start with the skill: `item` (ItemDefinition id) + `quantity` |

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread

## Skill Checks

When a skill check occurs, the score is calculated as:

```
successScore = randomRoll
             + skillLevel * skillBonusModifier
             + (attributeValue - 10) * attributeBonusModifier
             + abilityBonus
             + contextModifiers
             - (taskDifficulty + skillTypeDifficultyBonus[skillType])
```

A higher score lands on a better success tier.

### Success Levels

The score is adjusted down by 2 per 10 character levels and then placed on the world's success ladder (the world's `SuccessLevelSettings`; see the settings reference). Each tier is a named score band. Tiers from the first successful tier upward are successes of increasing strength; tiers below it are failures. The stock ladder, lowest to highest: Critical Failure, Failure, Mixed Results, Basic Success, Success, Great Success, Critical Success.

## Skill XP

### Earning XP

Skills earn XP based on reward size (configured in `SkillSettings.skillXPRewards`):

Defaults:

| Size | XP Reward |
|------|-----------|
| small | 40 |
| medium | 60 |
| large | 100 |
| huge | 150 |

### Level Up Formula

```
xpToNextLevel = startingXPToLevelUpSkill + (currentLevel - 1) * additionalXPRequiredPerSkillLevel
```

At level 0 the cost is a fixed 100. From level 6 a multiplier ramps the cost up to about 2x by level 50.

Maximum skill level is controlled by `maxSkillLevel` (default: 25).

## Learning New Skills

When using a skill you don't have:

```
chanceToLearn = baseChanceToLearnNewSkill + (attributeValue - 8) * skillLearningBonusModifier
```

The chance is halved for small XP rewards.

If successful:
- Skill added at level 1
- Character gains `xpFromNewSkill` (200) XP

Note: Use `baseChanceToLearnNewSkill: 1` and `skillLearningBonusModifier: 1` if the world allows learning new skills, or `0` for both if skills are fixed at creation.

## Training

Players can train skills between uses:
- Cooldown: `trainingCooldown` (10) ticks between sessions
- Training improves skill XP directly

## Triggers and Skills

Trigger conditions can test a character's skill level (the `skill-value` condition), and trigger effects can set or shift it (the `player-skill` effect, which resets the skill's in-progress XP, and grants the skill if the character lacks it and the new level is above 0). Full semantics live in the triggers reference.

## Type Difficulty Bonuses

Skill types are defined per-world in `SkillSettings.skillTypeDifficultyBonus`. Each type can grant different difficulty bonuses to skill checks. A type missing from the record counts as 0; other types are world-specific.

These values are added to all checks of that skill type.

### The `combat` type

The type value `"combat"` is special: when a character attacks using a skill whose `type` is exactly `"combat"`, the attack gains a flat damage bonus based on that skill's linked `attribute` — `+1 damage per 2 attribute points above 6` (e.g. an attribute of 14 adds +4). Skills of any other type do not add this bonus.

## Cross-References

| Field | References |
|-------|------------|
| `attribute` | `AttributeSettings.attributeNames` (world setting) |
| `StartingItems.items[].item` | ItemDefinition id |
| `type` | `SkillSettings.skillTypeDifficultyBonus` keys (world setting) |
