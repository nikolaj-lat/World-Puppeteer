# NPCs Reference

Complete documentation for the `NPC` component and the companion components that can carry an NPC's name, texts, placement, stats, portrait and voice. Field types come from `describe NPC` and `describe <Component>`; references hold entity ids.

## Where Each Field Lives

| On `NPC` | Or in a companion component |
|----------|-----------------------------|
| `name` | `Name.name` |
| `basicInfo` | `Description.text` |
| `hiddenInfo` | `Secrets.text` |
| `visualDescription` | `Appearance.text` |
| `portraitUrl` | `Image.url` |
| `portraits`, `portraitFocusX`, `portraitFocusY`, `portraitZoom` | `Portrait`, same field names |
| `currentLocation`, `currentArea` | `Placement`, same field names |
| `level` | `Level.level` |
| `hpMax`, `hpCurrent` | `Health`, same field names |
| `tier`, `healthMultiplier` | `NPCScaling`, same field names |
| `successBonus`, `damageModifier`, `damageReductionModifier` | `CombatModifiers`, same field names |
| `vulnerabilities`, `resistances`, `immunities` | `DamageAffinities`, same field names |
| `abilities` | `SimpleAbilities.abilities` |
| `initialRelationship` | `RelationshipDefaults.initialRelationship` |
| `initialKnown` | `Discovery.initialKnown` |
| `detailType` | `DetailGeneration.detailType` |
| `voiceTag`, `worldVoiceId` | `Voice`, same field names |

All of them sit on the NPC's own entity. `describe NPC` shows which fields it has in a world; a field it lacks belongs in the companion component, and the database refuses it on `NPC`. `type`, `properName`, `gender` and `personality` are always on `NPC`, and so is the faction, as `faction` or `factionId`. `Name` is required where `NPC` lacks `name`; the other companion components are optional, and an absent one means the same as its fields omitted. Sections below use the plain field names wherever they live.

`Discovery.hidden` and `DetailGeneration.complexityType` belong to locations: Voyage refuses a save that sets either on an NPC.

## Fields

