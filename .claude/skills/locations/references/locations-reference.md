# Locations Reference

Complete documentation for location and area entities. A location is an entity with the `Location` component, an area one with the `Area` component; the rest of their data lives in other components on the same entity. `describe <Component>` gives each component's exact fields in this world.

## Location Fields

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `Location` | `parentRegion` | ✅ | Id of the containing Region entity. Voyage warns about a location without one |
| `Location` | `entryAreaId` | ✅ | Id of the area where the party arrives. Must be a direct child Area of this location and its first area by `Order`; Voyage refuses any other. Without it the party arrives in the first area |
| `Location` | `outdoor` | ✅ | Where Location has it. Whether the place is open to the sky. `false` skips image variants scoped to outdoor places. Unset, those variants only show art that already exists; `true` also lets new versions be made |
| `Location` | `imageVariants` | ✅ | Where Location has it. This place's choices for the world's image variants (see Image Variants) |
| `Place` | | ✅ | Empty marker (`{}`). Every realm, region, location and area holds it, with exactly one of those role components, `Name`, `Description` and a `Transform` |
| `Name` | `name` | ✅ | Display name. Names may repeat; references use the entity id |
| `Description` | `text` | ✅ | Description of the location |
| `Transform` | `position` | ✅ | `{ x, y }`, measured from the center of the location's region (see Map Placement). Creators can set only `x` and `y`; `z`, `rotation`, `scale` and `parentId` are managed by the game and Voyage refuses them |
| `CircleCollider2D` | `radius` | ⚠️ | Size of the location. Must be positive. Defaults to 10 when the component is present without it. Without the component the location is a point with no footprint. Travel that ends within the radius arrives at the location. `offset` is managed by the game |
| `DetailGeneration` | `complexityType` | ⚠️ | `simple` \| `complex` \| `wilderness`. Treated as `simple` when absent |
| `DetailGeneration` | `detailType` | ⚠️ | `basic` \| `detailed`. `basic` triggers AI generation (see Location Detail Generation). Defaults to `detailed` when the component is present without it |
| `Secrets` | `text` | ✅ | Secret information revealed through exploration |
| `VisualTags` | `tags` | ✅ | Short visual details that guide generated images of the location. Replaced when the engine generates the location's details |
| `SceneImages` | `establishingShot` | ✅ | Establishing-shot image with its crop (see Scene Image). When `imageUrl` is absent, the engine generates an image during play and saves it back; an existing image is never regenerated |
| `Discovery` | `initialKnown` | ✅ | Known at game start only when `true`; otherwise unknown until the party visits it |
| `Discovery` | `hidden` | ✅ | Takes the location out of the playable world until revealed (see Hidden Locations). The `location-hidden` trigger effect switches it during play. Only locations take it |
| `FactionPresence` | `factionIds` | ✅ | Ids of factions that operate in this location |
| `NPCLevelRange` | `min`, `max` | ✅ | Whole numbers, `min` at least 1, `max` at least `min`. Optional level band for NPCs generated here. NPCs with no explicit level are rolled near party level, then clamped into this band. Takes priority over the region's band. NPCs with an explicit level ignore it |
| `Order` | `order` | ✅ | Position among the world's locations |

Other collider, camera, label and mesh components are managed by the game; Voyage refuses creator changes to them.

### Scene Image

| Field | | Notes |
|-------|---|-------|
| `crop` | ✅ | `{ focus: { x, y }, zoom }`. Required whenever the image object is present. focus x/y run 0..100 (50 = centered, the default); zoom runs 100..300 (100 = no zoom, the default). Out-of-range values are clamped |
| `imageUrl` | ✅ | Image URL. Optional; generated during play when absent |

### Image Variants

A record keyed by variant key: one from `LocationSettings.imageVariants`, or the built-in `day` and `night`. A key that names no variant is ignored, with a warning. A variant without an entry follows the world's settings.

| Field | | Notes |
|-------|---|-------|
| `mode` | ✅ | `auto` \| `manual` \| `disabled`. `auto` draws the variant from the place's image. `manual` shows `imageUrl`. `disabled` lets the next matching variant, or the base image, show. Unset, an entry with an `imageUrl` counts as `manual` |
| `imageUrl` | ✅ | The image shown for `manual`, which requires it. Must be hosted by Voyage |
| `promptGuidance` | ✅ | Added to the variant's own guidance when this place's version is drawn |

An entry with a `mode` applies even where the variant's scope would skip the place.

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread
- ⚠️ **Calculated default**: Has fallback logic if not predefined
- ❌ **Always overwritten**: Set by initialization regardless of what exists in config

### Hidden Locations

