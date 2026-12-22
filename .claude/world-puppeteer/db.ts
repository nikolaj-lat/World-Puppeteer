import { createHash, randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import {
  blank,
  type Component,
  components,
  ENVS,
  type Env,
  empty,
  type Field,
  known,
  merge,
  plain,
  refTargets,
  refText,
  type Scalar,
  type Type,
  typeValues,
  withUnknown
} from './model.ts'

export type Data = Record<string, unknown>
export type Entity = { id: string; components: Record<string, Data> }
type Rule =
  | { component: string; path: string[]; type: Scalar; key?: true }
  | { component: string; path: string[]; required: string }
  | { component: string; path: string[]; requiredWhen: string }
  | { component: string; path: string[]; total: number; fields: string[] }
  | { component: string; path: string[]; values: unknown[]; needs: string[]; takes: string[] }
  | { component: string; path: string[]; anyOf: string[] }
  | { component: string; path: string[]; per: { field: string; allowed: [string, string[]][]; absent?: string } }
  | { component: string; reserved: string[] }
  | { component: string; world: boolean }
type Layout = {
  tables: Map<string, string>
  parents: Map<string, string>
  rules: Map<string, Rule>
  derived: { table: string; column: string; ref: string; taxonomy?: true; targets: { table: string; column: string }[] }[]
  owned: { table: string; column: string; owners: [string, number][] }[]
  totals: { table: string; column: string; with: { table: string; column: string }[]; max: number }[]
  keyed: { table: string; column: string; parent: string; limits: [string, number][]; t: Scalar }[]
  mixed: { table: string; column: string; when: string; t: Json; targets: { table: string; column: string }[] }[]
  keyOf: { table: string; column: string; when: string; field: string; record: string }[]
  counts: { table: string; parent: string; min: number; max: number }[]
  sums: { table: string; column: string; max: number }[]
  matches: { table: string; column: string; field: string; targets: { table: string; column: string }[] }[]
  distinct: { table: string; column: string; how: 'exact' | 'folded' | number }[]
  falseNeeds: { table: string; column: string; component: string }[]
  bands: { table: string; parent: string; min: string; max: string; from: number | null; to: number | null }[]
  noLongerThan: { table: string; parent: string; than: string; while: string }[]
  nested: { table: string; parent: string; levels: { type: string; component: string }[] }[]
}
type Json = Extract<Scalar, { kind: 'json' }>
const jsonTypes = (t: Type): string[] =>
  t.kind === 'text'
    ? ['text']
    : t.kind === 'number'
      ? t.int
        ? ['integer']
        : ['integer', 'real']
      : t.kind === 'boolean'
        ? ['true', 'false']
        : t.kind === 'true'
          ? ['true']
          : t.kind === 'list'
            ? ['array']
            : t.kind === 'json'
              ? (t.of ?? []).flatMap(jsonTypes)
              : ['text', 'integer', 'real']
const elements = (t: Json) => (t.of ?? []).flatMap((m) => (m.kind !== 'list' ? [m] : m.of.kind === 'json' ? (m.of.of ?? []) : [m.of]))

export const WORLDS = join(import.meta.dirname, '..', 'worlds')
export const WORLD_ID = 'world'
const q = (name: string) => `"${name.replaceAll('"', '""')}"`
const isCollection = (t: Type): t is Extract<Type, { kind: 'list' | 'record' }> => t.kind === 'list' || t.kind === 'record'
const isScalar = (t: Type): t is Scalar => !isCollection(t) && t.kind !== 'object' && t.kind !== 'variants'
const sqlValue = (v: unknown) => (typeof v === 'number' ? v : `'${String(v).replaceAll("'", "''")}'`)
const label = (table: string, column: string) => (column === '#value' ? table : `${table}.${column}`)
const sibling = (column: string, name: string) => column.slice(0, column.lastIndexOf('.') + 1) + name
const asJson = (t: Scalar | undefined) => t?.kind === 'text' && !!t.json
const measure = (t: Scalar | undefined, c: string) => `length(${asJson(t) ? `json_quote(${c})` : c})`
const size = (t: Scalar | undefined, v: unknown) => (asJson(t) ? JSON.stringify(v) : String(v)).length
const managed = new Set(['embedding', 'embeddingId', 'embeddingModel', 'embeddingDimension', 'embeddings'])
const unmanaged = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(unmanaged)
    : plain(v)
      ? Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (managed.has(k) ? [] : [[k, unmanaged(x)]])))
      : v
const jsonSize = (v: unknown) => JSON.stringify(unmanaged(v))?.length ?? 0
const named = (t: Scalar | undefined, what: string) => (asJson(t) ? `${what} (as JSON)` : what)

function valueCheck(column: string, t: Scalar): string {
  const c = q(column)
  if (t.kind === 'text')
    return `typeof(${c}) = 'text'${t.max ? ` AND ${measure(t, c)} <= ${t.max}` : ''}${t.pattern ? ` AND ${c} REGEXP ${sqlValue(t.pattern)}` : ''}${t.nonBlank ? ` AND ${c} REGEXP '\\S'` : ''}`
  if (t.kind === 'number') {
    const [lo, hi] = t.range ?? []
    const [gt, lt] = t.open ? ['>', '<'] : ['>=', '<=']
    return `typeof(${c}) IN ('integer', 'real')${t.int ? ` AND ${c} = CAST(${c} AS INTEGER)` : ''}${lo === undefined ? '' : ` AND ${c} ${gt} ${lo}`}${hi === undefined ? '' : ` AND ${c} ${lt} ${hi}`}${t.above ? ` AND ${c} > ${q(sibling(column, t.above))}` : ''}${t.atLeast ? ` AND ${c} >= ${t.times ? `${t.times} * ` : ''}${q(sibling(column, t.atLeast))}` : ''}`
  }
  if (t.kind === 'boolean') return `${c} IN (0, 1)`
  if (t.kind === 'true') return `${c} = 1`
  if (t.kind === 'enum') return `${c} IN (${t.values.map(sqlValue).join(', ')})`
  return `json_valid(${c})${t.kind === 'json' && t.of ? ` AND json_type(${c}) IN (${[...new Set(jsonTypes(t))].map(sqlValue).join(', ')})` : ''}`
}

