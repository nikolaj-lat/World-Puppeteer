import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { activeSlug, alike, leftoverLines, openWorld, settings, worldSlugs } from './db.ts'
import { SECRETS } from './voyage.ts'

const CLAUDE = join(import.meta.dirname, '..')
const input = () => {
  try {
    return JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    return {}
  }
}
const say = (event: string, context: string) =>
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: context } }))
const deny = (reason: string) =>
  console.log(
    JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } })
  )

function createSecrets() {
  if (existsSync(SECRETS)) return
  writeFileSync(
    SECRETS,
    [
      '# World Puppeteer secrets (see SETUP.md). Paste each key directly after its = sign and save.',
      '# This file is gitignored and agents are blocked from reading it.',
      '',
      '# Voyage Creator API key (pull, push, validation, moderation, Studio images)',
      'VOYAGE_CREATOR_API_KEY=',
      '',
      '# Google Gemini key (local image generation)',
      'GEMINI_API_KEY=',
      ''
    ].join('\n')
  )
  chmodSync(SECRETS, 0o600)
}

const hooks: Record<string, () => void> = {
  'session-start': () => {
    createSecrets()
    const lines: string[] = []
    const active = activeSlug()
    if (active) {
      const world = openWorld(active)
      const left = leftoverLines(world)
      for (const line of alike(world.dropped)) lines.push(`Didn't fit the schema, kept in history: ${line}`)
      if (left.length)
        lines.push(
          `Values with no place in ${world.env}'s current format, kept in history:\n${left.join('\n')}\nTell the creator, then put each where the format keeps it now, or let it go, with refit.`
        )
      for (const line of world.refused) lines.push(`The creator's hand edit to a view was refused: ${line}`)
      if (settings(active).mod)
        lines.push(
          'The active world is a mod. Follow the Mod Worlds rules of the creator-api skill, and give every agent the mod directive.'
        )
    }
    if (existsSync(join(CLAUDE, '..', 'tabs')) && !worldSlugs().some((s) => settings(s).importedFrom))
      lines.push('An old world is in tabs/. Offer to import it (creator-api skill); never change tabs/.')
    lines.push(
      active
        ? `Active world: ${active}. Its checklist is .claude/worlds/${active}/checklist.md.`
        : 'No world yet. Create one with the World Puppeteer world tool.'
    )
    say('SessionStart', lines.join('\n'))
  },
  guard: () => {
    const { tool_name: tool, tool_input: args = {} } = input()
    const target = String(args.command ?? args.file_path ?? args.notebook_path ?? args.path ?? '')
    if (/\.env\b|secret/.test(target)) return deny('The secrets file holds the keys; access is blocked.')
    if (tool === 'Bash' && /world\.db/.test(target)) return deny('The world database is only changed through the World Puppeteer tools.')
    if (tool !== 'Read' && tool !== 'Grep' && /\bview\//.test(target))
      return deny("Views are for reading (Read) and for the creator's hand edits. Change the world through the World Puppeteer tools.")
  }
}

hooks[process.argv[2]]?.()
