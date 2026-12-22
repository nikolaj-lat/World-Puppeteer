import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

export type Env = 'production' | 'beta' | 'alpha'
export const ENVS: Env[] = ['production', 'beta', 'alpha']
export type Scalar =
  | {
      kind: 'text'
      max?: number
      owners?: Record<string, number>
      keyed?: [string, number][]
      ref?: string
      tokens?: string[]
      when?: Record<string, (string | number)[]>
      taxonomy?: true
      keyOf?: { field: string; record: string }
      pattern?: string
      start?: string
      json?: true
      total?: { with: string[]; max: number }
      matching?: string
      nonBlank?: true
      distinct?: 'exact' | 'folded' | number
    }
  | { kind: 'number'; range?: [number, number?]; open?: true; above?: string; atLeast?: string; times?: number; int?: true; sum?: number }
  | { kind: 'boolean'; falseNeeds?: string }
  | { kind: 'true' }
  | { kind: 'enum'; values: (string | number)[]; per?: { field: string; allowed: [string, string[]][]; absent?: string } }
  | { kind: 'json'; of?: Type[] }
export type Type =
  | Scalar
  | { kind: 'object'; fields: Field[]; size?: number }
  | { kind: 'variants'; variants: Field[][] }
  | {
      kind: 'list'
      of: Type
      count?: [number, number]
      bands?: { min: string; max: string; from: number | null; to: number | null }
      noLongerThan?: { field: string; while: string }
      nested?: string[]
    }
  | { kind: 'record'; key: Scalar; of: Type; count?: [number, number] }
export type Field = {
  name: string
  optional: boolean
  nullable?: true
  type: Type
  when?: { field: string; values: string[]; otherwise?: Scalar }
  anyOf?: string[]
}
export type Component = {
  name: string
  world: boolean
  definition: boolean
  optional?: true
  within?: { parent: string; via: string[]; required: boolean }
  inBounds?: { position: string; box: string; size: string }
  fields: Field[]
  count?: number
  size?: { max: number; except: string[] }
  section?: number
  withComponents: boolean
  requires: string[]
  countWhere?: { path: string; values: string[]; max: number; otherwise: number }
}

type Node =
  | { t: 'union'; items: Node[] }
  | { t: 'array'; of: Node }
  | { t: 'object'; fields: { name: string; optional: boolean; type: Node }[] }
  | { t: 'literal'; value: string | number | boolean }
  | { t: 'name'; name: string; args: Node[] }

