---
name: locations
description: Schema and rules for creating locations
context: fork
agent: locations
---

# Locations

A location is an entity with the `Location` component; each of its areas is a separate entity with the `Area` component. A place's data is spread over several components on the same entity, so each field below names its component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe <Component>` shows a component's fields in this world.

## Required Fields

| Component | Field | Requirement |
|-----------|-------|-------------|
| `Location` | `parentRegion` | Id of an existing Region (`find` Region) |
| `Place` | | Always `{}`. Marks the entity as a place |
| `Name` | `name` | Display name. Names may repeat; keep them distinct when triggers or story starts need to target the location |
| `Description` | `text` | Freeform descriptive paragraph about the location |
| `Transform` | `position` | `{ x, y }`: generate a random point within the region (see Coordinate System). Only `x` and `y` |
| `CircleCollider2D` | `radius` | Infer from description (see Radius Guidelines below) |
| `DetailGeneration` | `complexityType` | Always `"complex"` |
| `DetailGeneration` | `detailType` | Always `"detailed"` |
| `Secrets` | `text` | Full paragraph with location secrets - always include |
| `SceneImages` | `establishingShot` | The location's establishing-shot image: `{ crop: { focus: { x, y }, zoom }, imageUrl }`. `crop` (focus x/y and zoom) is required whenever the image object is present; `imageUrl` is optional. Focus x/y run 0..100 (50 = centered), zoom 100..300 (100 = no zoom); out-of-range values are clamped |

## Conditional Fields

| Component | Field | When to Include |
|-----------|-------|-----------------|
| `Discovery` | `initialKnown` | `true` for a place the party knows at game start. Without it the location stays off the map until the party visits it |
| `Discovery` | `hidden` | `true` only for a place that must not exist in play until a trigger reveals it (`location-hidden` effect). For places players can simply discover, use `initialKnown: false` |
| `FactionPresence` | `factionIds` | Faction ids - only for major plot-relevant faction presence |
| `NPCLevelRange` | `min`, `max` | Level band for NPCs generated here whose level you don't set explicitly. Use it to keep a low-level village or a high-level dungeon on-theme regardless of party level |
| `Location` | `entryAreaId` | Only when the location has areas. It must be the location's first area (see Areas); without it the party still arrives in the first area |
| `Location` | `outdoor` | Where Location has it. `true` for a place open to the sky, `false` for an enclosed one. Decides whether open-air image variants such as day and night apply |
| `Location` | `imageVariants` | Where Location has it. Only when this place should treat one of the world's image variants differently (see Image Variants) |

## Never Include

Omit these (auto-set at runtime or managed by the game):
- `VisualTags`
- `Transform` fields other than `position.x` and `position.y` (`z`, `rotation`, `scale`, `parentId`): the location's parent is `Location.parentRegion`
- `CircleCollider2D.offset`, and any other collider, camera, label or mesh component

## Areas

