---
name: image-gen
description: Generate images for a world with Voyage's own image generator, or with Google Gemini when the creator asks for it, and put them on the world's entities.
---

# Image Generation

Images come from Voyage's own generator (`image`). Use Gemini (`generate`) only when the creator asks for it.

| Tool | What it does |
|------|--------------|
| `image` | Voyage's own image for an area, item, location, NPC or region map, in the world's art style. Returns a Voyage-hosted `imageUrl` and the usage left |
| `generate` | Gemini image on the creator's own key (`name`, `prompt`, optional `ratio`, `size`, `model`, `inputs` for image-to-image). Saves `<name>-NNN.png` and its prompt metadata in `.claude/worlds/<slug>/images/` and shows you the image |
| `portraits` | Opens a picker in the creator's browser with every Gemini variant, grouped by name |
| `keep` | Keeps the picked variant, moves the rest of that name to `images/unused/` |
| `upload` | Uploads a local image to Voyage hosting through moderation, returns the URL; with `name` moves the file to `images/uploaded/` |

**Always generate directly.** Never delegate to a background agent: the approval loop (generate → show → approve/retry) needs the orchestrator.

**Never invent appearance.** Every image is built from what the entity already says. If the creator wants a different look, change the entity first (with their approval), then generate.

## Voyage (`image`)

Needs a linked world (see the creator-api skill) and a paid Voyage plan; each image uses the plan's Studio AI usage, the same as generating it in Studio. Without a paid plan the call fails with `paid_plan_required`; tell the creator, and offer Gemini or their own image through `upload`.

Every payload carries the world's style:
- `imageModelSource`: the world's `ImageModelSource.value`
- `imagePromptConfiguration`: the world's `ImagePromptConfiguration` (`npcs`, `locations`, `areas`, `regions`, `items`)

Leave each out when the world doesn't set it. The world's art style lives in `ImagePromptConfiguration`; change it there, never per image.

Fill the rest from the entity and leave out what it doesn't have:

