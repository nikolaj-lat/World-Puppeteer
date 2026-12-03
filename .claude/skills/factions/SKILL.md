---
name: factions
description: Schema and rules for creating factions
context: fork
agent: factions
---

# Factions

Edit `tabs/factions.json`.

The factions authored here are the world's complete roster: the engine uses them as fixed context during play and reveals them as the story names them.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. The record's key is its entity ID, never the name |
| `basicInfo` | Three-sentence structure (see format below) |
| `factionType` | `"major"` if the faction should span into newly generated regions, `"minor"` if not |
| `hiddenInfo` | Full paragraph of secrets (see guidelines below) |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `initialKnown` | `true` for factions the party knows from the start. `false`, or no `initialKnown` at all, hides the faction until the story names it |

## Never Include

Omit these fields (auto-set at runtime):
- `embeddingId`, `embedding`

## basicInfo Format

Three sentences covering scope, purpose, and public perception:

1. One sentence about what the faction is and its scope
2. One sentence about their goals or activities
3. One sentence about how outsiders perceive them

Format: "[Name] is [scope description]. They [primary activity or goal]. [Public reputation or perception]."

## hiddenInfo Guidelines

Write a full paragraph revealing what is not publicly known. Mix different types of secrets:
- True origins or founding history
- Internal conflicts or power struggles
- Secret alliances or enmities with other factions
- Hidden resources, locations, or capabilities
- Long-term plans or hidden agendas
- Dark secrets or moral compromises

Both narrative depth AND gameplay-useful information should be included.

## Discovery Mechanics

`initialKnown` has no default. A faction with `initialKnown: true` is in the journal from the start; one with `initialKnown: false`, or with no `initialKnown` field, stays hidden until discovered. Set `initialKnown: true` on every faction the party should recognize from turn one, and leave secret organizations, hidden cults, and factions the player must discover through gameplay hidden.

A hidden faction becomes known when the latest story text contains its full `name` as a whole word (case and spacing insensitive), or when a `known-entity` trigger effect marks it known. Give hidden factions distinctive names that can plausibly appear verbatim in narration.

## Schema

```typescript
interface Faction {
  name: string
  basicInfo: string
  factionType: 'minor' | 'major'
  hiddenInfo: string
  initialKnown?: boolean
}
```

## Faction + World Lore Sync

When creating a faction, you must also create a corresponding World Lore entry. The world lore entry's `name` must match the faction's `name` exactly (each has its own entity ID as its key). The faction `basicInfo` and world lore `text` must be **identical** (same text, two retrieval pathways: semantic search for lore, direct lookup for the faction).

## Keys, References and Renaming

- The record's key is its Voyage entity ID. For a new record, take a fresh ID from `node .claude/scripts/new-id.js` (pass a count for several); never use the name as the key.
- Every reference to another record holds that record's ID, never its name. Look IDs up with `node .claude/scripts/find-id.js "[name]"`; it also turns an ID back into a name.
- To rename a record, change its `name`. Never change its key.
- Keep the faction and its matching world lore entry paired by name: when renaming one, rename the other to the same `name`.

## Reference

For detailed documentation, see [factions-reference.md](references/factions-reference.md).
