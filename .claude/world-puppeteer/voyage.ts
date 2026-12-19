import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type Data, entityIds, read, WORLD_ID, type World } from './db.ts'
import { type Env, type Field, known, merge, plain, rootKey, type Type, wrapped } from './model.ts'

export type Surface = { entities: Record<string, Record<string, Data>>; roots: Record<string, unknown> }

export const generated = (id: string) => id.startsWith('__generated_quest_progress__/')

const orphaned = (entity: { components?: Data }, ours: Surface) =>
  (((entity.components?.QuestTrigger as Data | undefined)?.effects ?? []) as Data[]).some(
    (e) => e.type === 'quest-progress' && !ours.entities[e.questId as string]?.Quest
  )

export function surface(world: World, state: Data): Surface {
  const out: Surface = { entities: {}, roots: {} }
  for (const [id, entity] of Object.entries((state.entities ?? {}) as Record<string, { components?: Data }>)) {
    if (generated(id)) continue
    const comps: Record<string, Data> = {}
    for (const c of world.components) {
      const data = entity.components?.[c.name]
      if (!c.world && plain(data)) comps[c.name] = known({ kind: 'object', fields: c.fields }, data) as Data
    }
    if (Object.keys(comps).length) out.entities[id] = comps
  }
  for (const c of world.components)
    if (c.world && state[rootKey(c)] !== undefined) {
      out.roots[rootKey(c)] = known(wrapped(c) ? c.fields[0].type : { kind: 'object', fields: c.fields }, state[rootKey(c)])
    }
  return out
}

export const reproject = (world: World, s: Surface) =>
  surface(world, {
    ...s.roots,
    entities: Object.fromEntries(Object.entries(s.entities).map(([id, components]) => [id, { id, components }]))
  })

export function compile(world: World): Surface {
  const out: Surface = { entities: {}, roots: {} }
  for (const id of entityIds(world)) {
    const comps = read(world, id)?.components ?? {}
    if (id !== WORLD_ID) {
      if (Object.keys(comps).length) out.entities[id] = comps
      continue
    }
    for (const c of world.components) if (comps[c.name]) out.roots[rootKey(c)] = wrapped(c) ? comps[c.name].value : comps[c.name]
  }
  return out
}

export const writesOf = (world: World, s: Surface) => [
  ...Object.entries(s.entities).flatMap(([id, comps]) => Object.entries(comps).map(([component, data]) => ({ id, component, data }))),
  ...world.components
    .filter((c) => c.world && s.roots[rootKey(c)] !== undefined)
    .map((c) => ({ id: WORLD_ID, component: c.name, data: (wrapped(c) ? { value: s.roots[rootKey(c)] } : s.roots[rootKey(c)]) as Data }))
]

export function overlay(world: World, remote: Data, ours: Surface, synced?: boolean): Data {
  const next: Data = structuredClone(remote)
  const entities = (next.entities ?? {}) as Record<string, { id: string; components: Data }>
  next.entities = entities
  const owned = world.components.filter((c) => !c.world)
  for (const [id, entity] of Object.entries(entities))
    if ((!generated(id) || orphaned(entity, ours)) && !ours.entities[id] && owned.some((c) => entity.components?.[c.name] !== undefined))
      delete entities[id]
  for (const [id, comps] of Object.entries(ours.entities)) {
    const entity = entities[id] ?? { id, components: owned.some((c) => c.definition && comps[c.name]) ? { Template: {} } : {} }
    entities[id] = entity
    for (const c of owned) {
      if (comps[c.name]) entity.components[c.name] = merge({ kind: 'object', fields: c.fields }, entity.components[c.name], comps[c.name])
      else delete entity.components[c.name]
    }
  }
  for (const c of world.components.filter((c) => c.world)) {
    const k = rootKey(c)
    if (ours.roots[k] === undefined) {
      if (!c.optional || synced) delete next[k]
    } else next[k] = merge(wrapped(c) ? c.fields[0].type : { kind: 'object', fields: c.fields }, next[k], ours.roots[k])
  }
  return next
}

export const canonical = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canonical).join(',')}]`
    : plain(v)
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
          .join(',')}}`
      : JSON.stringify(v)
export const hashOf = (v: unknown) => createHash('sha256').update(canonical(v)).digest('hex')

const shown = (v: unknown) => {
  const s = JSON.stringify(v) ?? 'nothing'
  return s.length > 120 ? `${s.slice(0, 117)}...` : s
}
const changedFields = (a: unknown, b: unknown) =>
  plain(a) && plain(b)
    ? [...new Set([...Object.keys(a), ...Object.keys(b)])]
        .filter((k) => canonical(a[k]) !== canonical(b[k]))
        .map((k) => `  ${k}: ${shown(a[k])} → ${shown(b[k])}`)
    : []