| Field | | Notes |
|-------|---|-------|
| `name` | ✅ | Display name. Not unique |
| `type` | ✅ | NPCType id. Omit for none |
| `currentLocation` | ✅ | Location id. Omitted means off-stage until placed (e.g. by an npc-placement trigger effect) |
| `currentArea` | ✅ | Area id within the location. Omitted means "somewhere in this location": the NPC can appear in any area there. Set an area only to pin the NPC to it |
| `gender` | ✅ | Gender, free text |
| `faction` / `factionId` | ✅ | Faction id |
| `initialRelationship` | ✅ | Starting attitude toward the player, -100..100; 0 is genuinely Neutral. Omit to let the AI initialize it on the NPC's first turn in the scene (see Relationship below) |
| `basicInfo` | ✅ | Immediately available info |
| `hiddenInfo` | ✅ | Info revealed via interaction |
| `visualDescription` | ✅ | Used for portrait generation |
| `personality` | ✅ | Prose descriptions of personality traits |
| `abilities` | ✅ | Prose descriptions of abilities |
| `level` | ⚠️ | Set explicitly (1 or higher) for any NPC that should be stronger; an explicit level is used as-is. If omitted or set to 0, the engine rolls a level near the party average when the NPC first becomes visible (so it reflects the party's level at that moment), then clamps it into the `NPCLevelRange` of the NPC's location (or, if the location has none, its region). Each NPC level adds +2 to base damage |
| `hpMax` | ⚠️ | Used exactly as written when authored; the engine never raises it to its own calculation. If omitted, derived live from level, tier, healthMultiplier, and difficulty. 0 counts as unset. `hpCurrent: 0` spawns the NPC dead/dying |
| `hpCurrent` | ⚠️ | Defaults to hpMax if omitted; clamped to the final hpMax |
| `healthMultiplier` | ✅ | Scales calculated max HP. 1 is normal, 10 is ten times normal, 0.5 is half. Clamped to 0.1–100 |
| `tier` | ⚠️ | Defaults to `average` if omitted. Scales HP and damage, gives elite and above the death countdown, shapes detail generation, and is shown to the AI as context. Named NPCs the story introduces keep their generated tier |
| `vulnerabilities` | ✅ | 1.5× damage from these types. Unions with the NPC type's vulnerabilities (in its `DamageAffinities`) |
| `resistances` | ✅ | 0.5× damage from these types. Unions with the NPC type's resistances (in its `DamageAffinities`) |
| `immunities` | ✅ | 0× damage from these types. Unions with the NPC type's immunities (in its `DamageAffinities`) |
| `successBonus` | ✅ | Flat bonus to the NPC's action success score. Omitted, it falls back to the NPC type's `successBonus`, then to 0. 0 leaves rolls unchanged; clamps to -1000..1000, and 25 points is one full success tier (see Combat Tuning below) |
| `damageModifier` | ✅ | Percent change to the NPC's outgoing damage: 0 (the default) unchanged, -100 removes it, 100 doubles it. Clamps to -100..10000 (see Combat Tuning below) |
| `damageReductionModifier` | ✅ | Percent reduction to damage the NPC takes: 0 (the default) unchanged, 100 is true immunity. Clamps to 0..100 (see Combat Tuning below) |
| `initialKnown` | ✅ | Whether the NPC appears in the player journal |
| `detailType` | ⚠️ | Defaults to `detailed` if omitted. If `detailed`, generateNPCDetails won't run |
| `voiceTag` | ✅ | Voice tag for speech synthesis (see [voice-previews](voice-previews/voice-previews.md)) |
| `worldVoiceId` | ✅ | WorldVoice id. Overrides the generic voiceTag pick for this NPC; works whether or not the voice is exposed in character creation |
| `portraitFocusX` | ✅ | Horizontal crop focus for an authored portrait. 0..100, defaults to 50 (centered). Generated portraits ignore it |
| `portraitFocusY` | ✅ | Vertical crop focus for an authored portrait. 0..100, defaults to 0 (top). Generated portraits ignore it |
| `portraitZoom` | ✅ | Zoom level for the portrait crop. 100..300, defaults to 100 (no zoom). Generated portraits ignore it |
| `portraitUrl` | ✅ | .png portrait image URL |
| `portraits` | ✅ | Named alternative portrait URLs, at most 8; the `npc-portrait` trigger effect switches between them |
| `properName` | ⚠️ | The NPC's true name. Defaults to name if omitted. Set it (different from name) for a hidden-identity NPC: name is the current display name, properName is revealed later. The identity counts as revealed once the two match, and a reveal flips name to properName |

### Legend

- ✅ **Predefine-able**: Can be set in config, preserved via spread
- ⚠️ **Calculated default**: Has fallback logic if not predefined

## Tier Effects

### HP Multipliers

| Tier | Multiplier | Effect |
|------|------------|--------|
| trivial | 0.15 | -85% HP |
| weak | 0.5 | -50% HP |
| average | 1.0 | Base HP |
| strong | 1.25 | +25% HP |
| elite | 1.5 | +50% HP |
| boss | 1.7 | +70% HP |
| mythic | 1.85 | +85% HP |

Formula: `(npcHealthPerLevel × level + npcMinHealth) × tierHPModifier × healthMultiplier × difficultyHealthMultiplier`

### How HP Is Calculated

An authored `hpMax` is used **exactly as written** — the formula above and the game's difficulty never modify it, and the engine never raises it to its own calculation. Only missing HP is computed.

When `hpMax` is not authored, HP is derived **live** from the formula each time it's needed — it is not frozen at world load, so the NPC's HP always reflects the game's actual difficulty.

On an NPC with **no authored `level`** (or `level: 0`), level and HP resolve lazily when the NPC first becomes visible (level near the party average, clamped to the location's or region's level range; HP from the formula unless authored). An authored `hpCurrent` is always clamped to the final `hpMax`; authoring `hpCurrent: 0` deliberately spawns the NPC dead/dying.


### Damage Multipliers

Each tier also scales NPC damage output (engine constants, not configurable):

| Tier | Multiplier | Effect |
|------|------------|--------|
| trivial | 0.65 | -35% damage |
| weak | 0.8 | -20% damage |
| average | 1.0 | Base damage |
| strong | 1.12 | +12% damage |
| elite | 1.25 | +25% damage |
| boss | 1.4 | +40% damage |
| mythic | 1.55 | +55% damage |

Because both multipliers climb with tier, a cast where every fighter is `mythic` hits and soaks uniformly hard.

### Other Tier Effects

The tier is part of the NPC context the AI sees, so it colors how the NPC is written and played. When the engine generates an NPC's details, `strong` and higher tiers get more distinctive, creatively seeded detail generation. Intent generation does not change its shape by tier: an NPC's actions in combat come from its abilities, details, and the scene.

### Death Countdown (Major NPCs)

NPCs with tier `elite`, `boss`, or `mythic` (and party member NPCs) use a 3-turn death countdown when they reach 0 HP. The countdown is a runtime incapacitation counter that creators never set:

| Counter | State | Description |
|---------|-------|-------------|
| 1 | near death | Just went down, can be healed |
| 2 | dying | Slipping closer to death |
| 3 | dead | Dead; revivable only as described below |

Standard-tier NPCs (`trivial`, `weak`, `average`, `strong`) die instantly at 0 HP.

### Death and Healing

- Positive healing clears near death and dying.
- A dead character is revived only by explicit healing (an NPC, a player action, an item, a spell, or a story event) in non-permadeath games. Passive recharge and ordinary rest never revive.
- Under permadeath, a dead character cannot be revived.
- Dead NPCs keep their records. A basic dead NPC is dropped once it has been out of the scene and unseen for a long stretch (about 50 turns). A detailed dead NPC stays in the world for good, though after about 10 turns away from the scene its placement is cleared, so the body no longer sits in a location or area.
- Recover and Revive restore 35% of max health.

### Party-Member Promotion

A party-member NPC below `elite` is promoted to `elite` when it levels up alongside the party, so long-term companions become major NPCs (gaining the death countdown and higher HP/damage modifiers).

## Combat Tuning

Three optional fields tune an individual NPC's combat math. Each defaults to 0 (no change) when omitted. The engine clamps out-of-range values at read time.

### successBonus

A flat bonus to the NPC's action success score. NPC rolls use the engine's fixed outcome bands, independent of the world's `SuccessLevelSettings`: a roll samples a score inside the rolled band, adds `successBonus`, then re-derives the band from the total. 25 points is one full band, so `successBonus: 25` shifts every roll up a band and `-25` shifts every roll down one. Clamps to -1000..1000; at 0 the roll distribution is unchanged.

An NPC's natural roll always lands at basic success or better, so a negative bonus is how you make an NPC fumble. Applies to any acting NPC, ally or enemy.

### damageModifier

Percent change to the NPC's outgoing damage: 0 unchanged, -100 removes it entirely, 100 doubles it. Clamps to -100..10000. Multiplies with per-attack impact and affects damage only; healing the NPC gives lands at normal strength.

### damageReductionModifier

Percent reduction to damage the NPC takes: 0 unchanged, 100 is true immunity. It is applied after all other bonuses, so at 100 nothing leaks through. Clamps to 0..100: values above 100 saturate at full immunity, and negative values read as 0. Reduces damage from any attacker, player or NPC alike; healing the NPC receives lands at full strength.

## Relationship

`initialRelationship` sets the NPC's starting attitude toward the player, from -100 to 100, mapped to named stages by the world's `RelationshipStages`. An authored value is preserved exactly, including 0: authoring `initialRelationship: 0` means genuinely Neutral. Values outside -100..100 are an authoring error. Prompts that carry the relationship show the current stage name together with the world's full ladder of stage names from worst to best, so custom stage names are understood in context.

When the field is omitted, the NPC starts with a pending relationship, and the AI initializes it on the first turn the NPC is in the scene. The AI picks an absolute score (not a delta) inferred from `basicInfo`, `hiddenInfo`, `personality`, `faction`, and the story so far, so the rest of the NPC record indirectly sets the starting attitude. A creator-editable AI-instruction section guides this initialization (see the ai-instructions skill).

While the relationship is pending, the story prompt gives the narrator no attitude cue; NPC chat and the npc-relationship / npc-relationship-stage trigger conditions read it as 0 and the neutral stage.

## Placement

An omitted `currentArea` means "somewhere in this location": the NPC can appear in any area there. Authoring an NPC by location alone is legitimate; choose an area only when the NPC should be pinned to it.

`currentLocation` may also be omitted: such an NPC is off-stage until placed, for example by an npc-placement trigger effect.

## Naming

Avoid giving an NPC (`name` or `properName`) any of these names: `allSceneNPCs`, `anySceneNPC`, `allPartyNPCs`, `anyPartyNPC`. They are reserved trigger selector tokens; an NPC answering to one takes over that token, and the selector becomes unusable in that world.

Triggers and effects reference NPCs by id. Display names are not unique.

## NPC Chat

Players can tap an NPC to talk to it directly. The chat reads the NPC's `basicInfo` (description), `personality` (voice and tone), `hiddenInfo` (the NPC knows this about itself and can let it slip), `faction`, the relationship (as the attitude stage), status and HP, plus the world background and relevant world lore. Other NPCs present in the scene are seen only by name and `basicInfo`.

Chat is available outside combat and only with living NPCs. When a conversation ends, it is summarized into the story. Creator-editable AI-instruction sections exist for dialogue style, conversation starters, and the conversation summary (see the ai-instructions skill).

## Triggers

NPC state is readable and writable from world triggers: the npc-health, npc-health-percent, npc-in-scene, npc-in-party, npc-in-combat, npc-realm, npc-region, npc-location, npc-area, npc-type, npc-relationship, and npc-relationship-stage conditions, and the npc-health, npc-in-party, npc-portrait, npc-placement, and npc-relationship effects. Full semantics live in the triggers reference. Death detection is npc-health equals 0. The npc-placement and npc-in-party effects act on NPCs that are still up; npc-health effects can revive downed allies, after which they can be moved or recruited again.

## What the AI Sees About an NPC

`basicInfo`, `hiddenInfo`, and `abilities` are exposed to the AI only when the NPC is `detailType: 'detailed'`.

- `hiddenInfo` is sent to the combat-intent task, the story narration, and the NPC's own dialogue.
- `abilities` are sent to the combat-intent and detail-generation tasks, but not to the story narration. When generating combat intents, about 3 of an NPC's abilities are sampled at random each turn, re-sampled every turn.

## generateNPCDetails

Only runs for NPCs with `detailType: 'basic'` that the engine has flagged for detail generation.

Reads `basicInfo` and generates: personality, hiddenInfo, faction, abilities, detailType, initialKnown, portraitUrl.

## Cross-References

| Field | References |
|-------|------------|
| `type` | NPCType id |
| `currentLocation`, `currentArea` | Location id, Area id |
| `faction` / `factionId` | Faction id |
| `vulnerabilities`, `resistances`, `immunities` | `CombatSettings.damageTypes` (world setting); merged with the NPC type's lists from its `DamageAffinities` |
| `worldVoiceId` | WorldVoice id |
