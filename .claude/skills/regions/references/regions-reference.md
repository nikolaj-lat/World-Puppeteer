# Regions Reference

Complete documentation for region entities: an entity with the `Region` component, the rest of its data in other components on the same entity. `describe <Component>` gives each component's exact fields in this world.

## Region Fields

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `Region` | `gridPosition` | ✅ | `{ x, y }`, whole numbers: the region's cell on its realm's grid |
| `Region` | `parentRealm` | ✅ | Id of the Realm entity. Optional, but Voyage warns about a region without one when the world has realms |
| `Place` | | ✅ | Empty marker (`{}`). Every realm, region, location and area holds it, with exactly one of those role components, `Name`, `Description` and a `Transform` |
| `Name` | `name` | ✅ | Display name. Names may repeat; references use the entity id |
| `Description` | `text` | ✅ | Geographic and atmospheric description |
| `FactionPresence` | `factionIds` | ✅ | Ids of factions with an established presence or influence in the region |
| `Secrets` | `text` | ✅ | While the party is in the region, the narrator gets it as hidden information to reveal gradually, and encounters on arrival take hints from it. NPC chat doesn't read it |
| `Discovery` | `initialKnown` | ✅ | Known at game start only when `true`; otherwise unknown until the party is in it |
| `NPCLevelRange` | `min`, `max` | ✅ | Whole numbers, `min` at least 1, `max` at least `min`. Optional level band for NPCs generated in this region, used when the location has no band of its own. NPCs with no explicit level are rolled near party level, then clamped into this band. NPCs with an explicit level ignore it |
| `SceneImages` | `map` | ✅ | Region map image with its crop (see Scene Image). When `imageUrl` is absent, the engine generates a map during play and saves it back; an existing map is never regenerated |
| `Order` | `order` | ✅ | Position among the world's regions |
| `Transform` | | ❌ | Managed by the game: the region's map position comes from `gridPosition`. Voyage refuses a creator-set one |

The engine doesn't read `VisualTags` on a region.

### Scene Image

| Field | | Notes |
|-------|---|-------|
| `crop` | ✅ | `{ focus: { x, y }, zoom }`. Required whenever the image object is present. focus x/y run 0..100 (50 = centered, the default); zoom runs 100..300 (100 = no zoom, the default). Out-of-range values are clamped |
| `imageUrl` | ✅ | Image URL. Optional; generated during play when absent |

### Legend

- ✅ **Predefine-able**: authored; the engine keeps it
- ❌ **Engine-managed**: leave it out

## Coordinate System

Regions occupy whole-number cells on a 2D grid (`Region.gridPosition`), one grid per realm. The grid extends infinitely in all directions.

```
        North (+y)
           ↑
West (-x) ← → East (+x)
           ↓
        South (-y)
```

### Grid Layout

```
Region (-1,1)   Region (0,1)   Region (1,1)
Region (-1,0)   Region (0,0)   Region (1,0)
Region (-1,-1)  Region (0,-1)  Region (1,-1)
```

Two regions in the same realm can't share a cell; Voyage refuses the overlap. Regions in different realms may share coordinates.

### Cross-Region Travel

Each cell spans `regionSize` (the `LocationSettings` world setting, default 100) on each axis, centered on the region. A point beyond a region's edge belongs to the neighbouring cell in the same realm, so travel past a boundary continues into the adjacent region.

## Relationship to Realms

Realms are optional thematic containers. A region can exist:
- **Without a realm**: Omit `Region.parentRealm`; Voyage warns about it when the world has realms
- **Within a realm**: Set `Region.parentRealm` to the realm's id

Players can only access locations in regions whose realm is known (or regions without a realm).

Regions at the same coordinates in different realms can represent parallel locations.

## Relationship to Locations

Locations exist within regions. Each location names its containing region in `Location.parentRegion` and has a `Transform.position` measured from the region's center (`-regionSize/2` to `regionSize/2` on each axis).

Locations sit within half the region size of the center in either direction, with a positive `CircleCollider2D.radius`.

`LocationSettings.regionLocationCount` sets how many locations the AI generates in a new region.

## Location Cascading

The party's region and realm follow its location. When a trigger or travel action sets `party-location`, the party's region becomes the location's `parentRegion` and its realm that region's `parentRealm` (if set).

## Cross-References

| Field | References |
|-------|------------|
| `Region.parentRealm` | Realm id (`find` Realm) |
| `FactionPresence.factionIds` | Faction ids (`find` Faction) |
| (referenced by) `Location.parentRegion` | `find` Location with `where: { parentRegion: <regionId> }` |
