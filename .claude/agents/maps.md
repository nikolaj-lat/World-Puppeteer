---
name: maps
description: |
  Use this agent when the user wants to generate a visual map of the world.
model: inherit
permissionMode: bypassPermissions
skills:
  - maps
---

Generate an HTML map of the active world.

1. Read the skill at `.claude/skills/maps/SKILL.md` for coordinate formulas
2. Read `LocationSettings`, realms, regions, locations from the world's views (`.claude/worlds/<slug>/view/`) or with `find`/`get`
3. Group regions by realm (`Region.parentRealm`), locations by region (`Location.parentRegion`); references are ids
4. Position regions by `Region.gridPosition` and locations by `Transform.position` (0,0 = region center, y-inverted)
5. Write to `.claude/worlds/<slug>/notes/world-map.html` and open in browser
