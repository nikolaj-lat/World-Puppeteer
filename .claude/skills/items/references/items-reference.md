# Items Reference

Complete documentation for the `ItemDefinition` component and the companion components that can carry an item's name, description, bonuses, slot and image. Field types come from `describe ItemDefinition`, `describe Name`, `describe Description`, `describe ItemBonuses`, `describe Equipment`, `describe Image` and `describe ItemImage`.

## Where Each Field Lives

| Field | On `ItemDefinition` | Or in a companion component |
|-------|---------------------|-----------------------------|
| Name | `ItemDefinition.name` | `Name.name` |
| Description | `ItemDefinition.description` | `Description.text` |
| Bonuses | `ItemDefinition.bonuses` | `ItemBonuses.bonuses` |
| Slot | `ItemDefinition.slot` | `Equipment.slot` |
| Image | `ItemDefinition.imageUrl` | `Image.url` |
| Image crop | `ItemDefinition.imageFocusX`, `.imageFocusY`, `.imageZoom` | `ItemImage.imageFocusX`, `.imageFocusY`, `.imageZoom` |
| Readable text | `ItemDefinition.mediaContent`, `.needsMediaGeneration` | `ItemImage.mediaContent`, `.needsMediaGeneration` |

All of them sit on the item's own entity. `describe ItemDefinition` shows which fields it has in a world; a field it lacks belongs in the companion component, and the database refuses it on `ItemDefinition`. `category`, `tier` and `estimatedValue` are always on `ItemDefinition`. As components, `Name` and `Description` are required and the others are optional: an absent one means no bonuses, no slot or no image.

## Item Fields

| Field | | Notes |
|-------|---|-------|
| `name` / `Name.name` | ✅ | Item name. Names may repeat; references use the entity id |
| `category` | ✅ | Must be in `ItemSettings.itemCategories` |
| `description` / `Description.text` | ✅ | Flavor text describing the item |
| `bonuses` / `ItemBonuses.bonuses` | ✅ | Stat bonuses, can be empty `[]` |
| `slot` / `Equipment.slot` | ✅ | Equipment slot from `ItemSettings.itemSlots` |
| `mediaContent` / `ItemImage.mediaContent` | ✅ | Text content for readable items (books, scrolls) |
| `needsMediaGeneration` / `ItemImage.needsMediaGeneration` | ✅ | Marks a readable item whose text the engine writes during play. When a player carries a copy without `mediaContent`, the engine writes the text in the background from the item's name and description, the world background and relevant lore, then clears the flag on that copy |
| `tier` | ✅ | Id of a tier in `ItemSettings.tiers`. The tier's display name and color show with the item, and the AI receives the tier and value as facts about it. A tier id the world doesn't define leaves the item unclassified until that tier exists again. Currency items carry no tier |
| `estimatedValue` | ✅ | Value of one item in the world's currency, a whole number inside its tier's `valueRange`. Currency items carry no value |
| `imageUrl` / `Image.url` | ✅ | URL for the item's image |
| `imageFocusX` / `ItemImage.imageFocusX` | ✅ | Horizontal crop focus for the image |
| `imageFocusY` / `ItemImage.imageFocusY` | ✅ | Vertical crop focus for the image |
| `imageZoom` / `ItemImage.imageZoom` | ✅ | Zoom level for the image crop |

### Legend

- ✅ **Predefine-able**: Can be set in config
- ⚠️ **Calculated default**: Has fallback logic if not predefined

Authored `tier` and `estimatedValue` are kept as written. When an authored definition leaves `description`, `tier` or `estimatedValue` empty and the story hands the item out, the AI's generated facts fill the gaps.

## Inventory Instances (Runtime)

When an item is added to inventory, the engine creates an instance and explicitly copies `name`, `slot`, `mediaContent`, `needsMediaGeneration`, `tier`, `estimatedValue`, a copy of `bonuses`, and the image fields from the definition (no spread). `category` falls back to `'other'`, `description` to `''`, and `bonuses` to `[]`. The instance remembers the definition it came from. The instance's id and `quantity` (1 initially) are always engine-generated, and its equipped slot is set when equipped.

## ItemBonus Fields

| Field | | Notes |
|-------|---|-------|
| `type` | ✅ | `resource` \| `stat` \| `attribute` \| `skill` |
| `variable` | ✅ | The target: a Resource id, a Skill id, an attribute name, or a stat (see below) |
| `value` | ✅ | Modifier amount |
| `pickCount` | ⚠️ | How many bonus picks this entry represents (defaults to 1). The engine combines picks with the same type and target into one entry, summing `value` and counting the picks here; per-pick magnitude is `value / pickCount`. Tier pick maximums count picks, not entries |

