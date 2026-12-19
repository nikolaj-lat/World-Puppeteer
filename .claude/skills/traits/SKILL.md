---
name: traits
description: Schema and rules for creating traits
context: fork
agent: traits
---

# Traits

Create and edit entities with the `Trait` and `TraitCategory` components through the World Puppeteer tools (`describe Trait`, `describe TraitCategory` for the field schemas). References hold entity ids.

## Where the Fields Go

A trait's name, description, starting items and damage lists sit either on `Trait` itself or in companion components on the same entity: the name in `Name` (`name`), the description in `Description` (`text`), starting items in `StartingItems` (`items`), the damage lists in `DamageAffinities`. `describe Trait` shows which fields the trait component has in this world; whatever it lacks goes in the companion component, in the same `create`. A trait category's name and description are always in `Name` and `Description`.

## Trait Categories

Traits must be organized into categories: entities with the `TraitCategory` component. Category order follows each category's `Order` component (`order`, ascending).

| Field | Description |
|-------|-------------|
| `Name.name` | Display name for the category |
| `maxSelections` | How many traits player can pick. 0 means none can be picked — don't use it. Applies to the whole category, subcategories included |
| `traits` | Trait ids in this category |
| `Description.text` | Optional player-facing text explaining what the category represents |
| `subcategories` | Optional groups within the category: `{ name, traits, description? }`. In character creation, subcategory traits are listed first, then the ungrouped root `traits` |

Category patterns:
- **Single selection** (class/background, species): `maxSelections: 1`
- **Multiple selection** (miscellaneous): `maxSelections: 3`


