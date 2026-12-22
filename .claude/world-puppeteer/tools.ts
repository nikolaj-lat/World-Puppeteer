import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import {
  activeSlug,
  alike,
  change,
  type Data,
  type Entity,
  editedViews,
  entityIds,
  history,
  latest,
  leftoverLines,
  leftovers,
  newId,
  openWorld,
  read,
  refit,
  render,
  renderAll,
  replaceAll,
  restore,
  saveSettings,
  segment,
  setActive,
  settings,
  sync,
  valueAt,
  version,
  WORLD_ID,
  WORLDS,
  type World,
  worldPath,
  worldSlugs
} from './db.ts'
import { ENVS, type Env, type Field, plain, refText, type Type, wrapped } from './model.ts'
import { DEFAULTS, overview, read as readThrough, search } from './reading.ts'
import {
  api,
  type Conflict,
  canonical,
  compile,
  describeConflict,
  diff,
  hashOf,
  merge3,
  minimal,
  overlay,
  redact,
  reproject,
  type Surface,
  secret,
  shortIdOf,
  surface,
  writesOf
} from './voyage.ts'

type Args = Record<string, any>
export type Tool = { description: string; inputSchema: object; run: (args: Args) => unknown }

let open: World | undefined
const current = () => {
  const slug = activeSlug()
  if (!slug) throw new Error('No world is active. Create or pick one with the world tool.')
  if (open?.slug !== slug) open = openWorld(slug)
  else if (editedViews(open).length) {
    delete lastErrors[slug]
    open.refused.push(...sync(open))
  }
  return open
}
const reopen = (slug: string, env?: Env) => (open = openWorld(slug, env))

const linked = (w: World) => {
  const { shortId } = settings(w.slug)
  if (!shortId) throw new Error('This world is not linked to a Voyage world yet. Link it with the world tool first.')
  return shortId
}

function jsonSchema(t: Type): object {
  if (t.kind === 'text') return t.ref ? { type: 'string', description: refText(t) } : { type: 'string' }
  if (t.kind === 'number') {
    const [lo, hi] = t.range ?? []
    return {
      type: 'number',
      ...(lo !== undefined && { [t.open ? 'exclusiveMinimum' : 'minimum']: lo }),
      ...(hi !== undefined && { [t.open ? 'exclusiveMaximum' : 'maximum']: hi })
    }
  }
  if (t.kind === 'boolean') return { type: 'boolean' }
  if (t.kind === 'true') return { const: true }
  if (t.kind === 'enum') return { enum: t.values }
  if (t.kind === 'json') return t.of ? { anyOf: t.of.map(jsonSchema) } : {}
  if (t.kind === 'list') return { type: 'array', items: jsonSchema(t.of) }
  if (t.kind === 'record') return { type: 'object', propertyNames: jsonSchema(t.key), additionalProperties: jsonSchema(t.of) }
  if (t.kind === 'variants') return { oneOf: t.variants.map((fields) => jsonSchema({ kind: 'object', fields })) }
  return objectSchema(t.fields)
}
const objectSchema = (fields: Field[]) => ({
  type: 'object',
  properties: Object.fromEntries(
    fields.map((f) => [f.name, f.nullable ? { anyOf: [jsonSchema(f.type), { type: 'null' }] } : jsonSchema(f.type)])
  ),
  required: fields.filter((f) => !f.optional).map((f) => f.name),
  additionalProperties: false
})

const nameOf = (comps: Record<string, Data>) =>
  Object.values(comps)
    .map((d) => d.name ?? d.title ?? d.properName)
    .find((n) => typeof n === 'string')

async function fetchRemote(w: World) {
  const { json, etag } = await api(w.env, 'GET', `/worlds/${encodeURIComponent(linked(w))}`)
  const world = json?.data?.world ?? json?.data
  if (!world || typeof world.initialGameState !== 'object')
    throw new Error('The Creator API sent an unexpected world shape. Nothing was changed.')
  saveSettings(w.slug, { mod: world.isMod || undefined })
  return { world, etag, upgrade: json?.data?.pendingVersionUpgrade as Record<'sourceVersion' | 'targetVersion', Data> | undefined }
}

const stateOf = async (w: World) =>
  overlay(w, settings(w.slug).shortId ? (await fetchRemote(w)).world.initialGameState : { entities: {} }, compile(w))

async function check(w: World) {
  const { json } = await api(w.env, 'POST', '/validate', {
    body: { stage: 'publish', world: { initialGameState: await stateOf(w) } },
    timeoutMs: 30_000
  })
  return { valid: Boolean(json?.data?.valid), errors: (json?.data?.errors ?? []) as Data[], warnings: json?.data?.warnings ?? [] }
}

const lastErrors: Record<string, Set<string>> = {}
const issueKey = (e: Data) => `${e.code} ${e.path}`
const errorsNow = async (w: World) => {
  if (!secret('VOYAGE_CREATOR_API_KEY')) return undefined
  return check(w).then(
    (r) => r.errors,
    (e: Error) => e.message
  )
}
async function checked<T extends object>(w: World, edit: () => T) {
  const before = lastErrors[w.slug] ?? (await errorsNow(w).then((e) => (Array.isArray(e) ? new Set(e.map(issueKey)) : undefined)))
  const result = edit()
  const after = await errorsNow(w)
  if (after === undefined) return result
  if (typeof after === 'string')
    return { ...result, unchecked: `Voyage's validator didn't run, so this edit wasn't checked there: ${after}` }
  lastErrors[w.slug] = new Set(after.map(issueKey))
  const broke = before ? after.filter((e) => !before.has(issueKey(e))) : []
  return broke.length ? { ...result, broke: { note: "This edit broke these in Voyage's validator. Fix them now.", errors: broke } } : result
}

const basePath = (w: World) => join(WORLDS, w.slug, 'base.json')
const baseOf = (w: World): Surface | undefined =>
  existsSync(basePath(w)) ? reproject(w, JSON.parse(readFileSync(basePath(w), 'utf8'))) : undefined
function settle(w: World) {
  if (!existsSync(basePath(w))) return
  const synced = JSON.parse(readFileSync(basePath(w), 'utf8')) as Surface
  const rows = new Map(latest(w).map((r) => [`${r.entity} ${r.component}`, r.data]))
  const same = [...leftovers(w).values()].flat().filter(({ id, component, path }) => {
    const c = w.components.find((c) => c.name === component)
    const root = synced.roots[component[0].toLowerCase() + component.slice(1)]
    const before = id !== WORLD_ID ? synced.entities[id]?.[component] : c && wrapped(c) ? { value: root } : root
    return canonical(valueAt(before, path)) === canonical(valueAt(JSON.parse(rows.get(`${id} ${component}`) as string), path))
  })
  if (same.length) change(w, 'pull', "old fields Voyage's copy replaces", [], same)
}

function saveBase(w: World, s: Surface) {
  settle(w)
  writeFileSync(basePath(w), JSON.stringify(s))
}
const entityCount = (s: Surface) => Object.keys(s.entities).length
const both = (a: Surface, b: Surface): Surface => ({ entities: { ...a.entities, ...b.entities }, roots: {} })

