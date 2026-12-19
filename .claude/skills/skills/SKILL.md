---
name: skills
description: Schema and rules for creating skills
context: fork
agent: skills
---

# Skills

Create and edit entities with the `Skill` component through the World Puppeteer tools (`describe Skill` for the field schema). A skill's name and description live in the `Name` and `Description` components on the same entity, created in the same `create`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `Name.name` | Display name. Other records reference the skill by its id |
| `attribute` | An attribute name from the world's `AttributeSettings.attributeNames` |
| `type` | Skill category - must match a key in the world's `SkillSettings.skillTypeDifficultyBonus`. Use `"combat"` for attack skills that should deal attribute-scaled damage (see type Categories) |
| `Description.text` | 3 sentences explaining what the skill does |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `StartingItems.items` | Never. Leave the component off |

## Description.text Format

Skill descriptions should be **3 sentences, effect-focused**.

1. **No em dashes** — use periods, commas, and semicolons instead
2. **No translation labels** — avoid opening with bare translations
3. **Weave name meanings into prose** — fold the meaning into full sentences
4. **Focus on mechanical effects** — what it does, how it works, what happens when used
5. **Avoid species-specific details** — skills are shared, descriptions should be generic

## type Categories

Skill types are defined per-world in `SkillSettings.skillTypeDifficultyBonus`. Each type can grant different difficulty bonuses to skill checks.

`"none": 0` is the default type. Other types are world-specific.

`"combat"` is special: attacks using a `type: "combat"` skill gain a flat damage bonus that scales with the skill's `attribute` (+1 damage per 2 attribute points above 6). Use it for attack skills you want to deal attribute-scaled damage.

## attribute Selection

Attributes are defined per-world in `AttributeSettings.attributeNames`. Choose the attribute that governs this skill.

The attribute affects:
- Skill check bonuses: `(attributeValue - 10) * attributeBonusModifier`
- Chance to learn: `baseChanceToLearnNewSkill + (attributeValue - 8) * skillLearningBonusModifier`, halved for small XP rewards

## Reference

For detailed documentation, see [skills-reference.md](references/skills-reference.md).