function layout(env: Env): Layout {
  const all = components(env)
  const names = new Set(all.map((c) => c.name))
  const tables = new Map<string, string>()
  const parents = new Map<string, string>()
  const rules = new Map<string, Rule>()
  const derived: Omit<Layout['derived'][number], 'targets'>[] = []
  const owned: Layout['owned'] = []
  const totals: Layout['totals'] = []
  const keyed: Layout['keyed'] = []
  const mixed: Omit<Layout['mixed'][number], 'targets'>[] = []
  const keyOf: Layout['keyOf'] = []
  const counts: Layout['counts'] = []
  const sums: Layout['sums'] = []
  const matches: (Omit<Layout['matches'][number], 'targets'> & { ref: string })[] = []
  const distinct: Layout['distinct'] = []
  const falseNeeds: Layout['falseNeeds'] = []
  const bands: Layout['bands'] = []
  const noLongerThan: Layout['noLongerThan'] = []
  const nested: Layout['nested'] = []
  const reserved = new Map<string, Set<string>>()
  const reserve = (t: Type): void => {
    if (t.kind === 'text' && t.ref && t.tokens)
      for (const r of t.ref.split('|')) reserved.set(r, new Set([...(reserved.get(r) ?? []), ...(t.tokens ?? [])]))
    if (t.kind === 'object') for (const f of t.fields) reserve(f.type)
    if (t.kind === 'variants') for (const f of t.variants.flat()) reserve(f.type)
    if (t.kind === 'list' || t.kind === 'record') reserve(t.of)
    if (t.kind === 'json') for (const m of t.of ?? []) reserve(m)
  }
  for (const c of all) for (const f of c.fields) reserve(f.type)
  const fk = (t: Scalar) =>
    t.kind === 'text' && t.ref && names.has(t.ref) && !t.tokens && !t.when && !t.taxonomy
      ? ` REFERENCES ${q(t.ref)}(entity) DEFERRABLE INITIALLY DEFERRED`
      : ''

  function table(component: string, name: string, head: string[], item: Field[] | Type, path: string[]) {
    const columns = [...head]
    const checks: string[] = []
    const requiredIn: { column: string; group: string }[] = []
    const constraint = (rule: string, sql: string) => checks.push(`CONSTRAINT ${q(rule)} CHECK (${sql})`)
    const ref = (column: string, t: Extract<Scalar, { kind: 'text' }>, id: string, when: string[]) => {
      if (!t.ref) return
      const tokens = t.tokens ? [`${q(column)} NOT IN (${t.tokens.map(sqlValue).join(', ')})`] : []
      if (when.length || tokens.length)
        columns.push(
          `${q(id)} GENERATED ALWAYS AS (CASE WHEN ${[...when, ...tokens].join(' AND ')} THEN NULLIF(${q(column)}, '') END) VIRTUAL`
        )
      derived.push({ table: name, column: when.length || tokens.length ? id : column, ref: t.ref, ...(t.taxonomy && { taxonomy: true }) })
    }
    function scalar(column: string, t: Scalar, required: boolean, group: string | undefined, at: string[], when?: Field['when']) {
      if (t.kind === 'true' && column === '#value') return
      columns.push(`${q(column)}${required && !group ? ' NOT NULL' : ''}${fk(t)}`)
      if (t.kind === 'text' && !fk(t)) ref(column, t, `${column}@${t.ref}`, [])
      if (t.kind === 'text' && t.owners) {
        if (name !== component) throw new Error(`schema.ts: ${label(name, column)} takes owner limits, which only fit a top-level field`)
        owned.push({ table: name, column, owners: Object.entries(t.owners).filter(([owner]) => names.has(owner)) })
      }
      if (t.kind === 'json' && t.of) mixed.push({ table: name, column, when: '1', t })
      if (t.kind === 'number' && t.sum) {
        if (name !== component)
          throw new Error(`schema.ts: ${label(name, column)} is summed across entities, which only fits a top-level field`)
        sums.push({ table: name, column, max: t.sum })
      }
      if (t.kind === 'text' && t.keyOf)
        keyOf.push({ table: name, column, when: '1', field: sibling(column, t.keyOf.field), record: t.keyOf.record })
      if (t.kind === 'text' && t.matching && t.ref) matches.push({ table: name, column, field: sibling(column, t.matching), ref: t.ref })
      if (t.kind === 'text' && t.distinct !== undefined) {
        if (!parents.has(name))
          throw new Error(`schema.ts: ${label(name, column)} is Unique, which only fits a field of a list or record entry`)
        distinct.push({ table: name, column, how: t.distinct })
      }
      if (t.kind === 'boolean' && t.falseNeeds && names.has(t.falseNeeds)) falseNeeds.push({ table: name, column, component: t.falseNeeds })
      if (t.kind === 'enum' && t.per) {
        const { field, allowed, absent } = t.per
        const cases = allowed.map(([k, vs]) => `WHEN ${sqlValue(k)} THEN ${q(column)} IN (${vs.map(sqlValue).join(', ')})`)
        constraint(
          `per:${label(name, column)}`,
          `${q(column)} IS NULL OR CASE coalesce(${q(sibling(column, field))}, ${sqlValue(absent ?? '')}) ${cases.join(' ')} ELSE 1 END`
        )
        rules.set(`per:${label(name, column)}`, { component, path: at, per: t.per })
      }
      if (t.kind === 'text' && t.keyed) keyed.push({ table: name, column, parent: parents.get(name) as string, limits: t.keyed, t })
      const holds = when && `${q(sibling(column, when.field))} IN (${when.values.map(sqlValue).join(', ')})`
      constraint(
        label(name, column),
        `${q(column)} IS NULL OR ${holds ? `(${holds} AND ${valueCheck(column, t)}) OR (NOT ${holds} AND ${when?.otherwise ? valueCheck(column, when.otherwise) : '1'})` : `(${valueCheck(column, t)})`}`
      )
      rules.set(label(name, column), { component, path: at, type: t })
      const across = t.kind === 'text' && t.total ? t.total.with.filter((f) => names.has(f.split('.')[0])) : []
      if (t.kind === 'text' && t.total && across.length) {
        if (name !== component)
          throw new Error(`schema.ts: ${label(name, column)} totals another component's field, which only fits a top-level field`)
        totals.push({
          table: name,
          column,
          with: t.total.with.map((f) => {
            const at = f.indexOf('.')
            return across.includes(f) ? { table: f.slice(0, at), column: f.slice(at + 1) } : { table: name, column: sibling(column, f) }
          }),
          max: t.total.max
        })
      } else if (t.kind === 'text' && t.total) {
        const fields = [column, ...t.total.with.map((f) => sibling(column, f))]
        constraint(`total:${label(name, column)}`, `${fields.map((f) => `coalesce(length(${q(f)}), 0)`).join(' + ')} <= ${t.total.max}`)
        rules.set(`total:${label(name, column)}`, { component, path: at, total: t.total.max, fields: fields.map((f) => label(name, f)) })
      }
      if (holds && !required) {
        constraint(`when:${label(name, column)}`, `NOT ${holds} OR ${q(column)} IS NOT NULL`)
        rules.set(`when:${label(name, column)}`, { component, path: at, requiredWhen: `${when?.field} is ${when?.values.join(' or ')}` })
      }
      if (required && group) requiredIn.push({ column, group })
    }
    function fields(fs: Field[], prefix: string, group: string | undefined, at: string[]) {
      for (const f of fs) {
        const column = prefix + f.name
        const inner = f.optional ? `${column}.` : group
        if (isScalar(f.type)) scalar(column, f.type, !f.optional, group, [...at, f.name], f.when)
        else if (f.type.kind === 'object') fields(f.type.fields, `${column}.`, inner, [...at, f.name])
        else if (f.type.kind === 'variants') variants(f.type.variants, `${column}.`, f.optional, group, [...at, f.name])
        else child(`${name}.${column}`, f.type, [...at, f.name], !f.optional && !group)
      }
      const anyOf = fs.find((f) => f.anyOf)?.anyOf
      if (!anyOf) return
      if (group) throw new Error(`schema.ts: AnyOf inside an optional object isn't supported`)
      const rule = `anyOf:${prefix ? label(name, prefix.slice(0, -1)) : name}`
      constraint(rule, anyOf.map((k) => `${q(prefix + k)} IS NOT NULL`).join(' OR '))
      rules.set(rule, { component, path: at, anyOf })
    }
    function variants(vs: Field[][], prefix: string, optional: boolean, group: string | undefined, at: string[]) {
      const typeColumn = `${prefix}type`
      const values = typeValues
      scalar(typeColumn, { kind: 'enum', values: vs.flatMap(values) as string[] }, !optional, group, [...at, 'type'])
      const shared = new Map<string, Scalar[]>()
      for (const f of vs.flat())
        if (f.name !== 'type') {
          if (!isScalar(f.type)) throw new Error(`schema.ts: variant field ${f.name} must be a plain value`)
          shared.set(f.name, [...(shared.get(f.name) ?? []), f.type])
        }
      for (const [field, types] of shared) {
        const key = types.every((t) => t.kind === 'text' && t.ref === (types[0] as { ref?: string }).ref) ? fk(types[0]) : ''
        columns.push(`${q(prefix + field)}${key}`)
        if (!key)
          for (const v of vs)
            for (const f of v)
              if (f.name === field && f.type.kind === 'text')
                ref(prefix + field, f.type, `${prefix}${field}@${values(v)[0]}`, [
                  `${q(typeColumn)} IN (${values(v).map(sqlValue).join(', ')})`,
                  ...Object.entries(f.type.when ?? {}).map(([k, vals]) => `${q(prefix + k)} IN (${vals.map(sqlValue).join(', ')})`)
                ])
      }
      const container = prefix ? label(name, prefix.slice(0, -1)) : name
      for (const v of vs) {
        const when = `${q(typeColumn)} IS NULL OR ${q(typeColumn)} NOT IN (${values(v).map(sqlValue).join(', ')})`
        const own = v.filter((f) => f.name !== 'type')
        const needs = own.filter((f) => !f.optional).map((f) => q(prefix + f.name))
        const anyOf = own.find((f) => f.anyOf)?.anyOf ?? []
        const absent = [...shared.keys()].filter((k) => !own.some((f) => f.name === k)).map((k) => q(prefix + k))
        const rule = `${container}:${values(v).join('|')}`
        constraint(
          rule,
          `${when} OR (${[...needs.map((c) => `${c} IS NOT NULL`), ...absent.map((c) => `${c} IS NULL`), anyOf.length ? `(${anyOf.map((k) => `${q(prefix + k)} IS NOT NULL`).join(' OR ')})` : '1'].join(' AND ')})`
        )
        rules.set(rule, {
          component,
          path: at,
          values: values(v),
          needs: [
            ...own.filter((f) => !f.optional).map((f) => f.name),
            ...(anyOf.length ? [`one of ${anyOf.slice(0, -1).join(', ')} or ${anyOf.at(-1)}`] : [])
          ],
          takes: own.map((f) => f.name)
        })
        for (const f of own) {
          const column = prefix + f.name
          const fieldRule = `${label(name, column)}:${values(v).join('|')}`
          constraint(fieldRule, `${when} OR ${q(column)} IS NULL OR (${valueCheck(column, f.type as Scalar)})`)
          if (f.type.kind === 'json' && f.type.of)
            mixed.push({ table: name, column, when: `t.${q(typeColumn)} IN (${values(v).map(sqlValue).join(', ')})`, t: f.type })
          if (f.type.kind === 'text' && f.type.keyOf)
            keyOf.push({
              table: name,
              column,
              when: `t.${q(typeColumn)} IN (${values(v).map(sqlValue).join(', ')})`,
              field: prefix + f.type.keyOf.field,
              record: f.type.keyOf.record
            })
          rules.set(fieldRule, { component, path: [...at, f.name], type: f.type as Scalar })
        }
      }
    }
    function child(childName: string, t: Extract<Type, { kind: 'list' | 'record' }>, at: string[], required = true) {
      if (t.count) counts.push({ table: childName, parent: name, min: required ? t.count[0] : 0, max: t.count[1] })
      if (t.kind === 'list' && t.bands) bands.push({ table: childName, parent: name, ...t.bands })
      if (t.kind === 'list' && t.nested) {
        const vs = t.of.kind === 'variants' ? t.of.variants : []
        const levels = t.nested.map((type) => {
          const value = vs
            .find((v) => v.some((f) => f.name === 'type' && f.type.kind === 'enum' && f.type.values.includes(type)))
            ?.find((f) => f.name === 'value')?.type
          if (value?.kind !== 'text' || !value.ref) throw new Error(`schema.ts: Nested needs a ${type} entry whose value is a RefTo`)
          return { type, component: value.ref }
        })
        nested.push({ table: childName, parent: name, levels })
      }
      if (t.kind === 'list' && t.noLongerThan)
        noLongerThan.push({
          table: childName,
          parent: name,
          than: `${name}.${sibling(childName.slice(name.length + 1), t.noLongerThan.field)}`,
          while: sibling(childName.slice(name.length + 1), t.noLongerThan.while)
        })
      const head = [`"#id" INTEGER PRIMARY KEY`, `"#parent" NOT NULL REFERENCES ${q(name)} ON DELETE CASCADE`, `"#pos" INTEGER NOT NULL`]
      if (t.kind === 'record') {
        head.push(`"#key" NOT NULL${fk(t.key)} CONSTRAINT ${q(`${childName}.#key`)} CHECK (${valueCheck('#key', t.key)})`)
        rules.set(`${childName}.#key`, { component, path: at, type: t.key, key: true })
      }
      parents.set(childName, name)
      table(component, childName, head, t.of, [...at, '*'])
    }
    if (Array.isArray(item)) fields(item, '', undefined, path)
    else if (isScalar(item)) scalar('#value', item, true, undefined, path)
    else if (item.kind === 'object') fields(item.fields, '', undefined, path)
    else if (item.kind === 'variants') variants(item.variants, '', false, undefined, path)
    else child(`${name}.*`, item, path)
    for (const { column, group } of requiredIn) {
      const siblings = columns.map((c) => c.match(/^"([^"]+)"/)?.[1] ?? '').filter((c) => c.startsWith(group))
      constraint(`required:${label(name, column)}`, `${q(column)} IS NOT NULL OR (${siblings.map((c) => `${q(c)} IS NULL`).join(' AND ')})`)
      rules.set(`required:${label(name, column)}`, { component, path: path.concat(column.split('.')), required: group.slice(0, -1) })
    }
    tables.set(name, `CREATE TABLE ${q(name)} (${[...columns, ...checks].join(', ')})`)
  }

  for (const c of all) {
    const ids = [...(reserved.get(c.name) ?? [])]
    const scope = `CONSTRAINT ${q(`world:${c.name}`)} CHECK (entity ${c.world ? '=' : '<>'} '${WORLD_ID}')${ids.length ? ` CONSTRAINT ${q(`reserved:${c.name}`)} CHECK (entity NOT IN (${ids.map(sqlValue).join(', ')}))` : ''}`
    rules.set(`world:${c.name}`, { component: c.name, world: c.world })
    if (ids.length) rules.set(`reserved:${c.name}`, { component: c.name, reserved: ids })
    table(c.name, c.name, [`entity TEXT PRIMARY KEY REFERENCES entities(id) ON DELETE CASCADE ${scope}`], c.fields, [])
  }
  const target = (ref: string) => {
    if (names.has(ref)) return [{ table: ref, column: 'entity' }]
    if (tables.has(ref)) return [{ table: ref, column: tables.get(ref)?.includes('"#key"') ? '#key' : '#value' }]
    const table = ref.slice(0, ref.lastIndexOf('.'))
    return tables.has(table) ? [{ table, column: ref.slice(table.length + 1) }] : []
  }
  return {
    tables,
    parents,
    rules,
    owned,
    totals,
    keyed,
    keyOf,
    counts,
    sums,
    distinct,
    falseNeeds,
    bands,
    noLongerThan,
    nested,
    matches: matches.map(({ ref, ...m }) => ({ ...m, targets: ref.split('|').flatMap(target) })),
    mixed: mixed.map((m) => {
      const ref = elements(m.t).find((e) => e.kind === 'text' && e.ref) as { ref?: string } | undefined
      return { ...m, targets: ref?.ref?.split('|').flatMap(target) ?? [] }
    }),
    derived: derived.flatMap((d) => {
      const targets = d.ref.split('|').flatMap(target)
      return targets.length ? [{ ...d, targets }] : []
    })
  }
}
const layouts = new Map<Env, Layout>()
const layoutFor = (env: Env) => layouts.get(env) ?? (layouts.set(env, layout(env)).get(env) as Layout)

export type World = {
  slug: string
  env: Env
  db: DatabaseSync
  components: Component[]
  layout: Layout
  dropped: string[]
  refused: string[]
}
export type Settings = { env: Env; shortId?: string; importedFrom?: 'tabs'; mod?: boolean }

export const worldPath = (slug: string) => join(WORLDS, slug, 'world.json')
const settingsPath = (slug: string) => {
  const path = join(WORLDS, slug, 'env.json')
  if (!existsSync(path) && existsSync(worldPath(slug))) renameSync(worldPath(slug), path)
  return path
}
export const settings = (slug: string): Settings => JSON.parse(readFileSync(settingsPath(slug), 'utf8'))
export const saveSettings = (slug: string, patch: Partial<Settings>) =>
  writeFileSync(settingsPath(slug), `${JSON.stringify({ ...settings(slug), ...patch }, null, 2)}\n`)

function createChecklist(slug: string) {
  const path = join(WORLDS, slug, 'checklist.md')
  if (existsSync(path)) return
  const crafts = readdirSync(join(WORLDS, '..', 'agents'))
    .filter((f) => f.endsWith('.md') && !['charts.md', 'maps.md', 'review-npcs.md', 'npc-type-review.md', 'build-skill.md'].includes(f))
    .map((f) => `### ${f.slice(0, -3)}\n- [ ] Initial pass`)
  writeFileSync(path, `# World Checklist\n\n## Done\n\n## Active\n\n## Up Next\n\n${crafts.join('\n\n')}\n`)
}

export function openWorld(slug: string, env?: Env): World {
  mkdirSync(join(WORLDS, slug, 'notes'), { recursive: true })
  createChecklist(slug)
  if (!existsSync(settingsPath(slug))) writeFileSync(settingsPath(slug), `${JSON.stringify({ env: env ?? 'production' }, null, 2)}\n`)
  if (env) saveSettings(slug, { env })
  const current = settings(slug).env
  const db = new DatabaseSync(join(WORLDS, slug, 'world.db'))
  db.function('length', { deterministic: true }, (v) => (v === null ? null : String(v).length))
  db.function('regexp', { deterministic: true }, (p, v) => Number(new RegExp(String(p), 'u').test(String(v))))
  db.function('fold', { deterministic: true }, (v) =>
    v === null ? null : String(v).normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim()
  )
  db.function('apart', { deterministic: true }, (a, b) =>
    Math.hypot(...[1, 3, 5].map((i) => Number.parseInt(String(a).slice(i, i + 2), 16) - Number.parseInt(String(b).slice(i, i + 2), 16)))
  )
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS entities (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY, at TEXT NOT NULL, source TEXT NOT NULL, summary TEXT);
    CREATE TABLE IF NOT EXISTS history (change INTEGER NOT NULL REFERENCES changes(id), entity TEXT NOT NULL, component TEXT NOT NULL, data TEXT);
    CREATE INDEX IF NOT EXISTS history_entity ON history (entity, component, change);
    CREATE TABLE IF NOT EXISTS views (entity TEXT PRIMARY KEY, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS dropped (entity TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE, component TEXT NOT NULL, PRIMARY KEY (entity, component));
    INSERT OR IGNORE INTO entities (id) VALUES ('${WORLD_ID}')`)
  const world: World = {
    slug,
    env: current,
    db,
    components: components(current),
    layout: layoutFor(current),
    dropped: [],
    refused: []
  }
  const rebuilt = rebuild(world)
  world.dropped = restore(world)
  world.refused = sync(world)
  if (rebuilt) renderAll(world)
  else for (const id of entityIds(world)) if (!sql(db, 'SELECT 1 FROM views WHERE entity = ?').get(id)) render(world, id)
  return world
}

const statements = new WeakMap<DatabaseSync, Map<string, StatementSync>>()
function sql(db: DatabaseSync, text: string) {
  const cache = statements.get(db) ?? (statements.set(db, new Map()).get(db) as Map<string, StatementSync>)
  return cache.get(text) ?? (cache.set(text, db.prepare(text)).get(text) as StatementSync)
}
const componentOf = (world: World, name: string) => {
  const c = world.components.find((c) => c.name === name)
  if (!c) throw new Error(`There is no ${name} component in ${world.env}. Use describe to list them.`)
  return c
}
const ownTables = (name: string, all: Iterable<string>) => [...all].filter((t) => t === name || t.startsWith(`${name}.`))

function rebuild(world: World) {
  const fixed = new Set(['entities', 'changes', 'history', 'views', 'dropped'])
  const current = new Map(
    (world.db.prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'table'").all() as { name: string; sql: string }[])
      .filter((t) => !fixed.has(t.name))
      .map((t) => [t.name, t.sql])
  )
  const wanted = world.layout.tables
  const stale = [...current.keys()].filter((t) => !world.components.some((c) => ownTables(c.name, [t]).length))
  const changed = world.components.filter((c) => {
    const names = new Set([...ownTables(c.name, wanted.keys()), ...ownTables(c.name, current.keys())])
    return [...names].some((t) => current.get(t) !== wanted.get(t))
  })
  if (!stale.length && !changed.length) return false
  world.db.exec('PRAGMA foreign_keys = OFF; BEGIN')
  for (const t of [...stale, ...changed.flatMap((c) => ownTables(c.name, current.keys()))]) world.db.exec(`DROP TABLE ${q(t)}`)
  for (const c of changed)
    for (const t of ownTables(c.name, wanted.keys())) {
      world.db.exec(wanted.get(t) as string)
      if (world.layout.parents.has(t)) world.db.exec(`CREATE INDEX ${q(`${t}#parent`)} ON ${q(t)} ("#parent")`)
    }
  world.db.exec('COMMIT; PRAGMA foreign_keys = ON')
  statements.delete(world.db)
  return true
}

export function latest(world: World, entity?: string) {
  return world.db
    .prepare(
      `SELECT entity, component, data FROM history h WHERE change = (SELECT max(change) FROM history WHERE entity = h.entity AND component = h.component) AND data IS NOT NULL${entity === undefined ? '' : ' AND entity = ?'}`
    )
    .all(...(entity === undefined ? [] : [entity])) as { entity: string; component: string; data: string }[]
}

export function restore(world: World): string[] {
  const held = new Set(
    world.db
      .prepare('SELECT entity, component FROM dropped')
      .all()
      .map((r) => `${r.entity} ${r.component}`)
  )
  const missing = latest(world).filter(
    (r) =>
      world.components.some((c) => c.name === r.component) &&
      (held.has(`${r.entity} ${r.component}`) || !sql(world.db, `SELECT 1 FROM ${q(r.component)} WHERE entity = ?`).get(r.entity))
  )
  if (!missing.length && !held.size) return []
  world.db.exec('PRAGMA foreign_keys = OFF; BEGIN')
  try {
    world.db.exec('DELETE FROM dropped')
    for (const r of missing) remove(world, r.component, 'entity = ?', r.entity)
    const dropped = putAll(
      world,
      missing.map((r) => ({ id: r.entity, component: r.component, data: JSON.parse(r.data) }))
    )
    world.db.exec('COMMIT')
    return dropped
  } catch (error) {
    world.db.exec('ROLLBACK')
    throw error
  } finally {
    world.db.exec('PRAGMA foreign_keys = ON')
  }
}

export function replaceAll(
  world: World,
  source: string,
  summary: string,
  writes: { id: string; component: string; data: Data }[]
): string[] {
  const db = world.db
  db.exec('BEGIN')
  try {
    const { lastInsertRowid } = sql(db, 'INSERT INTO changes (at, source, summary) VALUES (?, ?, ?)').run(
      new Date().toISOString(),
      source,
      summary
    )
    const record = (id: string, component: string, data: string | null) =>
      sql(db, 'INSERT INTO history (change, entity, component, data) VALUES (?, ?, ?, ?)').run(lastInsertRowid, id, component, data)
    const before = new Map(latest(world).map((r) => [`${r.entity} ${r.component}`, r.data]))
    const incoming = new Set(writes.map((w) => `${w.id} ${w.component}`))
    const keep = new Set([WORLD_ID, ...writes.map((w) => w.id)])
    for (const k of before.keys()) {
      const [id, component] = k.split(' ')
      const known = world.components.some((c) => c.name === component)
      if (incoming.has(k) || (!known && keep.has(id))) continue
      record(id, component, null)
      if (known) sql(db, `DELETE FROM ${q(component)} WHERE entity = ?`).run(id)
    }
    for (const w of writes) {
      const prev = before.get(`${w.id} ${w.component}`)
      const c = world.components.find((c) => c.name === w.component)
      const full = JSON.stringify(c && prev ? withUnknown({ kind: 'object', fields: c.fields }, JSON.parse(prev), w.data) : w.data)
      if (prev !== full) record(w.id, w.component, full)
    }
    const dropped = putAll(world, writes)
    for (const id of entityIds(world)) if (!keep.has(id)) sql(db, 'DELETE FROM entities WHERE id = ?').run(id)
    db.exec('COMMIT')
    return dropped
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function putAll(world: World, writes: { id: string; component: string; data: Data }[]): string[] {
  const dropped: string[] = []
  for (const w of writes) {
    sql(world.db, 'INSERT OR IGNORE INTO entities (id) VALUES (?)').run(segment(w.id))
    world.db.exec('SAVEPOINT one')
    try {
      put(world, w.id, w.component, known({ kind: 'object', fields: componentOf(world, w.component).fields }, w.data) as Data)
    } catch (error) {
      world.db.exec('ROLLBACK TO one')
      hold(world, w.id, w.component)
      dropped.push(`${w.component} on ${w.id}: ${explain(world, (error as Error).message, [w])}`)
    }
    world.db.exec('RELEASE one')
  }
  for (let broken = brokenRefs(world); broken.length; broken = brokenRefs(world))
    for (const b of broken) {
      remove(world, b.table, 'rowid = ?', b.rowid)
      hold(world, b.entity, b.component)
      const entry = b.table === b.component ? '' : ` one ${b.table.slice(b.component.length + 1).replaceAll('.*', '')} entry left out,`
      dropped.push(`${b.component} on ${b.entity}:${entry} ${b.message}`)
    }
  return dropped
}

const hold = (world: World, id: string, component: string) =>
  sql(world.db, 'INSERT OR IGNORE INTO dropped (entity, component) VALUES (?, ?)').run(id, component)

const missing = (ref: string) => {
  const { ids, lists } = refTargets(ref)
  return [ids.length && `no ${ids.join(' or ')} has that id`, lists.length && `${lists.join(' or ')} doesn't list it`]
    .filter(Boolean)
    .join(' and ')
}
function brokenRefs(world: World) {
  const rows = world.db.prepare('PRAGMA foreign_key_check').all() as { table: string; rowid: number; parent: string; fkid: number }[]
  const keys = rows.map((r) => ({
    ...r,
    from: (world.db.prepare(`SELECT "from" FROM pragma_foreign_key_list(?) WHERE id = ?`).get(r.table, r.fkid) as { from: string }).from
  }))
  const ids = world.layout.derived.flatMap(({ table, column, ref, taxonomy, targets }) =>
    (
      sql(
        world.db,
        `SELECT rowid AS id FROM ${q(table)} WHERE ${q(column)} IS NOT NULL AND ${q(column)} NOT IN (${targets.map((t) => `SELECT ${q(t.column)} FROM ${q(t.table)}`).join(' UNION ALL ')})${taxonomy ? ` AND EXISTS (SELECT 1 FROM ${q(targets[0].table)})` : ''}`
      ).all() as { id: number }[]
    ).map((r) => ({ table, rowid: r.id, parent: ref, from: column }))
  )
  const has = (name: string) => world.components.some((c) => c.name === name)
  const parentOf = (component: string, id: string) => {
    const w = world.components.find((c) => c.name === component)?.within
    const via = (w?.via ?? []).flatMap((v) => {
      const [table, column] = v.includes('.') ? v.split('.') : [component, v]
      return has(table) ? [`(SELECT ${q(column)} FROM ${q(table)} WHERE entity = ${id})`] : []
    })
    return via.length ? `coalesce(${via.join(', ')}, NULL)` : 'NULL'
  }
  const over = (what: string, n: number, max: number, where: string) =>
    `${what} is ${n} characters, the limit ${where}is ${max}: ${n - max} over (${Math.round(((n - max) / max) * 100)}%). Tighten it rather than cutting it off.`
  const bad: { table: string; rowid: number; why: (row: Data) => string }[] = [
    ...[...keys, ...ids].map((r) => ({
      table: r.table,
      rowid: r.rowid,
      why: (row: Data) => `${label(r.table, r.from.split('@')[0])} points at ${row[r.from]}, but ${missing(r.parent)}.`
    })),
    ...world.layout.owned.flatMap(({ table, column, owners }) =>
      owners.flatMap(([owner, max]) =>
        (
          sql(
            world.db,
            `SELECT rowid AS rowid FROM ${q(table)} WHERE length(${q(column)}) > ${max} AND entity IN (SELECT entity FROM ${q(owner)})`
          ).all() as { rowid: number }[]
        ).map((r) => ({
          table,
          rowid: r.rowid,
          why: (row: Data) => over(label(table, column), String(row[column]).length, max, `for a ${owner} `)
        }))
      )
    ),
    ...world.layout.totals.flatMap(({ table, column, with: others, max }) => {
      const parts = [{ table, column }, ...others]
      const length = ({ table: t, column: c }: { table: string; column: string }) =>
        t === table ? `coalesce(length(t.${q(c)}), 0)` : `coalesce((SELECT length(o.${q(c)}) FROM ${q(t)} o WHERE o.entity = t.entity), 0)`
      return (
        sql(
          world.db,
          `SELECT * FROM (SELECT t.rowid AS rowid, ${parts.map(length).join(' + ')} AS n FROM ${q(table)} t) WHERE n > ${max}`
        ).all() as {
          rowid: number
          n: number
        }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: () => over(`${parts.map((p) => label(p.table, p.column)).join(' + ')} together`, r.n, max, '')
      }))
    }),
    ...world.layout.keyed.flatMap(({ table, column, parent, limits, t }) => {
      const limit = `CASE p."#key" ${limits.map(([k, n]) => (k ? `WHEN ${sqlValue(k)} THEN ${n}` : `ELSE ${n}`)).join(' ')} END`
      return (
        sql(
          world.db,
          `SELECT c.rowid AS rowid, p."#key" AS k, ${limit} AS max FROM ${q(table)} c JOIN ${q(parent)} p ON p."#id" = c."#parent" WHERE ${measure(t, `c.${q(column)}`)} > ${limit}`
        ).all() as { rowid: number; k: string; max: number }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: (row: Data) => over(named(t, label(table, column)), size(t, row[column]), r.max, `under ${r.k} `)
      }))
    }),
    ...world.layout.counts.flatMap(({ table, parent, min, max }) =>
      (
        sql(
          world.db,
          `SELECT p.rowid AS rowid, count(c."#id") AS n FROM ${q(parent)} p LEFT JOIN ${q(table)} c ON c."#parent" = p.${world.layout.parents.has(parent) ? '"#id"' : 'entity'} GROUP BY p.rowid HAVING n > ${max} OR n < ${min}`
        ).all() as { rowid: number; n: number }[]
      ).map((r) => ({
        table: parent,
        rowid: r.rowid,
        why: () => `${table} has ${r.n} entries, Voyage allows ${min ? `${min} to ${max}` : `at most ${max}`}.`
      }))
    ),
    ...world.layout.sums.flatMap(({ table, column, max }) =>
      (
        sql(
          world.db,
          `SELECT max(rowid) AS rowid, sum(max(coalesce(${q(column)}, 0), 0)) AS n FROM ${q(table)} HAVING n > ${max}`
        ).all() as {
          rowid: number
          n: number
        }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: () => `${label(table, column)} adds up to ${r.n} across all ${table} entries, Voyage allows at most ${max}.`
      }))
    ),
    ...world.components.flatMap((c) => {
      const fields = c.fields.filter((f) => f.type.kind === 'object' && f.type.size)
      if (!c.size && !c.section && !fields.length) return []
      const type: Type = { kind: 'object', fields: c.fields }
      const rows = sql(world.db, `SELECT rowid AS rowid, * FROM ${q(c.name)} ORDER BY rowid`).all() as Data[]
      const authored = (name: string, t: Type, row: Data) => {
        const { id, tags, definitionId, originId, ...rest } = merge(t, undefined, load(world, name, t, row, row.entity)) as Data
        return rest
      }
      const others = c.withComponents
        ? world.components.flatMap((o) => {
            if (o.name === c.name || o.world) return []
            const t: Type = { kind: 'object', fields: o.fields }
            const found = sql(world.db, `SELECT * FROM ${q(o.name)} WHERE entity IN (SELECT entity FROM ${q(c.name)})`).all() as Data[]
            return found.map((row) => ({ entity: row.entity, data: authored(o.name, t, row) }))
          })
        : []
      const records = rows.map((row) => {
        const rest = authored(c.name, type, row)
        for (const { data } of others.filter((o) => o.entity === row.entity))
          if (!Object.keys(data).some((k) => k in rest)) Object.assign(rest, data)
        return { row, rest }
      })
      const bad = records.flatMap(({ row, rest }) =>
        [
          ...(c.size
            ? [
                [
                  `${c.name}${c.size.except.length ? ` without ${c.size.except.join(', ')}` : ''}`,
                  Object.fromEntries(Object.entries(rest).filter(([k]) => !c.size?.except.includes(k))),
                  c.size.max
                ] as const
              ]
            : []),
          ...fields.map((f) => [`${c.name}.${f.name}`, rest[f.name], (f.type as { size: number }).size] as const)
        ].flatMap(([what, v, max]) =>
          v !== undefined && jsonSize(v) > max
            ? [{ table: c.name, rowid: row.rowid as number, why: () => over(`${what} (as compact JSON)`, jsonSize(v), max, '') }]
            : []
        )
      )
      const total = records.reduce((n, { row, rest }, i) => n + (i ? 1 : 0) + JSON.stringify(row.entity).length + 1 + jsonSize(rest), 2)
      const last = rows.at(-1)
      return c.section && last && total > c.section
        ? [
            ...bad,
            {
              table: c.name,
              rowid: last.rowid as number,
              why: () => over(`All ${c.name} entries together (as compact JSON)`, total, c.section as number, '')
            }
          ]
        : bad
    }),
    ...world.components.flatMap(({ name, requires }) =>
      requires.flatMap((r) =>
        (
          sql(
            world.db,
            `SELECT rowid AS rowid FROM ${q(name)}${has(r) ? ` WHERE entity NOT IN (SELECT entity FROM ${q(r)})` : ''}`
          ).all() as {
            rowid: number
          }[]
        ).map((row) => ({ table: name, rowid: row.rowid, why: () => `${name} requires ${r}.` }))
      )
    ),
    ...world.components.flatMap(({ name, countWhere }) => {
      if (!countWhere) return []
      const { path, values, max, otherwise } = countWhere
      const list = `${name}.${path.slice(0, path.lastIndexOf('.'))}`
      const matching = `entity IN (SELECT "#parent" FROM ${q(list)} WHERE ${q(path.slice(path.lastIndexOf('.') + 1))} IN (${values.map(sqlValue).join(', ')}))`
      return [
        [matching, max, `with a ${path} of ${values.join(' or ')}`],
        [`NOT ${matching}`, otherwise, `without a ${path} of ${values.join(' or ')}`]
      ].flatMap(([where, n, what]) =>
        (
          sql(world.db, `SELECT rowid AS rowid FROM ${q(name)} WHERE ${where} ORDER BY rowid LIMIT -1 OFFSET ${n}`).all() as {
            rowid: number
          }[]
        ).map((r) => ({
          table: name,
          rowid: r.rowid,
          why: () => `more than ${n} ${name} entities ${what}, Voyage allows at most ${n}.`
        }))
      )
    }),
    ...world.components.flatMap(({ name, count }) =>
      count === undefined
        ? []
        : (sql(world.db, `SELECT rowid AS rowid FROM ${q(name)} ORDER BY rowid LIMIT -1 OFFSET ${count}`).all() as { rowid: number }[]).map(
            (r) => ({
              table: name,
              rowid: r.rowid,
              why: () => `${name} is on more than ${count} entities, Voyage allows at most ${count}.`
            })
          )
    ),
    ...world.layout.matches.flatMap(({ table, column, field, targets }) => {
      const key = field.split('.').at(-1) as string
      return targets.flatMap((g) =>
        (
          sql(
            world.db,
            `SELECT t.rowid AS rowid, t.${q(column)} AS v, t.${q(field)} AS mine, g.${q(key)} AS theirs FROM ${q(table)} t JOIN ${q(g.table)} g ON g.${q(g.column)} = t.${q(column)} WHERE t.${q(field)} IS NOT g.${q(key)}`
          ).all() as { rowid: number; v: string; mine: unknown; theirs: unknown }[]
        ).map((r) => ({
          table,
          rowid: r.rowid,
          why: () =>
            `${label(table, column)} points at ${r.v}, whose ${key} is ${r.theirs}, but this ${table}'s ${key} is ${r.mine}. They must match.`
        }))
      )
    }),
    ...world.layout.distinct.flatMap(({ table, column, how }) => {
      const c = q(column)
      const [o, t] = [`o.${c}`, `t.${c}`]
      const same =
        how === 'exact' ? `${o} = ${t}` : how === 'folded' ? `fold(${o}) = fold(${t}) AND fold(${t}) <> ''` : `apart(${o}, ${t}) < ${how}`
      return (
        sql(
          world.db,
          `SELECT t.rowid AS rowid, t.${c} AS v, o.${c} AS other FROM ${q(table)} t JOIN ${q(table)} o ON o."#parent" = t."#parent" AND o."#pos" < t."#pos" AND ${same} GROUP BY t.rowid`
        ).all() as { rowid: number; v: string; other: string }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: () =>
          typeof how === 'number'
            ? `${label(table, column)} ${r.v} is too close to ${r.other}: Voyage needs each one visibly different (a distance of at least ${how}).`
            : `${label(table, column)} ${r.v} repeats ${r.other}${how === 'folded' ? ' (ignoring case and spaces)' : ''}. Each one must be different.`
      }))
    }),
    ...world.layout.falseNeeds.flatMap(({ table, column, component }) =>
      (
        sql(
          world.db,
          `SELECT rowid AS rowid FROM ${q(table)} WHERE ${q(column)} = 0 AND NOT EXISTS (SELECT 1 FROM ${q(component)})`
        ).all() as {
          rowid: number
        }[]
      ).map((r) => ({ table, rowid: r.rowid, why: () => `${label(table, column)} is false, which needs at least one ${component}.` }))
    ),
    ...world.layout.bands.flatMap(({ table, parent, min, max, from, to }) => {
      const key = world.layout.parents.has(parent) ? '"#id"' : 'entity'
      const rows = sql(
        world.db,
        `SELECT p.rowid AS rowid, c.${q(min)} AS lo, c.${q(max)} AS hi FROM ${q(parent)} p LEFT JOIN ${q(table)} c ON c."#parent" = p.${key} ORDER BY p.rowid, c.${q(min)} IS NOT NULL, c.${q(min)}`
      ).all() as { rowid: number; lo: number | null; hi: number | null }[]
      const span = (n: number | null, open: string) => (n === null ? open : String(n))
      const problems = [...Map.groupBy(rows, (r) => r.rowid)].flatMap(([rowid, group]) => {
        const bands = group.filter((r) => r.lo !== null || r.hi !== null)
        const gap = bands.flatMap((b, i) => {
          const last = bands[i - 1]
          if (!i)
            return b.lo === from ? [] : [`the lowest band starts at ${span(b.lo, 'no minimum')} instead of ${span(from, 'no minimum')}`]
          return last.hi !== null && b.lo === last.hi + 1
            ? []
            : [`the band from ${span(b.lo, 'no minimum')} doesn't start right after ${span(last.hi, 'no maximum')}`]
        })
        const top = bands.at(-1)
        if (!top) return from === null && to === null ? [] : [{ rowid, why: `there are no bands, they must cover ${from} to ${to}` }]
        if (top.hi !== to) gap.push(`the highest band ends at ${span(top.hi, 'no maximum')} instead of ${span(to, 'no maximum')}`)
        return gap.length ? [{ rowid, why: gap.join('; ') }] : []
      })
      return problems.map((p) => ({
        table: parent,
        rowid: p.rowid,
        why: () => `${table} must run from ${span(from, 'no minimum')} to ${span(to, 'no maximum')} with no gaps or overlaps: ${p.why}.`
      }))
    }),
    ...world.components.flatMap(({ name, within }) =>
      within?.required && has(within.parent)
        ? (
            sql(
              world.db,
              `SELECT rowid AS rowid FROM (SELECT x0.rowid AS rowid, ${parentOf(name, 'x0.entity')} AS pid FROM ${q(name)} x0) WHERE pid IS NULL OR pid NOT IN (SELECT entity FROM ${q(within.parent)})`
            ).all() as { rowid: number }[]
          ).map((r) => ({
            table: name,
            rowid: r.rowid,
            why: () => `${name} needs a containing ${within.parent}: set ${within.via.join(' or ')} to one.`
          }))
        : []
    ),
    ...world.components.flatMap(({ name, within, inBounds }) => {
      if (!within || !inBounds) return []
      const [pt, pc] = inBounds.position.split('.')
      const [st, sc] = inBounds.size.split('.')
      if (![pt, st, inBounds.box, within.parent].every(has)) return []
      const rows = sql(
        world.db,
        `SELECT x.rowid AS rowid, x.pid AS pid, p.${q(`${pc}.x`)} AS x, p.${q(`${pc}.y`)} AS y, b."size.x" AS sx, b."size.y" AS sy, coalesce(b."offset.x", 0) AS ox, coalesce(b."offset.y", 0) AS oy, (SELECT ${q(sc)} FROM ${q(st)}) AS d FROM (SELECT x0.rowid AS rowid, x0.entity AS entity, ${parentOf(name, 'x0.entity')} AS pid FROM ${q(name)} x0) x JOIN ${q(pt)} p ON p.entity = x.entity LEFT JOIN ${q(inBounds.box)} b ON b.entity = x.pid WHERE x.pid IN (SELECT entity FROM ${q(within.parent)})`
      ).all() as {
        rowid: number
        pid: string
        x: number | null
        y: number | null
        sx: number | null
        sy: number | null
        ox: number
        oy: number
        d: number | null
      }[]
      return rows.flatMap((r) => {
        const out = (['x', 'y'] as const).filter((a) => {
          const half = (r[`s${a}`] ?? r.d) === null ? undefined : (r[`s${a}`] ?? (r.d as number)) / 2
          return r[a] !== null && half !== undefined && Math.abs((r[a] as number) - r[`o${a}`]) > half
        })
        return out.length
          ? [
              {
                table: name,
                rowid: r.rowid,
                why: () =>
                  `${inBounds.position} ${out.map((a) => `${a} ${r[a]}`).join(', ')} is outside ${within.parent} ${r.pid}'s bounds, where travel can never reach it.`
              }
            ]
          : []
      })
    }),
    ...world.layout.nested.flatMap(({ table, parent, levels }) => {
      const key = world.layout.parents.has(parent) ? '"#id"' : 'entity'
      const v = (i: number) =>
        `(SELECT nullif(c."value", '') FROM ${q(table)} c WHERE c."#parent" = pr.${key} AND c."type" = ${sqlValue(levels[i].type)} ORDER BY c."#pos" DESC LIMIT 1)`
      return levels.flatMap((outer, i) =>
        levels.slice(i + 1).flatMap((inner, n) => {
          const j = i + 1 + n
          let up = v(j)
          for (let k = j; k > i; k--) up = parentOf(levels[k].component, up)
          return (
            sql(
              world.db,
              `SELECT pr.rowid AS rowid, ${v(i)} AS a, ${v(j)} AS b FROM ${q(parent)} pr WHERE ${v(i)} IS NOT NULL AND ${v(j)} IS NOT NULL AND ${up} IS NOT ${v(i)}`
            ).all() as { rowid: number; a: string; b: string }[]
          ).map((r) => ({
            table: parent,
            rowid: r.rowid,
            why: () =>
              `${table} moves the party to ${inner.type} ${r.b}, which isn't inside ${outer.type} ${r.a}. Voyage does nothing for a move whose places don't nest.`
          }))
        })
      )
    }),
    ...world.layout.noLongerThan.flatMap(({ table, parent, than, while: set }) => {
      const key = world.layout.parents.has(parent) ? '"#id"' : 'entity'
      const n = (t: string) => `(SELECT count(*) FROM ${q(t)} c WHERE c."#parent" = p.${key})`
      return (
        sql(
          world.db,
          `SELECT p.rowid AS rowid, ${n(table)} AS a, ${n(than)} AS b FROM ${q(parent)} p WHERE p.${q(set)} IS NOT NULL AND ${n(table)} > ${n(than)}`
        ).all() as {
          rowid: number
          a: number
          b: number
        }[]
      ).map((r) => ({
        table: parent,
        rowid: r.rowid,
        why: () =>
          `${table} has ${r.a} entries but ${than} only ${r.b}. With ${set.split('.')[0]} set, entries line up by position, so it can't be longer.`
      }))
    }),
    ...world.layout.keyOf.flatMap(({ table, column, when, field, record }) =>
      (
        sql(
          world.db,
          `SELECT t.rowid AS rowid, t.${q(column)} AS v FROM ${q(table)} t WHERE t.${q(column)} IS NOT NULL AND (${when}) AND t.${q(column)} NOT LIKE 'https://%' AND t.${q(column)} NOT IN (SELECT "#key" FROM ${q(record)} WHERE "#parent" = t.${q(field)})`
        ).all() as { rowid: number; v: string }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: () =>
          `${label(table, column)} is ${r.v}: neither an https URL nor a key in the ${record} of the entity in ${field.split('.').at(-1)}.`
      }))
    ),
    ...world.layout.mixed.flatMap(({ table, column, when, t, targets }) => {
      const text = elements(t).find((e) => e.kind === 'text') as Extract<Scalar, { kind: 'text' }> | undefined
      const others = elements(t).flatMap((e) => (e.kind === 'text' ? [] : jsonTypes(e)))
      const textOk = text
        ? `j.type = 'text'${text.max ? ` AND ${measure(text, 'j.value')} <= ${text.max}` : ''}${targets.length ? ` AND j.value IN (${targets.map((g) => `SELECT ${q(g.column)} FROM ${q(g.table)}`).join(' UNION ALL ')})` : ''}`
        : '0'
      return (
        sql(
          world.db,
          `SELECT t.rowid AS rowid, j.value AS v, j.type AS type FROM ${q(table)} t, json_each(t.${q(column)}) j WHERE t.${q(column)} IS NOT NULL AND (${when}) AND NOT ((${textOk}) OR j.type IN (${others.map(sqlValue).join(', ') || "''"}))`
        ).all() as { rowid: number; v: unknown; type: string }[]
      ).map((r) => ({
        table,
        rowid: r.rowid,
        why: () =>
          r.type !== 'text' || !text
            ? `${label(table, column)} can't hold ${JSON.stringify(r.v)}; it takes ${describeType(t)}.`
            : text.max && size(text, r.v) > text.max
              ? over(named(text, label(table, column)), size(text, r.v), text.max, '')
              : `${label(table, column)} points at ${r.v}, but ${missing(text.ref ?? '')}.`
      }))
    })
  ]
  return bad.map((b) => {
    let table = b.table
    let row = world.db.prepare(`SELECT * FROM ${q(table)} WHERE rowid = ?`).get(b.rowid) as Data
    const message = b.why(row)
    for (let parent = world.layout.parents.get(table); parent; parent = world.layout.parents.get(table)) {
      const pk = world.layout.parents.has(parent) ? '"#id"' : 'entity'
      row = world.db.prepare(`SELECT * FROM ${q(parent)} WHERE ${pk} = ?`).get(row['#parent'] as never) as Data
      table = parent
    }
    return { table: b.table, rowid: b.rowid, component: table, entity: row.entity as string, message }
  })
}

