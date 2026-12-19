---
name: world-lore
description: Schema and rules for creating world lore
context: fork
agent: world-lore
---

# World Lore

A world lore entry is an entity with the `WorldLore` component; its title and text live in the `Name` and `Description` components on the same entity. Work through the World Puppeteer tools (`find`, `get`, `create`, `set`); `describe <Component>` shows a component's fields in this world.

World lore entries are **specific discoverable knowledge** - facts, history, legends, and secrets that the AI knows and can gradually reveal during gameplay. This is distinct from `worldBackground` (overall setting description in the `StorySettings` world setting).

## Required Fields

| Component | Field | Requirement |
|-----------|-------|-------------|
| `WorldLore` | | Always `{}`. Marks the entity as lore |
| `Name` | `name` | Distinct Proper Case title describing the lore topic: `[Defining Event or Concept]` |
| `Description` | `text` | Self-contained, semantically rich paragraph (see format below) |

## Conditional Fields

None. A lore entry is only its title and text.

## Never Include

Any other component: a lore entry needs nothing beyond `WorldLore`, `Name` and `Description`. Frame secrets inside `Description.text` instead (see Narrator-Only Secrets).

## Description Format

Write self-contained, semantically rich paragraphs that will match relevant player queries.

Structure: **What + When/Where + Why it matters + Consequences or current state**

Include multiple keywords to improve semantic retrieval during gameplay.

Format: "[Topic] [happened/exists/works]. [Context and details]. [Impact or current relevance]. [Any secrets or implications]."

## Lore Categories

Different types of lore serve different narrative purposes:

**Historical Events** - Past events that shaped the world
- Wars, plagues, catastrophes, founding moments
- Include dates/timeframes and lasting consequences

**World Rules** - How things work in this world
- Magic systems, technology, social customs, laws
- Include costs, limitations, and exceptions

**Faction Secrets** - Hidden knowledge about organizations
- Internal structures, secret goals, recognition signs
- Frame as narrator-only information

**Geographic Knowledge** - Information about places
- Hidden locations, dangerous areas, lost treasures
- Include clues for discovery

## Writing for Retrieval

Lore is retrieved via semantic search based on what's happening in the story. Write entries that will match relevant queries.

**Include keywords** - Name the topic, the people who use or know it, and its synonyms and related terms in the same entry.

**Be specific** - Concrete names, dates, numbers and places are more searchable than vague descriptions; never write an entry that could belong to any world.

**Self-contained** - Each entry should make sense on its own without requiring other entries.

## Narrator-Only Secrets

For information the AI should know but not reveal directly, frame it explicitly:

"[Who or what] is secretly [the hidden truth]. [How it works or how it is kept hidden]. The party should not learn this until [what reveals it]."

The AI uses this for consistent behavior but won't reveal prematurely.

## Species Lore

When creating world lore for a **species**, there must also be corresponding NPC Type and Trait entries. The lore's `Description.text` uses a narrative prose format with skills woven into flowing sentences, distinct from the NPC Type and Trait formats. The lore paragraphs are shared but the skill presentation differs.

See [Species Consistency Rules](../species-rules.md) for the full requirements.

## Faction Lore

When creating world lore for a **faction**, there must also be a corresponding Faction entry. The world lore's `Name.name` must match the faction's `Name.name` exactly. Its `Description.text` must be **identical** to the faction's `Description.text` (same text, two retrieval pathways: semantic search for lore, exact name match for faction; lore entries are also matched by exact name). Renaming the entry renames its faction too, and a change to either description is made to both.

## Reference

For detailed documentation, see [world-lore-reference.md](references/world-lore-reference.md).
