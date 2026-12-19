import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { type Data, latest, WORLD_ID, type World } from './db.ts'
import { fieldsFor, plain, refTargets, type Scalar, type Type } from './model.ts'

type Text = Extract<Scalar, { kind: 'text' }>
type End = { on?: string; at: string[]; when?: Record<string, string> }
type Relation = { label: string; back: string; how: string; from: End; to: End }
type Found = { from: number; to: string; value: string; at?: number; held?: number }
type Meaning = [string, string]
type Lone = { value: string; side: 'from' | 'to'; ids: string[] }
type Primitive = (leaves: Leaf[], from: number[], to: number[]) => { found: Found[]; lone: Lone[] }

type Leaf = { id: string; path: string; field: string; text: string; within: Record<string, unknown> }
type Edge = {
  from: string
  to: string
  label: string
  back: string
  path: string
  declared: boolean
  value?: string
  leaf?: number
  at?: number
  held?: number
}
type Loose = { from: string; path: string; label: string; to: string; why: string }
type Told = { label: string; edges: number; from: number; to: number; lone: Lone[] }
type Index = {
  entities: Map<string, Record<string, Data>>
  names: Map<string, string>
  kinds: Map<string, string>
  leaves: Leaf[]
  own: Map<string, number[]>
  edges: Edge[]
  loose: Loose[]
  told: Told[]
}

const WORD = /[\p{L}\p{N}]+/gu
const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
const words = (s: string) => fold(s).match(WORD) ?? []
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const globs = new Map<string, RegExp>()
const glob = (pattern: string) =>
  globs.get(pattern) ??
  (globs.set(pattern, new RegExp(`^${escaped(pattern).replaceAll('\\*\\*', '.*').replaceAll('\\*', '[^.]*')}$`)).get(pattern) as RegExp)

const refOf = (t: Type | undefined): Text | undefined =>
  t?.kind === 'text'
    ? t.ref
      ? t
      : undefined
    : t?.kind === 'json'
      ? (t.of ?? []).map((m) => (m.kind === 'list' ? m.of : m)).find((m): m is Text => m.kind === 'text' && !!m.ref)
      : undefined

const primitives: Record<string, Primitive> = {
  same: (leaves, from, to) => {
    const holders = (side: number[]) => {
      const out = new Map<string, Set<string>>()
      for (const i of side) out.set(leaves[i].text, (out.get(leaves[i].text) ?? new Set()).add(leaves[i].id))
      return out
    }
    const [sources, targets] = [holders(from), holders(to)]
    const one = (side: 'from' | 'to', mine: Map<string, Set<string>>, other: Map<string, Set<string>>) =>
      [...mine].flatMap(([value, ids]) => (other.has(value) ? [] : [{ value, side, ids: [...ids] }]))
    return {
      found: from.flatMap((i) => [...(targets.get(leaves[i].text) ?? [])].map((to) => ({ from: i, to, value: leaves[i].text }))),
      lone: [...one('from', sources, targets), ...one('to', targets, sources)]
    }
  },
  names: (leaves, from, to) => {
    const values = new Map<string, Set<string>>()
    for (const i of to) values.set(leaves[i].text.trim(), (values.get(leaves[i].text.trim()) ?? new Set()).add(leaves[i].id))
    const first = new Map<string, { value: string; lower: string; cased: boolean; offset: number }[]>()
    for (const value of values.keys()) {
      const lower = value.toLowerCase()
      const [head] = lower.match(WORD) ?? []
      if (head)
        first.set(head, [...(first.get(head) ?? []), { value, lower, cased: lower !== value.toUpperCase(), offset: lower.indexOf(head) }])
    }
    const seen = new Map<string, { all: number; low: number }>()
    const found: Found[] = []
    for (const i of from) {
      const { text } = leaves[i]
      const lowered = text.toLowerCase()
      if (lowered.length !== text.length) continue
      const whole = text.trim()
      const spots: { start: number; end: number; value: string; low: boolean }[] = []
      for (const m of lowered.matchAll(WORD))
        for (const c of first.get(m[0]) ?? []) {
          const start = m.index - c.offset
          const end = start + c.lower.length
          if (start < 0 || !lowered.startsWith(c.lower, start) || /[\p{L}\p{N}]/u.test(text[end] ?? '')) continue
          spots.push({ start, end, value: c.value, low: c.cased && text.startsWith(c.lower, start) })
        }
      spots.sort((a, b) => a.start - b.start || b.end - a.end)
      const told = new Set<string>()
      let [at, here, before] = [-1, -1, -1]
      for (const s of spots) {
        if (s.start !== at) [at, before, here] = [s.start, Math.max(before, here), s.end]
        if (whole === s.value || before >= s.end || here > s.end) continue
        const tally = seen.get(s.value) ?? (seen.set(s.value, { all: 0, low: 0 }).get(s.value) as { all: number; low: number })
        tally.all++
        if (s.low) tally.low++
        if (told.has(s.value)) continue
        told.add(s.value)
        const ids = values.get(s.value) as Set<string>
        for (const id of ids) found.push({ from: i, to: id, value: s.value, at: s.start, held: ids.size })
      }
    }
    return { found: found.filter((f) => (seen.get(f.value)?.low ?? 0) * 2 <= (seen.get(f.value)?.all ?? 0)), lone: [] }
  }
}