Bonuses are applied when item is **equipped**, removed when unequipped.

| Type | Variable | Effect |
|------|----------|--------|
| `attribute` | attribute name from `AttributeSettings.attributeNames` | Adds to attribute value (and to any resource the attribute feeds through `attributeStatModifiers`) |
| `skill` | Skill id | Adds to skill level |
| `resource` | Resource id | Adds to resource max |
| `stat` | `damage` | Adds to outgoing damage (each point = +10% damage) |
| `stat` | `armor` | Reduces incoming damage by `armor / 1000` (each point = 0.1% reduction), capped at 90%. 900 armor reaches the cap. |

Only `damage` and `armor` are valid `stat` variables. Skill and resource targets are record ids, the same ids triggers and traits use; the AI sees their display names. A bonus applies only to a character who has the target (a skill bonus needs the character to have that skill).

## AI-Generated Items

When the AI generates items (loot, rewards, shop inventory), it uses explicit add/remove/equip/unequip operations. The AI determines item bonuses based on narrative context, enemy difficulty, and progression.

**Key difference**: Predefined items are fully authored — their bonuses, tier and value are exactly as specified. AI-generated items follow the world's item tiers (see `ItemSettings.tiers` in the settings reference):

- With tier generation on, each new item gets a tier from those that allow generation and a value, clamped into that tier's `valueRange`.
- A new equippable item keeps only the bonuses that fit its tier's `bonusPolicy`: at most `initialMaximumPicks` picks, and only the `allowedBonuses` targets and per-pick ranges when that list is set. Non-equippable items get no bonuses.
- On tiers with `refinedMaximumPicks`, an owned equippable item can gain one more bonus pick at a time through play, up to that total, with at most two picks per bonus type.
- With tier generation off, the AI keeps generating items without assigning tiers or values.

Narrator-created items must use a slot defined in `ItemSettings.itemSlots` for their category; an item naming an unknown slot for that category is rejected. Define every slot the world should be able to hand out, or rely on a catch-all slot (see Slot matching rules).

## Item Images

Authored item images are retained through item creation and carried onto spawned inventory items, along with the `imageFocusX` / `imageFocusY` / `imageZoom` crop settings.

When an item has no authored image, the engine can generate one from the item's name, category, slot, and description, plus the world's item image-prompt instructions. `ItemSettings.imageGenerationEnabled` sets whether it does; a player's own item-image preference takes precedence.

## Equipment Slots

Slots are defined in `ItemSettings.itemSlots` (world setting):

| Field | Notes |
|-------|-------|
| `slot` | Slot identifier |
| `category` | Item category that can equip here |
| `quantity` | How many items can equip to this slot |

When equipping:
1. Check if slot is valid for item's `slot` and `category`
2. If slot is full, first item is unequipped
3. Bonuses applied on equip, removed on unequip

**Slot matching rules:**
- An authored item's `slot` must belong to an `itemSlots` entry with the same `category` as the item
- A slot whose name equals its category acts as a catch-all: it accepts any item of that category, even if the item names a different slot
- Slot and category matching is case- and whitespace-insensitive

## Currency Stacking

Items named `ItemSettings.currencyName` stack by name alone. Other items stack only when they come from the same definition and match all properties.

## Starting Items

All characters receive `ItemSettings.startingItems` plus:
- Items from selected traits
- Items from story start
- Items from learned skills

All are automatically equipped if possible.

## Cross-References

| Field | References |
|-------|------------|
| `category` | `ItemSettings.itemCategories` (world setting, `get world`) |
| `slot` / `Equipment.slot` | `ItemSettings.itemSlots` (world setting) |
| `bonuses.variable` (attribute) | `AttributeSettings.attributeNames` (world setting) |
| `bonuses.variable` (skill) | Skill id (`find` Skill) |
| `bonuses.variable` (resource) | Resource id (`find` Resource) |
| `tier` | A key of `ItemSettings.tiers` (world setting) |
| `estimatedValue` | The tier's `valueRange`, in `ItemSettings.currencyName` |
| (referenced by) StoryStart, Trait, `ItemSettings` `startingItems[].item`, and `StartingItems.items[].item` on story starts, traits and skills | ItemDefinition id |
| (referenced by) `item-add` / `item-remove` effects, `player-item` conditions | ItemDefinition id |