A hidden location (`Discovery.hidden`) is left out of the map, travel (travel toward it is ignored), discovery, random story-start picks, and the AI's picture of the world: nearby places, travel options, the scene, the region map, quest generation and encounters. `Discovery.initialKnown: false` only keeps a location off the map until the party discovers it; `hidden` removes it from play entirely until revealed.

The party's current location is never treated as hidden while the party is there. When every location a story start lists is hidden, the party still starts at one of them: it stays visible while the party remains, and is hidden again once they leave unless something reveals it. Voyage's validator reports a story start whose locations are all hidden.

### Map Placement

A location's `Transform.position` is local to its region: `0, 0` is the region's center, north is +y and east is +x. Locations sit within half of `regionSize` (`LocationSettings` world setting) of the region center in either direction; Voyage flags a location outside its region's bounds. A point beyond a region's edge belongs to the neighbouring grid cell in the same realm.

## Area Fields

Each area is its own entity with the `Area` component, pointing at exactly one Location through `parentLocation`. An area without a parent Location is rejected.

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `Area` | `parentLocation` | ✅ | Id of the Location the area belongs to |
| `Area` | `outdoor` | ✅ | Where Area has it. As on the location; unset, the area follows its location |
| `Area` | `imageVariants` | ✅ | Where Area has it. As on the location, for the area's own image |
| `Place` | | ✅ | Empty marker (`{}`), as on the location |
| `Name` | `name` | ✅ | Optional display label. Paths, story starts, and NPC placement reference the area by its id |
| `Description` | `text` | ✅ | Brief description of the area |
| `PlacePaths` | `placeIds` | ✅ | Ids of connected Area entities in the same location (must be bidirectional) |
| `SceneImages` | `establishingShot` | ✅ | Establishing-shot image with its crop (same shape as on the location). When `imageUrl` is absent, the engine generates an image during play and saves it back; an existing image is never regenerated |
| `VisualTags` | `tags` | ❌ | Engine-written cache of the tags used for the area's image prompt |
| `Order` | `order` | ✅ | Position among the location's areas, ascending. The first area is the location's entry area |
| `Transform` | | ❌ | Managed by the game; Voyage refuses a creator-set one |

The engine doesn't read `Secrets` or `Discovery.initialKnown` on an area.

An area's `PlacePaths` tell the AI which areas connect to it.

**Path rules:**
- Voyage warns when A lists B but B does not list A
- Areas the engine generates get reverse paths added, and unreachable ones are linked to the first area
- Paths only work within a location, not between locations

## Complexity Types

`DetailGeneration.complexityType`:

| Type | Behavior |
|------|----------|
| `simple` | No area generation |
| `complex` | Areas generated on first visit while `detailType` is `basic` |
| `wilderness` | No new quests are generated while the party is there |

When travel ends outside every location, the party is in the region but not at any named place.

## Detail Types

`DetailGeneration.detailType`:

| Type | Behavior |
|------|----------|
| `basic` | AI generates areas and `Secrets.text` on first visit (complex locations only) |
| `detailed` | Full description provided, no generation needed |

## Movement Types

The system has four movement mechanisms:

| Type | Scope | How It Works |
|------|-------|--------------|
| **MOVE** | Within a location | Any area of the current location; `PlacePaths` guide the AI |
| **TRAVEL** | Between locations | Uses coordinate distance, no path graph |
| **TELEPORT** | Anywhere | Bypasses all constraints |
| **FAST TRAVEL** | Anywhere | Like teleport, with optional location/area targeting |

### Movement Difficulty

Travel is simple unless the party is restrained, in combat, or the destination is not yet established (those cases call for a skill check). Naming a destination that is not a defined location does not fail: the party travels toward it as an untracked destination, moving northward by the average travel distance. Travel is impossible only when the destination is explicitly locked by its text: a boss guarding it, sealed access, a required access item, or authority clearance. A location or area that should be gated must state the lock in its `Description.text`, its `Secrets.text`, or the area's `Description.text`; otherwise players get a skill check at most.

## Location Detail Generation

Only runs when `DetailGeneration.complexityType` is `complex` AND `DetailGeneration.detailType` is `basic`.

Reads: `Description.text`, existing areas
Generates: areas (with `PlacePaths`), `Secrets.text`, `VisualTags`; then sets `detailType` to `detailed`

## Cross-References

| Field | References |
|-------|------------|
| `Location.parentRegion` | Region id (`find` Region) |
| `Location.entryAreaId` | Area id, a direct child of this location |
| `FactionPresence.factionIds` | Faction ids (`find` Faction) |
| `Area.parentLocation` | Location id |
| `PlacePaths.placeIds` | Area ids in the same location |
| `Location.imageVariants`, `Area.imageVariants` keys | `key` of a `LocationSettings.imageVariants` entry, `day` or `night` |
| (referenced by) `location-hidden`, `location-move`, `location-image` effects | Location id; `location-image` also targets Area ids |