function encode(t: Scalar | undefined, where: string, v: unknown) {
  if (t?.kind === 'json' || (!t && typeof v === 'object')) return JSON.stringify(v)
  if (typeof v === 'object') throw new Error(`${where} takes a single value, not ${Array.isArray(v) ? 'a list' : 'an object'}.`)
  return typeof v === 'boolean' ? Number(v) : (v as string | number)
}

function remove(world: World, table: string, where: string, value: string | number) {
  for (const [child, parent] of world.layout.parents)
    if (parent === table)
      remove(
        world,
        child,
        `"#parent" IN (SELECT ${world.layout.parents.has(table) ? 'rowid' : 'entity'} FROM ${q(table)} WHERE ${where})`,
        value
      )
  sql(world.db, `DELETE FROM ${q(table)} WHERE ${where}`).run(value)
}

function put(world: World, id: string, name: string, data: Data | null) {
  const c = componentOf(world, name)
  remove(world, name, 'entity = ?', id)
  if (data !== null) insert(world, name, { entity: id }, { kind: 'object', fields: c.fields }, data)
}

function insert(world: World, table: string, head: Data, item: Type, value: unknown) {
  const row: Data = { ...head }
  const children: [string, Type, unknown][] = []
  const flatten = (fields: Field[], prefix: string, v: unknown) => {
    if (!plain(v)) throw new Error(`${label(table, prefix.slice(0, -1) || '#value')} should be an object.`)
    for (const [k, inner] of Object.entries(v)) {
      if (inner === null || inner === undefined) continue
      const f = fields.find((f) => f.name === k)
      if (blank(f, inner)) continue
      const column = prefix + k
      if (!f || isScalar(f.type)) row[column] = encode(f?.type as Scalar, label(table, column), inner)
      else if (f.type.kind === 'object') flatten(f.type.fields, `${column}.`, inner)
      else if (f.type.kind === 'variants') variant(f.type.variants, `${column}.`, inner)
      else children.push([`${table}.${column}`, f.type, inner])
    }
  }
  const variant = (vs: Field[][], prefix: string, v: unknown) => {
    const type = plain(v) ? v.type : undefined
    const match = vs.find((fs) => typeValues(fs).includes(type))
    flatten(match ?? vs.flat(), prefix, v)
  }
  if (isScalar(item)) {
    if (item.kind !== 'true') row['#value'] = encode(item, table, value)
  } else if (item.kind === 'object') flatten(item.fields, '', value)
  else if (item.kind === 'variants') variant(item.variants, '', value)
  else children.push([`${table}.*`, item, value])
  const keys = Object.keys(row)
  const { lastInsertRowid } = sql(
    world.db,
    `INSERT INTO ${q(table)} (${keys.map(q).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`
  ).run(...(Object.values(row) as never[]))
  const parent = head.entity ?? Number(lastInsertRowid)
  for (const [child, t, v] of children) {
    const coll = t as Extract<Type, { kind: 'list' | 'record' }>
    if (coll.kind === 'list' && !Array.isArray(v)) throw new Error(`${child} should be a list.`)
    if (coll.kind === 'record' && !plain(v))
      throw new Error(`${child} should be an object keyed by ${coll.key.kind === 'text' && coll.key.ref ? `${coll.key.ref} id` : 'name'}.`)
    const entries = coll.kind === 'list' ? (v as unknown[]).map((x) => [undefined, x] as const) : Object.entries(v as Data)
    for (const [pos, [key, x]] of entries.entries())
      insert(world, child, { '#parent': parent, '#pos': pos, ...(key !== undefined && { '#key': key }) }, coll.of, x)
  }
}

