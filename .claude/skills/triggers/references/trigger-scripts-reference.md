# Trigger Scripts Reference

Complete documentation for the `script` field on triggers.

Trigger scripts run JavaScript inside a sandboxed VM after a trigger's conditions pass but before its effects apply. Scripts can mutate storage, rewrite effects, mutate other triggers, and short-circuit the trigger entirely.

## When to use

Use `script` only when the declarative condition/effect vocabulary can't express what you need. Typical cases:

- Branching logic: inspect multiple condition values and choose which effects to apply this turn
- Derived math: combine several resources or trigger storage values before writing a result
- Cross-trigger coordination: disable, enable, or rewrite other triggers based on runtime state
- Multi-write storage updates: read-modify-write patterns that would need several `read-*` / `write-*` effects
- Custom data shapes: objects or nested arrays in storage that the `write-*` effects can't produce

Prefer declarative conditions and effects when they suffice — they're cheaper, easier to review, and don't compete for the shared script budget.

## Execution model

### Phase routing

Scripts run in one of two phases per turn, decided by the trigger's routing (see Phase Partitioning in triggers-reference.md):

- **Planning phase**: triggers with at least one `action` or `action-text` condition, triggers with an `action-success-level` or `npc-in-combat` condition, and purely mechanical triggers with `phase: 'planning'`.
- **State phase**: every other trigger (semantic story conditions, other mechanical conditions, no conditions, etc.).

Each phase has its **own independent** budget. A turn that uses both phases gets two separate budgets — they do not share or combine.

### Per phase, in order

For every triggered trigger in the phase:

1. Conditions evaluate (no script involvement).
2. If conditions pass AND `script` is non-empty AND the phase's script budget is not exhausted:
   a. Enter a fresh VM context with globals bound to a **copy** of current storage, triggers, and this trigger's effects.
   b. Run the script to completion (or until it exceeds the remaining budget).
   c. Read back `skip`, `storage`, `triggers`, `effects` from the VM.
3. If `skip === true`, this trigger's effects are cleared for the turn AND the trigger is **not** counted as fired — non-recurring triggers with `skip = true` re-fire next turn. Storage and trigger-set writes still persist.
4. Otherwise, filter `effects` through the Effect schema, drop any effects beyond the per-trigger cap, then apply them. This filter+cap also defends against malformed effects produced by script writeback.
5. After all triggers in the phase complete, validate mutated `triggers` via the trigger-limits rules: a script edit that breaks a trigger's limits or the trigger count limits is rejected for that trigger, keeping the previous version (a new trigger is dropped). Storage is serialized when each script finishes; if serialization fails, that script's storage writes are dropped and a `trigger-script-error` is logged.

### Per-phase budget

- **500 ms shared budget** across all scripts that run in the same phase (not per-script, not per-turn).
- Once exhausted, remaining scripts in that phase are skipped and their effects apply unmodified (as if `script` were empty).
- The other phase still has its own fresh 500 ms budget the same turn.
- **5 s wall-clock cap** per phase (twice the script budget, at least 5 s), host setup included. Scripts still pending when it passes are skipped and their effects apply unmodified.
- **32 MB memory** per phase isolate, fixed; storage must load, grow and serialize within it. Running out of memory terminates scripts for the rest of the phase.
- Scripts run in a sandboxed isolate with no Node.js built-ins (`require`, `process`, `Buffer`, `setTimeout`, etc.).

## Available globals

| Global | Type | Description |
|--------|------|-------------|
| `check(condition)` | function | Evaluates a condition object against live game state. With `operator`: returns boolean. Without `operator`: returns the raw underlying value. See Check Function below. |
| `log(...args)` | function | Appends to the `trigger-script` system log. Args are joined with spaces. |
| `console` | object | `{ log, warn, error, info }` — all four forward to `log`. |
| `info` | object | `{ engineVersion, semanticVersion }`. Copy-in; mutating does not affect the host. |
| `storage` | object | Read/write mirror of shared trigger storage. See Storage below. |
| `triggers` | object | Read/write mirror of the world's trigger set. See Trigger Mutations below. |
| `effects` | array | Read/write mirror of this trigger's effects array for this turn. See Effect Mutations below. |
| `satisfyingPlayers` | array | Character keys of the players who satisfy this trigger. Copy-in. |
| `skip` | boolean | Set to `true` to drop this trigger's effects for this turn AND prevent the trigger from being counted as fired. Non-recurring triggers with `skip = true` re-fire next turn. Storage and trigger-set mutations still persist. |

