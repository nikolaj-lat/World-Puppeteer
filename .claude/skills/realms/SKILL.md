---
name: realms
description: Schema and rules for creating realms
context: fork
agent: realms
---

# Realms

Edit `tabs/realms.json`.

## Required Fields

| Field | Requirement |
|-------|-------------|
| `name` | Display name. The record's key is its entity ID, never the name |
| `basicInfo` | One paragraph describing the realm's nature and atmosphere |

## Conditional Fields

| Field | When to Include |
|-------|-----------------|
| `initialKnown` | Set to `false` to hide from map at game start. Omit or set `true` for visible by default |

## Realm Access

Players can only access locations in **known** realms. At runtime:
- Realms default to `initialKnown: true` unless the config explicitly sets `initialKnown: false`
- Use `initialKnown: false` for realms the player must discover through gameplay
- Revealing a realm doesn't reveal its regions or locations

## Schema

```typescript
interface Realm {
  name: string           // Display name; the record's key is its entity ID
  basicInfo: string      // One-paragraph description
  initialKnown?: boolean        // Defaults to true; set false to hide at game start
}
```

## Keys, References and Renaming

- The record's key is its Voyage entity ID. For a new record, take a fresh ID from `node .claude/scripts/new-id.js` (pass a count for several); never use the name as the key.
- Every reference to another record holds that record's ID, never its name. Look IDs up with `node .claude/scripts/find-id.js "[name]"`; it also turns an ID back into a name.
- To rename a record, change its `name`. Never change its key.

## Reference

For detailed documentation, see [realms-reference.md](references/realms-reference.md).