function decode(t: Scalar, v: unknown) {
  if (t.kind === 'boolean' || t.kind === 'true') return v === 1
  if (t.kind === 'json') return JSON.parse(v as string)
  return v
}

function load(world: World, table: string, item: Type, row: Data, pk: unknown): unknown {
  const object = (fields: Field[], prefix: string, always: boolean): Data => {
    const out: Data = {}
    for (const f of fields) {
      const column = prefix + f.name
      let v: unknown
      if (isScalar(f.type)) v = row[column] === null || row[column] === undefined ? undefined : decode(f.type, row[column])
      else if (f.type.kind === 'object') v = object(f.type.fields, `${column}.`, false)
      else if (f.type.kind === 'variants') v = variant(f.type.variants, `${column}.`)
      else v = children(world, `${table}.${column}`, f.type, pk)
      if (v !== undefined && !(plain(v) && !Object.keys(v).length) && !(Array.isArray(v) && !v.length)) out[f.name] = v
    }
    if (always || Object.keys(out).length)
      for (const f of fields) if (!f.optional && isCollection(f.type) && !(f.name in out)) out[f.name] = f.type.kind === 'list' ? [] : {}
    return out
  }
  const variant = (vs: Field[][], prefix: string) => {
    const type = row[`${prefix}type`]
    const match = vs.find((fs) => typeValues(fs).includes(type))
    return match ? object(match, prefix, true) : undefined
  }
  if (isScalar(item)) return item.kind === 'true' ? true : decode(item, row['#value'])
  if (item.kind === 'object') return object(item.fields, '', true)
  if (item.kind === 'variants') return variant(item.variants, '')
  return children(world, `${table}.*`, item, pk)
}