## Check Function

`check(condition)` accepts a standard condition object and returns either a boolean (with `operator`) or the raw value (without `operator`). Same evaluation logic as declarative conditions, except:

- `operator: 'regex'` is **blocked** — returns `undefined` (regex runs on the host thread, outside the VM timeout). Use `/pattern/.test(check({ type: '...' }))` inside the VM instead.
- Malformed conditions silently return `undefined`.
- `check({ type: 'player-name' })` returns `{ characterKey: characterName }` for the party; `check({ type: 'npc-name' })` returns `{ npcId: name }` for every NPC.
- `check(condition, { perCharacter: true })` returns `action` / `action-text` inputs and `npc-relationship` / `npc-relationship-stage` values keyed by character.

### Raw value by condition type

| Condition type | Raw return |
|---------------|------------|
| `story`, `story-text` | `string` — the most recent story message |
| `action`, `action-text` | `string[]` — all pending action inputs this turn |
| `player-level` | `Record<characterKey, number>` |
| `game-tick` | `number` |
| `party-realm` / `party-region` / `party-location` / `party-area` | `string` — the Realm, Region, Location or Area id |
| `player-resource` | `Record<characterKey, number \| undefined>` (requires `resource`: a Resource id) |
| `known-entity` | `boolean` — whether the entity is known (requires `entity`: an entity id) |
| `player-traits` | `Record<characterKey, string[]>` |
| `quests-completed` | `string[]` — ids of completed quests |
| `read-string` | `string` — falls back to `""` |
| `read-number` | `number` — falls back to `0` |
| `read-boolean` | `boolean` — falls back to `false` |
| `read-array` | `unknown[]` — falls back to `[]` |

### NPC conditions and selectors in check()

Every mechanical condition type from triggers-reference.md works through `check()` with the same semantics as its declarative form, `action-success-level`, `skill-value`, and the `npc-*` family included. `story` and `action` return the raw text (see the table above); with an `operator` they return `false`. For NPC conditions, the raw-value shape depends on the `npc` field:

- A **named** NPC returns a bare scalar, or `undefined` when no NPC matches.
- A **selector** (`anySceneNPC` / `anyPartyNPC`) returns an object keyed by NPC id, since display names are not unique. Use `Object.values(...)` unless you need to tell NPCs apart.
- Conditions take `anySceneNPC` / `anyPartyNPC` in scripts too; the effect selectors `allSceneNPCs` / `allPartyNPCs` resolve to nothing in a condition slot.

```javascript
// One NPC: bare scalar (or undefined if the NPC is missing)
const bossHp = check({ type: 'npc-health', npc: '<NPC id>' })

// Selector: object keyed by NPC id
const sceneHp = check({ type: 'npc-health-percent', npc: 'anySceneNPC' })
const lowest = Math.min(...Object.values(sceneHp || {}))
```

### Examples

```javascript
// Returns the current story text (string)
const story = check({ type: 'story-text' })

// Returns a boolean
if (check({ type: 'player-level', operator: 'greaterThan', value: 5 })) {
  effects.push({ type: 'story', instruction: '[instruction]' })
}

// Per-character resource map
const health = check({ type: 'player-resource', resource: '<Resource id>' })
const lowest = Math.min(...Object.values(health).filter((v) => typeof v === 'number'))
```

## Storage

`storage` is the same shared key/value store that `read-*` and `write-*` effects use. Values can be any JSON-serializable shape — strings, numbers, booleans, arrays, plain objects, and arbitrarily-nested combinations. Typed `read-string` / `read-number` / `read-boolean` / `read-array` conditions still strict-typecheck and fall back to defaults when the stored shape doesn't match (e.g. `read-number` on an object returns `0`).

Writes persist even if `skip = true` or the trigger's effects throw. Each script's `storage` is serialized with `JSON.stringify` inside the VM when the script finishes. If serialization fails, that script's storage writes are dropped and a `trigger-script-error` is logged.