export function diff(before: Surface, after: Surface, fields = false): string[] {
  const name = (comps: Record<string, Data> | undefined) =>
    Object.values(comps ?? {})
      .map((d) => d.name ?? d.title ?? d.properName)
      .find((n) => typeof n === 'string')
  const lines: string[] = []
  for (const id of new Set([...Object.keys(before.entities), ...Object.keys(after.entities)])) {
    const a = before.entities[id] ?? {}
    const b = after.entities[id] ?? {}
    const who = `${name(b) ?? name(a) ?? 'unnamed'} (${id})`
    for (const c of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (canonical(a[c]) === canonical(b[c])) continue
      lines.push(`${!a[c] ? 'add' : !b[c] ? 'remove' : 'change'} ${c} ${who}`)
      if (fields) lines.push(...changedFields(a[c], b[c]))
    }
  }
  for (const k of new Set([...Object.keys(before.roots), ...Object.keys(after.roots)]))
    if (canonical(before.roots[k]) !== canonical(after.roots[k])) {
      lines.push(`${before.roots[k] === undefined ? 'add' : after.roots[k] === undefined ? 'remove' : 'change'} setting ${k}`)
      if (fields) lines.push(...changedFields(before.roots[k], after.roots[k]))
    }
  return lines
}

const text = (t: Extract<Type, { kind: 'text' }>, i: number) => {
  const start = t.nonBlank && !t.start?.trim() ? 'a' : (t.start ?? '')
  const value = t.distinct !== undefined && i ? `${start || 'a'}${i + 1}` : start
  if (!t.pattern || new RegExp(t.pattern).test(value)) return value
  if (!i && new RegExp(t.pattern).test('a')) return 'a'
  throw new Error(`schema.ts: give Pattern<'${t.pattern}'> a starting value that matches it`)
}
const emptiest = (t: Type, component?: string, i = 0): unknown => {
  if (t.kind === 'object' || t.kind === 'variants') return required(t.kind === 'object' ? t.fields : t.variants[0], component, i)
  if (t.kind === 'list') {
    const n = Math.max(t.count?.[0] ?? 0, t.bands ? 1 : 0)
    const items = Array.from({ length: n }, (_, j) => emptiest(t.of, undefined, j))
    const b = t.bands
    if (b)
      for (const [j, item] of items.entries())
        Object.assign(item as Data, { [b.min]: j ? (b.from ?? 0) + j : b.from, [b.max]: j < n - 1 ? (b.from ?? 0) + j : b.to })
    return items
  }
  if (t.kind === 'record') return t.count?.[0] ? { [String(emptiest(t.key))]: emptiest(t.of) } : {}
  if (t.kind === 'text') return text(t, i)
  if (t.kind === 'number') return t.range ? t.range[0] + (t.open ? 1 : 0) : 0
  if (t.kind === 'enum') return t.values[0]
  if (t.kind === 'json') return null
  return t.kind === 'true' || (t.kind === 'boolean' && !!t.falseNeeds)
}
const required = (fields: Field[], component?: string, i = 0) => {
  const out: Data = Object.fromEntries(fields.filter((f) => !f.optional).map((f) => [f.name, emptiest(f.type, undefined, i)]))
  for (const f of fields) {
    if (f.optional || f.type.kind !== 'text' || !f.type.ref?.startsWith(`${component}.`)) continue
    const [name, sub] = f.type.ref.slice(`${component}.`.length).split('.')
    const into = fields.find((g) => g.name === name)?.type
    if (into?.kind === 'list') {
      if (!(out[name] as Data[]).length) out[name] = [emptiest(into.of)]
      const first = (out[name] as Data[])[0]
      out[f.name] = sub ? first[sub] : first
    } else if (into?.kind === 'record') {
      if (!Object.keys(out[name] as Data).length) out[name] = { [String(emptiest(into.key))]: emptiest(into.of) }
      out[f.name] = Object.keys(out[name] as Data)[0]
    }
  }
  return out
}

export function minimal(world: World): Surface {
  const roots: Record<string, unknown> = {}
  for (const c of world.components)
    if (c.world && !c.optional && c.fields.some((f) => !f.optional))
      roots[rootKey(c)] = wrapped(c) ? emptiest(c.fields[0].type) : required(c.fields, c.name)
  return { entities: {}, roots }
}