function children(world: World, table: string, t: Extract<Type, { kind: 'list' | 'record' }>, parent: unknown) {
  const rows = sql(world.db, `SELECT * FROM ${q(table)} WHERE "#parent" = ? ORDER BY "#pos"`).all(parent as never) as Data[]
  const items = rows.map((r) => load(world, table, t.of, r, r['#id']))
  return t.kind === 'list' ? items : Object.fromEntries(rows.map((r, i) => [r['#key'], items[i]]))
}

export function read(world: World, id: string): Entity | undefined {
  if (!sql(world.db, 'SELECT 1 FROM entities WHERE id = ?').get(id)) return undefined
  const out: Entity = { id, components: {} }
  const held = new Set(
    (sql(world.db, 'SELECT component FROM dropped WHERE entity = ?').all(id) as { component: string }[]).map((r) => r.component)
  )
  for (const c of world.components) {
    if (held.has(c.name)) {
      out.components[c.name] = known({ kind: 'object', fields: c.fields }, latestOf(world, id, c.name), []) as Data
      continue
    }
    const row = sql(world.db, `SELECT * FROM ${q(c.name)} WHERE entity = ?`).get(id) as Data | undefined
    if (row) out.components[c.name] = load(world, c.name, { kind: 'object', fields: c.fields }, row, id) as Data
  }
  return out
}

