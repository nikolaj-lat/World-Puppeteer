# Abilities Reference

Complete documentation for the `Ability` component and the components that can carry an ability's name and description. Field types come from `describe Ability`, `describe Name` and `describe Description`.

## Where Each Field Lives

| Field | On `Ability` | Or in a companion component |
|-------|--------------|-----------------------------|
| Name | `Ability.name` | `Name.name` |
| Description | `Ability.description` | `Description.text` |

Both sit on the ability's own entity. `describe Ability` shows which fields the ability component has in a world; a field it lacks belongs in the companion component, and the database refuses it on `Ability`. Where they are components, an ability requires both.

## Fields

| Field | | Notes |
|-------|---|-------|
| `name` / `Name.name` | ✅ | Display name. Traits reference the ability by its id |
| `description` / `Description.text` | ✅ | What the ability does |
| `requirements` | ✅ | Prerequisites to unlock |
| `bonus` | ✅ | Power bonus when used in actions |
| `cooldown` | ✅ | Turns between uses |

Ability names are matched against player input case-insensitively (whitespace is also normalized), so any capitalization of the name in player input detects the ability. Pick whichever capitalization reads best for your world.

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread

## Requirements

A requirement is one of two shapes. Most types name a target via `variable`; `characterLevel` has no target, so it omits `variable` entirely.

| Type | `variable` | Checks |
|------|------------|--------|
| `resource` | Resource id | Resource max >= amount |
| `attribute` | Attribute name | Attribute value >= amount |
| `skill` | Skill id | Skill level >= amount |
| `trait` | Trait id | Has the trait (amount ignored) |
| `characterLevel` | (none) | Character level >= amount |

## Runtime State

Characters track their abilities in the runtime `Abilities` component:
- `unlockedAbilities`: Abilities they've unlocked
- `availableCustomAbilities`: AI-generated abilities available to unlock
- `unspentPoints`: Unspent ability points

## Bonus Mechanics

When a predefined ability is used in an action, its own `bonus` value is added to the relevant check directly, as authored. There is no global multiplier applied to it.

`CombatSettings.abilityBonus` does **not** scale predefined abilities. It is the default `bonus` assigned to abilities the AI generates for a character during play (newly "learned" abilities). Predefined abilities keep the `bonus` you set on them.

## Cooldown Mechanics

After using an ability, it is unavailable for its own `cooldown` turns.

`CombatSettings.abilityCooldown` does **not** modify predefined abilities' cooldowns. It applies to AI-generated (learned) abilities in two ways: it is the default `cooldown` they're given, and it is the minimum number of turns that must pass before a character can learn another new ability. Predefined abilities use the `cooldown` you author on them.

## Unlocking Abilities

Players can unlock predefined abilities through:

1. **Spending ability points**: Meeting requirements + spending unspent ability points
2. **Trait abilities**: Automatically granted by certain traits
3. **Gameplay learning**: `generateLearnedAbility` task creates custom abilities

## Cross-References

| Field | References |
|-------|------------|
| `requirements[].variable` (skill) | Skill id |
| `requirements[].variable` (attribute) | `AttributeSettings.attributeNames` (world setting) |
| `requirements[].variable` (resource) | Resource id |
| `requirements[].variable` (trait) | Trait id |
