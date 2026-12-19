# Species Consistency Rules

When creating a **species** (playable race, creature type, or sentient kind), it must be defined across THREE interconnected systems to ensure world consistency.

## The Species Trinity

Every species requires:

| Entity | Component | Key Fields |
|--------|-----------|------------|
| **NPC Type** | `NPCType` | description (`NPCType.description`, or `Description.text` where `NPCType` has none) |
| **Trait** | `Trait` | description (`Trait.description`, or `Description.text` where `Trait` has none), `traitNarrativeEffects` |
| **World Lore** | `WorldLore` | `Description.text` |

Below, "description" means whichever of those fields the world has; `describe NPCType` and `describe Trait` show which. A Skill's description is always its `Description.text`.

## Description Alignment

Each field serves a different purpose and has a **different format**, but all share the same **lore paragraphs** as their base.

### Lore Paragraphs (Shared Base)

The lore paragraphs are identical across NPC Type description, Trait description, and Trait `traitNarrativeEffects`. They follow this structure:

1. **Origin sentence** - How the species comes into being (transformation, born as yokai, made through ritual, etc.)
2. **Physical features** - Concrete sensory details of their appearance
3. **Reikan sentence** - "These features remain invisible to those without Reikan, though [species] may reveal them at will or find them manifesting unbidden in combat."
4. **Personality and yokai logic** - One-word personality label ("Mischievous by nature"), followed by their alien operating logic explained through concrete examples

### Field-Specific Formats

| Field | Content |
|-------|---------|
| **NPC Type description** | Lore paragraphs + skills (single `\n` between blocks) |
| **Trait description** | Lore paragraphs + skills (double `\n\n` between blocks) |
| **Trait `traitNarrativeEffects`** | Lore paragraphs only, no skills |
| **World Lore `Description.text`** | Narrative prose format (flowing sentence with semicolons) |

### NPC Type Description Format

Lore paragraphs, then skills appended with single newlines:

```
[lore paragraphs] They wield three signature arts:\n[SkillName]: [exact Skill description]\n[SkillName]: [exact Skill description]\n[SkillName]: [exact Skill description]
```

### Trait Description Format

Lore paragraphs, then skills appended with double newlines:

```
[lore paragraphs] They wield three signature arts:\n\n[SkillName]: [exact Skill description]\n\n[SkillName]: [exact Skill description]\n\n[SkillName]: [exact Skill description]
```

### Trait Quirk Format

Lore paragraphs only. No skills section at all. Ends after the personality/yokai logic paragraph.

### World Lore Text Format

The world lore `Description.text` uses a **narrative prose format** with skills woven into a flowing sentence:

```
[lore paragraphs] They wield three signature arts: [SkillName], [description adapted into flowing prose]; [SkillName], [description adapted into flowing prose]; and [SkillName], [description adapted into flowing prose].
```

The Skill descriptions are adapted into the flowing sentence by:
- Changing first-person perspective to third-person where needed
- Adjusting sentence fragments to fit as subordinate clauses
- Preserving all content and meaning exactly

### Skill Block Format (NPC Type and Trait Description)

Skill descriptions in NPC Type description and Trait description are **verbatim copies** of the Skill description (`Description.text`). The format is:

```
SkillName: exact Skill description
```

No adaptation, no rewording. Copy the Skill's `Description.text` exactly as written (`get` the Skill ids listed in the Trait's `skills`).

### Writing Standards

- **No em dashes** in lore paragraphs. Use commas, semicolons, and periods instead.
- **"Three signature arts"** is the standard phrase. Never use "three terrible arts" or other variants.
- **Mind the trait's shared budget.** The trait's description and `traitNarrativeEffects` count against one length budget together, and a species trait carries the lore paragraphs in both. Keep the lore tight enough that both fit; the database says when they don't.

## Species Skills (3 Required)

Each species trait MUST include exactly **3 skills** that:

1. Reflect innate species abilities
2. Exist as Skill entities with type `"Innate"`
3. Follow the skill description standards: 3 sentences, effect-focused, no em dashes, no bare translation openers

### Skill Description Standards

Skills referenced by species must follow these rules:

1. **3 sentences, effect-focused** - What it does, how it works, what happens when used
2. **No em dashes** - Use periods, commas, and semicolons instead
3. **No translation labels** - Avoid opening with bare translations
4. **Weave name meanings into prose** - Fold the meaning into full sentences
5. **No species-specific details** - Skills are shared; descriptions should be generic

## NPC Species Ability Inheritance

When creating an NPC that has a species `type`, the NPC should gain the **names and descriptions** of that species' 3 skills as abilities in their `abilities` array.

### Process:

1. `find` the species Trait and `get` it
2. `get` the 3 Skills its `skills` entries point to
3. Copy those skill names and descriptions into the NPC's `abilities` array
4. Add additional unique abilities specific to that individual NPC
5. Add the `\nfighting style:` summary as the final ability entry

## Required Trait Fields

Every species trait must include all of these fields:

| Field | Requirement |
|-------|-------------|
| `name` (or `Name.name`) | Display name. Other records reference the trait by its id |
| `description` (or `Description.text`) | Lore paragraphs + skill blocks (double newline separated) |
| `traitNarrativeEffects` | Lore paragraphs only (no skills) |
| `attributes` | Array of attribute modifiers |
| `skills` | Exactly 3 Innate skill modifiers (Skill ids) |
| `resources` | Array of resource modifiers (can be empty `[]`) |
| `startingItems` (or `StartingItems.items`) | Items granted. On `Trait` it can be empty `[]`; leave the `StartingItems` component off when there are none |
| `abilities` | Ability ids granted (can be empty `[]`) |
| `unlockedBy` | Leave empty `[]` - NOT YET IMPLEMENTED IN UI |
| `excludedBy` | Leave empty `[]` - NOT YET IMPLEMENTED IN UI |

## Checklist for Creating a New Species

- [ ] Create NPC Type with its description (lore paragraphs + `\n` skill blocks)
- [ ] Create Trait with all required fields (including `unlockedBy: []` and `excludedBy: []`)
- [ ] Set Trait description (lore paragraphs + `\n\n` skill blocks)
- [ ] Set Trait `traitNarrativeEffects` (lore paragraphs only, no skills)
- [ ] Include exactly 3 Innate skills in the Trait
- [ ] Create World Lore entry with `Description.text` (narrative prose format)
- [ ] Verify lore paragraphs are identical across NPC Type, Trait description, and Trait traitNarrativeEffects
- [ ] Verify the 3 Skills exist with type `"Innate"`
- [ ] Verify skill descriptions follow the 3-sentence standard

## Checklist for Updating a Species Description

- [ ] Update the NPC Type description first (canonical source for lore paragraphs)
- [ ] Derive Trait description (same lore + `\n\n` skill blocks)
- [ ] Derive Trait `traitNarrativeEffects` (same lore, no skills)
- [ ] Update World Lore `Description.text` (narrative prose format)
- [ ] Verify no em dashes, uses "three signature arts"

## Checklist for Creating an NPC of a Species

- [ ] Set `type` to the species NPCType id
- [ ] Copy the 3 species skills from the trait as abilities
- [ ] Add unique individual abilities
- [ ] Add fighting style summary
- [ ] Reference species features in `basicInfo` appearance sentence
