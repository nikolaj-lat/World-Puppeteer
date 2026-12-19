---
name: realms
description: Schema and rules for creating realms
context: fork
agent: realms
---

# Realms

A realm is an entity with the `Realm` component. A place's data is spread over several components on the same entity, so each field below names its component. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe <Component>` shows a component's fields in this world.

## Required Fields

| Component | Field | Requirement |
|-----------|-------|-------------|
| `Realm` | | Always `{}`. A realm has no fields of its own |
| `Place` | | Always `{}`. Marks the entity as a place |
| `Name` | `name` | Display name. Names may repeat; keep them distinct when triggers need to target the realm |
| `Description` | `text` | One paragraph describing the realm's nature and atmosphere |

## Conditional Fields

| Component | Field | When to Include |
|-----------|-------|-----------------|
| `Discovery` | `initialKnown` | Set to `false` to hide from map at game start. Omit or set `true` for visible by default |

## Never Include

| Component | Reason |
|-----------|--------|
| `Transform` | Managed by the game. A realm is the top of the hierarchy and has no parent |
| `Secrets`, `SceneImages`, `VisualTags` | Nothing reads them on a realm |

## Realm Access

Players can only access locations in **known** realms. At runtime:
- Realms default to `Discovery.initialKnown: true` unless it is explicitly set to `false`
- Use `initialKnown: false` for realms the player must discover through gameplay
- Revealing a realm doesn't reveal its regions or locations

## Reference

For detailed documentation, see [realms-reference.md](references/realms-reference.md).
