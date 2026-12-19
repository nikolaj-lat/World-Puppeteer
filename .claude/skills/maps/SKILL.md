---
name: maps
description: Generate visual maps of the world showing realms, regions, and locations. Use when the user wants to see a map or visualize the world layout.
context: fork
agent: maps
---

# Maps

Generate a self-contained HTML map from the active world. Output to `.claude/worlds/<slug>/notes/world-map.html` (the active slug is in `.claude/worlds/active`).

## Design

- Squares = regions, circles = locations
- No text on map - hover tooltips show name, coordinates, radius, description

## Data Sources

Read the world's views: `.claude/worlds/<slug>/view/<id>.json` holds one entity as `{ "<Component>": fields }` (the file name is its id), and `view/world.json` holds the world settings. `find` (Realm, Region, Location) and `get` return the same data. A place's data is spread over its components: the name is `Name.name`, the description `Description.text`. References (`Region.parentRealm`, `Location.parentRegion`) are entity ids.

```javascript
const dir = `.claude/worlds/${slug}/view`
const views = fs.readdirSync(dir)
  .filter(f => f.endsWith('.json') && f !== 'world.json')
  .map(f => ({ id: f.slice(0, -5), ...JSON.parse(fs.readFileSync(`${dir}/${f}`)) }))
const pick = c => views.filter(v => v[c])
const realms = pick('Realm'), regions = pick('Region'), locations = pick('Location')

const world = JSON.parse(fs.readFileSync(`${dir}/world.json`))
const regionSize = world.LocationSettings?.regionSize ?? 100
const coordRange = regionSize / 2
```

## Coordinate System

- **Region coordinates** (`Region.gridPosition.x`, `.y`): Whole-number cell within the realm grid
- **Location coordinates** (`Transform.position.x`, `.y`): Position within the region, where 0,0 is the region's center
- **Location size** (`CircleCollider2D.radius`): A location without it is a point
- `regionSize: 100` means location coordinates span -50 to 50
- **Y-axis**: Positive y goes UP (north), for regions and locations alike (invert for CSS: `top = centerY - (y * scale)`)

## Data Grouping

```javascript
// Group regions by realm id, locations by region id
const groupBy = (list, key) => list.reduce((acc, e) => ((acc[key(e)] ??= []).push(e), acc), {})
const realmRegions = groupBy(regions, r => r.Region.parentRealm)
const locsByRegion = groupBy(locations, l => l.Location.parentRegion)
```

## Region Grid Layout

For each realm, build a grid from region grid positions:

```javascript
function getGridBounds(regionList) {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  regionList.forEach(r => {
    const g = r.Region.gridPosition;
    if (g) {
      minX = Math.min(minX, g.x); maxX = Math.max(maxX, g.x);
      minY = Math.min(minY, g.y); maxY = Math.max(maxY, g.y);
    }
  });
  return { minX, maxX, minY, maxY };
}
// Grid dimensions: (maxX - minX + 1) columns, (maxY - minY + 1) rows
// Column = g.x - minX, row = maxY - g.y (north at the top)
```

## Location Positioning

Plot locations within their region cell using x,y coordinates relative to center:

```javascript
const coordRange = regionSize / 2; // e.g., 50
const scale = cellSize / (coordRange * 2);

// For each location:
const { x, y } = loc.Transform?.position ?? { x: 0, y: 0 };
const radius = loc.CircleCollider2D?.radius ?? 0;
const scaledDiameter = Math.max(6, radius * 2 * scale);
const centerX = cellWidth / 2;
const centerY = cellHeight / 2;
const left = centerX + (x * scale) - scaledDiameter / 2;
const top = centerY - (y * scale) - scaledDiameter / 2; // NEGATIVE for y inversion
```

## Steps

1. Read the world (views or `find`/`get`): settings, realms, regions, locations
2. Group regions by realm (`Region.parentRealm`), locations by region (`Location.parentRegion`)
3. For each realm, determine grid bounds from `Region.gridPosition`
4. Render realm as CSS grid, place regions at their grid cells (north at the top)
5. Within each region cell, plot locations using the positioning formula
6. Add hover tooltips for regions (`Name.name`, `Description.text`) and locations (`Name.name`, x, y, radius, `Description.text`)
7. Write to `.claude/worlds/<slug>/notes/world-map.html`, open in browser
