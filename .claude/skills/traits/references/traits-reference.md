# Traits Reference

Complete documentation for the `Trait` and `TraitCategory` components and the companion components that can carry a trait's name, description, starting items and damage lists. Field types come from `describe Trait`, `describe TraitCategory`, `describe Name`, `describe Description`, `describe StartingItems` and `describe DamageAffinities`; references hold entity ids.

## Where Each Field Lives

| Field | On `Trait` | Or in a companion component |
|-------|------------|-----------------------------|
| Name | `Trait.name` | `Name.name` |
| Description | `Trait.description` | `Description.text` |
| Starting items | `Trait.startingItems` | `StartingItems.items` |
| Damage lists | `Trait.vulnerabilities`, `.resistances`, `.immunities` | `DamageAffinities.vulnerabilities`, `.resistances`, `.immunities` |

All of them sit on the trait's own entity. `describe Trait` shows which fields the trait component has in a world; a field it lacks belongs in the companion component, and the database refuses it on `Trait`. A trait category's name and description are always in `Name` and `Description`.

## Trait Fields

| Field | | Notes |
|-------|---|-------|
| `name` / `Name.name` | ✅ | Display name. Other records reference the trait by its id |
| `description` / `Description.text` | ✅ | Player-facing description shown during selection. Shares one length budget with `traitNarrativeEffects` (see below) |
| `traitNarrativeEffects` | ✅ | AI narrator's primary reference for trait effects |
| `attributes` | ✅ | Additive attribute modifiers: `attribute` (name from `AttributeSettings.attributeNames`) + `modifier` |
| `skills` | ✅ | Additive skill level modifiers: `skill` (Skill id) + `modifier` |
| `resources` | ✅ | Additive resource max modifiers: `resource` (Resource id) + `modifier` |
| `startingItems` / `StartingItems.items` | ✅ | Items granted on permanent trait acquisition (not via triggers): `item` (ItemDefinition id) + `quantity`. At character creation, a negative quantity removes that many of the item (useful for traits/backgrounds that take away default gear); level-up picks skip it. 0 is a no-op. Required on `Trait` (can be empty []); the `StartingItems` component is optional and can be left off a trait that grants none |
| `abilities` | ✅ | Ability ids unlocked (deduplicated if multiple sources) |
| `requirements` | ✅ | Prerequisites for level-up trait picks (can be empty []) |
| `unlockedBy` | ✅ | Prerequisites (OR logic): Trait or StoryStart ids |
| `excludedBy` | ✅ | Conflicts: Trait or StoryStart ids |
| `vulnerabilities` | ✅ | Damage types that deal 1.5x damage to the player (can be empty []) |
| `resistances` | ✅ | Damage types that deal 0.5x damage to the player (can be empty []) |
| `immunities` | ✅ | Damage types that deal 0x damage to the player (can be empty []) |

The three damage lists are optional, on `Trait` and in `DamageAffinities` alike; `DamageAffinities` itself is optional and can be left off a trait with no damage modifiers.

**Shared text budget:** the description and `traitNarrativeEffects` count against one length budget together, whether the description is `Trait.description` or `Description.text`. The database reports when the pair runs over.

### Legend

- ✅ Authorable

All modifiers are additive and stack across multiple traits:
```
character.attributes[attribute] += modifier
character.skills[skill].level += modifier
character.characterResources[resource].max += modifier
```

## Requirements

Same format as ability requirements. A requirement is one of two shapes. Most types name a target via `variable`; `characterLevel` has no target, so it omits `variable` entirely.

| Type | `variable` | Checks |
|------|------------|--------|
| `resource` | Resource id | Resource max >= amount |
| `attribute` | Attribute name | Attribute value >= amount |
| `skill` | Skill id | Skill level >= amount |
| `trait` | Trait id | Has the trait (amount ignored) |
| `characterLevel` | (none) | Character level >= amount |

**Requirements gate level-up trait picks only.** Starting trait selection at character creation ignores `requirements`: as far as this field is concerned, a player can pick any trait its category offers. `unlockedBy` and `excludedBy` do apply at character creation, following the evaluation order in Trait Dependencies below. If a trait must never be a starting option, keep it out of every trait category rather than relying on requirements.

## Damage Modifiers (vulnerabilities, resistances, immunities)

These fields (on `Trait` or in its `DamageAffinities`) give the **player character** typed-damage modifiers in combat, the same way NPC types give them to NPCs:

| Modifier | Multiplier | Effect |
|----------|------------|--------|
| vulnerability | 1.5x | +50% damage taken |
| resistance | 0.5x | -50% damage taken |
| immunity | 0x | No damage taken |

- The player's effective lists are the **union across all their traits** (starting traits, level-up picks, and trigger-applied traits alike).
- Stacking with buffs: a static vulnerability plus a matching vulnerability buff becomes 2x; a static resistance plus a matching resistance buff becomes 0.25x (75% reduction).
- Precedence when the same damage type appears in multiple lists: immunity beats vulnerability, and vulnerability beats resistance.
- Values must match entries in the world's `CombatSettings.damageTypes`. Mismatched values produce validation warnings and have no combat effect.

## TraitCategory Fields

