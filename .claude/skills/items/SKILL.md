---
name: items
description: Schema and rules for creating items
context: fork
agent: items
---

# Items

An item is an entity with the `ItemDefinition` component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe ItemDefinition` gives the field schema. World item settings (categories, slots, currency) live in the `ItemSettings` world setting (`get world`).

## Where the Fields Go

Most of an item's fields sit either on `ItemDefinition` itself or in companion components on the same entity. `describe ItemDefinition` shows which fields it has in this world; whatever it lacks goes in the companion component, in the same `create`.

| Field | Companion component |
|-------|---------------------|
| `name` | `Name.name` |
| `description` | `Description.text` |
| `bonuses` | `ItemBonuses.bonuses` |
| `slot` | `Equipment.slot` |
| `imageUrl` | `Image.url` |
| `mediaContent`, `needsMediaGeneration`, `imageFocusX`, `imageFocusY`, `imageZoom` | `ItemImage`, same field names |

`category`, `tier` and `estimatedValue` are always on `ItemDefinition`. `Name` and `Description` are required as components; leave out any other companion component the item has nothing for.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. Names may repeat; keep them distinct (currency stacking matches by name) |
| `category` | Must be in `ItemSettings.itemCategories` (armor, consumable, etc.) |
| `description` | Brief flavor text describing the item's appearance and nature |
| `bonuses` | Array of bonuses. Not equippable: `[]` on `ItemDefinition`, or no `ItemBonuses` component |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `slot` | Required for equippable items |
| `mediaContent` | Required for readable items - the text content to display |
| `needsMediaGeneration` | `true` only on a readable item whose text the AI should write during play; omit when `mediaContent` is authored |
| `tier` | Every non-currency item: a key of `ItemSettings.tiers` matching the item's rarity and power |
| `estimatedValue` | With `tier`: per-item value in world currency, inside that tier's `valueRange` |
| `imageUrl` | Optional URL for the item's image |
| `imageFocusX`, `imageFocusY`, `imageZoom` | Optional crop/focus adjustments for the item's image |

## Never Include

- `pickCount` on bonuses (the engine counts combined picks itself; each authored entry is one pick)
- `tier` or `estimatedValue` on currency

## Item Types

### Consumables
- `category: "Consumable"`, no slot
- Never any bonuses

### Currency
- `category: "Currency"`, no slot
- Must match `ItemSettings.currencyName` for stacking
- Never any bonuses

### Readable
- `category: "Readable"`, no slot
- Add `"Readable"` to `ItemSettings.itemCategories`; like every category, it must be listed there
- Include `mediaContent` with the text to display, or `needsMediaGeneration: true` to have the AI write it once a player carries the item
- Never any bonuses

## bonuses Format

Array of stat modifications applied when item is equipped.

```typescript
{ type: "stat", variable: "damage" | "armor", value: [number] }   // damage: each point +10% outgoing damage; armor: each point 0.1% less incoming damage
{ type: "attribute", variable: "[attribute name]", value: [number] }  // A name from AttributeSettings.attributeNames
{ type: "skill", variable: "[Skill id]", value: [number] }        // Adds to skill level
{ type: "resource", variable: "[Resource id]", value: [number] }  // Adds to resource max
```

- Skill and resource targets are ids (`find Skill`, `find Resource`), never names; attributes go by name
- For `type: "stat"`, only `damage` and `armor` are valid. Armor reduction caps at 90%
- Keep bonuses within the item's tier `bonusPolicy` (pick maximum, allowed targets) so authored gear matches what the AI hands out

## Reference

For detailed documentation, see [items-reference.md](references/items-reference.md).
