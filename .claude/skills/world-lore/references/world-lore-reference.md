# World Lore Reference

Complete documentation for world lore entities: an entity with the `WorldLore` component, its title and text in other components on the same entity. `describe <Component>` gives each component's exact fields in this world.

## WorldLore Fields

| Component | Field | | Notes |
|-----------|-------|---|-------|
| `WorldLore` | | ✅ | Empty marker (`{}`) with no authored fields. The engine fills its own fields for lore derived from play |
| `Name` | `name` | ✅ | Title of the lore topic. Optional on a lore entry. Names may repeat; references use the entity id |
| `Description` | `text` | ✅ | The lore content itself. Required on a lore entry. Converted to a narrator memory at runtime; its embedding is generated automatically |
| `Order` | `order` | ✅ | Position among the world's lore entries |

### Legend

- ✅ Authorable

## How Lore is Retrieved

World lore is retrieved via semantic search during story generation. An entry whose `Name.name` (or id, when unnamed) appears in the query is also included by exact match.

```
Current Context (player action, story text)
    ↓
Generate embedding for query
    ↓
Compare query embedding to all worldLore embeddings
    ↓
Return top matches by similarity score
    ↓
Inject into AI prompt as "SETTING INFORMATION (NARRATOR-ONLY)"
```

The AI receives matching lore entries as context but treats them as narrator-only knowledge - it won't reveal them directly to players without narrative justification.

## Memory Injection

Retrieved lore is injected as narrator-only context in several AI tasks (story generation, the opening scene, NPC chat, action resolution, character background, region details, item images). Each task wraps the lore with a short header before passing it to the model.

## Embedding Generation

Embeddings are generated automatically for every entry; no action required from authors.

## Region Filtering

During retrieval, NPC and location memories are filtered by current region. However, **worldLore is not region-filtered** - it's always available for retrieval regardless of player location.

This makes worldLore ideal for:
- Global world rules and history
- Information relevant across multiple regions
- Secrets that should be accessible anywhere

## Used By Tasks

| Task | How Used |
|------|----------|
| Story generation | Retrieves relevant lore for context |
| Memory retrieval | Searches lore by semantic similarity |
| Embedding | Generates each entry's embedding |