type Connections = { called: string[]; relations: Relation[]; means: Record<string, Meaning | Record<string, Meaning>> }
function connections(): Connections {
  try {
    return JSON.parse(readFileSync(join(import.meta.dirname, 'connections.json'), 'utf8'))
  } catch (e) {
    throw new Error(`connections.json: ${(e as Error).message}`)
  }
}

type Visitor = {
  text: (path: string, field: string, text: string, within: Record<string, unknown>) => void
  ref: (t: Text, value: string, path: string, field: string, soft: boolean, kind: unknown) => void
}

function walk(
  t: Type | undefined,
  v: unknown,
  path: string,
  field: string,
  within: Record<string, unknown>,
  on: Visitor,
  kind?: unknown
): void {
  if (v === null || v === undefined) return
  if (Array.isArray(v)) {
    const of = t?.kind === 'list' ? t.of : t
    for (const [i, x] of v.entries()) walk(of, x, `${path}.${i}`, field, within, on, kind)
  } else if (plain(v)) {
    if (t?.kind === 'record') {
      for (const [k, x] of Object.entries(v)) {
        if (t.key.kind === 'text' && t.key.ref) on.ref(t.key, k, path, field, false, kind)
        walk(t.of, x, `${path}.${k}`, field, v, on, kind)
      }
      return
    }
    const fields = t?.kind === 'object' || t?.kind === 'variants' ? fieldsFor(t, v) : undefined
    for (const [k, x] of Object.entries(v)) {
      const f = fields?.find((f) => f.name === k)
      if (f || !fields) walk(f?.type, x, `${path}.${k}`, `${field}.${k}`, v, on, t?.kind === 'variants' ? v.type : kind)
    }
  } else if (typeof v === 'string' && v.trim()) {
    const ref = refOf(t)
    if (!ref) on.text(path, field, v, within)
    else if (!ref.tokens?.includes(v)) on.ref(ref, v, path, field, t?.kind === 'json' || !!ref.when, kind)
  }
}

