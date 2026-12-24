# World Puppeteer

Instructions that let Claude Code build Voyage worlds: agents, skills, references and rules in Markdown.

## Code Review Rules

Everything worth fixing is P1, and so is anything that breaks a rule here. Leave out the rest.

### Markdown

`.claude/rules/claude-config.md` holds the rules for agents, skills and references. Read it first and hold every changed line to it.

- Every component, field, value and tool a text names has to exist in `world-puppeteer/schema.ts` or `world-puppeteer/tools.ts`, and work the way the text says.
- Don't guess how Voyage behaves. If nothing here shows that a claim is wrong, leave it.
- Report a changed line that contradicts another agent, skill or reference, naming both places.
