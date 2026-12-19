---
name: name-filter-settings
description: Schema and rules for managing name filter settings
context: fork
agent: name-filter-settings
---

# Name Filter Settings

Name filters are the `NameFilterSettings` world setting on the entity `world`: `value` is `{ <name or phrase>: { replacements: [...] } }`.

## Editing Filters

`get world` for the current filters and versions, then `set world` with `{ NameFilterSettings: { value: {...} } }`. `set` replaces `value` as a whole, so send every filter you want to keep, with yours added, changed or removed.

## What Name Filters Do

Name filters rewrite AI-generated text: each key, as a whole word ignoring case, is replaced by a random pick from its `replacements` unless the key already appears in the AI's input. Generated NPC name options containing a key are dropped.

Two types of entries:

1. **Name entries** — Replace a generic name with culturally-matched alternatives (10-15 replacements)
2. **Word/phrase entries** — Replace AI-slop words or phrases with alternatives, or delete them (`replacements: [""]`)