Category selection at character creation ignores `requirements` (level-up picks only). `unlockedBy` and `excludedBy` do constrain creation choices: see Trait Dependencies below.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` (or `Name.name`) | Display name. Other records reference the trait by its id |
| `description` (or `Description.text`) | What the trait is — shown to players at character creation (full paragraph) |
| `traitNarrativeEffects` | The narrator's reference for portraying the trait. Usually the same as the description; elaborate further or add hidden aspects the player shouldn't see |
| `attributes` | Array of attribute modifiers (can be empty `[]`) |
| `skills` | Array of skill modifiers (can be empty `[]`) |
| `resources` | Array of resource modifiers (can be empty `[]`) |
| `startingItems` | Where `Trait` has it: array of items granted (can be empty `[]`). Otherwise see `StartingItems` under Conditional Fields |
| `abilities` | Ability ids granted (can be empty `[]`) |
| `requirements` | Array of requirement objects (can be empty `[]`). Only gates level-up trait picks — ignored at character creation |
| `unlockedBy` | Prerequisites (OR logic): Trait or StoryStart ids. Affects level-up picks and character creation (see Trait Dependencies) |
| `excludedBy` | Conflicts: Trait or StoryStart ids. Affects level-up picks and character creation (see Trait Dependencies) |

## description and traitNarrativeEffects

The description is `description` where `Trait` has one, otherwise `Description.text`. Either way it shares one length budget with `traitNarrativeEffects`: the two together have to fit, and the database says when they don't. Trim whichever text matters less to the player or narrator.

For **non-species traits**:
- By default, the description and `traitNarrativeEffects` carry the **same content** — write both as full paragraphs.
- The description is shown to players at character creation. `traitNarrativeEffects` is the narrator's reference during play.
- Let them **diverge** only when: (a) the narrative effects hold hidden aspects the player shouldn't know, or (b) the description is a shorter summary and `traitNarrativeEffects` is the elaborated, fuller version.

For **species traits**, see the Species Traits section below.

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `attributes` (non-empty) | Class/background traits that affect core stats |
| `skills` (non-empty) | Traits that grant expertise or training |
| `resources` (non-empty) | Traits that affect resource pools |
| `startingItems` (non-empty), or `StartingItems.items` where `Trait` has no `startingItems` | Class/background traits with signature equipment. Leave the `StartingItems` component off a trait that grants none |
| `abilities` (non-empty) | Traits that unlock special perks or powers |
| `requirements` (non-empty) | Traits in the level-up pool that should be gated behind stats, skills, other traits, or character level |
| `vulnerabilities` / `resistances` / `immunities` (on `Trait`, or in `DamageAffinities` where `Trait` lacks them) | Traits that should change how much typed damage the player takes in combat. Values must match the world's `CombatSettings.damageTypes`. In `DamageAffinities`, leave out an empty list, and leave the component off when all three are empty |

## Level-Up Trait Picks

Traits can be offered as level-up rewards via the world's `ProgressionSettings.levelUpTraitPool` (Trait ids) (cadence: `traitPickEveryLevels`, `traitPicksPerGrant`). When a pick is pending, the player chooses from pool traits they don't already have whose `unlockedBy`/`excludedBy` conditions pass and whose `requirements` are met; the chosen trait applies immediately, exactly like a starting trait. An empty pool means no picks are ever granted.

**Gotcha:** `requirements` does nothing at character creation, it only filters the level-up pick list. To keep a trait out of starting selection everywhere, leave it out of every trait category.

## Trait Dependencies (unlockedBy and excludedBy)

Both fields list Trait or StoryStart ids: a trait can require, or be blocked by, other traits or specific story starts. At character creation, categories are evaluated in category order after the story start is chosen. A story start dependency always takes effect; a trait dependency only constrains choices in categories after the referenced trait's own category. A dependency that is neither an earlier-category trait nor a story start leaves the trait unconditionally unlocked. Changing an earlier selection removes later selections that are no longer eligible. At level-up they check only the character's traits; story start ids never match.

**Trigger-granted traits:** a trait added by a `player-traits` trigger effect applies its modifiers and abilities but does NOT grant its starting items. Only permanent acquisition paths (character creation, level-up picks) hand out starting items. Trait bonuses are reconciled as net deltas, so swapping traits never double-applies a modifier.

## TraitModifier Format

All modifiers pair a target with a `modifier`: `attributes[].attribute` is an attribute name from `AttributeSettings.attributeNames`, `skills[].skill` a Skill id, `resources[].resource` a Resource id.

The `modifier` is an additive value (positive or negative). Multiple traits stack.

## Point Cost Guidelines

Traits should be balanced around a point budget. Use these guidelines:

| Modifier Type | Point Cost |
|---------------|-------------------|
| Attribute | 1 point |
| Skill at modifier 0 | 1 point |
| Resource per 10 | 1 point |
| Starting item | 1 point |
| Ability | 1 points |

Every trait within a single traitCategory should be roughly equal. 

**Target values:**
- The `isHealth` resource should be set at roughly 100.
- Attributes should be at an average of 12, ranging from 0-20.

## startingItems Format

Starting items go in `startingItems` where `Trait` has it, otherwise in `StartingItems.items`. Each entry is `item` (an ItemDefinition id) and `quantity`.

## requirements Format

Array of prerequisite checks. All must be met for the trait to appear as a level-up pick. Same format as ability requirements.

| `type` | `variable` | Passes when |
|--------|------------|-------------|
| `skill` | Skill id | Skill level >= `amount` |
| `attribute` | Attribute name | Attribute value >= `amount` |
| `characterLevel` | (none) | Character level >= `amount` |
| `resource` | Resource id | Resource max >= `amount` |
| `trait` | Trait id | Has the trait (`amount` ignored) |

## Species Traits

When creating a trait that represents a **species** (playable race):

1. Must have corresponding NPCType and WorldLore entities
2. The description (`description` or `Description.text`) contains lore paragraphs + skill blocks separated by `\n\n`
3. The `traitNarrativeEffects` contains lore paragraphs only (no skills)
4. Lore paragraphs are identical across the NPC type's description, the trait's description, and the trait's `traitNarrativeEffects`
5. Must include exactly **3 skills** that work as both player skills AND NPC abilities
6. Skills should reflect innate species abilities or cultural training

See [Species Consistency Rules](../species-rules.md) for the full requirements.

## Reference

For detailed documentation, see [traits-reference.md](references/traits-reference.md).
