---
name: npc-types
description: Schema and rules for creating NPC types
context: fork
agent: npc-types
---

# NPC Types

Create and edit entities with the `NPCType` component through the World Puppeteer tools (`describe NPCType` for the field schema).

## Where the Fields Go

An NPC type's name is in `Name`, its description in `Description`, its damage lists in `DamageAffinities`, all on the same entity, in the same `create`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `Name.name` | Type name. NPCs reference the type by its id |
| `Description.text` | A paragraph describing this type and their typical physical features and personality|

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `successBonus` | Only when NPCs of this type should roll better or worse than normal by default; an NPC's own `successBonus` overrides it (see the npcs skill) |
| `DamageAffinities.vulnerabilities` | Only when the type takes modified damage; leave out empty lists |
| `DamageAffinities.resistances` | Only when the type takes modified damage; leave out empty lists |
| `DamageAffinities.immunities` | Only when the type takes modified damage; leave out empty lists |

Leave `DamageAffinities` off when all three lists are empty.

## When to Create Types

**Create an NPC type when:**
- Multiple NPCs share the same damage profile (vulnerabilities/resistances/immunities)
- The type represents a species, creature category, or profession

## Damage Type Inheritance

When an NPC's `type` holds an NPCType id, that type's damage profile applies, from its `DamageAffinities`:

- NPC's vulnerabilities = union of type's vulnerabilities + NPC's vulnerabilities
- NPC's resistances = union of type's resistances + NPC's resistances
- NPC's immunities = union of type's immunities + NPC's immunities

This means types provide baseline damage profiles that individual NPCs can extend.

## description Format

The description goes in `Description.text`.

A paragraph describing this type and their typical physical features and personality. Keep descriptions focused on what the type IS, not specific individuals.

## Damage Type Reference

Use damage types from the world's `CombatSettings.damageTypes`.

## Species NPC Types

When creating an NPC type that represents a **species** (playable race or sentient creature type), you must also create corresponding Trait and WorldLore entities. The type's description (`Description.text`) contains lore paragraphs + skill blocks separated by `\n`. The lore paragraphs are shared identically with the trait's description and its `traitNarrativeEffects`; the skill block format differs per field.

See [Species Consistency Rules](../species-rules.md) for the full requirements.

## Reference

For detailed documentation, see [npc-types-reference.md](references/npc-types-reference.md).