| Field | | Notes |
|-------|---|-------|
| `Name.name` | ✅ | Display name shown to player. Required: a category needs a `Name` |
| `maxSelections` | ✅ | Maximum traits player can select across the whole category, subcategories included. 0 blocks all selection in the category |
| `traits` | ✅ | Trait ids; ungrouped root traits |
| `Description.text` | ✅ | Player-facing text explaining the category. Optional |
| `subcategories` | ✅ | Optional groups shown inside the category, each with `name`, `traits` (Trait ids), and optional `description` |

Category order follows each category's `Order` component (`order`, ascending).

Categories group traits and limit selections during character creation. Players must select between 0 and `maxSelections` traits from each category; the limit applies to the category as a whole, however its traits are grouped. In character creation, subcategory traits are listed first, then the ungrouped root `traits`.


Category selection at character creation ignores `requirements` (level-up picks only). `unlockedBy` and `excludedBy` constrain which traits each category offers: see Trait Dependencies below. Category order is meaningful for those dependencies.

## Trait Dependencies (unlockedBy and excludedBy)

Both fields list ids of traits or story starts:

- `unlockedBy` (OR logic): the trait is only offered when at least one listed dependency is satisfied, that is, a listed trait is selected or a listed story start is the chosen one.
- `excludedBy`: the trait is withheld when any listed dependency is satisfied.

Evaluation order matters. The story start is chosen first, then trait categories are evaluated in category order:

- A story start dependency always takes effect.
- A dependency on another trait only constrains choices in categories that come after the referenced trait's own category.
- A dependency that is neither an earlier-category trait nor a story start leaves the trait unconditionally unlocked.

Changing an earlier selection, whether the story start or a trait in an earlier category, removes later selections that are no longer eligible. Both fields also filter the level-up pick list (see Level-Up Trait Picks below). At level-up only the character's traits count; story start ids never match.

## Modifier Application Order

When traits are selected during character creation:

```
1. Attribute modifiers → applied to base attributes
        ↓
2. Resource initialization (uses modified attributes via attributeStatModifiers)
        ↓
3. Skill modifiers → applied to skill levels
        ↓
4. Resource modifiers → applied to resource max values
        ↓
5. Abilities → added to character (deduplicated)
        ↓
6. Starting items → queued for granting
```

**Why order matters:** Attribute modifiers apply BEFORE resources initialize. If a trait gives +2 STR and `attributeStatModifiers` grants +2 health per STR, the character gets +4 bonus health from the attribute boost.

## Trait Removal

When traits are removed dynamically (via triggers):
- Attribute modifiers subtracted
- Skill modifiers subtracted
- Resource modifiers subtracted (current may drop if above new max)
- Items NOT removed (remain in inventory)
- Abilities NOT removed

## Low Attribute Traits

`AttributeSettings.lowAttributeTraits` maps an attribute name to narrative text. At character creation, a character whose attribute is at or below `lowAttributeThreshold` gets a trait named `low [attribute]` carrying that text.

## Level-Up Trait Picks

Traits can also be earned during play through level-up picks, configured in the world's `ProgressionSettings`:

- `ProgressionSettings.levelUpTraitPool` lists the Trait ids eligible as level-up rewards.
- `traitPickEveryLevels` and `traitPicksPerGrant` set the cadence.

When a player has pending picks, the game lists every pool trait that:

1. The character doesn't already have
2. Passes its `unlockedBy` / `excludedBy` conditions (see Trait Dependencies above). Only the character's traits count; story start ids never match
3. Meets all its `requirements`

The player picks one, and it applies immediately exactly like a starting trait — skill/attribute/resource modifiers, abilities, and starting items (positive quantities only) all take effect.

Notes:
- An empty `levelUpTraitPool` means no picks are ever granted, regardless of cadence.
- This is the ONLY place `requirements` matters; `unlockedBy` and `excludedBy` also shape character creation (see Trait Dependencies above).
- Level-up traits don't need to appear in any trait category; a trait can be pool-only (never a starting option) or both.

See the settings documentation for the full `ProgressionSettings` fields.

## Dynamic Trait Changes

Triggers can add/remove traits via the `player-traits` effect (`operator` add/remove/set, `value` a Trait id).

A trigger-granted trait applies its attribute/skill/resource modifiers and abilities but does NOT grant its starting items; only permanent acquisition paths (character creation and level-up picks) hand out starting items. Trait bonuses are reconciled as net deltas, so toggling or swapping traits never double-applies a modifier.

## Cross-References

| Field | References |
|-------|------------|
| `attributes[].attribute` | `AttributeSettings.attributeNames` (world setting) |
| `skills[].skill` | Skill id |
| `resources[].resource` | Resource id |
| `startingItems[].item` / `StartingItems.items[].item` | ItemDefinition id |
| `abilities[]` | Ability id |
| `requirements[].variable` (resource) | Resource id |
| `requirements[].variable` (attribute) | `AttributeSettings.attributeNames` (world setting) |
| `requirements[].variable` (skill) | Skill id |
| `requirements[].variable` (trait) | Trait id |
| `vulnerabilities[]`, `resistances[]`, `immunities[]` (on `Trait` or `DamageAffinities`) | `CombatSettings.damageTypes` (world setting) |
| `unlockedBy[]`, `excludedBy[]` | Trait or StoryStart id |
| TraitCategory `traits[]`, `subcategories[].traits[]` | Trait id |
| `ProgressionSettings.levelUpTraitPool` (world setting) | Trait id |
