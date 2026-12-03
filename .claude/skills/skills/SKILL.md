---
name: skills
description: Schema and rules for creating skills
context: fork
agent: skills
---

# Skills

Edit `tabs/skills.json`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. The record's key is its entity ID, never the name |
| `attribute` | Must reference a valid attribute from attributeSettings |
| `type` | Skill category - must match a key in `skillTypeDifficultyBonus` from settings. Use `"combat"` for attack skills that should deal attribute-scaled damage (see type Categories) |
| `description` | 3 sentences explaining what the skill does |
| `startingItems`| Always set to `[]` |

## Never Include

Omit these fields:
- `level`, `xp`, `xpToNextLevel`

## description Format

Skill descriptions should be **3 sentences, effect-focused**.

1. **No em dashes** — use periods, commas, and semicolons instead
2. **No translation labels** — avoid opening with bare translations
3. **Weave name meanings into prose** — fold the meaning into full sentences
4. **Focus on mechanical effects** — what it does, how it works, what happens when used
5. **Avoid species-specific details** — skills are shared, descriptions should be generic

## type Categories

Skill types are defined per-world in `skillTypeDifficultyBonus` in `tabs/settings.json`. Each type can grant different difficulty bonuses to skill checks.

`"none": 0` is the default type. Other types are world-specific.

`"combat"` is special: attacks using a `type: "combat"` skill gain a flat damage bonus that scales with the skill's `attribute` (+1 damage per 2 attribute points above 6). Use it for attack skills you want to deal attribute-scaled damage.

## attribute Selection

Attributes are defined per-world in `attributeSettings.attributeNames` in `tabs/settings.json`. Choose the attribute that governs this skill.

The attribute affects:
- Skill check bonuses: `(attributeValue - base) * attributeBonusModifier`
- Chance to learn: `baseChanceToLearnNewSkill + (attributeValue * skillLearningBonusModifier)`

## Schema

```typescript
interface SkillType {
  name: string
  attribute: string
  type: string
  description: string
  startingItems: InventoryDefinition[]
}

interface InventoryDefinition {
  item: string
  quantity: number
}
```

## Keys, References and Renaming

- The record's key is its Voyage entity ID. For a new record, take a fresh ID from `node .claude/scripts/new-id.js` (pass a count for several); never use the name as the key.
- Every reference to another record holds that record's ID, never its name. Look IDs up with `node .claude/scripts/find-id.js "[name]"`; it also turns an ID back into a name.
- To rename a record, change its `name`. Never change its key.

## Reference

For detailed documentation, see [skills-reference.md](references/skills-reference.md).
