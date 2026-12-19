# Factions Reference

Complete documentation for faction entities: an entity with the `Faction` component, the rest of its data in other components on the same entity. `describe <Component>` gives each component's exact fields in this world.

## Faction Fields

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `Faction` | `factionType` | ⚠️ | `minor` \| `major`. Defaults to `minor` when omitted. major: passed to new-region generation, journal label "World"; minor: journal label "Local" |
| `Name` | `name` | ✅ | Faction name. Names may repeat; references use the entity id. Required on a faction |
| `Description` | `text` | ✅ | Public information about the faction. Required on a faction |
| `Secrets` | `text` | ✅ | Secret information revealed via gameplay |
| `Discovery` | `initialKnown` | ✅ | true: in the journal from the start. false or omitted: hidden until the story names the faction |
| `Order` | `order` | ✅ | Position among the world's factions |
| `Transform` | | ❌ | Managed by the game; Voyage refuses a creator-set one. A faction is not a place |

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread
- ⚠️ **Calculated default**: Has fallback logic if not predefined
- ❌ **Always overwritten**: Set by initialization regardless of what exists in config

## Initialization Behavior

Factions are copied into the game as authored; apart from `factionType`'s default, no field is overwritten or defaulted at game start.

A faction is known only when `Discovery.initialKnown` is `true`. With `initialKnown: false`, or with no `initialKnown` field at all, it is hidden: absent from the journal and reading as not known to `known-entity` trigger conditions, until the latest story text names it in full as a whole word or a `known-entity` effect reveals it.

## Factions Are Authored Content

The authored faction roster is the complete roster for the game. The engine feeds factions to the AI as fixed context (`Name.name`, `Description.text`, `Secrets.text`, type, and known state) and manages their known state during play, through story mentions and triggers.

## Faction Types

| Type | Effect |
|------|--------|
| `minor` | Labelled "Local" in the journal |
| `major` | Labelled "World" in the journal. Also included as context whenever the engine generates a new region, so new regions can reference it |

## NPC Association

NPCs belong to factions via their `faction` field (the faction's id).

The story prompt tells the narrator, as narrator-only context, which faction an NPC belongs to.

## Location Presence

Factions are associated with regions and locations through those places' `FactionPresence` component (`factionIds`, a list of faction ids). A faction itself holds no place.

## Discovery Mechanic

Factions start known only with `Discovery.initialKnown: true`. An unknown faction is hidden from the party's faction list until it becomes known, which happens in two ways:

**Story mention.** After each turn the engine scans the latest story text for the faction's full `Name.name` as a whole word. Matching ignores case and collapses spacing, so "the iron legion" reveals `Iron Legion`. Each turn's scan covers that turn's story text, so a faction a trigger has hidden again stays hidden until its name is written again.

**Trigger.** A `known-entity` effect sets the known state directly, in either direction:
```typescript
{
  type: 'known-entity',
  entity: '<factionId>',
  operator: 'set',
  value: true
}
```

A hidden faction is revealed by any whole-word mention of its full name, including ordinary phrases, so give hidden factions distinctive names the narrator can plausibly write out verbatim.

## Cross-References

No cross-reference fields live on factions themselves. Factions are referenced by:

| Field | References |
|-------|------------|
| `FactionPresence.factionIds` on a Region or Location | Faction ids |
| NPC `faction` | Faction id |
| `known-entity` trigger `entity` | Faction id |