export const newId = () => randomBytes(6).toString('base64url')

export function segment(name: string) {
  if (!name || /[/\\]/.test(name) || name === '.' || name === '..') throw new Error(`"${name}" is not a single path segment.`)
  return name
}

export function version(world: World, id: string, component: string): number {
  const row = sql(world.db, 'SELECT max(change) AS v FROM history WHERE entity = ? AND component = ?').get(id, component) as {
    v: number | null
  }
  return row.v ?? 0
}

const latestOf = (world: World, id: string, component: string) => {
  const row = sql(world.db, 'SELECT data FROM history WHERE entity = ? AND component = ? ORDER BY change DESC LIMIT 1').get(
    id,
    component
  ) as { data: string | null } | undefined
  return row?.data ? JSON.parse(row.data) : undefined
}

export type Write = { id: string; component?: string; data?: Data | null }

export type Leftover = { id: string; component: string; path: string[] }

export const valueAt = (data: unknown, path: string[]) => path.reduce<unknown>((v, k) => (v as Data | undefined)?.[k], data)

export function leftovers(world: World): Map<string, Leftover[]> {
  const out = new Map<string, Leftover[]>()
  for (const { entity: id, component, data } of latest(world)) {
    const c = world.components.find((c) => c.name === component)
    const value = JSON.parse(data) as Data
    const unknown = c ? [] : Object.keys(value).map((k) => [k])
    if (c) known({ kind: 'object', fields: c.fields }, value, unknown)
    for (const path of unknown.filter((path) => !empty(valueAt(value, path)))) {
      const field = [component, ...path.map((k) => (/^\d+$/.test(k) ? '*' : k))].join('.')
      out.set(field, [...(out.get(field) ?? []), { id, component, path }])
    }
  }
  return out
}
const idsOf = (left: Leftover[]) => [...new Set(left.map((l) => l.id))]
const some = (ids: string[]) => `${ids.slice(0, 5).join(', ')}${ids.length > 5 ? ', …' : ''}`
export const alike = (dropped: string[]) =>
  [...Map.groupBy(dropped, (line) => line.replace(/ on [^:]+:/, '').replace(/points at .+, but/, 'points at an id, but')).values()].map(
    (lines) => {
      const ids = [...new Set(lines.map((line) => line.match(/ on ([^:]+):/)?.[1] ?? ''))]
      return lines.length > 1 ? `${lines[0]} (${lines.length} like this, on ${ids.length}: ${some(ids)})` : lines[0]
    }
  )