function build(world: World): Index {
  const { called: CALLED, relations: RELATIONS, means: MEANS } = connections()
  const meaning = (field: string, kind: unknown) => {
    const m = MEANS[field]
    return Array.isArray(m) ? m : m?.[String(kind)]
  }
  const types = new Map(world.components.map((c) => [c.name, { kind: 'object', fields: c.fields } as Type]))
  const entities = new Map<string, Record<string, Data>>()
  const holders = new Map<string, Set<string>>()
  for (const row of latest(world)) {
    if (!types.has(row.component)) continue
    entities.set(row.entity, { ...entities.get(row.entity), [row.component]: JSON.parse(row.data) })
    holders.set(row.component, (holders.get(row.component) ?? new Set()).add(row.entity))
  }
  const sites = new Map<string, number>()
  const site = (t: Type, path: string): void => {
    const ref = refOf(t)
    const targets = ref ? refTargets(ref.ref ?? '').ids.filter((c) => types.has(c)) : []
    for (const c of targets) sites.set(c, (sites.get(c) ?? 0) + 1)
    if (t.kind === 'object') for (const f of t.fields) site(f.type, `${path}.${f.name}`)
    if (t.kind === 'variants') for (const f of t.variants.flat()) site(f.type, `${path}.${f.name}`)
    if (t.kind === 'list') site(t.of, path)
    if (t.kind === 'record') for (const inner of [t.key, t.of]) site(inner, path)
  }
  for (const [name, t] of types) site(t, name)
  const rank = new Map(world.components.map((c) => [c.name, [-(sites.get(c.name) ?? 0), holders.get(c.name)?.size ?? 0, -c.fields.length]]))
  const first = (a: string, b: string) => (rank.get(a) ?? []).map((n, i) => n - (rank.get(b)?.[i] ?? 0)).find((n) => n) ?? 0
  const kinds = new Map<string, string>()
  for (const [id, comps] of entities) kinds.set(id, Object.keys(comps).sort(first)[0])
  const leaves: Leaf[] = []
  const own = new Map<string, number[]>()
  const refs: { from: string; path: string; field: string; to: string; t: Text; soft: boolean; kind: unknown }[] = []
  for (const [id, comps] of entities) {
    const mine: number[] = []
    own.set(id, mine)
    for (const [component, data] of Object.entries(comps))
      walk(types.get(component), data, component, component, data, {
        text: (path, field, text, within) => {
          mine.push(leaves.length)
          leaves.push({ id, path, field, text, within })
        },
        ref: (t, to, path, field, soft, kind) => refs.push({ from: id, path, field, to, t, soft, kind })
      })
  }
  const names = new Map<string, string>()
  for (const [id, mine] of own) {
    const name = CALLED.flatMap((g) => mine.filter((i) => glob(g).test(leaves[i].field))).map((i) => leaves[i].text)[0]
    if (name) names.set(id, name)
  }
  const edges: Edge[] = []
  const loose: Loose[] = []
  const taken = new Map<string, number>()
  const holds = (within: Record<string, unknown>, when: Record<string, string> = {}) =>
    Object.entries(when).every(([k, g]) => {
      const v = within[k]
      return typeof v === 'string' && (g.endsWith('*') ? v.startsWith(g.slice(0, -1)) : v === g)
    })
  for (const r of refs) {
    const { ids, lists } = refTargets(r.t.ref ?? '')
    if (ids.some((c) => holders.get(c)?.has(r.to))) {
      edges.push({
        from: r.from,
        to: r.to,
        label: meaning(r.field, r.kind)?.[0] ?? `${r.field} →`,
        back: meaning(r.field, r.kind)?.[1] ?? `${r.field} of`,
        path: r.path,
        declared: false
      })
      taken.set(`${r.from}\n${r.to}`, -1)
    } else if (ids.length && !lists.length && !r.soft && !r.t.taxonomy) {
      const key = fold(r.to)
      const near = ids
        .flatMap((c) => [...(holders.get(c) ?? [])])
        .filter((other) => key.length < 80 && [fold(names.get(other) ?? other)].some((n) => n.includes(key) || key.includes(n)))
        .map((other) => `${names.get(other) ?? other}, id ${other}`)
      loose.push({
        from: r.from,
        path: r.path,
        label: r.field,
        to: r.to,
        why: `${
          entities.has(r.to) ? `it exists, but as a ${kinds.get(r.to)}, not a ${ids.join(' or ')}` : `no ${ids.join(' or ')} has that id`
        }${near.length ? `. Close by name: ${near.slice(0, 3).join('; ')}` : ''}`
      })
    }
  }
  const told: Told[] = []
  for (const [nth, relation] of RELATIONS.entries()) {
    const side = (e: End) =>
      leaves.flatMap((leaf, i) =>
        (!e.on || entities.get(leaf.id)?.[e.on]) && e.at.some((g) => glob(g).test(leaf.field)) && holds(leaf.within, e.when) ? [i] : []
      )
    const [from, to] = [side(relation.from), side(relation.to)]
    const { found, lone } = primitives[relation.how](leaves, from, to)
    const seen = new Set<string>()
    let kept = 0
    for (const f of found) {
      const leaf = leaves[f.from]
      const pair = `${leaf.id}\n${f.to}`
      if (leaf.id === f.to || (taken.has(pair) && taken.get(pair) !== nth) || seen.has(`${pair}\n${f.value}`)) continue
      seen.add(`${pair}\n${f.value}`)
      taken.set(pair, nth)
      edges.push({
        from: leaf.id,
        to: f.to,
        label: relation.label,
        back: relation.back,
        path: leaf.path,
        declared: true,
        value: f.value,
        leaf: f.from,
        at: f.at,
        held: f.held
      })
      kept++
    }
    told.push({ label: relation.label, edges: kept, from: from.length, to: to.length, lone })
  }
  return { entities, names, kinds, leaves, own, edges, loose, told }
}