| `type` | Payload | The URL goes in |
|--------|---------|-----------------|
| `npc` | `npcName`, `npcType` (required; the NPC type's name), `gender`, `basicInfo`, `visualDescription`, `portraitPrompt` | `portraitUrl` on the NPC or premade character, or `Image.url` on the same entity where `describe` of its `NPC` or `PremadeCharacter` shows no `portraitUrl` |
| `area` | `areaName`, `areaDescription`, `areaPaths`, `locationName`, `locationBasicInfo`, `locationHiddenInfo`, `regionName`, `regionBasicInfo`, `worldBackground`, `imagePrompt` | the area's `SceneImages.establishingShot` |
| `location` | `locationName`, `locationBasicInfo`, `locationHiddenInfo`, `regionName`, `regionBasicInfo`, `worldBackground`, `imagePrompt` | the location's `SceneImages.establishingShot` |
| `item` | `itemName` (required), `itemDescription`, `itemCategory`, `itemSlot`, `mediaContent`, `imagePrompt` | `ItemDefinition.imageUrl`, or `Image.url` on the item where `describe ItemDefinition` shows no `imageUrl` |
| `region-map` | `regionName`, `regionBasicInfo`, `regionRealm`, `realmBasicInfo`, `regionX`, `regionY`, `regionSize`, `regionLocations`, `allRegions`, `worldBackground`, `imagePrompt` | the region's `SceneImages.map` |

An NPC's `basicInfo` is its `Description.text` and its `visualDescription` its `Appearance.text` where `describe NPC` doesn't show those fields. A place's basic info is its `Description.text`, its hidden info its `Secrets.text`; `worldBackground` is `StorySettings.worldBackground`. A `SceneImages` shot is `{ imageUrl, crop: { focus: { x, y }, zoom } }`; focus x/y run 0..100 (50 = centred) and zoom 100..300 (100 = none); use `x: 50, y: 50, zoom: 100` unless the creator wants another framing.

Workflow:
1. `find` the entity and `get` it
2. Build the payload from it and call `image`
3. Show the image and **wait for approval**
4. To try again, call `image` with the earlier URLs in `excludedUrls`; an identical request can otherwise return the same cached image
5. Once approved, `set` the URL on the entity

For several entities, call `image` for each in parallel, then show them together.

World covers: Voyage doesn't generate them. The creator uploads one with `upload` (`target: "WORLD_COVER"`), or asks for Gemini.

## Gemini (`generate`)

Only when the creator asks for it. Setup is in `SETUP.md` Step 6 (Gemini) and Step 5 (uploads). Parallel `generate` calls with the same name are safe; each claims its own number.

### Character Portrait Workflow

1. `find` the NPC and `get` it
2. If the user wants to change appearance details before generating, update `basicInfo` first (with user approval via AskUserQuestion). The prompt is always curated from the current basicInfo.
3. Curate `basicInfo` down to **visual/appearance details only**. Keep gender and NPC type as they set visual tone. Drop narrative role, relationships, and lore. Include **all physical features** (ears, tails, horns, wings, skin texture, missing limbs, etc.) even if they extend beyond the frame — the model handles composition. Always include the primary weapon. Be selective with other accessories — pick **1-2 signature items**, not every item mentioned. Too many props create visual clutter.
   - **Keep:** `[gender], [type], [build], [hair], [eyes], [fangs/claws/horns/ears/tails/wings/skin], [clothing + 1-2 items]`
   - **Drop:** `serving as [role]`, `bound as one of [master]'s [group]`, `who commands [unit]`
4. Extract the **single keyword** before the colon from each personality trait (e.g. "Enigmatic" from "Enigmatic: No one knows where the act ends"). **Present the trait options to the user** and let them choose — do not pick for them.
5. Assemble the prompt:

```
Make a character for an anime close-up on the face and upper shoulders in the official, professional Fate/Apocrypha art style. [curated appearance]. [single-word trait]. Type-Moon aesthetic. Ufotable art style, with a detailed ufotable face and kyoto animation eyes, minimal shadows. Thin lines. Kyoto Animation influence.
```

   Examples of curated appearance text (between the style prefix and the keyword suffix):
   - `A male half-kitsune onmyoji with a youthful build, long white hair and golden eyes, with fangs and white-furred fox ears and a single matching tail. Wears the kariginu of a court official bearing a pentagram crest, with paper strips tucked into both sleeves and a folding fan.`
   - `A male onmyōji. Wiry build with tied-back greying black hair and dark brown eyes. Wears the kariginu of a court official, immaculately maintained, with a lacquered astrolabe case and ink-stained calligraphy set at his belt.`
   - `A male ōkami with an imposing build, tied-back grey hair and golden eyes, with fangs, sharp claws, and grey-furred wolf ears and a matching tail. Wears an immaculate suikan.`
   - `A male saburai with a refined build, tied-back black hair and dark brown eyes. Wears elaborately patterned armor with dragon motifs and an ornate kabuto.`

6. **Never modify the approved prompt without flagging the change.** If a previous generation didn't capture a detail (e.g., build reads too thin), explain the issue and propose a prompt change before regenerating. Do not silently add words to the prompt.
7. `generate` with `name` = the NPC's name in lowercase kebab-case, `ratio: "3:4"`, `size: "1K"`. Voyage shows portraits at 3:4.
8. Show the image and **wait for user approval**. If touch-ups are needed, pass the existing image in `inputs` rather than regenerating from scratch. When the user specifies a base image for image-to-image edits, use that base for all subsequent retries unless the user explicitly changes it.
9. Only once approved, `upload` it with `target: "NPC_PORTRAIT"` and `name`. A moderation rejection is final for that image: fix the image and upload again.
10. `set` the returned URL as the NPC's `portraitUrl`, or as `Image.url` where `describe NPC` shows no `portraitUrl`

### Batch Portrait Workflow

1. Curate appearance text and collect personality keywords for all NPCs upfront
2. Run the `generate` calls in parallel. Some may fail on Gemini rate limits — just retry the failures.
3. Open `portraits` so the user can compare every variant and pick
4. For each pick, `upload` and `set` `portraitUrl` or `Image.url`, as above
5. `keep` the pick for each name

Other upload targets: `AREA_IMAGE`, `LOCATION_IMAGE`, `REGION_MAP_IMAGE`, `ITEM_IMAGE`, `WORLD_COVER`. Uploads take png, jpeg or webp up to 5 MiB, at least 600x600 (covers any size).

### Prompt Tips

Be specific: not "a tavern" but "a dimly lit medieval tavern with smoke curling from a stone hearth, amber candlelight, rough oak tables stained with ale."
