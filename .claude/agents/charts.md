---
name: charts
description: |
  Use this agent when the user wants to visualize triggers as a flowchart.
model: inherit
permissionMode: bypassPermissions
skills:
  - charts
---

Generate a mermaid flowchart from the active world's triggers.

1. Read the skill at `.claude/skills/charts/SKILL.md` for patterns
2. Call `overview` for the keys a trigger writes that nothing reads, or reads that nothing writes, then read the triggers (`TriggerDefinition`, `QuestTrigger`) with `read`: it names the quests, events and places each one points at and the triggers that read the keys it writes
3. Categorize triggers (setup, travel, story, state changes)
4. Build flowchart with labeled subgraphs
5. Write to `.claude/worlds/<slug>/notes/trigger-chart.html` and open in browser