### Type survival matrix

The values below apply when reading `storage` back from the VM:

| Value | Outcome | Resulting type |
|-------|---------|----------------|
| `string`, `number`, `boolean`, `null` | Survives | As written |
| `undefined`, function, `Symbol` value | Key dropped (`null` inside arrays) | (none) |
| `NaN`, `Infinity` | Survives | `null` |
| Array, plain Object (arbitrarily nested) | Survives | As written |
| `Date` | Survives | ISO string |
| `RegExp`, `Map`, `Set` | Survives | `{}` |
| TypedArray | Survives | Object keyed by index |
| `BigInt` | **Drops that script's storage writes** | Storage keeps its value from before the script |
| Circular reference | **Drops that script's storage writes** | Storage keeps its value from before the script |

### Shape guards

- Reassigning `storage` to a non-plain-object (array, `null`, primitive) resets storage to `{}`, erasing every key.
- Symbol keys (`storage[Symbol('x')] = ...`) silently drop at the clone boundary; string keys in the same script still persist.
- Literal `__proto__` keys are safe — stored as normal keys, no host prototype pollution.

### Cross-script visibility

Later scripts in the same turn see earlier scripts' storage writes immediately. Effects from earlier triggers have already applied before later scripts run.

## Trigger Mutations

`triggers` is a read/write mirror of the whole trigger set, keyed by trigger id. Scripts can:

- Mutate existing triggers: `triggers["<trigger id>"].recurring = false`
- Add new triggers: `triggers["<new key>"] = { name: "<name>", conditions: [], effects: [], recurring: true }`
- Delete triggers: `delete triggers["<trigger id>"]`

### Visibility timing

- **Within the same phase**: later scripts read earlier scripts' mutations immediately. Storage and the `triggers` global both reflect prior writes.
- **For trigger firing**: mutations only affect which triggers fire and which conditions/effects apply from the **next trigger evaluation**. The phase's set of fired triggers and their effects is already locked in by the time scripts run.

Mutations are buffered until all scripts in the phase complete, then validated against the same trigger limits enforced at publish time. A script edit that breaks a trigger's limits or the trigger count limits is rejected for that trigger, keeping the previous version (a new trigger is dropped), and a `trigger-script-error` log entry is written.

Validation catches include:
- Semantic or mechanical trigger counts exceeding their caps
- More conditions or effects on a single trigger than the caps allow
- Whole-trigger JSON exceeding the size cap
- A condition query or effect instruction exceeding its length cap
- Any condition or effect value exceeding its length cap (stringified)
- Non-serializable trigger shape

### Semantic embedding cleanup

If a script rewrites a trigger's semantic condition (`story` / `action` query), the condition gets a fresh embedding id and the old embedding is cleared during cleanup. Background re-embedding fills at most one such query per turn.

## Effect Mutations

`effects` is a read/write mirror of the current trigger's effects array for this turn. Writes do NOT persist to the stored trigger definition — they only affect what gets applied this turn.

Supported operations:

```javascript
// Push an effect
effects.push({ type: "story", instruction: "[instruction]" })

// Replace entirely
effects = [{ type: "story", instruction: "[instruction]" }]

// Clear
effects.length = 0

// Conditional removal
effects = effects.filter((e) => e.type !== "party-realm")
```

After readback:
- Malformed effects (unknown type, non-object, primitive) are silently dropped.
- Valid effects apply up to the per-trigger effect cap; the rest are discarded.

If `skip = true`, the entire effect array is cleared regardless of what the script wrote.

## Error Handling

Script errors log as `trigger-script-error` with the trigger name as prefix. On error:

- The trigger's declarative `effects` apply unmodified (fallback behavior).
- Other triggers in the same turn continue to run, up to the shared budget.
- Storage and trigger writes made by the failing script are discarded.

## Practical Patterns

### Branch on storyline state

```javascript
const tick = check({ type: 'game-tick' })
if (tick < 10) {
  storage['<key>'] = '[value 1]'
} else if (tick < 50) {
  storage['<key>'] = '[value 2]'
} else {
  storage['<key>'] = '[value 3]'
  effects.push({ type: 'story', instruction: '[instruction]' })
}
```

### Conditional suppression