const source = readFileSync(join(import.meta.dirname, 'schema.ts'), 'utf8')
const tokens: string[] = []
for (const m of source.matchAll(/\s+|\/\/.*|\/\*[\s\S]*?\*\/|'[^']*'|-?\d+(?:\.\d+)?|\w+|[{}()<>[\]|,;:?=]|(.)/g)) {
  if (m[1]) throw new Error(`schema.ts: unexpected ${m[1]}`)
  if (!/^\s|^\/[/*]/.test(m[0])) tokens.push(m[0])
}
let at = 0
const peek = () => tokens[at]
const next = () => tokens[at++]
const expect = (token: string) => {
  if (next() !== token) throw new Error(`schema.ts: expected ${token} near "${tokens.slice(at - 3, at + 3).join(' ')}"`)
}

function union(): Node {
  if (peek() === '|') next()
  const items = [postfix()]
  while (peek() === '|' && next()) items.push(postfix())
  return items.length === 1 ? items[0] : { t: 'union', items }
}
function postfix(): Node {
  let node = primary()
  while (peek() === '[' && next()) {
    expect(']')
    node = { t: 'array', of: node }
  }
  return node
}
function primary(): Node {
  const token = next()
  if (token === '(') {
    const node = union()
    expect(')')
    return node
  }
  if (token === '{') return { t: 'object', fields: fields() }
  if (token.startsWith("'")) return { t: 'literal', value: token.slice(1, -1) }
  if (/^-?\d/.test(token)) return { t: 'literal', value: Number(token) }
  if (token === 'true' || token === 'false') return { t: 'literal', value: token === 'true' }
  const args: Node[] = []
  if (peek() === '<' && next()) {
    do args.push(union())
    while (peek() === ',' && next())
    expect('>')
  }
  return { t: 'name', name: token, args }
}
function fields() {
  const out: { name: string; optional: boolean; type: Node }[] = []
  while (peek() !== '}') {
    const name = next()
    const optional = peek() === '?' && !!next()
    expect(':')
    out.push({ name, optional, type: union() })
    if (peek() === ';' || peek() === ',') next()
  }
  next()
  return out
}

const aliases = new Map<string, Node>()
const interfaces: { name: string; extends: Node[]; fields: { name: string; optional: boolean; type: Node }[] }[] = []
while (at < tokens.length) {
  const exported = peek() === 'export' && !!next()
  const keyword = next()
  const name = next()
  if (keyword === 'interface' && exported) {
    const parents: Node[] = []
    if (peek() === 'extends' && next())
      do parents.push(postfix())
      while (peek() === ',' && next())
    expect('{')
    interfaces.push({ name, extends: parents, fields: fields() })
  } else if (keyword === 'type') {
    for (let depth = 0; depth || peek() !== '='; ) {
      const token = next()
      depth += token === '<' ? 1 : token === '>' ? -1 : 0
    }
    expect('=')
    if (!exported) aliases.set(name, union())
    else while (at < tokens.length && peek() !== 'export' && peek() !== 'type') next()
  } else throw new Error(`schema.ts: only exported interfaces and type aliases belong here, found ${keyword} ${name}`)
}

const envsOf = (node: Node) => {
  const values: string[] = []
  const walk = (n: Node) => (n.t === 'union' ? n.items.forEach(walk) : n.t === 'literal' && values.push(String(n.value)))
  walk(node)
  return values
}
const isObject = (t: Type): t is Extract<Type, { kind: 'object' }> => t.kind === 'object'

function variants(objects: Field[][]): Field[][] {
  const groups: Field[][] = []
  const valuesOf = (fs: Field[]) => {
    const type = fs.find((f) => f.name === 'type')?.type
    if (type?.kind !== 'enum') throw new Error(`schema.ts: every variant needs a literal type field`)
    return type.values
  }
  const when = new Map<Type, Record<string, (string | number)[]>>()
  for (const fs of objects)
    for (const f of fs)
      if (f.type.kind === 'text' && f.type.ref)
        when.set(
          f.type,
          Object.fromEntries(
            fs.flatMap((g) => (g.name !== 'type' && !g.optional && g.type.kind === 'enum' ? [[g.name, g.type.values]] : []))
          )
        )
  for (const fs of objects) {
    const group = groups.find((g) => valuesOf(g).some((v) => valuesOf(fs).includes(v)))
    if (!group) {
      groups.push(fs)
      continue
    }
    for (const f of fs) {
      const same = group.find((g) => g.name === f.name)
      if (!same) group.push({ ...f, optional: true })
      else if (same.type.kind === 'enum' && f.type.kind === 'enum')
        same.type = { kind: 'enum', values: [...new Set([...same.type.values, ...f.type.values])] }
      else if (same.type.kind === 'text' && f.type.kind === 'text' && same.type.ref !== f.type.ref) {
        const [ref, text] = same.type.ref ? [same.type, f.type] : [f.type, same.type]
        if (text.ref) throw new Error(`schema.ts: ${f.name} points at two components under one type`)
        same.type = { ...ref, ...(text.max && { max: text.max }), ...(text.json && { json: text.json }), when: when.get(ref) }
      } else if (same.type.kind !== f.type.kind) same.type = { kind: 'json' }
    }
    for (const g of group) if (!fs.some((f) => f.name === g.name)) g.optional = true
  }
  return groups
}

function resolve(node: Node, env: Env): Type | undefined {
  if (node.t === 'literal') return node.value === true ? { kind: 'true' } : { kind: 'enum', values: [node.value as string] }
  if (node.t === 'array') {
    const of = resolve(node.of, env)
    return of && { kind: 'list', of }
  }
  if (node.t === 'object')
    return {
      kind: 'object',
      fields: node.fields.flatMap((f) => {
        const w = f.type.t === 'name' && f.type.name === 'When' ? f.type.args : undefined
        const a = f.type.t === 'name' && f.type.name === 'AnyOf' ? f.type.args : undefined
        const own = w ? w[2] : a ? a[1] : f.type
        const items = own.t === 'union' ? own.items : [own]
        const rest = items.filter((n) => !(n.t === 'name' && n.name === 'null'))
        const type = resolve(rest.length === 1 ? rest[0] : { t: 'union', items: rest }, env)
        const when = w && { field: envsOf(w[0])[0], values: envsOf(w[1]), ...(w[3] && { otherwise: resolve(w[3], env) as Scalar }) }
        return type
          ? [
              {
                name: f.name,
                optional: f.optional,
                ...(rest.length < items.length && { nullable: true as const }),
                type,
                ...(when && { when }),
                ...(a && { anyOf: envsOf(a[0]) })
              }
            ]
          : []
      })
    }
  if (node.t === 'union') {
    const items = node.items.flatMap((n) => resolve(n, env) ?? [])
    if (items.length === 1) return items[0]
    if (items.every((t) => t.kind === 'enum')) return { kind: 'enum', values: items.flatMap((t) => (t.kind === 'enum' ? t.values : [])) }
    if (items.every(isObject)) return { kind: 'variants', variants: variants(items.map((t) => (isObject(t) ? t.fields : []))) }
    const plainish = (t: Type) => !['object', 'variants', 'record', 'list'].includes(t.kind) && !(t.kind === 'json' && !t.of)
    return { kind: 'json', ...(items.every((t) => plainish(t) || (t.kind === 'list' && plainish(t.of))) && { of: items }) }
  }
  const [a, b] = node.args
  const number = (n: Node) => Number(n.t === 'literal' ? n.value : Number.NaN)
  switch (node.name) {
    case 'string':
      return { kind: 'text' }
    case 'number':
      return { kind: 'number' }
    case 'boolean':
      return { kind: 'boolean' }
    case 'unknown':
      return { kind: 'json' }
    case 'MaxLength': {
      if (b?.t === 'object') {
        const keyed = b.fields.map((f): [string, number] => [f.name, number(f.type)])
        return { kind: 'text', max: Math.max(number(a), ...keyed.map(([, n]) => n)), keyed: [...keyed, ['', number(a)]] }
      }
      if (a.t !== 'object') return { kind: 'text', max: number(a) }
      const owners = a.fields.flatMap((f) => {
        const only = f.type.t === 'name' && f.type.name === 'Only' ? f.type.args : undefined
        return !only ? [[f.name, number(f.type)]] : envsOf(only[0]).includes(env) ? [[f.name, number(only[1])]] : []
      })
      return { kind: 'text', ...(owners.length && { owners: Object.fromEntries(owners) }) }
    }
    case 'Range':
      return { kind: 'number', range: [number(a), number(b)] }
    case 'Min':
      return { kind: 'number', range: [number(a)] }
    case 'Over':
      return { kind: 'number', range: [number(a)], open: true }
    case 'Between':
      return { kind: 'number', range: [number(a), number(b)], open: true }
    case 'Int':
      return { ...(a ? (resolve(a, env) as Scalar) : { kind: 'number' }), int: true } as Scalar
    case 'AtLeast':
      return {
        ...(b ? (resolve(b, env) as Scalar) : { kind: 'number' }),
        atLeast: envsOf(a)[0],
        ...(node.args[2] && { times: number(node.args[2]) })
      } as Scalar
    case 'Above':
      return { kind: 'number', above: envsOf(a)[0] }
    case 'RefTo':
      return { kind: 'text', ref: envsOf(a).join('|'), ...(b && { tokens: envsOf(b) }) }
    case 'Count': {
      const of = resolve(a, env)
      return of && ({ ...of, count: [node.args[2] ? number(node.args[2]) : 0, number(b)] } as Type)
    }
    case 'Size':
      return { ...(resolve(b, env) as Extract<Type, { kind: 'object' }>), size: number(a) }
    case 'Sum':
      return { ...(b ? (resolve(b, env) as Scalar) : { kind: 'number' }), sum: number(a) } as Scalar
    case 'Total':
      return {
        ...(node.args[2] ? (resolve(node.args[2], env) as Scalar) : { kind: 'text' }),
        total: { with: envsOf(a), max: number(b) }
      } as Scalar
    case 'Matching':
      return { ...(resolve(b, env) as Scalar), matching: envsOf(a)[0] } as Scalar
    case 'Per': {
      const [, , t, absent] = node.args
      const allowed = b.t === 'object' ? b.fields.map((f): [string, string[]] => [f.name, envsOf(f.type)]) : []
      return {
        ...(resolve(t, env) as Scalar),
        per: { field: envsOf(a)[0], allowed, ...(absent && { absent: envsOf(absent)[0] }) }
      } as Scalar
    }
    case 'NonBlank':
      return { ...(a ? (resolve(a, env) as Scalar) : { kind: 'text' }), nonBlank: true } as Scalar
    case 'Unique':
      return { ...(resolve(a, env) as Scalar), distinct: b && envsOf(b)[0] === 'true' ? 'folded' : 'exact' } as Scalar
    case 'Apart':
      return { ...(resolve(b, env) as Scalar), distinct: number(a) } as Scalar
    case 'FalseNeeds':
      return { kind: 'boolean', falseNeeds: envsOf(a)[0] }
    case 'Bands': {
      const end = (n?: Node) => (n?.t === 'literal' ? number(n) : null)
      const [, min, max, from, to] = node.args
      return {
        ...(resolve(a, env) as Extract<Type, { kind: 'list' }>),
        bands: { min: envsOf(min)[0], max: envsOf(max)[0], from: end(from), to: end(to) }
      }
    }
    case 'Nested':
      return { ...(resolve(a, env) as Extract<Type, { kind: 'list' }>), nested: envsOf(b) }
    case 'NoLongerThan':
      return {
        ...(resolve(b, env) as Extract<Type, { kind: 'list' }>),
        noLongerThan: { field: envsOf(a)[0], while: envsOf(node.args[2])[0] }
      }
    case 'JsonLength':
      return { ...(resolve(a, env) as Scalar), json: true } as Scalar
    case 'Pattern':
      return {
        ...(node.args[2] ? (resolve(node.args[2], env) as Scalar) : { kind: 'text' }),
        pattern: envsOf(a)[0],
        ...(b && { start: envsOf(b)[0] })
      } as Scalar
    case 'KeyOf':
      return { kind: 'text', keyOf: { field: envsOf(a)[0], record: envsOf(b)[0] }, ...(node.args[2] && { max: number(node.args[2]) }) }
    case 'Taxonomy':
      return { kind: 'text', ref: envsOf(a)[0], taxonomy: true, ...(b && { max: number(b) }) }
    case 'Only':
      return envsOf(a).includes(env) ? resolve(b, env) : undefined
    case 'Record': {
      const key = resolve(a, env) as Scalar
      const of = resolve(b, env)
      return of && { kind: 'record', key, of }
    }
  }
  const alias = aliases.get(node.name)
  if (!alias) throw new Error(`schema.ts: unknown type ${node.name}`)
  return resolve(alias, env)
}

const cache = new Map<Env, Component[]>()
export function components(env: Env): Component[] {
  const cached = cache.get(env)
  if (cached) return cached
  const out = interfaces.flatMap((i) => {
    const only = i.extends.find((p) => p.t === 'name' && p.name === 'Only')
    if (only?.t === 'name' && !envsOf(only.args[0]).includes(env)) return []
    const count = i.extends.find((p) => p.t === 'name' && p.name === 'Count')
    const where = i.extends.find((p) => p.t === 'name' && p.name === 'CountWhere')
    const size = i.extends.find((p) => p.t === 'name' && p.name === 'Size')
    const section = i.extends.find((p) => p.t === 'name' && p.name === 'SectionSize')
    const within = i.extends.find((p) => p.t === 'name' && p.name === 'Within')
    const inBounds = i.extends.find((p) => p.t === 'name' && p.name === 'InBounds')
    const requires = i.extends.find((p) => p.t === 'name' && p.name === 'Requires')
    const literal = (n: Node): number =>
      n.t === 'literal'
        ? Number(n.value)
        : n.t === 'name' && n.name === 'Only' && envsOf(n.args[0]).includes(env)
          ? literal(n.args[1])
          : Number.NaN
    const parents = count?.t === 'name' ? [...i.extends, count.args[0]] : i.extends
    const marked = (name: string) => parents.some((p) => p.t === 'name' && p.name === name)
    const type = resolve({ t: 'object', fields: i.fields }, env)
    return [
      {
        name: i.name,
        world: marked('World'),
        definition: marked('Definition'),
        ...(marked('Optional') && { optional: true as const }),
        ...(within?.t === 'name' && {
          within: {
            parent: envsOf(within.args[0])[0],
            via: envsOf(within.args[1]),
            required: envsOf(within.args[2] ?? { t: 'union', items: [] })[0] === 'true'
          }
        }),
        ...(inBounds?.t === 'name' && {
          inBounds: { position: envsOf(inBounds.args[0])[0], box: envsOf(inBounds.args[1])[0], size: envsOf(inBounds.args[2])[0] }
        }),
        withComponents: marked('WithComponents'),
        requires: requires?.t === 'name' && (!requires.args[1] || envsOf(requires.args[1]).includes(env)) ? envsOf(requires.args[0]) : [],
        fields: type?.kind === 'object' ? type.fields : [],
        ...(count?.t === 'name' && { count: literal(count.args[1]) }),
        ...(size?.t === 'name' && { size: { max: literal(size.args[0]), except: size.args[1] ? envsOf(size.args[1]) : [] } }),
        ...(section?.t === 'name' && !Number.isNaN(literal(section.args[0])) && { section: literal(section.args[0]) }),
        ...(where?.t === 'name' && {
          countWhere: {
            path: envsOf(where.args[0])[0],
            values: envsOf(where.args[1]),
            max: literal(where.args[2]),
            otherwise: literal(where.args[3])
          }
        })
      }
    ]
  })
  cache.set(env, out)
  return out
}

export const wrapped = (c: Component) => c.world && c.fields.length === 1 && c.fields[0].name === 'value'
export const rootKey = (c: Component) => c.name[0].toLowerCase() + c.name.slice(1)
export const typeValues = (fields: Field[]): unknown[] => {
  const type = fields.find((f) => f.name === 'type')?.type
  return type?.kind === 'enum' ? type.values : []
}

export const refTargets = (ref: string) => {
  const all = ref.split('|')
  return { ids: all.filter((r) => !r.includes('.')), lists: all.filter((r) => r.includes('.')) }
}
const refNames = (ref: string) => {
  const { ids, lists } = refTargets(ref)
  return [ids.length && `the id of a ${ids.join(' or ')}`, lists.length && `a value listed in ${lists.join(' or ')}`]
    .filter(Boolean)
    .join(', or ')
}
export const refText = (t: Extract<Scalar, { kind: 'text' }>) =>
  `${refNames(t.ref ?? '')}${t.taxonomy ? ' (anything while there are none)' : ''}${t.tokens ? `, or ${t.tokens.join(', ')}` : ''}${
    t.when
      ? ` when ${Object.entries(t.when)
          .map(([k, v]) => `${k} is ${v.length > 1 ? 'one of ' : ''}${v.join(', ')}`)
          .join(' and ')}`
      : ''
  }`

export const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const empty = (v: unknown) => (Array.isArray(v) || plain(v)) && !Object.keys(v).length
export const blank = (f: Field | undefined, v: unknown) =>
  !!f?.optional && (empty(v) || (v === '' && f.type.kind === 'text' && !!f.type.ref))
export const fieldsFor = (t: Extract<Type, { kind: 'object' | 'variants' }>, v: Record<string, unknown>) =>
  t.kind === 'object' ? t.fields : (t.variants.find((fs) => typeValues(fs).includes(v.type)) ?? t.variants.flat())

export function merge(t: Type, remote: unknown, ours: unknown): unknown {
  if (t.kind === 'list' && Array.isArray(ours)) return ours.map((x) => merge(t.of, undefined, x))
  if (t.kind === 'record' && plain(ours))
    return Object.fromEntries(Object.entries(ours).map(([k, x]) => [k, merge(t.of, plain(remote) ? remote[k] : undefined, x)]))
  if ((t.kind !== 'object' && t.kind !== 'variants') || !plain(ours)) return ours
  const theirs = plain(remote) && (t.kind === 'object' || remote.type === ours.type) ? remote : {}
  const fields = fieldsFor(t, ours)
  const out: Record<string, unknown> = {}
  for (const f of fields)
    if (f.name in ours) out[f.name] = merge(f.type, theirs[f.name], ours[f.name])
    else if (f.nullable) out[f.name] = null
    else if (empty(theirs[f.name]) || blank(f, theirs[f.name])) out[f.name] = theirs[f.name]
  for (const [k, v] of Object.entries({ ...theirs, ...ours })) if (!fields.some((f) => f.name === k)) out[k] = v
  return out
}

export function known(t: Type, v: unknown, unknown: string[][] = [], path: string[] = []): unknown {
  if ((t.kind === 'object' || t.kind === 'variants') && plain(v)) {
    const fields = fieldsFor(t, v)
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) {
      const f = fields.find((f) => f.name === k)
      if (x === null || x === undefined || blank(f, x)) continue
      if (f) out[k] = known(f.type, x, unknown, [...path, k])
      else unknown.push([...path, k])
    }
    return out
  }
  if (t.kind === 'list' && Array.isArray(v)) return v.map((x, i) => known(t.of, x, unknown, [...path, String(i)]))
  if (t.kind === 'record' && plain(v))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, known(t.of, x, unknown, [...path, k])]))
  return v
}

export function withUnknown(t: Type, prev: unknown, next: unknown): unknown {
  if (t.kind === 'variants' && plain(prev) && plain(next) && prev.type !== next.type) return next
  if ((t.kind === 'object' || t.kind === 'variants') && plain(prev) && plain(next)) {
    const fields = fieldsFor(t, next)
    const out: Record<string, unknown> = { ...next }
    for (const [k, x] of Object.entries(prev)) {
      const f = fields.find((f) => f.name === k)
      if (!f) out[k] ??= x
      else if (k in next) out[k] = withUnknown(f.type, x, next[k])
    }
    return out
  }
  if (t.kind === 'record' && plain(prev) && plain(next))
    return Object.fromEntries(Object.entries(next).map(([k, x]) => [k, withUnknown(t.of, prev[k], x)]))
  if (t.kind === 'list' && Array.isArray(prev) && Array.isArray(next)) {
    const bare = prev.map((x) => known(t.of, x))
    const same = next.map((x, i) => (isDeepStrictEqual(bare[i], x) ? i : bare.findIndex((b) => isDeepStrictEqual(b, x))))
    return next.map((x, i) => withUnknown(t.of, prev[same[i] < 0 && prev.length === next.length && !same.includes(i) ? i : same[i]], x))
  }
  return next
}