let built: { at: string; index: Index } | undefined
function indexOf(world: World): Index {
  const at = `${world.slug} ${world.env} ${(world.db.prepare('SELECT max(id) AS id FROM changes').get() as { id: number | null }).id ?? 0}`
  if (built?.at !== at) built = { at, index: build(world) }
  return built.index
}

export const DEFAULTS = { listed: 10, hits: 10, detailed: 8, budget: 40000, patience: 5000 }
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim()
const brief = (s: string, max = 90) => (squeeze(s).length > max ? `${squeeze(s).slice(0, max)}…` : squeeze(s))
const count = <T>(items: T[], key: (item: T) => string) => {
  const out = new Map<string, number>()
  for (const item of items) out.set(key(item), (out.get(key(item)) ?? 0) + 1)
  return [...out].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
const group = <T>(items: T[], key: (item: T) => string) => [...Map.groupBy(items, key)]
type Line = [line: string, connections: number]

const title = (ix: Index, id: string) => {
  const name = ix.names.get(id)
  return squeeze(name && name !== id ? `${name} (${id})` : id)
}
const kindOf = (ix: Index, id: string) => (id === WORLD_ID ? 'World settings' : ix.kinds.get(id))
const tagged = (ix: Index, id: string) => `${title(ix, id)} [${kindOf(ix, id) ?? 'missing'}]`
const around = (text: string, at: number, span = 110) =>
  `${at > span ? '…' : ''}${squeeze(text.slice(Math.max(0, at - span), at + span))}${at + span < text.length ? '…' : ''}`
const gist = (ix: Index, id: string) => {
  const prose = (ix.own.get(id) ?? []).map((i) => ix.leaves[i].text).find((t) => t.length > 60 && /\s/.test(t))
  return prose ? `: ${squeeze(prose).slice(0, 160)}${prose.length > 160 ? '…' : ''}` : ''
}
const where = (e: Edge) => (e.leaf === undefined || e.at === undefined ? '' : `, in ${e.path}`)
const held = (e: Edge) => (e.held && e.held > 1 ? `, a value ${e.held} entities hold` : '')
const said = (ix: Index, e: Edge) => (e.value && e.value !== e.to && e.value !== ix.names.get(e.to) ? ` "${brief(e.value, 60)}"` : '')

function resolve(ix: Index, given: string) {
  if (ix.entities.has(given)) return given
  const [, wanted = given, id = ''] = /^(.*?)(?: \(([^()]+)\))?(?: \[[^\]]+\])?$/.exec(given.trim()) ?? []
  if (ix.entities.has(id)) return id
  if (ix.entities.has(wanted)) return wanted
  const key = fold(wanted).trim()
  const named = (test: (name: string) => boolean) =>
    [...ix.entities.keys()].filter((id) => test(fold(ix.names.get(id) ?? '')) || test(fold(id)))
  const exact = named((n) => n === key)
  if (exact.length === 1) return exact[0]
  const close = exact.length ? exact : named((n) => n.includes(key)).slice(0, 12)
  throw new Error(
    close.length
      ? `${exact.length ? 'Several entities are' : 'No entity is'} called "${wanted}". Pass the id of one of these:\n${close.map((id) => `${tagged(ix, id)}, id ${id}`).join('\n')}`
      : `Nothing is called "${wanted}". Find it with search.`
  )
}

function shown(ix: Index, t: Type | undefined, v: unknown, pad: string): string[] {
  if (Array.isArray(v))
    return v.flatMap((x) => {
      const [head = '', ...rest] = shown(ix, t?.kind === 'list' ? t.of : t, x, `${pad}  `)
      return [`${pad}- ${head.trimStart()}`, ...rest]
    })
  if (plain(v)) {
    const fields = t?.kind === 'object' || t?.kind === 'variants' ? fieldsFor(t, v) : []
    return Object.entries(v).flatMap(([k, x]) => {
      if (x === null || x === undefined || x === '' || (typeof x === 'object' && !Object.keys(x).length)) return []
      const inner = shown(ix, t?.kind === 'record' ? t.of : fields.find((f) => f.name === k)?.type, x, `${pad}  `)
      const key = t?.kind === 'record' && refOf(t.key) && ix.entities.has(k) ? title(ix, k) : k
      return typeof x === 'object' ? [`${pad}${key}:`, ...inner] : [`${pad}${key}: ${inner[0].trimStart()}`]
    })
  }
  return [`${pad}${typeof v === 'string' && refOf(t) && ix.entities.has(v) ? title(ix, v) : String(v)}`]
}

