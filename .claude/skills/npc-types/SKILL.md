---
name: npc-types
description: Schema and rules for creating NPC types
context: fork
agent: npc-types
---

# NPC Types

Edit `tabs/npc-types.json`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. The record's key is its entity ID, never the name |
| `description` | A paragraph describing this type and their typical physical features and personality|
| `vulnerabilities` | Array of damage types (use `[]` if none) |
| `resistances` | Array of damage types (use `[]` if none) |
| `immunities` | Array of damage types (use `[]` if none) |

## When to Create Types

**Create an NPC type when:**
- Multiple NPCs share the same damage profile (vulnerabilities/resistances/immunities)
- The type represents a species, creature category, or profession

## Damage Type Inheritance

When an NPC has `type: "goblin"`, it looks up `npcTypes.goblin` for damage interactions:

- NPC's vulnerabilities = union of type's vulnerabilities + NPC's vulnerabilities
- NPC's resistances = union of type's resistances + NPC's resistances
- NPC's immunities = union of type's immunities + NPC's immunities

This means types provide baseline damage profiles that individual NPCs can extend.

## description Format

A paragraph describing this type and their typical physical features and personality. Keep descriptions focused on what the type IS, not specific individuals.

## Damage Type Reference

Use damage types from `combatSettings.damageTypes` in settings.

## Schema

```typescript
interface NPCType {
  name: string              // Display name; the record's key is its entity ID
  description: string       // What this type is
  vulnerabilities: string[] // 1.5x damage from these types
  resistances: string[]     // 0.5x damage from these types
  immunities: string[]      // 0x damage from these types
}
```

## Species NPC Types

When creating an NPC type that represents a **species** (playable race or sentient creature type), you must also create corresponding Trait and World Lore entries. The `description` contains lore paragraphs + skill blocks separated by `\n`. The lore paragraphs are shared identically with the Trait `description` and Trait `traitNarrativeEffects`; the skill block format differs per field.

See [Species Consistency Rules](../species-rules.md) for the full requirements.

## Keys, References and Renaming

- The record's key is its Voyage entity ID. For a new record, take a fresh ID from `node .claude/scripts/new-id.js` (pass a count for several); never use the name as the key.
- Every reference to another record holds that record's ID, never its name. Look IDs up with `node .claude/scripts/find-id.js "[name]"`; it also turns an ID back into a name.
- To rename a record, change its `name`. Never change its key.

## Reference

For detailed documentation, see [npc-types-reference.md](references/npc-types-reference.md).