async function adopt(w: World, summary: string, sent?: Surface, expected?: Surface) {
  delete lastErrors[w.slug]
  const { world } = await fetchRemote(w)
  const remote = surface(w, world.initialGameState)
  const kept = sent ? (merge3(sent, compile(w), remote, 'ours', []) as Surface) : remote
  const dropped = replaceAll(w, 'sync', summary, writesOf(w, kept))
  saveBase(w, remote)
  renderAll(w)
  const changedByVoyage = expected ? diff(expected, remote, true) : []
  return {
    entities: entityCount(kept),
    ...(changedByVoyage.length && { changedByVoyage }),
    dropped: alike(dropped),
    leftOut: leftoverLines(w)
  }
}

async function modScope(w: World, remote: Surface, next: Surface) {
  const { json } = await api(w.env, 'GET', `/mods/${encodeURIComponent(linked(w))}/changes`)
  const sections: { field: string; label: string; files: { id?: string; removed: boolean }[] }[] = json?.data?.sections ?? []
  const scope = new Set(sections.flatMap((s) => [s.field, s.field.split('/')[1], ...s.files.map((f) => f.id)]))
  const warnings: string[] = []
  const outside = (what: string, gone: boolean) =>
    warnings.push(gone ? `deletes ${what} from every host world` : `changes ${what} in every host world that hasn't changed it itself`)
  for (const [id, was] of Object.entries(remote.entities))
    if (!scope.has(id) && canonical(was) !== canonical(next.entities[id]))
      outside(`${nameOf(was) ?? 'unnamed'} (${id})`, !next.entities[id])
  const ai = (s: Surface) => (s.roots.aiInstructions ?? {}) as Record<string, Data>
  for (const task of new Set([...Object.keys(ai(remote)), ...Object.keys(ai(next))]))
    for (const key of new Set([...Object.keys(ai(remote)[task] ?? {}), ...Object.keys(ai(next)[task] ?? {})])) {
      const [was, is] = [ai(remote)[task]?.[key], ai(next)[task]?.[key]]
      if (canonical(was) === canonical(is)) continue
      if (key === 'custom') warnings.push(`changes the ${task} custom instructions, which host worlds keep for their own`)
      else if (was !== undefined && !scope.has(task) && !scope.has(`${task} / ${key}`))
        outside(`the ${task} instructions "${key}"`, is === undefined)
    }
  for (const [k, was] of Object.entries(remote.roots))
    if (k !== 'aiInstructions' && !scope.has(k) && canonical(was) !== canonical(next.roots[k]))
      outside(`setting ${k}`, next.roots[k] === undefined)
  return {
    scope: sections.flatMap((s) =>
      s.files.map(
        (f) => `${[s.label, nameOf(remote.entities[f.id ?? ''] ?? {}) ?? f.id].filter(Boolean).join(': ')}${f.removed ? ' (deleted)' : ''}`
      )
    ),
    ...(warnings.length && { warnings, note: 'Put each warning to the creator before confirming.' })
  }
}

async function pull(w: World, confirm?: string) {
  delete lastErrors[w.slug]
  const { world } = await fetchRemote(w)
  const remote = surface(w, world.initialGameState)
  const local = compile(w)
  const base = baseOf(w)
  const conflicts: Conflict[] = []
  const merged = base ? (merge3(base, local, remote, 'theirs', conflicts) as Surface) : remote
  const bare = (s: Surface) => JSON.stringify(s, (_, v) => v ?? undefined)
  if (!base && canonical(JSON.parse(bare(local))) !== canonical(JSON.parse(bare(minimal(w))))) {
    const plan = hashOf({ local, remote }).slice(0, 12)
    if (confirm !== plan)
      return {
        firstPull: `This world has never been synced with ${world.title} (${linked(w)}), and both have content. Pulling replaces this world with Voyage's copy; the current version stays in history.`,
        replaces: diff(local, remote).filter((l) => !l.startsWith('add')),
        ...ask('pull', plan, confirm)
      }
  }
  const dropped = canonical(merged) === canonical(local) ? [] : replaceAll(w, 'pull', `pulled ${linked(w)}`, writesOf(w, merged))
  saveBase(w, remote)
  renderAll(w)
  return {
    title: world.title,
    entities: entityCount(merged),
    changed: diff(local, merged),
    ...(conflicts.length && {
      conflicts: {
        note: "Changed both here and on Voyage since the last sync. Voyage's version was taken; these are yours, kept in history.",
        lines: conflicts.map((c) => describeConflict(both(local, remote), c, 'ours'))
      }
    }),
    dropped: alike(dropped),
    leftOut: leftoverLines(w)
  }
}

const CLAUDE = join(import.meta.dirname, '..')
const ask = (tool: string, plan: string, confirm?: string) => ({
  ...(confirm && { stale: `"${confirm}" is not the current plan, so nothing was done. This is a fresh report.` }),
  plan,
  next: `After the creator approves, call ${tool} with confirm: "${plan}".`
})

function worldFile(path: string): Data {
  const doc = JSON.parse(readFileSync(isAbsolute(path) ? path : join(CLAUDE, '..', path), 'utf8'))
  const world = doc.data?.world ?? doc.world ?? doc
  return world.initialGameState ?? world
}

const OLD_COLLECTIONS = [
  'realms',
  'regions',
  'locations',
  'unassignedAreas',
  'factions',
  'npcs',
  'npcTypes',
  'items',
  'itemTypes',
  'skills',
  'abilities',
  'traits',
  'traitCategories',
  'resourceSettings',
  'storyStarts',
  'gameModes',
  'worldVoices',
  'triggers',
  'triggerDefinitions',
  'quests',
  'arcs',
  'narrativeEvents',
  'questTriggers'
]
const rekeyed = (records: unknown, ids: Map<string, string>): unknown =>
  plain(records)
    ? Object.fromEntries(
        Object.entries(records as Record<string, Data>).map(([key, r]) => {
          ids.set(key, newId())
          return [ids.get(key), { name: key, ...r, ...(r.objectives ? { objectives: rekeyed(r.objectives, ids) } : {}) }]
        })
      )
    : records
const relink = (v: unknown, ids: Map<string, string>) => {
  if (plain(v) && v.type === 'known-entity' && ids.has(v.entity as string)) v.entity = ids.get(v.entity as string)
  if (v && typeof v === 'object') for (const c of Object.values(v)) relink(c, ids)
}
function rekey(doc: Data) {
  const ids = new Map<string, string>()
  const stats = new Map<string, string>()
  for (const c of OLD_COLLECTIONS)
    doc[c] = rekeyed(
      doc[c],
      ['realms', 'regions', 'locations', 'factions', 'npcs'].includes(c)
        ? ids
        : ['skills', 'resourceSettings'].includes(c)
          ? stats
          : new Map()
    )
  relink(doc, ids)
  const modifiers = (doc.attributeSettings as Data | undefined)?.attributeStatModifiers
  for (const m of Object.values(plain(modifiers) ? modifiers : {}).flat() as Data[])
    if (stats.has(m?.variable as string)) m.variable = stats.get(m.variable as string)
}

