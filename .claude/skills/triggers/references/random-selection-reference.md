# Random Selection Mechanism

A technique for random outcomes using the randomly chosen starting area.

## How It Works

The game randomly assigns an area from the story start's `locationAreas` array. This randomness can be "hijacked" to determine outcomes unrelated to physical location.

## Components

### 1. Location with Areas

Create one `Area` per outcome with `parentLocation` set to the location (empty `description`, empty `paths`). Give the areas distinct names so they're easy to tell apart.

The area descriptions can be empty - they exist purely as random seeds, not meaningful spaces.

### 2. Story Start Configuration

```json
{
  "Name": { "name": "[start name]" },
  "Description": { "text": "[description]" },
  "StoryStart": {
    "storyStart": "[scene description]",
    "locations": ["<Location id>"],
    "locationAreas": ["<Area id 1>", "<Area id 2>", "<Area id 3>"]
  }
}
```

The `locationAreas` array defines the random pool. Game picks one randomly on start. Every id must be an area of that location. With `authoredOpening` text set, `locationAreas` pairs by index with `locations` and cannot be longer, so this random pool does not apply.

### 3. Area Tracker Triggers

One `TriggerDefinition` per possible area, setting a boolean flag (where `TriggerDefinition` has no `name` field, the name goes in the `Name` component):

```json
{
  "name": "a1",
  "conditions": [
    { "type": "party-area", "operator": "equals", "value": "<Area id 1>" }
  ],
  "effects": [
    { "type": "write-boolean", "key": "a1", "operator": "set", "value": true }
  ]
}
```

These fire immediately when the game starts, capturing which area was randomly assigned.

### 4. Selection Triggers

One `TriggerDefinition` per outcome, checking its area flag and applying the outcome:

```json
{
  "name": "outcome_a",
  "conditions": [
    { "type": "action-text", "operator": "contains", "value": "" },
    { "type": "read-boolean", "key": "a1", "operator": "equals", "value": true },
    { "type": "read-boolean", "key": "selected", "operator": "notEquals", "value": true }
  ],
  "effects": [
    { "type": "write-boolean", "key": "selected", "operator": "set", "value": true },
    { "type": "write-string", "key": "outcome", "operator": "set", "value": "a" },
    { "type": "story", "instruction": "[outcome A]" }
  ]
}
```

## Key Techniques

### Empty Action-Text Condition

```json
{ "type": "action-text", "operator": "contains", "value": "" }
```

An empty string matches *any* action text, so the trigger can fire on the first turn with a player action input.

### Lock Flag Pattern

```json
{ "type": "read-boolean", "key": "selected", "operator": "notEquals", "value": true }
```

Prevents the selection from firing multiple times. The first matching trigger sets `selected: true`, blocking all others.

### Storing the Selection (Optional)

```json
{ "type": "write-string", "key": "outcome", "operator": "set", "value": "a" }
```

Records the selected outcome for later `read-string` conditions. Only needed if later triggers must check which outcome was selected; omit it when the selection is a one-time effect with no downstream dependencies.

## Timing

1. **Game Start**: Random area assigned from `locationAreas`
2. **Immediately**: Area tracker trigger fires, sets boolean flag (`[area key]: true`)
3. **First Turn With a Player Action Input**: Selection trigger fires based on which flag is set
4. **Lock**: Selection flag prevents re-firing

## Story Start and Selection

The `storyStart` text is written before any selection trigger fires. A selection trigger has an `action-text` condition, so it runs in the Planning phase and its `story` instruction reaches the narration of the turn the player acts.

The two must work together:

**Story Start**: Sets up the scene, creates anticipation, but does NOT reveal the random outcome. Ends by prompting the player to take an action that will trigger the selection.

**Selection Trigger**: Delivers the actual outcome when the player acts.

```json
// Story Start
"storyStart": "[setup that stops just before the reveal]. END SCENE HERE. Wait for player to [act]."

// Selection Trigger (fires on the first turn with a player action input)
"instruction": "[the reveal]: it is [specific outcome]..."
```

The story start creates the moment *before* the reveal. The selection trigger delivers the reveal itself. This ensures:
- The random selection hasn't happened yet when the scene opens
- The player's action triggers the outcome
- The narrative flows naturally from setup to payoff

## Use Cases

- **Random starting scenario**: Different opening situations from same story start
- **Random companion**: Which NPC joins the player
- **Random mission**: Which of several missions is assigned
- **Random enemy**: Which antagonist targets the player

## Multiple Selection Groups

Groups use different key prefixes. All groups read the same starting-area roll, so their outcomes are correlated.

```json
// Master selection
{ "type": "read-boolean", "key": "master_a1", ... }

// Mission selection
{ "type": "read-boolean", "key": "mission_a1", ... }
```

## Delayed Selection

To trigger selection on a specific action rather than the first action:

```json
{ "type": "action", "query": "[action description]" }
```

This delays selection until the semantic condition matches.

## Combining with Location Changes

Selection can also change the player's location:

```json
"effects": [
  { "type": "party-location", "operator": "set", "value": "<Location id>" },
  { "type": "story", "instruction": "..." }
]
```

This teleports the player to match the narrative outcome.
