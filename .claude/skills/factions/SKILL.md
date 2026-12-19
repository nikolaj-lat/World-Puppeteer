---
name: factions
description: Schema and rules for creating factions
context: fork
agent: factions
---

# Factions

A faction is an entity with the `Faction` component; the rest of its data lives in other components on the same entity, so each field below names its component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe <Component>` shows a component's fields in this world.

The factions authored here are the world's complete roster: the engine uses them as fixed context during play and reveals them as the story names them.

## Required Fields

| Component | Field | Requirement |
|-----------|-------|-------------|
| `Name` | `name` | Display name. Names may repeat, but discovery matches the name in story text, so keep it distinct |
| `Description` | `text` | Three-sentence structure (see format below) |
| `Faction` | `factionType` | `"major"` if the faction should span into newly generated regions, `"minor"` if not |
| `Secrets` | `text` | Full paragraph of secrets (see guidelines below) |

## Conditional Fields

| Component | Field | When to Include |
|-----------|-------|-----------------|
| `Discovery` | `initialKnown` | `true` for factions the party knows from the start. `false`, or no `initialKnown` at all, hides the faction until the story names it |

## Never Include

| Component | Reason |
|-----------|--------|
| `Transform` | Managed by the game. A faction has no place of its own; tie it to regions and locations through their `FactionPresence` (regions and locations agents) |
| `Place` | A faction is not a place |
| `SceneImages` | Nothing reads them on a faction |

## Description Format

Three sentences covering scope, purpose, and public perception:

1. One sentence about what the faction is and its scope
2. One sentence about their goals or activities
3. One sentence about how outsiders perceive them

Format: "[Name] is [scope description]. They [primary activity or goal]. [Public reputation or perception]."

## Secrets Guidelines

Write a full paragraph revealing what is not publicly known. Mix different types of secrets:
- True origins or founding history
- Internal conflicts or power struggles
- Secret alliances or enmities with other factions
- Hidden resources, locations, or capabilities
- Long-term plans or hidden agendas
- Dark secrets or moral compromises

Both narrative depth AND gameplay-useful information should be included.

## Discovery Mechanics

`Discovery.initialKnown` has no default. A faction with `initialKnown: true` is in the journal from the start; one with `initialKnown: false`, or with no `initialKnown` field, stays hidden until discovered. Set `initialKnown: true` on every faction the party should recognize from turn one, and leave secret organizations, hidden cults, and factions the player must discover through gameplay hidden.

A hidden faction becomes known when the latest story text contains its full `Name.name` as a whole word (case and spacing insensitive), or when a `known-entity` trigger effect reveals it. Give hidden factions distinctive names that can plausibly appear verbatim in narration.

## Faction + World Lore Sync

When creating a faction, you must also create a corresponding World Lore entry. The world lore's `Name.name` must match the faction's `Name.name` exactly. The faction's and the world lore's `Description.text` must be **identical** (same text, two retrieval pathways: semantic search for lore, exact name match for faction). Renaming the faction renames its world lore entry too, and a change to either description is made to both.

## Reference

For detailed documentation, see [factions-reference.md](references/factions-reference.md).
