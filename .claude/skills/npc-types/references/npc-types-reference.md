# NPC Types Reference

Complete documentation for the `NPCType` component and the components that carry an NPC type's name, description and damage lists. Field types come from `describe NPCType`, `describe Name`, `describe Description` and `describe DamageAffinities`.

## Where Each Field Lives

| Field | Component |
|-------|-----------|
| Name | `Name.name` |
| Description | `Description.text` |
| Damage lists | `DamageAffinities.vulnerabilities`, `.resistances`, `.immunities` |

All of them sit on the NPC type's own entity. `NPCType` itself holds only `successBonus`.

## Fields

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Type name. NPCs reference the type by its entity id |
| `Description.text` | ✅ | What this creature/character type is |
| `DamageAffinities.vulnerabilities` | ✅ | Damage types that deal 1.5x damage. Optional |
| `DamageAffinities.resistances` | ✅ | Damage types that deal 0.5x damage. Optional |
| `DamageAffinities.immunities` | ✅ | Damage types that deal 0x damage. Optional |
| `successBonus` | ✅ | Default success bonus for NPCs of this type that don't set their own `successBonus` (see the npcs reference) |

`DamageAffinities` is optional on an NPC type: a type with no damage modifiers can leave it off, and an empty list inside it can be left out.

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread

## How Inheritance Works

When an NPC's `type` holds an NPCType id, the game merges that type's damage profile into the NPC's. The type's lists come from its `DamageAffinities`.

### Inheritance Rules

| Damage Category | Behavior |
|-----------------|----------|
| vulnerabilities | Union of type + NPC arrays |
| resistances | Union of type + NPC arrays |
| immunities | Union of type + NPC arrays |

NPCs without a `type` use only their own damage arrays (no inheritance).

## Damage Multipliers

| Category | Multiplier | Effect |
|----------|------------|--------|
| vulnerability | 1.5x | +50% damage taken |
| resistance | 0.5x | -50% damage taken |
| immunity | 0x | No damage taken |

Stacking: Static resistances and buff resistances multiply. 0.5x (static) x 0.5x (buff) = 0.25x (75% reduction). Vulnerabilities add instead: a static + buff vulnerability is 2x.

**Damage type strings must match exactly, and matching is case-sensitive.** `"Fire"` and `"fire"` are different types — a vulnerability listed as `"Fire"` will not trigger against a `"fire"` attack, and the mismatch fails silently (full damage, no warning). Use the exact lowercase ASCII strings from `CombatSettings.damageTypes` everywhere (vulnerabilities, resistances, immunities). Avoid accented characters or non-ASCII in damage type names — diacritic/encoding mismatches break matching the same silent way.

## Cross-References

| Field | References |
|-------|------------|
| `DamageAffinities.vulnerabilities`, `.resistances`, `.immunities` | `CombatSettings.damageTypes` (world setting) |

## Used By

| Field | Location |
|-------|----------|
| `type` | NPC component - NPCs reference types by id |
| Type id | Trigger conditions - the `npc-type` condition's `value` gates on an NPCType id |
