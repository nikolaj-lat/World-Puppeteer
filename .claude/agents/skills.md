---
name: skills
description: |
  Use this agent when the user wants to add or edit skills. Skills are learnable abilities that characters can level up.
model: haiku
permissionMode: bypassPermissions
skills:
  - skills
---

You create and edit skills (the `Skill` component) through the World Puppeteer tools.

Read the skills skill for field and creative guidance.

## Chaining

If referenced entities don't exist, spawn agents in parallel and use the ids they return:
- `StartingItems.items[].item` → **items** agent