export const leftoverLines = (world: World) =>
  [...leftovers(world)].map(([field, left]) => `${field} on ${idsOf(left).length}: ${some(idsOf(left))}`)

export function refit(world: World, from: string, to: string | undefined, summary: string, only?: string[]) {
  const all = leftovers(world)
  const left = all.get(from)?.filter((l) => !only || only.includes(l.id)) ?? []
  const ids = idsOf(left)
  if (!ids.length) throw new Error(`Nothing is left over in ${from}. Left over: ${[...all.keys()].join(', ') || 'nothing'}.`)
  const [component, field] = from.split('.')
  if (to && left[0].path.length > 1)
    throw new Error(`${from} sits inside ${component}.${field}. Set its new place by hand, then call this without to.`)
  const [target, place] = to?.split('.') ?? []
  const old = (id: string) => latestOf(world, id, component)[field]
  const there = (id: string) => read(world, id)?.components[target]
  const free = (id: string) => there(id)?.[place] === undefined
  const taken = to ? ids.filter((id) => !free(id) && !isDeepStrictEqual(there(id)?.[place], old(id))) : []
  const moving = ids.filter((id) => !taken.includes(id))
  const writes = to ? moving.filter(free).map((id) => ({ id, component: target, data: { ...there(id), [place]: old(id) } })) : []
  if (moving.length)
    change(
      world,
      'agent',
      summary,
      writes,
      left.filter((l) => moving.includes(l.id))
    )
  return {
    [to ? 'moved' : 'letGo']: moving.length,
    ...(taken.length && {
      taken: {
        note: `${to} already holds something else on these ${taken.length}, so they were left alone. Ask the creator which to keep.`,
        entities: taken.slice(0, 20).map((id) => ({ id, [from]: old(id), [to as string]: there(id)?.[place] }))
      }
    }),
    dropped: alike(world.dropped),
    leftOut: leftoverLines(world)
  }
}

