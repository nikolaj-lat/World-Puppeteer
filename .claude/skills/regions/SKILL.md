---
name: regions
description: Schema and rules for creating regions
context: fork
agent: regions
---

# Regions

A region is an entity with the `Region` component. A place's data is spread over several components on the same entity, so each field below names its component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe <Component>` shows a component's fields in this world.

## Required Fields

| Component | Field | Requirement |
|-----------|-------|-------------|
| `Region` | `gridPosition` | `{ x, y }` whole-number grid cell - must be adjacent to other regions in the same realm (see Coordinate System) |
| `Region` | `parentRealm` | Id of the Realm this region belongs to (`find` Realm) |
| `Place` | | Always `{}`. Marks the entity as a place |
| `Name` | `name` | Display name. Names may repeat; keep them distinct when triggers need to target the region |
| `Description` | `text` | One paragraph describing geography, climate, and atmosphere (see format below) |
| `SceneImages` | `map` | The region's map image: `{ crop: { focus: { x, y }, zoom }, imageUrl }`. `crop` (focus x/y and zoom) is required whenever the image object is present; `imageUrl` is optional. Focus x/y run 0..100 (50 = centered), zoom 100..300 (100 = no zoom); out-of-range values are clamped. When `imageUrl` is absent, the engine generates a map during play and saves it back; an existing map is never regenerated |

## Conditional Fields

| Component | Field | When to Include |
|-----------|-------|-----------------|
| `Discovery` | `initialKnown` | `true` for a region the party knows at game start. Without it the region stays unknown until the party is in it |
| `FactionPresence` | `factionIds` | Faction ids - only when region has dominant faction presence affecting the entire area |
| `Secrets` | `text` | What the narrator should know about the whole region and let surface gradually. A secret of one place belongs on that location |
| `NPCLevelRange` | `min`, `max` | Level band for NPCs generated anywhere in this region whose level you don't set explicitly. A location's own band overrides it. Use it to set a baseline difficulty for the whole region |

## Never Include

| Component | Reason |
|-----------|--------|
| `Transform` | Managed by the game. The region's place on the map is `Region.gridPosition`, its parent `Region.parentRealm` |

## Description Format

One paragraph covering three aspects:

1. **Geography** - Terrain, landmarks, natural features
2. **Climate/Atmosphere** - Weather patterns, sensory details, mood
3. **Inhabitant hints** - Who or what lives here, without full faction details

Format: "[Terrain description]. [Climate and atmospheric details]. [Brief mention of inhabitants or dangers]."

## Coordinate System

Regions sit on a whole-number grid through `Region.gridPosition`. **Within a realm, regions must be adjacent** (differ by 1 in x or y, not diagonal).

```
(-1,1)   (0,1)   (1,1)
(-1,0)   (0,0)   (1,0)
(-1,-1)  (0,-1)  (1,-1)
```

**Rules:**
- Regions in the same realm must form a connected grid (no isolated regions)
- Adjacent means sharing an edge, not diagonal
- Two regions in the same realm can't share a cell; Voyage refuses the overlap
- `find` Region (with `where: { parentRealm: <realmId> }`) and `get` each to check existing grid positions before assigning one

**Design guidance:**
- Place related regions adjacent to each other
- Consider travel routes when positioning
- North is +y, South is -y, East is +x, West is -x
- Regions at same coordinates in different realms can represent parallel locations

## Region Scope

Regions are large geographic areas containing multiple locations. Think:
- A forest, not a single grove
- A mountain range, not a single peak
- A coastal stretch, not a single beach
- A district or quarter, not a single building

Each region typically contains various locations.

## Reference

For detailed documentation, see [regions-reference.md](references/regions-reference.md).