```javascript
if (check({ type: 'known-entity', entity: '<NPC id>', operator: 'equals', value: false })) {
  skip = true  // Effects wait until the NPC is known
}
```

### Derived counters

```javascript
const current = typeof storage['<key>'] === 'number' ? storage['<key>'] : 0
storage['<key>'] = current + 1
if (storage['<key>'] === 10) {
  effects.push({ type: 'quest-progress', questId: '<Quest id>' })
}
```

### Disable a one-shot sister trigger

```javascript
if (triggers['<trigger id>']) {
  triggers['<trigger id>'].recurring = false
  triggers['<trigger id>'].effects = []
}
```

### Randomness

`Math.random()` is available in scripts. Use it directly for random outcomes:

```javascript
const options = ['[option 1]', '[option 2]']
const pick = options[Math.floor(Math.random() * options.length)]
effects.push({ type: 'story', instruction: pick })
```

A line starting with `[` joins the previous statement when the previous line has no semicolon (JavaScript ASI), so a destructuring swap (`[a[i], a[j]] = [a[j], a[i]]`) on its own line can merge with the line above and silently corrupt the swap. A Fisher-Yates shuffle with a temp variable avoids the trap entirely:

```javascript
for (let i = order.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1))
  const temp = order[i]
  order[i] = order[j]
  order[j] = temp
}
```

Randomized narration must fire at **tick >= 1** — a `story` effect on tick 0 never reaches the opening (see the tick-0 gotcha). Persist the result in `storage` if later turns need to stay consistent with it.

## Anti-Patterns

- **Don't busy-wait or poll**: the per-phase budget is small and shared. A `while(true)` will exhaust it and skip the remaining scripts in that phase.
- **Don't rely on exact timing**: scripts may run in either async or sync mode. Don't branch on which one.
- **Don't store functions, BigInts, or non-JSON values** in `storage` — they're lost or drop that script's storage writes.
- **Don't use `operator: 'regex'` via `check()`** — it returns `undefined`. Use JS regex directly.
- **Don't start a line with `[` in semicolon-free code** — use a temp variable, or end the previous line with `;`.
- **Don't write huge storage objects**: storage must load, grow and serialize within the phase's 32 MB.
- **Don't mutate `triggers` without knowing the limits** — an edit that breaks one is rejected for that trigger.

## Size and Placement

The `script` field counts toward the whole-trigger JSON size cap enforced at publish time, so a long script can fail validation before it ever runs.

There's no separate `script`-specific size limit. Keep scripts short; put shared logic in multiple coordinating triggers rather than one giant script.

## Full Trigger Examples

These are complete `TriggerDefinition` field sets, as passed to `create`; where `TriggerDefinition` has no `name` field, the name goes in the `Name` component instead. Use them as starting points; every reference is an entity id.

### Skip effects conditionally (gate on a resource value)

```json
{
  "name": "[trigger name]",
  "conditions": [
    { "type": "party-location", "operator": "equals", "value": "<Location id>" }
  ],
  "script": "const hp = check({ type: 'player-resource', resource: '<Resource id>' })\nif (!Object.values(hp).some(v => v < 10)) { skip = true }",
  "effects": [
    { "type": "player-resource", "resource": "<Resource id>", "operator": "add", "value": 15 },
    { "type": "story", "instruction": "[instruction]" }
  ],
  "recurring": true
}
```

### Replace an effect dynamically

```json
{
  "name": "[trigger name]",
  "conditions": [],
  "script": "const tick = check({ type: 'game-tick' })\neffects[0] = { type: 'story', instruction: '[instruction] ' + tick }",
  "effects": [
    { "type": "story", "instruction": "[instruction]" }
  ],
  "recurring": true
}
```

### Complex OR logic (gate by trait OR completed quest)

```json
{
  "name": "[trigger name]",
  "conditions": [
    { "type": "party-location", "operator": "equals", "value": "<Location id>" }
  ],
  "script": "const hasTrait = check({ type: 'player-traits', operator: 'contains', value: '<Trait id>' })\nconst hasQuest = check({ type: 'quests-completed', operator: 'contains', value: '<Quest id>' })\nif (!hasTrait && !hasQuest) { skip = true }",
  "effects": [
    { "type": "known-entity", "entity": "<Location id>", "operator": "set", "value": true },
    { "type": "story", "instruction": "[instruction]" }
  ],
  "recurring": false
}
```