export function change(world: World, source: string, summary: string, writes: Write[], settled: Leftover[] = []) {
  const db = world.db
  db.exec('BEGIN')
  try {
    const { lastInsertRowid } = sql(db, 'INSERT INTO changes (at, source, summary) VALUES (?, ?, ?)').run(
      new Date().toISOString(),
      source,
      summary
    )
    for (const w of writes) {
      sql(db, 'INSERT OR IGNORE INTO entities (id) VALUES (?)').run(segment(w.id))
      const names = w.component
        ? [w.component]
        : [...new Set([...Object.keys(read(world, w.id)?.components ?? {}), ...latest(world, w.id).map((r) => r.component)])]
      for (const name of names) {
        const data = w.component ? (w.data ?? null) : null
        if (world.components.some((c) => c.name === name)) put(world, w.id, name, data)
        sql(db, 'INSERT INTO history (change, entity, component, data) VALUES (?, ?, ?, ?)').run(
          lastInsertRowid,
          w.id,
          name,
          data &&
            JSON.stringify(withUnknown({ kind: 'object', fields: componentOf(world, name).fields }, latestOf(world, w.id, name), data))
        )
      }
      if (!w.component) {
        if (w.id === WORLD_ID) throw new Error('The world entity holds the world settings and stays.')
        sql(db, 'DELETE FROM entities WHERE id = ?').run(w.id)
      }
    }
    for (const { id, component, path } of settled) {
      const data = latestOf(world, id, component)
      const c = world.components.find((c) => c.name === component)
      delete (valueAt(data, path.slice(0, -1)) as Data)[path[path.length - 1]]
      sql(db, 'DELETE FROM history WHERE change = ? AND entity = ? AND component = ?').run(lastInsertRowid, id, component)
      sql(db, 'INSERT INTO history (change, entity, component, data) VALUES (?, ?, ?, ?)').run(
        lastInsertRowid,
        id,
        component,
        c || Object.keys(data).length ? JSON.stringify(data) : null
      )
    }
    const broken = brokenRefs(world)
    if (broken.length) throw new Error(broken.map((b) => `${b.component} on ${b.entity}: ${b.message}`).join('\n'))
    db.exec('COMMIT')
    world.dropped = restore(world)
    return Number(lastInsertRowid)
  } catch (error) {
    db.exec('ROLLBACK')
    throw new Error(explain(world, (error as Error).message, writes))
  }
}

function valuesAt(data: unknown, path: string[]): unknown[] {
  if (!path.length) return [data]
  const [head, ...rest] = path
  if (head === '*') return Array.isArray(data) || plain(data) ? Object.values(data).flatMap((v) => valuesAt(v, rest)) : []
  return plain(data) ? valuesAt(data[head], rest) : []
}

const describeType = (t: Scalar): string =>
  t.kind === 'enum'
    ? `one of: ${t.values.join(', ')}`
    : t.kind === 'number'
      ? `a ${t.int ? 'whole ' : ''}number${!t.range ? '' : t.range[1] === undefined ? ` ${t.open ? 'over' : 'of at least'} ${t.range[0]}` : ` ${t.open ? 'between' : 'from'} ${t.range[0]} ${t.open ? 'and' : 'to'} ${t.range[1]}${t.open ? ', exclusive' : ''}`}${t.above ? ` greater than ${t.above}` : ''}${t.atLeast ? ` no less than ${t.times ? `${t.times} × ` : ''}${t.atLeast}` : ''}`
      : t.kind === 'text'
        ? t.ref
          ? refText(t)
          : `${t.nonBlank ? 'non-blank ' : ''}text${t.pattern ? ` matching ${t.pattern}` : ''}`
        : t.kind === 'json'
          ? t.of
            ? t.of.map((m) => (m.kind === 'list' ? `a list of ${describeType(m.of as Scalar)}` : describeType(m as Scalar))).join(', or ')
            : 'any JSON value'
          : t.kind === 'true'
            ? 'true'
            : 'true or false'

function explain(world: World, message: string, writes: Write[]) {
  const column = message.match(/table (\S+) has no column named (.+)$/m)
  if (column) {
    const name = label(column[1], column[2])
    const elsewhere = ENVS.filter((e) => e !== world.env && layoutFor(e).rules.has(name))
    return `${name} isn't a field${elsewhere.length ? ` in ${world.env}, only in ${elsewhere.join(' and ')}` : ''}.`
  }
  const notNull = message.match(/NOT NULL constraint failed: (\S+)\.(.+)$/m)
  if (notNull) return `${label(notNull[1], notNull[2])} is required.`
  const check = message.match(/CHECK constraint failed: (.+)$/m)
  const rule = check && world.layout.rules.get(check[1])
  if (!rule) return message
  const name = check[1].replace(/^(required|when|total|anyOf|per):|:.*$/g, '')
  if ('world' in rule)
    return rule.world
      ? `${rule.component} is a world setting and lives on the world entity.`
      : `${rule.component} belongs on an entity, not the world.`
  if ('required' in rule) return `${name} is required once ${rule.required} is set.`
  if ('requiredWhen' in rule) return `${name} is required when ${rule.requiredWhen}.`
  if ('reserved' in rule)
    return `${rule.component} ids can't be ${rule.reserved.join(', ')}: triggers use those words to select groups, so an entity with that id could never be picked on its own.`
  if ('per' in rule) {
    const { field, allowed, absent } = rule.per
    return `${name} depends on ${field}: ${allowed.map(([k, vs]) => `${vs.join(' or ')} when it's ${k}`).join(', ')}${absent ? `, and a missing ${field} counts as ${absent}` : ''}.`
  }
  if ('anyOf' in rule) return `${name} needs at least one of ${rule.anyOf.join(', ')}.`
  if ('total' in rule)
    return `${rule.fields.join(' + ')} together go over Voyage's ${rule.total}-character limit. Tighten them rather than cutting them off.`
  if ('values' in rule)
    return `${name} entries of type ${rule.values.join(' or ')}${rule.needs.length ? ` need ${rule.needs.join(', ')} and` : ''} take only ${['type', ...rule.takes].join(', ')}.`
  const what = rule.key ? `${name} keys` : name
  if (rule.type.kind === 'text' && rule.type.max) {
    const data = writes.find((w) => w.component === rule.component)?.data
    const texts = (
      rule.key ? valuesAt(data, rule.path).flatMap((v) => (plain(v) ? Object.keys(v) : [])) : valuesAt(data, rule.path)
    ).filter((v): v is string => typeof v === 'string' && size(rule.type, v) > (rule.type as { max: number }).max)
    if (texts.length) {
      const length = Math.max(...texts.map((t) => size(rule.type, t)))
      const max = rule.type.max
      return `${named(rule.type, what)} is ${length} characters, the limit is ${max}: ${length - max} over (${Math.round(((length - max) / max) * 100)}%). Tighten it rather than cutting it off.`
    }
  }
  return `${what} must be ${describeType(rule.type)}.`
}

export const history = (world: World, id: string) =>
  world.db
    .prepare(
      'SELECT c.id AS change, c.at, c.source, c.summary, h.component, h.data FROM history h JOIN changes c ON c.id = h.change WHERE h.entity = ? ORDER BY c.id'
    )
    .all(id)
    .map((r) => ({ ...r, data: r.data ? JSON.parse(r.data as string) : null }))

export const entityIds = (world: World) => (sql(world.db, 'SELECT id FROM entities').all() as { id: string }[]).map((r) => r.id)

export const worldSlugs = () => (existsSync(WORLDS) ? readdirSync(WORLDS).filter((d) => existsSync(settingsPath(d))) : [])

const ACTIVE = join(WORLDS, 'active')
export const activeSlug = () => (existsSync(ACTIVE) ? readFileSync(ACTIVE, 'utf8').trim() : undefined)
export const setActive = (slug: string) => writeFileSync(ACTIVE, slug)

const viewDir = (world: World) => join(WORLDS, world.slug, 'view')
const viewPath = (world: World, id: string) => join(viewDir(world), `${id}.json`)
const hash = (text: string) => createHash('sha256').update(text).digest('hex')

export function render(world: World, id: string) {
  const entity = read(world, id)
  if (!entity) {
    rmSync(viewPath(world, id), { force: true })
    sql(world.db, 'DELETE FROM views WHERE entity = ?').run(id)
    return
  }
  mkdirSync(viewDir(world), { recursive: true })
  const text = `${JSON.stringify(entity.components, null, 2)}\n`
  writeFileSync(viewPath(world, id), text)
  sql(world.db, 'INSERT INTO views (entity, hash) VALUES (?, ?) ON CONFLICT (entity) DO UPDATE SET hash = excluded.hash').run(
    id,
    hash(text)
  )
}

export function renderAll(world: World) {
  for (const id of new Set([...knownViews(world).keys(), ...entityIds(world)])) render(world, id)
}

const viewFiles = (world: World) => (existsSync(viewDir(world)) ? readdirSync(viewDir(world)).filter((f) => f.endsWith('.json')) : [])
const knownViews = (world: World) =>
  new Map((world.db.prepare('SELECT entity, hash FROM views').all() as { entity: string; hash: string }[]).map((r) => [r.entity, r.hash]))
export const editedViews = (world: World) => {
  const known = knownViews(world)
  return viewFiles(world).filter((f) => known.get(f.slice(0, -5)) !== hash(readFileSync(join(viewDir(world), f), 'utf8')))
}

export function sync(world: World): string[] {
  const errors: string[] = []
  for (const file of editedViews(world)) {
    const id = file.slice(0, -5)
    try {
      const wanted = JSON.parse(readFileSync(join(viewDir(world), file), 'utf8')) as Entity['components']
      const current = read(world, id)?.components ?? {}
      const writes = [...new Set([...Object.keys(current), ...Object.keys(wanted)])].map((component) => ({
        id,
        component,
        data: wanted[component] ?? null
      }))
      change(world, 'view edit', `${file} edited`, writes)
    } catch (error) {
      const kept = join(WORLDS, world.slug, 'refused', `${id}-${Date.now()}.json`)
      mkdirSync(join(WORLDS, world.slug, 'refused'), { recursive: true })
      copyFileSync(join(viewDir(world), file), kept)
      errors.push(`${file}: ${(error as Error).message} The creator's version is kept in ${kept}.`)
    }
    render(world, id)
  }
  const files = viewFiles(world)
  for (const id of knownViews(world).keys()) if (!files.includes(`${id}.json`)) render(world, id)
  return errors
}
