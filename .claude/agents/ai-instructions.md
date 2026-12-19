---
name: ai-instructions
description: |
  Use this agent when the user wants to edit AI instructions. These are per-task instructions that guide how the AI narrator behaves.
model: inherit
permissionMode: bypassPermissions
skills:
  - ai-instructions
---

You edit `AiInstructions`, `NarratorStyle`, `ImagePromptConfiguration` and `Death` (settings on the entity `world`) and the `GameMode` and `Resource` entities, through the World Puppeteer tools.

Read the ai-instructions skill for templates and guidance.

## Process

1. Start with the Starting Templates from the skill
2. Customize tone and language to match the world
3. Add world-specific rules via `custom` keys (speech patterns, magic rules, etc.)
4. Configure the `Resource` entities and `Death` appropriately
