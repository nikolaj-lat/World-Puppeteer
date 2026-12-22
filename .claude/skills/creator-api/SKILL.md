---
name: creator-api
description: Bring worlds between the stage and Voyage through the Creator API - create, link, pull, push, mods, remote validation, moderation preflight, importing an old tabs/ world or a world file. Use when asked to pull or push a world, link one, attach a mod, check moderation, import old tabs, or diagnose remote validation results.
---

# Creator API

The World Puppeteer tools talk to Voyage's Creator API for the active world, in the environment that world is set to (production unless the creator asked otherwise). The key lives in the secrets file under `.claude/`: never read, print, or reference it; the tools handle it. Setup is in `SETUP.md` Step 5.

## Tools

| Task | Tool |
|------|------|
| New world, also on Voyage | `world` action `create` with `slug` and `title` |
| New mod on Voyage | `world` action `create` with `slug`, `title` and `mod: true`; it starts as Voyage's blank template |
| Link the active world to an existing Voyage world | `world` action `link` with `link` (world link or shortId); moves nothing |
| Bring Voyage's changes in | `pull` |
| Push report (changes, discards, validation; writes nothing) | `push` |
| Push for real | `push` with `confirm` set to the report's plan |
| Voyage's validator (publish stage) | `validate` |
| Moderation state / fresh run | `moderation` (`run: true` for a new check) |
| Mods: attached, own, bookmarked | `mod` action `list` |
| What a mod would change | `mod` action `preview` with `mod` (link or shortId) |
| Attach or detach a mod | `mod` action `attach` / `detach`, then the push ceremony |
| Import an old `tabs/` world, or a world JSON file | `import` (with `file` for a file), then again with `confirm` |

## Rules

- **A new world starts minimal**: only the settings the world format requires, at their emptiest. The settings agent fills them before the first push; Voyage's validator says what's still missing. A new mod instead starts as Voyage's blank template, already synced, so it changes nothing until content is added.
- **Linking moves nothing.** After linking, the first sync decides the direction: for an existing Voyage world, `pull` (the world here takes Voyage's copy); for a world built here, `push` (Voyage's copy is replaced). When both sides already have content, the first pull or push says exactly what it replaces and waits for the creator's approval.
- **After the first sync, pull and push merge.** Each side's changes since the last sync are kept, so the creator can edit in Voyage Studio and here at once. A field changed on both sides is a conflict: pull takes Voyage's version (this world's stays in history) and lists it; push keeps this world's version and lists Voyage's under discards.
- **Pushing is a ceremony.** Call `push` bare, relay its report (every change, every discard, the Studio changes it keeps), and only after the creator's explicit go-ahead call it again with the plan. A new plan means a new report; never reuse an old one.
- Push keeps everything on Voyage the database doesn't model (runtime state, embeddings, fields this environment doesn't have) and refuses while anything is left out because it doesn't fit the schema.
- Every check runs at Voyage's publish stage, so a world that pushes clean also publishes clean. Each `create`, `set` and `remove` also returns, under `broke`, any validator error that edit introduced; under `unchecked`, why the validator couldn't run. Run `validate` once Voyage is reachable.
- Voyage can't delete places or factions (realms, regions, locations, areas, factions) through the Creator API: a push that removes one is refused with "Name.name is managed by the game".
- A 412 means Voyage changed between the report and the push: call `push` again for a fresh report. Never work around it.
- **Environments share one draft.** Beta and alpha can upgrade a world past what production supports, after which production players can't open it. Switch a world's environment (`world` action `env`) only when the creator asks, and say what it means first. When a world is saved with an older engine than its environment, the push report carries an `upgrade` line: relay it with the rest, since confirming the push updates the world first. A `studio_version_mismatch` (saved with a newer engine than this environment) is the creator's decision: explain it, never retry around it.
- Pull never loses anything: what doesn't fit the schema is reported and kept in history.
- **When Voyage's format changes**, values whose field moved or went away are listed at session start and under `leftOut`. For a world that is on Voyage, `pull` first: it settles everything that was pushed before. For what is left, find where the current format keeps the field (`describe`, the matching skill) and `refit` it there; names and descriptions first, since records without them are set aside. A value that needs another shape is `set` by hand, then let go with `refit`. When both places hold something different, show the creator both.
- **Import** replaces the linked world's draft with the old `tabs/` document, or with a world JSON file someone shares (an old project file or a Voyage world document); Voyage converts it. Use a new world for it (`world create` with a title): a world that already has places or factions can't take it, since Voyage can't delete those. Report first, confirm only after the creator approves. Images the source links on other hosts are uploaded to Voyage on confirm (Voyage takes only its own); the report lists how many and any that can't come over. When Voyage would refuse the world as it is, the report lists why and import stops; the creator fixes the source. The source is never changed.
- World Puppeteer cannot publish or unpublish, by design. When moderation is clean, the creator publishes in Voyage Studio.
- **Mods** are layered in by Voyage when a push changes the world's mod list, and taken out again when one is detached. Preview first and tell the creator what it touches: a mod can change far more than its title suggests. Ask before suggesting one. A mod's content shows up locally after the push; whatever the creator edits there becomes theirs and stays when the mod goes, the rest stays the mod's.
- Images: the image-gen skill (`generate`, `upload`, `image`).
- When the API's behavior is in doubt, read the live contract: `https://api.aidungeon.com/creator/v1/agent-guide.md` and `openapi.json` beside it.

## Mod Worlds

The session start says when the active world is itself a mod.

- A mod is the difference between its world and the blank template, and Voyage layers that difference onto every world that adds the mod. Its scope is what it already changes; a host world's own edits sit above it.
- Work on a mod adds content: new records, and AI instructions in named sections. Default content stays as it is: changing it changes it in every host world that hasn't changed it itself, and deleting it deletes it from every host world.
- A mod's push report lists its scope under `mod.scope`, and under `mod.warnings` every change outside the scope and every `custom` AI instructions edit. Warnings never block: put each one to the creator, and confirm only once they've agreed to it. Pushed changes join the scope, so the next report no longer warns about them.
- Every agent gets the mod directive (CLAUDE.md, Instructing the Troupe).