const imageFile = (file: string) => (isAbsolute(file) ? file : join(imagesOf(), file))
function imageOf(b: Buffer): { mimeType: string; width: number; height: number } | undefined {
  if (b.toString('latin1', 1, 4) === 'PNG') return { mimeType: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  if (b[0] === 0xff && b[1] === 0xd8)
    for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2))
      if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1]))
        return { mimeType: 'image/jpeg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) }
  if (b.toString('latin1', 8, 12) !== 'WEBP') return undefined
  const kind = b.toString('latin1', 12, 16)
  const bits = b.readUInt32LE(21)
  if (kind === 'VP8X') return { mimeType: 'image/webp', width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 }
  if (kind === 'VP8L') return { mimeType: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  if (kind === 'VP8 ') return { mimeType: 'image/webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
}

const unfit = (target: string, bytes: Buffer, size: { width: number; height: number }) =>
  bytes.length > 5 * 1024 * 1024
    ? 'over 5 MB, the most Voyage takes'
    : target !== 'WORLD_COVER' && (size.width < 600 || size.height < 600)
      ? `${size.width}x${size.height}, under the 600x600 Voyage takes for ${target}`
      : undefined
async function uploadImage(w: World, bytes: Buffer, target: string, size: { mimeType: string; width: number; height: number }) {
  const problem = unfit(target, bytes, size)
  if (problem) throw new Error(`Voyage won't take this image: ${problem}.`)
  const { json } = await api(w.env, 'POST', '/uploads', { body: { target, ...size } })
  const { uploadId, directUploadUrl } = json.data
  const discard = () => api(w.env, 'DELETE', `/uploads/${encodeURIComponent(uploadId)}`).catch(() => {})
  const put = await fetch(directUploadUrl, { method: 'PUT', headers: { 'Content-Type': size.mimeType }, body: new Uint8Array(bytes) })
  if (!put.ok) {
    await discard()
    throw new Error(`The byte upload failed: ${put.status} ${put.statusText}`)
  }
  try {
    const path = `/worlds/${encodeURIComponent(linked(w))}/uploads/${encodeURIComponent(uploadId)}/moderate`
    return (await api(w.env, 'POST', path, { body: { target }, timeoutMs: 120_000 })).json.data.imageUrl as string
  } catch (error) {
    await discard()
    throw error
  }
}

const IMAGE_TARGETS: Record<string, string> = {
  npcs: 'NPC_PORTRAIT',
  premadeCharacters: 'NPC_PORTRAIT',
  locations: 'LOCATION_IMAGE',
  areas: 'AREA_IMAGE',
  unassignedAreas: 'AREA_IMAGE',
  regions: 'REGION_MAP_IMAGE',
  items: 'ITEM_IMAGE'
}
const ENTITY_TARGETS: Record<string, string> = {
  Area: 'AREA_IMAGE',
  Location: 'LOCATION_IMAGE',
  Region: 'REGION_MAP_IMAGE',
  ItemDefinition: 'ITEM_IMAGE',
  NPC: 'NPC_PORTRAIT',
  PremadeCharacter: 'NPC_PORTRAIT'
}
type Offsite = { url: string; slots: { at: Data; key: string }[]; name: string; target?: string; file?: string; problem?: string }

async function download(url: string, stem: string): Promise<{ file?: string; problem?: string }> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) return { problem: `${response.status} ${response.statusText}` }
    const bytes = Buffer.from(await response.arrayBuffer())
    const kind = imageOf(bytes)
    const type = response.headers.get('content-type') ?? ''
    if (!kind) return { problem: type.startsWith('image/') ? `${type}: Voyage takes png, jpeg or webp` : 'not an image' }
    const file = `${stem}.${kind.mimeType.slice(6).replace('jpeg', 'jpg')}`
    writeFileSync(file, bytes)
    return { file }
  } catch (error) {
    return { problem: (error as Error).message }
  }
}

async function offsiteImages(doc: Data) {
  const found = new Map<string, Offsite>()
  const walk = (v: unknown, top: string, name: string, target?: string) => {
    if (!v || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      const c = ((x as Data)?.components ?? {}) as Data
      if (typeof x !== 'string')
        walk(
          x,
          top || k,
          top && !name ? String((c.Name as Data)?.name ?? (x as Data)?.name ?? k) : name,
          top === 'entities' && !name ? Object.entries(ENTITY_TARGETS).find(([n]) => c[n])?.[1] : target
        )
      else if (/^https?:\/\//.test(x) && !/^https:\/\/(images\.aidungeon\.com|[\w-]+\.b-cdn\.net)\//.test(x)) {
        const image = found.get(x) ?? { url: x, slots: [], name: name || top, target: target ?? IMAGE_TARGETS[top] }
        image.slots.push({ at: v as Data, key: k })
        found.set(x, image)
      }
    }
  }
  walk(doc, '', '')
  const dir = join(imagesOf(), 'imported')
  mkdirSync(dir, { recursive: true })
  const images = [...found.values()]
  await Promise.all(
    images.map(async (image) => {
      const hash = createHash('sha256').update(image.url).digest('hex').slice(0, 10)
      const cached = readdirSync(dir).find((f) => f.includes(`-${hash}.`))
      Object.assign(
        image,
        cached
          ? { file: join(dir, cached) }
          : await download(image.url, join(dir, `${image.name.replace(/[^\w-]+/g, '_').slice(0, 60)}-${hash}`))
      )
    })
  )
  for (const image of images) {
    if (!image.problem && !image.target) image.problem = `Voyage has no image slot for ${image.name}`
    const bytes = image.problem ? undefined : readFileSync(image.file as string)
    if (bytes) image.problem = unfit(image.target as string, bytes, imageOf(bytes) as NonNullable<ReturnType<typeof imageOf>>)
  }
  return images.filter((i) => i.problem !== 'not an image')
}
function moveAside(file: string, dir: string, name = basename(file)) {
  mkdirSync(dir, { recursive: true })
  let target = join(dir, name)
  for (let n = 2; existsSync(target); n++) target = join(dir, name.replace(/(\.\w+)$/, `_${n}$1`))
  renameSync(file, target)
  if (existsSync(metaOf(file))) {
    mkdirSync(dirname(metaOf(target)), { recursive: true })
    renameSync(metaOf(file), metaOf(target))
  }
  return target
}
const metaOf = (file: string) => join(dirname(file), 'json', basename(file).replace(/\.\w+$/, '.json'))

let picker: Server | undefined
const PICKER_PORT = 3456
const imagesOf = () => join(WORLDS, current().slug, 'images')
function portraitManifest() {
  const groups: Record<string, { file: string; num: string; h: string }[]> = {}
  for (const file of existsSync(imagesOf()) ? readdirSync(imagesOf()).sort() : []) {
    const m = file.match(/^(.+)-(\d{3})\.png$/)
    if (!m) continue
    const h = createHash('md5')
      .update(readFileSync(join(imagesOf(), file)))
      .digest('hex')
    groups[m[1]] = [...(groups[m[1]] ?? []), { file, num: m[2], h }]
  }
  return groups
}