function content(world: World, ix: Index, id: string, only: string | undefined, budget: number) {
  const comps = ix.entities.get(id) ?? {}
  const parts = (v: unknown) =>
    Object.entries(v as object)
      .map(([k, x]) => `${k} (${JSON.stringify(x).length} characters)`)
      .join('\n')
  const typeOf = (c: string): Type | undefined => {
    const found = world.components.find((x) => x.name === c)
    return found && { kind: 'object', fields: found.fields }
  }
  const whole = (c: string, d: unknown) => {
    const lines = shown(ix, typeOf(c), d, '')
    const line = lines.join(', ')
    return lines.length && line.length < 80 && lines.every((l) => /^[^\s-].*: ./.test(l))
      ? [`${c}: ${line}`]
      : [c, ...lines.map((l) => `  ${l}`)]
  }
  if (!only) {
    if (id === WORLD_ID) return `World settings are read one at a time: pass component.\n${parts(comps)}`
    const text = Object.entries(comps)
      .flatMap(([c, d]) => whole(c, d))
      .join('\n')
    return text.length <= budget
      ? text
      : `${text.length} characters, over the budget of ${budget}. Read one component at a time, or raise budget:\n${parts(comps)}`
  }
  const [component, ...path] = only.split('.')
  let [t, v]: [Type | undefined, unknown] = [typeOf(component), comps[component]]
  if (v === undefined) throw new Error(`${title(ix, id)} has no ${component}. It holds: ${Object.keys(comps).join(', ')}.`)
  for (const [i, key] of path.entries()) {
    const fields = (t?.kind === 'object' || t?.kind === 'variants') && plain(v) ? fieldsFor(t, v) : []
    t = t?.kind === 'list' || t?.kind === 'record' ? t.of : fields.find((f) => f.name === key)?.type
    const within = v
    v = Array.isArray(within) ? within[Number(key)] : plain(within) ? within[key] : undefined
    if (v === undefined)
      throw new Error(
        `${[component, ...path.slice(0, i)].join('.')} has no ${key}.${within && typeof within === 'object' ? ` It holds: ${Object.keys(within).join(', ')}.` : ''}`
      )
  }
  const text = (path.length ? [only, ...shown(ix, t, v, '  ')] : whole(component, v)).join('\n')
  if (text.length <= budget) return text
  return typeof v === 'string'
    ? `${only}: ${v.slice(0, budget)}…\nCut at the budget of ${budget}: it is ${v.length} characters. Raise budget for the rest.`
    : `${only} is ${text.length} characters, over the budget of ${budget}. Read one part, such as component: "${only}.${Object.keys(v as object)[0]}", or raise budget:\n${parts(v)}`
}