### Nested storage (track visited locations)

```json
{
  "name": "[trigger name]",
  "conditions": [],
  "script": "if (!storage['<key>']) { storage['<key>'] = {} }\nstorage['<key>'].visited = storage['<key>'].visited || []\nconst loc = check({ type: 'party-location' })\nif (!storage['<key>'].visited.includes(loc)) {\n  storage['<key>'].visited.push(loc)\n  log('[log text] ' + loc)\n}",
  "effects": [],
  "recurring": true
}
```

## Additional notes

### Opening-turn (tick 0) gotcha
A `story` effect that fires on **game-tick 0 does NOT change the initial story** the player sees. Put opening narration in the **story-start text**, or fire it at **tick >= 1** (add a `game-tick greaterThanOrEqual 1` condition, or `skip` in the script when `check({ type: 'game-tick' }) === 0`). Tick-0 triggers are still correct for *initializing state* (write-number/string, resource setup) — just not for narration.

### Effect types a script may push (do NOT invent new JS effect/condition types)
Scripts live ONLY in the top-level `script` field. The effect `type`s a script (or declarative effect) may use: `story` (`{instruction}`); `quest-init` / `quest-accept` / `quest-plan` (`{operator:'set', value}`); `quest-progress` / `quest-complete` (`{questId}`); `quest-objective-reveal` / `quest-objective-complete` (`{questId, objectiveId}`); `quest-next-step-set` (`{questId, text, source}`) / `quest-next-step-clear` (`{questId}`); `party-next-step-set` (`{text, source}`) / `party-next-step-clear`; `narrative-event-start` (`{eventId}`); `party-realm` / `party-region` / `party-location` / `party-area` (`{operator:'set', value}`); `location-hidden` (`{location, operator: set|toggle, value?}`); `location-move` (`{location, operator: set|add, x?, y?, region?}`); `location-image` (`{location, area?, operator:'set', value}`); `time-of-day` (`{operator:'set', value}`); `day` (`{operator: add|subtract|set, value}`); `player-resource` (`{resource, operator: add|subtract|multiply|divide|set, value}`); `player-traits` (`{operator: add|remove|set, value}`); `player-level` / `player-experience` (`{operator: add|subtract|set, value}`); `player-skill` (`{skill, operator: add|subtract|set, value}`); `player-attribute` (`{attribute, operator: add|subtract|set, value}`); `player-abilities` (`{operator: add|remove, value}`); `item-add` / `item-remove` (`{item, quantity?}`); `known-entity` (`{entity, operator: set|toggle, value}`); `npc-relationship` (`{npc, operator: add|subtract|multiply|divide|set, value}`); `npc-health` (`{npc, operator: add|subtract|multiply|divide|set, value}`); `npc-in-party` (`{npc, operator: set|toggle, value?}`); `npc-portrait` (`{npc, operator:'set', value}`: NPC id, Latitude-hosted https image URL or a key of the NPC's `portraits`); `npc-placement` (`{npc, operation: moveHere|moveAway}` or `{npc, operation:'moveTo', location, area}`); `music-track-set` (`{trackId}`) / `music-track-clear`; `win-game` / `lose-game` / `end-game` (optional `{endScope, othersOutcome}`); and storage writes `write-string` / `write-number` / `write-boolean` / `write-array` (`write-number` uses `add`/`subtract`/`multiply`/`divide`/`set`; `write-boolean` uses `set`/`toggle`; `write-array` uses `set`/`add`/`remove`). Full field docs for every effect are in [triggers-reference.md](triggers-reference.md); `describe TriggerDefinition` has the complete union.

### Quick firing rules
- A trigger with **no conditions** passes every evaluation of its phase (once only, unless `recurring: true`).
- Without `recurring: true`, a trigger fires **once** — but `skip = true` (before effects) lets a non-recurring trigger re-fire next turn, and a non-recurring trigger with no visible effect can still be silently consumed.
- Per-character reads (`player-resource`, `player-level`) return `{ characterKey: value }`; with an operator, the check matches if **any** character satisfies it (use `Object.values(...)[0]` for a single-PC world).