const tools: Record<string, Tool> = {
  world: {
    description:
      'List worlds, create one, switch the active world, link the active world to a Voyage world, or move it to another Voyage environment (production, beta, alpha). Every other tool works on the active world. Linking only connects the two; pull and push move content.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { enum: ['list', 'create', 'use', 'link', 'env'] },
        slug: { type: 'string', pattern: '^[a-z0-9-]+$' },
        env: { enum: ENVS },
        title: { type: 'string', description: 'With create: also create a world on Voyage under this title and link to it.' },
        mod: {
          type: 'boolean',
          description: "With create and title: make it a mod instead of a world, starting from Voyage's blank template."
        },
        link: { type: 'string', description: 'With link: a Voyage world link or shortId.' },
        relink: { type: 'boolean' }
      },
      required: ['action']
    },
    run: async ({ action, slug, env, title, mod, link, relink }) => {
      if (action === 'list') return { active: activeSlug(), worlds: worldSlugs().map((s) => ({ slug: s, ...settings(s) })) }
      if (action === 'link') {
        const w = current()
        const shortId = shortIdOf(link)
        const pinned = settings(w.slug).shortId
        if (pinned && pinned !== shortId && !relink)
          throw new Error(`This world is linked to ${pinned}. Pass relink: true to link it to ${shortId} instead.`)
        if (pinned !== shortId && existsSync(basePath(w))) renameSync(basePath(w), `${basePath(w)}.${pinned}`)
        saveSettings(w.slug, { shortId })
        return { linked: shortId, next: "Nothing moved yet. pull brings Voyage's content in; push sends this world." }
      }
      if (action === 'env') {
        const w = reopen(current().slug, env)
        return { env: w.env, dropped: alike(w.dropped), leftOut: leftoverLines(w) }
      }
      if (action === 'use' && !worldSlugs().includes(slug)) throw new Error(`No world ${slug}. Worlds: ${worldSlugs().join(', ')}`)
      if (action === 'create' && !/^[a-z0-9-]+$/.test(slug ?? ''))
        throw new Error('A world name takes lowercase letters, digits and dashes only.')
      if (action === 'create' && worldSlugs().includes(slug)) throw new Error(`${slug} already exists.`)
      if (action === 'create' && mod && !title) throw new Error('A mod is made on Voyage: give it a title.')
      const w = reopen(slug, action === 'create' ? (env ?? 'production') : undefined)
      setActive(slug)
      if (action === 'create') {
        change(w, 'create', 'new world', writesOf(w, minimal(w)))
        if (title) {
          const { json } = await api(w.env, 'POST', '/worlds', { body: { world: { title, ...(mod && { isMod: true }) } } })
          const made = json?.data?.world ?? json?.data
          saveSettings(slug, { shortId: made?.shortId, mod: (made?.isMod ?? mod) || undefined })
        }
        if (settings(slug).mod) await pull(w)
        else renderAll(w)
      }
      return {
        active: slug,
        env: w.env,
        linked: settings(slug).shortId,
        ...(settings(slug).mod && { mod: true }),
        dropped: alike(w.dropped),
        leftOut: leftoverLines(w)
      }
    }
  },
  describe: {
    description: 'Without a component: every component this world can hold. With one: the JSON schema of its fields.',
    inputSchema: { type: 'object', properties: { component: { type: 'string' } } },
    run: ({ component }) => {
      const w = current()
      if (!component) return w.components.map((c) => (c.world ? `${c.name} (world setting, on entity "${WORLD_ID}")` : c.name))
      const c = w.components.find((c) => c.name === component)
      if (!c) throw new Error(`No ${component} in ${w.env}.`)
      return objectSchema(c.fields)
    }
  },
  get: {
    description:
      'Everything an entity holds, by id, with the versions set needs. World settings live on the entity "world". To understand an entity and what connects to it, use read.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: ({ id }) => {
      const w = current()
      const entity = read(w, id)
      if (!entity) throw new Error(`No entity ${id}`)
      return { ...entity, versions: Object.fromEntries(Object.keys(entity.components).map((c) => [c, version(w, id, c)])) }
    }
  },
  find: {
    description:
      'Entities holding a component, optionally only those whose top-level fields equal the given values. Returns ids, components and names.',
    inputSchema: { type: 'object', properties: { component: { type: 'string' }, where: { type: 'object' } } },
    run: ({ component, where = {} }) => {
      const w = current()
      if (component && !w.components.some((c) => c.name === component))
        throw new Error(`No ${component} in ${w.env}. describe lists the components.`)
      return entityIds(w)
        .flatMap((id) => read(w, id) ?? [])
        .filter((e) => !component || e.components[component])
        .filter((e) => Object.entries(where).every(([k, v]) => Object.values(e.components).some((c) => c[k] === v)))
        .map((e) => ({ id: e.id, name: nameOf(e.components), components: Object.keys(e.components) }))
    }
  },
  create: {
    description: 'Create an entity with the given components (component name to its fields; describe shows them). Returns its id.',
    inputSchema: {
      type: 'object',
      properties: { components: { type: 'object', additionalProperties: { type: 'object' } }, summary: { type: 'string' } },
      required: ['components', 'summary']
    },
    run: ({ components, summary }) => {
      const w = current()
      if (!Object.keys(components).length) throw new Error('An entity needs at least one component.')
      const id = newId()
      return checked(w, () => {
        change(
          w,
          'agent',
          summary,
          Object.entries(components as Record<string, Data>).map(([component, data]) => ({ id, component, data }))
        )
        render(w, id)
        return { id }
      })
    }
  },
  set: {
    description:
      'Change an entity. Given top-level fields replace the current ones, null removes a field, and a component set to null is removed. Pass the versions from get so a change made in the meantime is not overwritten.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        components: { type: 'object', additionalProperties: { type: ['object', 'null'] } },
        versions: { type: 'object' },
        summary: { type: 'string' }
      },
      required: ['id', 'components', 'summary']
    },
    run: ({ id, components, versions = {}, summary }) => {
      const w = current()
      if (!read(w, id)) throw new Error(`No entity ${id}`)
      return checked(w, () => {
        const entity = read(w, id)
        if (!entity) throw new Error(`No entity ${id}`)
        const stale = Object.keys(versions).filter((c) => versions[c] !== version(w, id, c))
        if (stale.length) throw new Error(`${stale.join(', ')} changed since you read it. Get it again and redo the change.`)
        const writes = Object.entries(components as Record<string, Data | null>).map(([component, fields]) => {
          if (fields === null) return { id, component, data: null }
          const merged: Data = { ...entity.components[component], ...fields }
          for (const k of Object.keys(merged)) if (merged[k] === null) delete merged[k]
          return { id, component, data: merged }
        })
        change(w, 'agent', summary, writes)
        render(w, id)
        return read(w, id) as Entity
      })
    }
  },
  remove: {
    description: 'Delete an entity. Fails while something else still refers to it.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, summary: { type: 'string' } }, required: ['id', 'summary'] },
    run: ({ id, summary }) => {
      const w = current()
      if (!read(w, id)) throw new Error(`No entity ${id}`)
      return checked(w, () => {
        change(w, 'agent', summary, [{ id }])
        render(w, id)
        return { removed: id }
      })
    }
  },
  compare: {
    description:
      'Differences between two worlds, or between a world and a Voyage world JSON file: a and b are each a world name or a file path. Records are matched by id, then by type and name, so two separate worlds compare by content. Lists what b adds, removes and changes against a, with each changed field before and after.',
    inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] },
    run: ({ a, b }) => {
      const w = current()
      const side = (x: string): Surface => {
        if (worldSlugs().includes(x)) return compile(x === w.slug ? w : openWorld(x))
        if (!existsSync(isAbsolute(x) ? x : join(CLAUDE, '..', x))) throw new Error(`${x} is neither a world nor a file.`)
        return surface(w, worldFile(x))
      }
      const [before, after] = [side(a), side(b)]
      const required = new Set(w.components.filter((c) => !c.optional).map((c) => c.name))
      const key = (comps: Record<string, Data>) => {
        const name = Object.values(comps)
          .map((d) => d.name ?? d.title ?? d.properName)
          .find((n) => typeof n === 'string')
        return (
          name &&
          `${Object.keys(comps)
            .filter((c) => required.has(c))
            .sort()}:${name}`
        )
      }
      const unmatched = new Map<string, string[]>()
      for (const [id, comps] of Object.entries(before.entities)) {
        const k = key(comps)
        if (k && !after.entities[id]) unmatched.set(k, [...(unmatched.get(k) ?? []), id])
      }
      const ids = new Map<string, string>()
      for (const [id, comps] of Object.entries(after.entities)) {
        const old = !before.entities[id] && unmatched.get(key(comps) || '')?.shift()
        if (old) ids.set(id, old)
      }
      const swap = (v: unknown): unknown =>
        typeof v === 'string'
          ? (ids.get(v) ?? v)
          : Array.isArray(v)
            ? v.map(swap)
            : plain(v)
              ? Object.fromEntries(Object.entries(v).map(([k, x]) => [ids.get(k) ?? k, swap(x)]))
              : v
      const lines = diff(before, { entities: swap(after.entities) as Surface['entities'], roots: swap(after.roots) as Data }, true)
      return lines.length ? lines.join('\n') : 'No differences.'
    }
  },
  refit: {
    description:
      "Deal with values left over from a format Voyage has since changed, listed under leftOut and at session start. from is the listed field. With to, the value moves to the field where the current format keeps it (use describe to find it), on every entity listed; one that already has a value there is left alone and reported. Without to, the old value is let go: only once it is set in its new place another way, or the creator agrees it isn't needed. It stays in history either way.",
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', pattern: '^[^.]+[.].+$', description: 'Component.field, as listed.' },
        to: { type: 'string', pattern: '^[^.]+[.][^.]+$', description: 'Component.field in the current format.' },
        ids: { type: 'array', items: { type: 'string' }, description: 'Only these entities.' },
        summary: { type: 'string' }
      },
      required: ['from', 'summary']
    },
    run: ({ from, to, ids, summary }) => {
      const w = current()
      return checked(w, () => {
        const result = refit(w, from, to, summary, ids)
        renderAll(w)
        return result
      })
    }
  },
  history: {
    description: 'Every change to an entity, oldest first, with each component as it was after the change.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
    run: ({ id }) => history(current(), id)
  },
  pull: {
    description:
      "Bring Voyage's changes since the last sync into the active world, keeping local changes that haven't been pushed. Where both sides changed the same field, Voyage's version wins and yours stays in history. The first pull into a world with content of its own only reports; after the creator approves, call again with confirm set to the plan.",
    inputSchema: { type: 'object', properties: { confirm: { type: 'string' } } },
    run: ({ confirm }) => pull(current(), confirm)
  },
  push: {
    description:
      "Send the active world to Voyage, merged with whatever changed on Voyage since the last sync. Without confirm it only reports: what Voyage gets, what of Voyage's is discarded (fields changed on both sides, where this world wins; on the first push, everything this world replaces), Voyage's changes that are kept, and remote validation. Show that report to the creator; only after they approve, call again with confirm set to the plan from the report.",
    inputSchema: { type: 'object', properties: { confirm: { type: 'string' } } },
    run: async ({ confirm }) => {
      const w = current()
      const left = restore(w)
      if (left.length)
        throw new Error(`These didn't fit the schema and would be lost on push. Fix or remove them first:\n${alike(left).join('\n')}`)
      const { world, etag, upgrade } = await fetchRemote(w)
      const remote = surface(w, world.initialGameState)
      const local = compile(w)
      const base = baseOf(w)
      const conflicts: Conflict[] = []
      const merged = base ? (merge3(base, local, remote, 'ours', conflicts) as Surface) : local
      const v = (x: Data) => `v${x.heroesVersion}.${x.compatibilityRevision}`
      const changes = diff(remote, merged)
      if (!changes.length) {
        if (diff(local, merged).length) return 'Nothing to push; Voyage has changes this world lacks: pull them.'
        saveBase(w, remote)
        const lines = leftoverLines(w)
        return `Voyage already has this world. Nothing to push.${lines.length ? ` Still left over here, and not on Voyage:\n${lines.join('\n')}` : ''}`
      }
      const next = overlay(w, world.initialGameState, merged, !!base)
      const { json } = await api(w.env, 'POST', '/validate', {
        body: { stage: 'publish', world: { initialGameState: next } },
        timeoutMs: 30_000
      })
      const errors = json?.data?.errors ?? []
      const plan = hashOf({ next, etag, upgrade, leftOut: leftoverLines(w) }).slice(0, 12)
      let adding = false
      const report = {
        world: `${world.title} (${linked(w)})`,
        changes,
        discards: base
          ? conflicts.map((c) => describeConflict(both(remote, local), c, 'theirs'))
          : diff(remote, merged, true).filter((l) => {
              if (!l.startsWith(' ')) adding = l.startsWith('add')
              return !adding
            }),
        ...(upgrade && {
          upgrade: `${world.title} is saved with Voyage ${v(upgrade.sourceVersion)}, and ${w.env} changes it only at ${v(upgrade.targetVersion)}. This push updates it first; once published, environments on an older engine can no longer play it.`
        }),
        ...(!base && { firstPush: `${world.title} has never been synced with this world, so this push replaces Voyage's copy.` }),
        kept: base ? diff(local, merged) : [],
        ...(leftovers(w).size && {
          leftOut: {
            note: 'These have no place in the current format, so Voyage does not get them. Ask the creator before pushing without them.',
            fields: leftoverLines(w)
          }
        }),
        ...(world.isMod && { mod: await modScope(w, remote, merged) }),
        errors,
        warnings: json?.data?.warnings ?? []
      }
      if (errors.length) return { ...report, blocked: 'Remote validation failed; fix these first.' }
      if (confirm !== plan) return { ...report, ...ask('push', plan, confirm) }
      let target = { world, etag }
      if (upgrade) {
        await api(w.env, 'POST', `/worlds/${encodeURIComponent(linked(w))}/version-upgrade`, { body: upgrade })
        target = await fetchRemote(w)
        if (canonical(surface(w, target.world.initialGameState)) !== canonical(remote))
          return `Voyage updated the world to ${v(upgrade.targetVersion)}, which changed its draft. Push again for a fresh report.`
      }
      try {
        await api(w.env, 'PUT', `/worlds/${encodeURIComponent(linked(w))}`, {
          body: { world: { ...target.world, mods: next.mods ?? [], initialGameState: next } },
          etag: target.etag
        })
      } catch (error) {
        const { status, code } = error as { status?: number; code?: string }
        if (status === 412 || code === 'world_changed' || code === 'studio_version_upgrade_required')
          throw new Error(`Voyage changed under us (${code ?? status}). Push again for a fresh report.`)
        throw error
      }
      return { pushed: changes.length, ...(await adopt(w, `pushed to ${linked(w)}`, local, merged)) }
    }
  },
  validate: {
    description:
      "Check the active world with Voyage's own validator, at the publish stage. unofficial, only when the creator asks for it: also send the world to the community validator at unofficial.voyage, a third-party server that checks against V38 and adds recommendations; advisory, Voyage's own result is the final word.",
    inputSchema: { type: 'object', properties: { unofficial: { type: 'boolean' } } },
    run: async ({ unofficial }) => {
      const w = current()
      if (!unofficial) return check(w)
      const res = await fetch('https://api.unofficial.voyage/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(await stateOf(w)),
        signal: AbortSignal.timeout(60_000)
      })
      if (!res.ok) throw new Error(`unofficial.voyage answered ${res.status}: ${(await res.text()).slice(0, 500)}`)
      const found = (await res.json()) as Record<'errors' | 'warnings' | 'recommendations', { path: string; message: string }[]>
      const lines = (list: { path: string; message: string }[] = []) => list.map((i) => `${i.path}: ${i.message}`)
      return {
        voyage: await check(w).catch((e: Error) => e.message),
        unofficial: { errors: lines(found.errors), warnings: lines(found.warnings), recommendations: lines(found.recommendations) }
      }
    }
  },
  moderation: {
    description:
      "Voyage's moderation preflight for the linked world. run: true starts a new check; otherwise returns the latest state. Publishing happens in Voyage Studio.",
    inputSchema: { type: 'object', properties: { run: { type: 'boolean' } } },
    run: async ({ run }) => {
      const w = current()
      const path = `/worlds/${encodeURIComponent(linked(w))}/moderation`
      const { json } = await api(w.env, run ? 'POST' : 'GET', path, run ? { body: {}, timeoutMs: 120_000 } : {})
      return json?.data ?? json
    }
  },
  mod: {
    description:
      "Voyage mods on the active world. list: the attached mods plus the creator's own and bookmarked ones. preview: what a mod would change in the linked world. attach / detach: change the world's mod list; the next push applies it, layering the mod's sections in or taking them out. Whatever the creator edits in a mod's section becomes theirs; the rest stays the mod's.",
    inputSchema: {
      type: 'object',
      properties: {
        action: { enum: ['list', 'preview', 'attach', 'detach'] },
        mod: { type: 'string', description: 'A mod link or shortId.' }
      },
      required: ['action']
    },
    run: async ({ action, mod }) => {
      const w = current()
      const attached = () => (read(w, WORLD_ID)?.components.Mods?.value ?? []) as { shortId: string; version?: number }[]
      const brief = (m: Data) => ({ shortId: m.shortId, title: m.title, version: m.publishedVersion })
      const lookup = async (id: string) => {
        const { json } = await api(w.env, 'GET', `/mods?pendingModShortId=${encodeURIComponent(id)}`)
        return (json?.data?.pendingModsMetadata ?? []).find((m: Data) => m.shortId === id)
      }
      if (action === 'list') {
        const { json } = await api(w.env, 'GET', '/mods')
        return {
          attached: await Promise.all(
            attached().map(async (m) => {
              const meta = await lookup(m.shortId)
              return { ...m, title: meta?.title, latest: meta?.publishedVersion }
            })
          ),
          mine: (json?.data?.myMods ?? []).map(brief),
          bookmarked: (json?.data?.bookmarkedMods ?? []).map(brief)
        }
      }
      if (!mod) throw new Error(`${action} needs a mod link or shortId.`)
      const shortId = shortIdOf(mod)
      const save = (added: ReturnType<typeof attached>, summary: string) => {
        const value = [...attached().filter((m) => m.shortId !== shortId), ...added]
        change(w, 'agent', summary, [{ id: WORLD_ID, component: 'Mods', data: { value } }])
        render(w, WORLD_ID)
        return { attached: value, next: 'push applies it.' }
      }
      if (action === 'detach') return save([], `detach mod ${shortId}`)
      const meta = await lookup(shortId)
      if (!meta?.isMod || !meta.publishedVersion) throw new Error(`${shortId} is not a published mod.`)
      if (action === 'attach') return save([{ shortId, version: meta.publishedVersion }], `attach mod ${meta.title}`)
      const impact = await api(w.env, 'POST', `/worlds/${encodeURIComponent(linked(w))}/mod-impact`, {
        body: { modShortId: shortId, publishedVersion: meta.publishedVersion }
      })
      return { ...brief(meta), files: impact.json?.data?.files ?? [], limitIssues: impact.json?.data?.limitIssues ?? [] }
    }
  },
  image: {
    description:
      'Generate an official image through Studio AI (needs a paid Voyage plan; uses Studio AI usage). type is area, item, location, npc or region-map; payload is the request body the image-gen skill describes. Returns the image URL to put on the entity, plus the usage left.',
    inputSchema: {
      type: 'object',
      properties: { type: { enum: ['area', 'item', 'location', 'npc', 'region-map'] }, payload: { type: 'object' } },
      required: ['type', 'payload']
    },
    run: async ({ type, payload }) => {
      const w = current()
      const path = `/worlds/${encodeURIComponent(linked(w))}/images/${type}`
      const { json } = await api(w.env, 'POST', path, { body: payload, timeoutMs: 180_000 })
      const usage = await api(w.env, 'GET', '/usage')
      return { result: json?.data ?? json, usage: usage.json?.data ?? usage.json }
    }
  },
  portraits: {
    description:
      "Open the portrait picker in the creator's browser: every generated image in the active world's images folder (named <npc>-001.png and so on), grouped by NPC, where they reject and pick. Returns its address.",
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const url = `http://localhost:${PICKER_PORT}/`
      if (!picker) {
        const server = createServer((req, res) => {
          const path = decodeURIComponent(new URL(req.url ?? '/', url).pathname)
          const send = (type: string, body: string | Buffer) =>
            res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(body)
          if (path === '/') return send('text/html', readFileSync(join(import.meta.dirname, 'portraits.html')))
          if (path === '/manifest.json') {
            res.setHeader('X-World', current().slug)
            return send('application/json', JSON.stringify(portraitManifest()))
          }
          const file = join(imagesOf(), basename(path))
          if (path.startsWith('/images/') && existsSync(file) && statSync(file).isFile()) return send('image/png', readFileSync(file))
          res.writeHead(404).end()
        })
        await new Promise((resolve, reject) => server.once('error', reject).listen(PICKER_PORT, () => resolve(undefined))).catch(
          (e: Error) => {
            throw new Error(
              `The picker can't listen on port ${PICKER_PORT} (${e.message}); another session's picker may hold it: open ${url} there or close it.`
            )
          }
        )
        picker = server.unref()
      }
      const opener =
        process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url]
      spawn(opener[0], opener.slice(1), { detached: true, stdio: 'ignore' })
        .on('error', () => {})
        .unref()
      return { url, folder: imagesOf() }
    }
  },
  generate: {
    description:
      "Generate an image with Gemini on the creator's own key, free of Voyage usage. Saved as <name>-NNN.png in the world's images folder; the portraits tool shows every variant. inputs are image files to edit or draw from.",
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', pattern: '^[a-z0-9-]+$' },
        prompt: { type: 'string' },
        ratio: { enum: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3'] },
        size: { enum: ['512', '1K', '2K', '4K'] },
        model: { enum: ['gemini-3.1-flash-image-preview', 'gemini-3-pro-image-preview', 'gemini-2.5-flash-image'] },
        inputs: { type: 'array', items: { type: 'string' } }
      },
      required: ['name', 'prompt']
    },
    run: async ({ name, prompt, ratio, size, model = 'gemini-3.1-flash-image-preview', inputs = [] }) => {
      segment(name)
      const key = secret('GEMINI_API_KEY')
      if (!key) throw new Error('No Gemini key yet. The creator adds GEMINI_API_KEY to the secrets file (see SETUP.md).')
      const dir = imagesOf()
      const parts = [
        { text: prompt },
        ...inputs.map((f: string) => {
          const bytes = readFileSync(imageFile(f))
          const kind = imageOf(bytes)
          if (!kind) throw new Error(`${f} is not a png, jpeg or webp.`)
          return { inlineData: { mimeType: kind.mimeType, data: bytes.toString('base64') } }
        })
      ]
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: ratio, imageSize: size } }
        }),
        signal: AbortSignal.timeout(180_000)
      })
      const json = await response.json()
      if (!response.ok) throw new Error(redact(`Gemini ${response.status}: ${json?.error?.message ?? ''}`))
      const out: Data[] = json?.candidates?.[0]?.content?.parts ?? []
      const image = out.find((p) => p.inlineData)?.inlineData as { data: string; mimeType?: string } | undefined
      const text = out.map((p) => p.text ?? '').join('')
      if (!image) throw new Error(`Gemini returned no image. ${text}`)
      mkdirSync(dir, { recursive: true })
      let file = ''
      for (let n = 1; !file; n++) {
        const candidate = join(dir, `${name}-${String(n).padStart(3, '0')}.png`)
        try {
          closeSync(openSync(candidate, 'wx'))
          file = candidate
        } catch (error) {
          if ((error as { code?: string }).code !== 'EEXIST') throw error
        }
      }
      writeFileSync(file, Buffer.from(image.data, 'base64'))
      const meta = { prompt, model, inputs, ratio, size, modelText: text || undefined, date: new Date().toISOString() }
      mkdirSync(dirname(metaOf(file)), { recursive: true })
      writeFileSync(metaOf(file), `${JSON.stringify(meta, null, 2)}\n`)
      return {
        content: [
          { type: 'text', text: basename(file) },
          { type: 'image', data: image.data, mimeType: image.mimeType ?? 'image/png' }
        ]
      }
    }
  },
  keep: {
    description: 'After the creator picks a variant, move every other <name>-NNN.png of that name to images/unused.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' }, number: { type: 'string', pattern: '^\\d{1,3}$' } },
      required: ['name', 'number']
    },
    run: ({ name, number }) => {
      const keep = `${name}-${number.padStart(3, '0')}.png`
      if (!existsSync(join(imagesOf(), keep))) throw new Error(`There is no ${keep} in the images folder.`)
      const moved = readdirSync(imagesOf())
        .filter((f) => f !== keep && /^(.+)-\d{3}\.png$/.exec(f)?.[1] === name)
        .map((f) => basename(moveAside(join(imagesOf(), f), join(imagesOf(), 'unused'))))
      return { kept: keep, moved }
    }
  },
  upload: {
    description:
      "Upload an image to Voyage for the linked world and run Voyage's image moderation. Returns the URL to put on the entity. file is a name in the world's images folder or an absolute path; with name the file moves to images/uploaded/<name>-<hash>.",
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        target: { enum: ['NPC_PORTRAIT', 'AREA_IMAGE', 'LOCATION_IMAGE', 'REGION_MAP_IMAGE', 'ITEM_IMAGE', 'WORLD_COVER'] },
        name: { type: 'string' }
      },
      required: ['file', 'target']
    },
    run: async ({ file, target, name }) => {
      if (name) segment(name)
      const w = current()
      const dir = imagesOf()
      const path = imageFile(file)
      const bytes = readFileSync(path)
      const kind = imageOf(bytes)
      if (!kind) throw new Error('Voyage takes png, jpeg or webp.')
      const url = await uploadImage(w, bytes, target, kind)
      if (existsSync(metaOf(path)))
        writeFileSync(metaOf(path), `${JSON.stringify({ ...JSON.parse(readFileSync(metaOf(path), 'utf8')), url }, null, 2)}\n`)
      if (!name) return { url }
      const hash = basename(new URL(url).pathname).replace(/\.\w+$/, '')
      return { url, file: moveAside(path, join(dir, 'uploaded'), `${name}-${hash}${extname(path)}`) }
    }
  },
  import: {
    description:
      "Move a world from outside into the active world: an old project (the tabs/ folder), or with file a world JSON file (an old project file or a Voyage world document). The world must be linked to a Voyage world, ideally a new empty one: the document replaces that world's draft and Voyage converts it to the current format, then it is pulled back. Without confirm it only reports; after the creator approves, call again with confirm set to the plan from the report. The source is never changed.",
    inputSchema: { type: 'object', properties: { file: { type: 'string' }, confirm: { type: 'string' } } },
    run: async ({ file, confirm }) => {
      const dir = join(CLAUDE, '..', 'tabs')
      if (!file && !existsSync(dir)) throw new Error('There is no tabs/ folder to import.')
      const legacy: Data = file ? worldFile(file) : {}
      const files = file ? [] : readdirSync(dir).filter((f) => f.endsWith('.json'))
      const baseOf = (f: string) => (files.includes(f.replace(/^[^.]+\./, '')) ? f.replace(/^[^.]+\./, '') : f)
      const order = (f: string) => (baseOf(f) === f ? f : `${baseOf(f)}\u0001${f}`)
      for (const f of files.sort((a, b) => (order(a) < order(b) ? -1 : 1))) {
        const { worldBackground, ...data } = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Data
        if (worldBackground !== undefined) data.storySettings = { ...(data.storySettings as Data), worldBackground }
        for (const [key, value] of Object.entries(data)) {
          const held = legacy[key]
          const twice = baseOf(f) !== f && plain(held) && plain(value) && Object.keys(value).find((k) => k in held)
          if (twice) throw new Error(`${f}: "${twice}" is already under ${key} in ${baseOf(f)} or another of its parts.`)
          legacy[key] = plain(legacy[key]) && plain(value) ? { ...legacy[key], ...value } : value
        }
      }
      const from = file ?? 'tabs/'
      legacy.heroesVersion ??= 36
      const source = hashOf(legacy)
      const w = current()
      const { json } = await api(w.env, 'POST', '/validate', {
        body: { stage: 'draft', world: { initialGameState: legacy } },
        timeoutMs: 60_000
      })
      const errors = (json?.data?.errors ?? []) as Data[]
      if ((legacy.heroesVersion as number) < 38) rekey(legacy)
      const shortId = linked(w)
      const { world, etag } = await fetchRemote(w)
      const named = Object.values((world.initialGameState.entities ?? {}) as Record<string, { components?: Data }>).filter(
        (e) => e.components?.Name && ['Realm', 'Region', 'Location', 'Area', 'Faction'].some((c) => e.components?.[c])
      )
      if (named.length)
        throw new Error(
          `${shortId} already has ${named.length} places or factions, and Voyage can't delete those. Import into a new empty world.`
        )
      const images = await offsiteImages(legacy)
      const leftOut = (i: Offsite) => `${i.name}: ${i.url} (${i.problem})`
      const report = {
        from: `${from} (heroesVersion ${legacy.heroesVersion})`,
        replaces: `the draft of ${world.title} (${shortId}), ${Object.keys(world.initialGameState.entities ?? {}).length} entities now`,
        ...(images.length && {
          images: {
            note: "Voyage takes only its own images, so these are uploaded to Voyage on confirm (each passes its image moderation). Copies are in the world's images/imported folder. Left-out images don't come over.",
            uploads: images.filter((i) => !i.problem).length,
            hosts: [...new Set(images.map((i) => new URL(i.url).host))],
            leftOut: images.filter((i) => i.problem).map(leftOut)
          }
        })
      }
      if (errors.length) return { ...report, errors, blocked: `Voyage refuses ${from} as it is. Fix these there and import again.` }
      const plan = hashOf({ source, etag }).slice(0, 12)
      if (confirm !== plan) return { ...report, ...ask('import', plan, confirm) }
      for (let i = 0; i < images.length; i += 4)
        await Promise.all(
          images.slice(i, i + 4).map(async (image) => {
            if (!image.problem)
              try {
                const bytes = readFileSync(image.file as string)
                const url = await uploadImage(w, bytes, image.target as string, imageOf(bytes) as NonNullable<ReturnType<typeof imageOf>>)
                for (const { at, key } of image.slots) at[key] = url
                return
              } catch (error) {
                image.problem = (error as Error).message
              }
            for (const { at, key } of image.slots) delete at[key]
          })
        )
      await api(w.env, 'PUT', `/worlds/${encodeURIComponent(shortId)}`, {
        body: { world: { ...world, mods: legacy.mods ?? [], initialGameState: legacy } },
        etag
      })
      const result = await adopt(w, `imported ${from} into ${shortId}`)
      if (!file) saveSettings(w.slug, { importedFrom: 'tabs' })
      const lost = images.filter((i) => i.problem)
      return {
        imported: true,
        ...(images.length && { images: { uploaded: images.length - lost.length, leftOut: lost.map(leftOut) } }),
        ...result
      }
    }
  },
  overview: {
    description:
      "The whole active world at a glance, and the place to start on a world you didn't write: what it holds by kind, how its entities are connected (every reference field of the schema, trigger keys and names found in text, with counts), trigger keys only one side holds, the most connected entities, the ones nothing connects to, and references that point at nothing.",
    inputSchema: {
      type: 'object',
      properties: {
        full: {
          type: 'boolean',
          description: `Lists everything, where each list otherwise stops at ${DEFAULTS.listed}. On a large world that is long.`
        }
      }
    },
    run: (args) => overview(current(), args)
  },
  search: {
    description:
      'Find entities by what their text says: every name and every passage of the active world, world settings included, best matches first. Use it where you would Grep the views: a view shows neither whose text matched nor what that entity connects to. Each hit gives the entity, then up to three fields with the passage around the match; pass the entity to read as it is printed.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Words, best matches first. Words found in more than 15% of the fields are ignored, a word of four letters or more also matches words that start with it, and an entity whose name carries every word comes first.'
        },
        kind: { type: 'string', description: 'Keeps one kind of entity, by the name overview gives it, or any component it holds.' },
        regex: {
          type: 'boolean',
          description: `Reads query as a pattern, ignoring case, and returns every match, unranked. Use it to be sure nothing is missed. A pattern with no answer after ${DEFAULTS.patience / 1000} seconds is stopped.`
        },
        limit: { type: 'number', description: `How many entities to show (${DEFAULTS.hits}).` }
      },
      required: ['query']
    },
    run: (args) => search(current(), args as Parameters<typeof search>[1])
  },
  read: {
    description:
      'Read an entity to understand it, by name or id: its content with every reference named, then every connection from it and to it. Connections are the references the schema declares, trigger keys written and read, and names found in text. Most of what a world means sits in these connections, so read an entity before writing about it or changing it.',
    inputSchema: {
      type: 'object',
      properties: {
        entity: { type: 'string', description: 'A name, an id, or the label another tool printed.' },
        component: {
          type: 'string',
          description:
            'One component of the entity, or a path into it such as Component.field.part. World settings are read this way: entity "world" lists them with their size. A part too long for the budget lists its own parts.'
        },
        depth: {
          type: 'number',
          description: '1 adds the full content of the connected entities, nearest first. 2 goes one step further.'
        },
        limit: {
          type: 'number',
          description: `How many connected entities are shown in detail (${DEFAULTS.detailed}). The others are listed by name.`
        },
        budget: {
          type: 'number',
          description: `The most characters of content and connections to return (${DEFAULTS.budget}). What does not fit is counted or listed, never cut silently.`
        }
      },
      required: ['entity']
    },
    run: (args) => readThrough(current(), args as Parameters<typeof readThrough>[1])
  },
  review: {
    description:
      'Every NPC as plain narrative text with the world background, for reading a cast for consistency without the mechanical fields.',
    inputSchema: { type: 'object', properties: {} },
    run: () => {
      const w = current()
      const ours = compile(w)
      const named = (id: unknown) => (typeof id === 'string' && ours.entities[id] ? `${nameOf(ours.entities[id])} (${id})` : id)
      const background = (ours.roots.storySettings as Data | undefined)?.worldBackground
      const npcs = Object.entries(ours.entities)
        .filter(([, c]) => c.NPC)
        .map(([id, c]) => {
          const n: Data = {
            basicInfo: c.Description?.text,
            hiddenInfo: c.Secrets?.text,
            visualDescription: c.Appearance?.text,
            faction: c.NPC.factionId,
            ...c.Placement,
            ...c.NPC
          }
          return [
            `## ${n.name ?? nameOf(c) ?? id} (${id})`,
            ...['type', 'faction', 'currentLocation'].filter((k) => n[k]).map((k) => `${k}: ${named(n[k])}`),
            ...['gender', 'personality', 'basicInfo', 'hiddenInfo', 'visualDescription']
              .filter((k) => n[k])
              .map((k) => `${k}: ${Array.isArray(n[k]) ? (n[k] as string[]).join(', ') : n[k]}`)
          ].join('\n')
        })
      return [background ? `# World background\n${background}` : '', ...npcs].filter(Boolean).join('\n\n')
    }
  }
}