export function read(world: World, args: { entity: string; component?: string; depth?: number; limit?: number; budget?: number }) {
  const ix = indexOf(world)
  const id = resolve(ix, args.entity)
  const limit = args.limit ?? DEFAULTS.detailed
  const budget = args.budget ?? DEFAULTS.budget
  const out = [`# ${tagged(ix, id)}`, content(world, ix, id, args.component, budget)]
  if (id === WORLD_ID && !args.component) return out.join('\n')
  const twins = [...ix.entities.keys()].filter((other) => other !== id && ix.names.has(id) && ix.names.get(other) === ix.names.get(id))
  if (twins.length) out.push('', `Others with this name: ${twins.map((other) => `${tagged(ix, other)}, id ${other}`).join('; ')}`)
  let room = budget - out.join('\n').length
  const take = (items: string[], gap: number) => {
    let n = 0
    while (n < items.length && items[n].length + gap <= room) room -= items[n++].length + gap
    return n
  }
  const section = (heading: string, lines: Line[]) => {
    const n = take(
      lines.map(([line]) => line),
      1
    )
    const cut = lines.slice(n).reduce((sum, [, connections]) => sum + connections, 0)
    out.push(
      '',
      heading,
      ...lines.slice(0, n).map(([line]) => line),
      ...(cut ? [`${cut} more not shown: the budget of ${budget} characters is reached. Raise budget for the rest.`] : [])
    )
  }
  const inScope = (path: string) => !args.component || path === args.component || path.startsWith(`${args.component}.`)
  const leaving = ix.edges.filter((e) => e.from === id && inScope(e.path))
  const arriving = args.component ? [] : ix.edges.filter((e) => e.to === id)
  if (leaving.length)
    section(
      `## What it is connected to (${leaving.length})`,
      leaving.map(
        (e, i): Line => [`- ${e.label} ${tagged(ix, e.to)}${said(ix, e)}${held(e)}${where(e)}${i < limit ? gist(ix, e.to) : ''}`, 1]
      )
    )
  if (arriving.length)
    section(
      `## What is connected to it (${arriving.length})`,
      group(arriving, (e) => e.back).flatMap(([back, list]): Line[] => {
        const quoted = list.filter((e) => e.leaf !== undefined && e.at !== undefined)
        const rest = [...new Set(list.filter((e) => !quoted.slice(0, limit).includes(e)).map((e) => `${title(ix, e.from)}${said(ix, e)}`))]
        return [
          ...quoted
            .slice(0, limit)
            .map(
              (e): Line => [`- ${back} ${tagged(ix, e.from)}${where(e)}: ${around(ix.leaves[e.leaf as number].text, e.at as number)}`, 1]
            ),
          ...(rest.length
            ? [
                [
                  `- ${back} (${rest.length}${quoted.length ? ' more, limit shows their passage' : ''}): ${rest.join('; ')}`,
                  rest.length
                ] as Line
              ]
            : [])
        ]
      })
    )
  const loose = ix.loose.filter((l) => l.from === id && inScope(l.path))
  if (loose.length)
    section(
      '## Points at nothing',
      loose.map((l): Line => [`- ${l.label} "${brief(l.to)}", in ${l.path}: ${l.why}.`, 1])
    )
  const depth = args.depth ?? 0
  if (depth > 0) {
    const reach = new Map<string, string>([[id, '']])
    let front = [id]
    for (let d = 1; d <= depth; d++) {
      const next: string[] = []
      const step = (to: string, how: string) => {
        if (reach.has(to) || to === WORLD_ID) return
        reach.set(to, `${how}${d > 1 ? `, ${d} steps away` : ''}`)
        next.push(to)
      }
      for (const from of front)
        for (const e of ix.edges) {
          if (e.from === from) step(e.to, `${title(ix, from)} ${e.label} this one`)
          if (e.to === from) step(e.from, `This one ${e.label} ${title(ix, from)}`)
        }
      if (!next.length) break
      front = next
    }
    const others = [...reach].slice(1)
    const full: string[] = []
    let fits = 0
    for (const [other, how] of others.slice(0, limit)) {
      const text = content(world, ix, other, undefined, budget)
      if (text.length > room) break
      full.push('', `### ${tagged(ix, other)}`, how, text)
      room -= text.length
      fits++
    }
    out.push('', `## Connected entities in full (${fits} of ${others.length}, nearest first)`, ...full)
    if (others.length > fits) {
      const names = others.slice(fits).map(([other]) => tagged(ix, other))
      const n = take(names, 2)
      out.push(
        '',
        `Not shown, ${fits < Math.min(limit, others.length) ? `the budget of ${budget} characters is reached` : `the limit is ${limit}`}; read them or raise it: ${[
          ...names.slice(0, n),
          ...(n < names.length ? [`and ${names.length - n} more`] : [])
        ].join('; ')}`
      )
    }
  } else if (leaving.length + arriving.length) out.push('', 'depth: 1 adds the full content of these connected entities.')
  return out.join('\n')
}

type Lexicon = { terms: Map<string, Map<number, number>>; lengths: number[] }
const lexicons = new WeakMap<Index, Lexicon>()
function lexicon(ix: Index) {
  const known = lexicons.get(ix)
  if (known) return known
  const made: Lexicon = { terms: new Map(), lengths: [] }
  for (const [i, leaf] of ix.leaves.entries()) {
    const found = words(leaf.text)
    made.lengths.push(found.length)
    for (const w of found) {
      const posting = made.terms.get(w) ?? (made.terms.set(w, new Map()).get(w) as Map<number, number>)
      posting.set(i, (posting.get(i) ?? 0) + 1)
    }
  }
  lexicons.set(ix, made)
  return made
}