For locations with distinct internal spaces, define interconnected areas. Each area is its own entity: `create` it with `Area` (`parentLocation` set to the location's id), `Place: {}`, `Name` and `Description`. Voyage rejects an Area without a parent Location. Create all areas first, then `set` their `PlacePaths` once every id exists.

Each area needs:
- `Area.parentLocation`: Id of the Location it belongs to
- `Place`: Always `{}`
- `Description.text`: Freeform description of the area
- `PlacePaths.placeIds`: Ids of connected Area entities in the same location
- `Name.name` (optional): Display label only. Paths, story starts, and NPC placement reference the area by its id
- `SceneImages.establishingShot`: The area's establishing-shot image, `{ crop: { focus: { x, y }, zoom }, imageUrl }`. `crop` (focus x/y and zoom) is required whenever the image object is present; `imageUrl` is optional. When `imageUrl` is absent, the engine generates an image during play and saves it back; an existing image is never regenerated

`Area.outdoor` and `Area.imageVariants` work as on the location, where Area has them. An area without `outdoor` follows its location; set it on an area that differs.

A location's areas are ordered by each area's `Order` component (`order`, ascending). The first is where the party arrives, so give the arrival area the lowest `order`. If you set `Location.entryAreaId`, it must name that same first area; Voyage refuses any other.

Do not set `VisualTags`, `Transform`, `Secrets` or `Discovery` on areas.

Rules:
- Use Title Case for area names (they are display strings, not programmatic identifiers)
- All paths must be bidirectional (if A links to B, B must list A)
- Areas can be 0 or more - no minimum required

### Areas Are Discrete Spaces

Each area is one place a person can stand in and take in at once.
- **Never plural.** A name that covers several rooms, halls, cells, or shops is several areas. Define each one separately, or describe them together inside one area as part of what is there.
- **No sub-spaces.** Parts of one space (a corner, a feature, furniture, a stage or altar within a hall) are not areas. Describe them inside the area. If two people could talk across a boundary without raising their voices, it is one area.
- **One space per area.** Never combine two spaces in one area's name or description.
- **No filler areas.** Never add catch-all areas that stand for the space between places. Every area is a specific space with its own character.

### Logical Layout

- **Paths follow physical access.** Link two areas only when a person can walk directly from one to the other: a door, a stair, a gate, a short open stretch. A room reached only through a hall paths only to that hall.
- **Arrival area first.** Give the lowest `order` to the exterior, entrance, or public space, and order the rest roughly from outside in.
- **Areas only where scenes split.** Add areas when a scene could plausibly happen in one space and a different scene in another: an exterior and an interior, a public room and a private one, a space a quest or event uses. A place with only one such space needs no areas.

## Image Variants

The world's image variants (`LocationSettings.imageVariants`, see the settings skill) show other versions of a place's image, by time of day or story state. A place needs nothing for them to work. `imageVariants` on a location or area is a record keyed by variant key, only for exceptions:

```typescript
{ "[variant key]": { mode: "auto" | "manual" | "disabled", imageUrl?: "[Voyage-hosted URL]", promptGuidance?: "[what differs at this place]" } }
```

- `auto` has the variant drawn from the place's own image, with `promptGuidance` as an extra note
- `manual` shows `imageUrl` as is, and requires it
- `disabled` turns the variant off here; the next matching one shows instead

## Evergreen Descriptions

A location's `Description.text` and `Secrets.text`, and an area's `Description.text`, describe the place as it persists across play.
- **No individual NPCs.** Never characterize a specific person (appearance, temperament, habits, secrets) in location or area text. NPCs can die, leave, or be replaced, and their details belong on their NPC entities. Refer to roles and functions instead.
- **No story-start moments.** Never write the situation of a story start, quest, or event as a permanent condition of the place. Describe ongoing character, recurring uses, and standing dangers, not what is happening at one moment.

## Gated Locations and Areas

Travel to a location or area is only impossible when its text explicitly establishes a lock: a boss guarding it, sealed access, a required access item, or authority clearance. Without such a statement, players get a skill check at most and can always attempt to go there. Even naming a destination that is not a defined location does not fail; the party simply travels toward it as an untracked destination. If a place should be gated, say so plainly in its `Description.text`, its `Secrets.text`, or the area's `Description.text`.

## Coordinate System

- `Transform.position` is measured from the center of the location's region, not across the whole world
- Check `regionSize` in the `LocationSettings` world setting (`get world`) to determine bounds
- Valid range is `-regionSize/2` to `regionSize/2` on each axis; Voyage flags a location outside its region's bounds
- North is +y, east is +x
- The location's radius must not extend beyond bounds (x ± radius and y ± radius must stay within range)
- No two locations can overlap (distance between centers must be >= sum of radii)
- `find` Location with `where: { parentRegion: <regionId> }` and `get` each to check existing coordinates and radii and avoid overlap

## Radius Guidelines

Radius (`CircleCollider2D.radius`) is the location's size in map units. Author 1, 2, or 3:

| Radius | Size | Use for |
|--------|------|---------|
| `1` | small | Rooms, single buildings, small structures |
| `2` | medium | Villages, camps, modest settlements |
| `3` | large | Towns, cities, sprawling sites |

Larger values widen the stretch of map that counts as the location (travel ending within it arrives there) and the encounter-free distance when leaving it.

## Reference

For detailed documentation, see [locations-reference.md](references/locations-reference.md).