export type Conflict = { path: string[]; ours: unknown; theirs: unknown }

export function merge3(
  base: unknown,
  ours: unknown,
  theirs: unknown,
  winner: 'ours' | 'theirs',
  conflicts: Conflict[],
  path: string[] = []
): unknown {
  const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)
  if (same(ours, theirs) || same(base, theirs)) return ours
  if (same(base, ours)) return theirs
  if (plain(ours) && plain(theirs) && (base === undefined || plain(base))) {
    const out: Data = {}
    for (const k of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
      const v = merge3(base?.[k], ours[k], theirs[k], winner, conflicts, [...path, k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  conflicts.push({ path, ours, theirs })
  return winner === 'ours' ? ours : theirs
}

export function describeConflict(s: Surface, { path, ours, theirs }: Conflict, loser: 'ours' | 'theirs') {
  const [kind, key, ...rest] = path
  const value = JSON.stringify(loser === 'ours' ? ours : theirs) ?? 'nothing (removed)'
  const name =
    kind === 'entities'
      ? Object.values(s.entities[key] ?? {})
          .map((d) => d.name ?? d.title ?? d.properName)
          .find((n) => typeof n === 'string')
      : undefined
  const where =
    kind === 'entities'
      ? `${rest[0] ?? 'entity'} ${name ?? 'unnamed'} (${key})${rest.length > 1 ? ` ${rest.slice(1).join('.')}` : ''}`
      : `setting ${[key, ...rest].join('.')}`
  return `${where}: ${value.length > 300 ? `${value.slice(0, 300)}…` : value}`
}

export const SECRETS = join(import.meta.dirname, '..', 'secrets.env')
const HOSTS: Record<Env, string> = {
  production: 'https://api.aidungeon.com/creator/v1',
  beta: 'https://api-beta.aidungeon.com/creator/v1',
  alpha: 'https://api-alpha.aidungeon.com/creator/v1'
}

export const secret = (name: string) =>
  process.env[name] ||
  (existsSync(SECRETS) ? readFileSync(SECRETS, 'utf8').match(new RegExp(`^\\s*${name}\\s*=\\s*"?([^"\\s#]+)`, 'm'))?.[1] : undefined)
export const redact = (text: string) =>
  ['VOYAGE_CREATOR_API_KEY', 'GEMINI_API_KEY'].reduce((t, name) => {
    const k = secret(name)
    return k ? t.split(k).join('<redacted>') : t
  }, text)

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(redact(`${code}: ${message}`))
    this.status = status
    this.code = code
  }
}

export async function api(
  env: Env,
  method: string,
  path: string,
  options: { body?: unknown; etag?: string; timeoutMs?: number; idempotencyKey?: string } = {},
  retries = 3
) {
  const k = secret('VOYAGE_CREATOR_API_KEY')
  if (!k)
    throw new ApiError(0, 'not_configured', 'No Creator API key. Put VOYAGE_CREATOR_API_KEY=... in .claude/secrets.env (see SETUP.md).')
  const headers: Record<string, string> = { Authorization: `Bearer ${k}`, Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.etag) headers['If-Match'] = options.etag.replace(/^W\//i, '')
  options.idempotencyKey ??= randomUUID()
  if (method === 'POST' || method === 'DELETE') headers['Idempotency-Key'] = options.idempotencyKey
  let response: Response
  try {
    response = await fetch(`${HOSTS[env]}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000)
    })
  } catch (error) {
    throw new ApiError(0, 'network_unavailable', (error as Error).message)
  }
  const text = await response.text()
  let json: any = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    json = { raw: text.slice(0, 500) }
  }
  if (response.ok) return { json, etag: response.headers.get('etag') ?? undefined }
  if ((response.status === 429 || response.status === 503) && retries > 0) {
    await new Promise((r) => setTimeout(r, Math.min(Number(response.headers.get('retry-after')) || 5, 30) * 1000))
    return api(env, method, path, options, retries - 1)
  }
  const requestId = json?.requestId ? ` (requestId ${json.requestId})` : ''
  throw new ApiError(
    response.status,
    json?.error?.code ?? `http_${response.status}`,
    `${json?.error?.message ?? text.slice(0, 300)}${requestId}`
  )
}

export const shortIdOf = (link: string) => {
  if (!/^https?:\/\//.test(link)) return link
  const parts = new URL(link).pathname.split('/').filter(Boolean)
  const anchor = parts.findIndex((p) => p === 'world' || p === 'mod' || p === 'studio')
  return parts[anchor >= 0 ? anchor + 1 : parts.length - 1]
}