export function search(
  world: World,
  args: { query: string; kind?: string; regex?: boolean; limit?: number },
  patience = DEFAULTS.patience
) {
  const ix = indexOf(world)
  const limit = args.limit ?? DEFAULTS.hits
  const kind = args.kind?.toLowerCase()
  const inKind = (id: string) =>
    !kind || kindOf(ix, id)?.toLowerCase() === kind || Object.keys(ix.entities.get(id) ?? {}).some((c) => c.toLowerCase() === kind)
  type Hit = { found: Set<string>; fields: Map<number, { leaf: number; score: number; spot: RegExp }> }
  const hits = new Map<string, Hit>()
  const hit = (leaf: number, score: number, spot: RegExp, term: string) => {
    const { id } = ix.leaves[leaf]
    if (!inKind(id)) return
    const entry = hits.get(id) ?? (hits.set(id, { found: new Set(), fields: new Map() }).get(id) as Hit)
    const field = entry.fields.get(leaf)
    if (field) field.score += score
    else entry.fields.set(leaf, { leaf, score, spot })
    entry.found.add(term)
  }
  let asked: string[] = []
  if (args.regex) {
    let pattern: RegExp
    try {
      pattern = new RegExp(args.query, 'iu')
    } catch (error) {
      throw new Error(`${args.query} is not a valid pattern: ${(error as Error).message}`)
    }
    let matched: boolean[]
    try {
      matched = runInNewContext(
        'texts.map((text) => pattern.test(text))',
        { texts: ix.leaves.map((leaf) => leaf.text), pattern },
        { timeout: patience }
      )
    } catch (error) {
      if ((error as { code?: string }).code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw error
      throw new Error(
        `/${args.query}/ was stopped after ${patience / 1000} seconds without an answer. A group repeated inside a repeated group does that; write it without the nesting, or search by words.`
      )
    }
    for (const [i, found] of matched.entries()) if (found) hit(i, 1, pattern, '')
  } else {
    const { terms, lengths } = lexicon(ix)
    const all = [...new Set(words(args.query))]
    const rare = all.filter((term) => (terms.get(term)?.size ?? 0) < ix.leaves.length * 0.15)
    asked = rare.length ? rare : all
    const average = lengths.reduce((a, b) => a + b, 0) / (lengths.length || 1)
    for (const term of asked)
      for (const [word, posting] of terms) {
        const weight =
          word === term
            ? 1
            : term.length >= 4 && (word.startsWith(term) || (term.startsWith(word) && word.length >= 4 && term.length - word.length <= 2))
              ? 0.6
              : 0
        if (!weight) continue
        const idf = Math.log(1 + (ix.leaves.length - posting.size + 0.5) / (posting.size + 0.5))
        const spot = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(word)}`, 'iu')
        for (const [leaf, tf] of posting)
          hit(leaf, (weight * idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * lengths[leaf]) / average)), spot, term)
      }
  }
  const ranked = [...hits]
    .map(([id, h]) => {
      const texts = new Set<string>()
      const fields = [...h.fields.values()]
        .sort((a, b) => b.score - a.score)
        .filter((f) => !texts.has(ix.leaves[f.leaf].text) && texts.add(ix.leaves[f.leaf].text))
      const name = words(ix.names.get(id) ?? id)
      const named = asked.length > 0 && asked.every((term) => name.some((word) => word.startsWith(term)))
      const score =
        (fields[0].score + 0.25 * fields.slice(1, 4).reduce((n, f) => n + f.score, 0)) * (0.4 + (0.6 * h.found.size) / (asked.length || 1))
      return { id, fields, score: args.regex ? fields.length : score * (named ? 3 : 1) }
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  if (!ranked.length)
    return args.regex
      ? `No text matches /${args.query}/.`
      : `Nothing matches "${args.query}"${kind ? ` among ${args.kind}` : ''}. Try fewer or other words, or regex: true for an exact pattern.`
  const total = ranked.reduce((n, r) => n + r.fields.length, 0)
  const out = [
    `${ranked.length} entities, ${total} fields match ${args.regex ? `/${args.query}/` : `"${args.query}"`}${ranked.length > limit ? `, the best ${limit} shown (limit raises it)` : ''}.`
  ]
  for (const r of ranked.slice(0, limit)) {
    out.push('', tagged(ix, r.id))
    for (const f of r.fields.slice(0, 3)) {
      const { path, text } = ix.leaves[f.leaf]
      out.push(`  ${path}: ${around(text, Math.max(0, (args.regex ? text : fold(text)).search(f.spot)))}`)
    }
    if (r.fields.length > 3) out.push(`  and ${r.fields.length - 3} more fields`)
  }
  out.push('', 'read { entity } gives one in full, with everything connected to it.')
  return out.join('\n')
}

export function overview(world: World, args: { full?: boolean }) {
  const ix = indexOf(world)
  const over = (items: unknown[]) => (args.full ? 0 : Math.max(0, items.length - DEFAULTS.listed))
  const cap = <T>(items: T[]) => items.slice(0, items.length - over(items))
  const more = (items: unknown[]) => (over(items) ? [`and ${over(items)} more (full: true lists them)`] : [])
  const ids = [...ix.entities.keys()].filter((id) => id !== WORLD_ID)
  const degree = new Map<string, number>()
  for (const e of ix.edges) for (const id of [e.from, e.to]) degree.set(id, (degree.get(id) ?? 0) + 1)
  const alone = ids.filter((id) => !degree.has(id))
  const most = (heading: string, edges: Edge[]) => {
    const ends = count(
      edges.flatMap((e) => [e.from, e.to]).filter((id) => id !== WORLD_ID),
      (id) => id
    )
    return ends.length ? ['', `## Most connected, ${heading}`, ...cap(ends).map(([id, n]) => `${tagged(ix, id)}: ${n}`), ...more(ends)] : []
  }
  const wiring = count(ix.edges, (e) =>
    e.declared
      ? `${kindOf(ix, e.from)} ${e.label} ${kindOf(ix, e.to)}`
      : `${e.label.startsWith(`${kindOf(ix, e.from)}.`) ? '' : `${kindOf(ix, e.from)} `}${e.label} ${kindOf(ix, e.to)}`
  )
  const settings = Object.entries(ix.entities.get(WORLD_ID) ?? {}).map(([c, d]) => `${c} (${JSON.stringify(d).length})`)
  const out = [
    `# ${world.slug}: ${ids.length} entities in ${world.env}`,
    '',
    '## What it holds',
    count(ids, (id) => ix.kinds.get(id) ?? '')
      .map(([kind, n]) => `${kind} ${n}`)
      .join(', '),
    `World settings, with their size in characters: ${settings.join(', ')}`,
    '',
    `## How it is connected (${ix.edges.length} connections)`,
    ...cap(wiring).map(([line, n]) => `${line}: ${n}`),
    ...more(wiring)
  ]
  if (ix.told.length)
    out.push(
      '',
      '## Relations',
      ...ix.told.flatMap((r) => [
        `${r.label}: ${r.edges} connections`,
        ...cap(r.lone).map(
          (l) => `  ${brief(l.value)}: only on the ${l.side} side, held by ${l.ids.map((id) => title(ix, id)).join('; ')}`
        ),
        ...more(r.lone).map((line) => `  ${line}`)
      ])
    )
  out.push(
    ...most(
      'by reference',
      ix.edges.filter((e) => !e.declared)
    ),
    ...[...new Set(ix.told.map((r) => r.label))].flatMap((label) =>
      most(
        `by "${label}"`,
        ix.edges.filter((e) => e.declared && e.label === label)
      )
    ),
    '',
    `## Standing alone: ${alone.length} entities with no connection either way`,
    ...group(alone, (id) => ix.kinds.get(id) ?? '').map(
      ([kind, list]) =>
        `${kind} (${list.length}): ${cap(list)
          .map((id) => title(ix, id))
          .join('; ')}${over(list) ? '; …' : ''}`
    )
  )
  if (ix.loose.length)
    out.push(
      '',
      `## Pointing at nothing: ${ix.loose.length} references`,
      ...cap(ix.loose).map((l) => `${title(ix, l.from)} ${l.label} "${brief(l.to)}": ${l.why}.`),
      ...more(ix.loose)
    )
  out.push('', 'search finds entities by what their text says. read { entity } gives one in full with everything connected to it.')
  return out.join('\n')
}
