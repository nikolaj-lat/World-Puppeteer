---
name: creator-api
description: Sync the world with Voyage through the Creator API - pull, push, remote validation, official image uploads, moderation preflight. Use when asked to pull or push the world, upload images officially, check moderation, or diagnose remote validation results.
---

# Creator API

World Puppeteer talks to Voyage's Creator API (alpha host, `/creator/v1`) for the single world pinned in `.creator-api.json` (project root, gitignored, machine-written; also holds the last-sync snapshot and the optional apiBase, remoteValidation, and usageGuard settings). The API key lives in `.claude/secrets.env`: never read, print, or reference that file; the client scripts handle it. Setup is in `SETUP.md` Step 5.

## Commands

| Task | Command |
|------|---------|
| Pull the live draft into tabs | `node .claude/scripts/api/pull.js` |
| First pull / pin a world (user gives a link or shortId) | `node .claude/scripts/api/pull.js <shortId-or-world-link>` |
| Push report (validation + diff, no write) | `node .claude/scripts/api/push.js` |
| Push for real (after human go-ahead) | `node .claude/scripts/api/push.js --confirm` |
| Remote-validate on demand | `node .claude/scripts/api/remote-validate.js [--stage publish]` |
| Fresh entity ids for new records | `node .claude/scripts/new-id.js [count]` |
| Look up an id by name, or a name by id | `node .claude/scripts/find-id.js <name-or-id> [--section <section>] [--exact]` |
| Moderation state / fresh run | `node .claude/scripts/api/moderation.js [--run]` |
| Official image upload | `node .claude/skills/image-gen/scripts/upload-image.mjs -n <name> [-t TARGET] <file>` |
| Paid AI image generation | `node .claude/scripts/api/generate-image.js --type npc --payload req.json` |

## Rules

- Tabs are canonical. Pull never blocks: existing tabs are backed up to `config-backups/` automatically and the alert says where.
- Pushing is a full replace. ALWAYS run the bare `push.js` first, relay its diff report (local changes plus any remote drift) to the human, and add `--confirm` only after their explicit go-ahead in chat.
- A push 412 means the remote moved: pull, reconcile, push again. Never work around it.
- World Puppeteer cannot publish or unpublish, by design. When moderation is clean, the human publishes in Voyage Studio.
- Remote validation runs automatically in the edit hook and inside push.
- Image uploads live in the image-gen skill's uploader and use the four sanctioned targets only (NPC_PORTRAIT default, AREA_IMAGE, LOCATION_IMAGE, REGION_MAP_IMAGE).
- AI generation spends the paid plan's usage; the script prints usage first and honors the optional `usageGuard` threshold in the state file.
- When the API's behavior is in doubt, fetch the live contract: `GET <apiBase>/agent-guide.md` and `GET <apiBase>/openapi.json`.

## Entity IDs (V38)

Voyage stores every record as an entity, `entities[id] = { id, components: { <Type>: record, Order?, Template? } }`, keyed by an immutable id. Tabs mirror that store: every section is keyed by entity id, the display `name` lives inside the record, and every reference holds an id. `.claude/scripts/api/entity-store.js` only wraps and unwraps records at the sync boundary (components, `Order`, area and objective children); it translates nothing. The `snapshot` key in `.creator-api.json` records the last sync: the version pair and every id with its name. Full mechanics are in [creator-api-reference.md](references/creator-api-reference.md).

- Never hand-edit `.creator-api.json`, entity ids, or the version fields (`heroesVersion`, `compatibilityRevision`).
- A new record (areas and objectives included) takes a fresh 8-character id from `new-id.js` as its key, never its name. Legacy ids that equal old names stay valid because Voyage already holds them.
- Rename a record by changing its `name`; its key never changes. Re-keying a record reads as a delete plus a create.
- When showing an id to the creator, write `Name (ID)`.
- Trigger scripts compare ids. In a `script`, reference a record by its id; the edit hook and push report a name used there as `wp_script_ref`.
- Remote validation promotes the server's `game-state.invariant.invalid-reference` warnings to errors: such a reference names no stored id and is broken in play.

| Refusal | Fix |
|---------|-----|
| `round-trip` mismatch on pull or push | The store holds a shape the layer does not carry losslessly; extend `entity-store.js` before syncing |
| `unsupported component <Type>` | Teach `entity-store.js` the new component (its section and tab) before syncing |
| `not an { id, components } entity` / `fields beside components` / `id ... differs from its key` | The server shape changed; re-read the live guide and adapt `entity-store.js` |
| `new record ... needs an 8-character id` / `id equals its name` | Re-key the new record with an id from `new-id.js` |
| `id ... is also used by` | Two records share a key; give the newer one a fresh id |
| `id ... is a <Type> on Voyage, not a <Type>` | A record was keyed with another record's id; give it a fresh id |
| `schema moved` | Pull first; the server's version fields changed |
| `no last-sync snapshot in .creator-api.json` | Pull first |
