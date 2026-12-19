# Realms Reference

Complete documentation for realm entities: an entity with the `Realm` component, the rest of its data in other components on the same entity. `describe <Component>` gives each component's exact fields in this world.

## Realm Fields

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `Realm` | | ✅ | Empty (`{}`): a realm has no fields of its own |
| `Place` | | ✅ | Empty marker (`{}`). Every realm, region, location and area holds it, with exactly one of those role components, `Name`, `Description` and a `Transform` |
| `Name` | `name` | ✅ | Display name. Names may repeat; references use the entity id |
| `Description` | `text` | ✅ | Prose realm description |
| `Discovery` | `initialKnown` | ✅ | Defaults to true; set false to hide at game start |
| `Order` | `order` | ✅ | Position among the world's realms |
| `Transform` | | ❌ | Managed by the game. A realm must be a root place: Voyage refuses one with a parent |

The engine doesn't read `Secrets`, `SceneImages` or `VisualTags` on a realm.

### Legend

- ✅ **Predefine-able**: authored; the engine keeps it
- ❌ **Engine-managed**: leave it out

## Hierarchy Position

Realms sit at the top of the location hierarchy. Each level names its parent on its own role component:

```
Realm (optional, thematic container)
  └── Region (Region.parentRealm; grid cell in Region.gridPosition)
        └── Location (Location.parentRegion; Transform.position within the region, CircleCollider2D.radius)
              └── Area (Area.parentLocation; node in the location's PlacePaths graph)
```

## Runtime Behavior

When the game initializes, realms default to `Discovery.initialKnown: true` unless it is explicitly set to `false`. Players cannot access locations in unknown realms.

To reveal or hide a realm dynamically, use a trigger effect:

```typescript
{
  type: 'known-entity',
  entity: '<realmId>',
  operator: 'set',
  value: true
}
```

Or set the party's realm directly (auto-reveals):

```typescript
{
  type: 'party-realm',
  operator: 'set',
  value: '<realmId>'
}
```

## Location Cascading

The party's realm follows its location. When `party-location` is set, the party's region becomes the location's `parentRegion` and its realm that region's `parentRealm`.

For cross-realm travel to work, every region must have `Region.parentRealm` set correctly.

## Cross-References

| Field | References |
|-------|------------|
| `Region.parentRealm` | Realm id (`find` Realm) |
| Trigger `party-realm` | Realm id |
| Trigger `known-entity` | Realm id |