const EXTRAS = join(import.meta.dirname, 'extras')
const extras = existsSync(EXTRAS) ? readdirSync(EXTRAS).filter((f) => f.endsWith('.ts')) : []
for (const file of extras.sort()) (await import(pathToFileURL(join(EXTRAS, file)).href)).extend(tools, current)

const versions = JSON.parse(readFileSync(join(CLAUDE, 'version.json'), 'utf8')) as Record<Env, string>
const written: Record<string, string> = {}
function writeWorld(w: World) {
  const last = `${w.env} ${(w.db.prepare('SELECT max(id) AS id FROM changes').get() as { id: number | null }).id ?? 0}`
  if (written[w.slug] === last && existsSync(worldPath(w.slug))) return
  const [heroesVersion, compatibilityRevision] = versions[w.env].slice(1).split('.').map(Number)
  const state = { heroesVersion, compatibilityRevision, ...overlay(w, { entities: {} }, compile(w)) }
  writeFileSync(worldPath(w.slug), `${JSON.stringify(state, null, 2)}\n`)
  written[w.slug] = last
}

const reply = (id: unknown, result: unknown) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`)

createInterface({ input: process.stdin }).on('line', async (line) => {
  const { id, method, params } = JSON.parse(line)
  if (method === 'initialize')
    return reply(id, {
      protocolVersion: params.protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'world-puppeteer', version: '2.0.0' }
    })
  if (method === 'tools/list')
    return reply(id, { tools: Object.entries(tools).map(([name, { description, inputSchema }]) => ({ name, description, inputSchema })) })
  if (method === 'tools/call') {
    try {
      const result = (await tools[params.name].run(params.arguments ?? {})) as { content?: unknown[] }
      if (open) writeWorld(open)
      const content = result?.content ?? [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }]
      const refused = open?.refused.splice(0) ?? []
      if (refused.length)
        content.push({ type: 'text', text: `The creator's hand edits to these views were refused:\n${refused.join('\n')}` })
      return reply(id, result?.content ? { ...result, content } : { content })
    } catch (error) {
      return reply(id, { content: [{ type: 'text', text: (error as Error).message }], isError: true })
    }
  }
  if (id !== undefined) reply(id, {})
})
