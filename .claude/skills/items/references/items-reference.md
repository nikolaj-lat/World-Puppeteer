# Items Reference

Complete documentation for `tabs/items.json`.

## ItemDefinition Schema

```typescript
interface ItemDefinition {
  name: string                                 // ✅ Item name; the record's key is its entity ID
  category: string                             // ✅ Must be in itemSettings.itemCategories
  description: string                          // ✅ Flavor text describing the item
  bonuses: ItemBonus[]                         // ✅ Stat bonuses, can be empty []
  slot?: string                                // ✅ Equipment slot from itemSettings.itemSlots
  mediaContent?: string                        // ✅ Text content for readable items (books, scrolls)
  imageUrl?: string                            // ✅ URL for the item's image
  imageFocusX?: number                         // ✅ Horizontal crop focus for the image
  imageFocusY?: number                         // ✅ Vertical crop focus for the image
  imageZoom?: number                           // ✅ Zoom level for the image crop
  tier?: string                                // ✅ Item tier id from itemSettings.tiers. Omit to leave the item unclassified. An unconfigured tier id is rejected. ❌ Never on the currency item
  estimatedValue?: number                      // ✅ Value of ONE item in world currency (nonnegative whole number, not a stack total). With a tier, must fall inside that tier's valueRange. Shown to players on the expanded inventory card. Not a guaranteed sale price; nothing in the engine derives shop prices from it. Omit when unknown. Items without a tier or value keep none; the engine never invents one. ❌ Never on the currency item
}
```

The currency item is the item type whose `name` matches `itemSettings.currencyName`.

### Legend

- ✅ **Predefine-able**: Can be set in config

## ItemInstance Schema (Runtime)

When items are added to inventory, they become ItemInstance:

```typescript
interface ItemInstance {
  // === FROM DEFINITION ===
  name: string                    // ✅ From ItemDefinition.name
  category: string                // ⚠️ From ItemDefinition.category or 'other'
  description: string             // ⚠️ From ItemDefinition.description or ''
  bonuses: ItemBonus[]            // ⚠️ From ItemDefinition.bonuses or []
  slot?: string                   // ✅ From ItemDefinition.slot
  mediaContent?: string           // ✅ From ItemDefinition.mediaContent
  imageUrl?: string               // ✅ From ItemDefinition.imageUrl
  imageFocusX?: number            // ✅ From ItemDefinition.imageFocusX
  imageFocusY?: number            // ✅ From ItemDefinition.imageFocusY
  imageZoom?: number              // ✅ From ItemDefinition.imageZoom

  // === GENERATED AT CREATION ===
  uuid: string                    // ❌ Always generated (getHeroesUuid())
  quantity: number                // ❌ Always 1 initially, then modified

  // === CALCULATED ===
  equippedSlot?: string           // ⚠️ Set when equipped
}
```

### Legend

- ✅ **Predefine-able**: Can be set in config, copied to instance
- ⚠️ **Calculated default**: Has fallback logic if not predefined
- ❌ **Always overwritten**: Set by initialization regardless of what exists in config

Note: Items do NOT use the spread pattern. Fields are explicitly copied from definition to instance.

## ItemBonus Schema

```typescript
interface ItemBonus {
  type: 'resource' | 'stat' | 'attribute' | 'skill'  // Bonus category
  variable: string                                    // Target stat/attribute/skill/resource name
  value: number                                       // Modifier amount
  pickCount?: number                                  // ✅ Positive whole number, default 1. How many of the tier's bonus picks this bonus counts as
}
```

Bonuses are applied when item is **equipped**, removed when unequipped.

| Type | Variable | Effect |
|------|----------|--------|
| `attribute` | attribute name | Adds to attribute value |
| `skill` | skill name | Adds to skill level |
| `resource` | resource name | Adds to resource max |
| `stat` | `damage` | Adds to outgoing damage (each point = +10% damage) |
| `stat` | `armor` | Reduces incoming damage by `armor / 1000` (each point = 0.1% reduction), capped at 90%. 900 armor reaches the cap. |

Only `damage` and `armor` are valid `stat` variables. Resource, attribute, and skill variables must reference names defined in settings.

## AI-Generated Items

When the AI generates items (loot, rewards, shop inventory), it uses explicit add/remove/equip/unequip operations. The AI determines item bonuses based on narrative context, enemy difficulty, and progression.

**Key difference**: Predefined items are fully authored — their bonuses are exactly as specified. AI-generated items are constrained by the AI's judgment of what fits the current situation.

Narrator-created items must use a slot defined in `itemSettings.itemSlots` for their category; an item naming an unknown slot for that category is rejected. Define every slot the world should be able to hand out, or rely on a catch-all slot (see Slot matching rules).

## Item Images

Authored item images are retained through item creation and carried onto spawned inventory items, along with the `imageFocusX` / `imageFocusY` / `imageZoom` crop settings.

When an item has no authored image, the engine can generate one from the item's name, category, slot, and description, plus the world's item image-prompt instructions.

## Equipment Slots

Slots are defined in `itemSettings.itemSlots`:

```typescript
interface ItemSlot {
  slot: string       // Slot identifier
  category: string   // Item category that can equip here
  quantity: number   // How many items can equip to this slot
}
```

When equipping:
1. Check if slot is valid for item's `slot` and `category`
2. If slot is full, first item is unequipped
3. Bonuses applied on equip, removed on unequip

**Slot matching rules:**
- An authored item's `slot` must belong to an `itemSlots` entry with the same `category` as the item
- A slot whose name equals its category acts as a catch-all: it accepts any item of that category, even if the item names a different slot
- Slot and category matching is case- and whitespace-insensitive

## Currency Stacking

Items matching `itemSettings.currencyName` stack based on name and category only, ignoring bonuses. Non-currency items must match all properties to stack.

## Starting Items

All characters receive `itemSettings.startingItems` plus:
- Items from selected traits
- Items from story start
- Items from learned skills

All are automatically equipped if possible.

## Cross-References

| Field | References |
|-------|------------|
| `category` | `itemSettings.itemCategories` in `tabs/settings.json` |
| `slot` | `itemSettings.itemSlots` in `tabs/settings.json` |
| `tier` | `itemSettings.tiers` keys in `tabs/settings.json` |
| `bonuses.variable` (attribute) | `attributeSettings.attributeNames` in `tabs/settings.json` |
| `bonuses.variable` (skill) | `tabs/skills.json` keys |
| `bonuses.variable` (resource) | `resourceSettings.resources` in `tabs/settings.json` |
