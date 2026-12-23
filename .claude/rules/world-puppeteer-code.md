---
paths:
  - ".claude/world-puppeteer/**"
---

# Code Quirks

TypeScript files carry no comments. Anything in the code that looks wrong but is on purpose, mostly because of how Voyage, SQLite or a platform behaves, is explained here, by file and function.

## db.ts

- **`openWorld`, `regexp`:** `Pattern` columns check with SQLite's `REGEXP` operator, which only exists once `openWorld` registers it, so writing those tables from another connection (the sqlite3 CLI) fails with `no such function: regexp`. Reads work anywhere.
- **`openWorld`, `length`:** `openWorld` replaces SQLite's `length()` with JavaScript's `.length`, because Voyage counts UTF-16 units (an emoji is 2) and SQLite counts code points. Every length check, column and post-write, goes through it; another connection gets SQLite's own and passes text Voyage would refuse by a character or two.
- **`measure`, `json_quote`:** `JsonLength` text is measured as `length(json_quote(x))`, which escapes exactly what `JSON.stringify` does (quotes, backslashes, control characters; not `\u007f`), so the count matches Voyage's.
- **`valueCheck`, whole numbers:** an `Int` column compares the value with `CAST(value AS INTEGER)` instead of checking `typeof() = 'integer'`, because node:sqlite binds every JS number as a REAL, so a stored 3 reads back as `real`.
- **`restore`, foreign keys off:** `rebuild` empties changed tables with keys off, so rows elsewhere that point into them dangle without SQLite counting them. SQLite skips the child scan on a parent insert while its deferred counter is zero, but scans once anything else raised it, then subtracts those uncounted rows too: the counter goes negative and COMMIT is refused while `foreign_key_check` is clean. With keys off there is no counter; `brokenRefs` still finds every dangling row through `foreign_key_check`, and `remove` walks child tables because cascades don't fire.
- **`layout`, references:** a reference that also takes reserved words, or holds only under some variants, gets a generated column holding just the ids, checked by `brokenRefs`. No foreign key on that column: SQLite's deferred-key counter drifted on one and refused a commit that `foreign_key_check` found clean.
- **`brokenRefs`, `Size`/`SectionSize`:** a record is measured the way Voyage's limits do: `merge` against an empty remote first (what a push sends, so absent nullable fields count as `null`), then top-level `id`, `tags`, `definitionId`, `originId` dropped and the embedding keys dropped at every depth, then `JSON.stringify`. A section total is that record keyed by entity id, as one object. Verified one character either side of every limit against Voyage's `/validate` on all three environments.
- **`brokenRefs`, `WithComponents`:** Voyage measures some records (story starts, the traits section) with the entity's other components folded in: each one's fields are added to the record unless one of its keys is already there, in which case that component is left out whole. `WithComponents` does the same, in table order rather than Voyage's component order, which only differs when two other components share a key. Game modes are measured without them, so they don't carry it.
- **`brokenRefs`, `Requires`:** `Place` leaves out Voyage's `Transform`, because Voyage gives a place with a role one when it loads the world (areas, regions and realms without one pass `/validate`). `NPC` and `PremadeCharacter` ask only for `Name` for the same reason: Voyage fills in the other components they require, and would give a nameless one its id as its name. A required component the schema doesn't have (`Character`, `QuestProgress`) can't be written, so its holders are always refused, as Voyage refuses them.
- **`leftovers`:** when Voyage drops or moves a field, the table loses it but the latest `history` row still has it (`withUnknown` carries it along). That row is the only record needed, so what is left over is worked out from it each time, for any format change, and nothing here knows an old format. It stays listed until `refit` moves it or lets it go, or a pull settles it.

## hooks.ts

- **`createSecrets`:** Windows ignores the file mode; the gitignore and the guard still protect the secrets file.

## model.ts

- **`Field.nullable`:** absent locally, sent to Voyage as `null`.
- **`blank`:** Voyage leaves an optional field as an empty list or record, or an empty reference as `""`. `blank` treats those as unset.
- **`withUnknown`, lists:** entries have no ids, so an old value follows the entry that is otherwise unchanged, wherever it moved. An edited entry keeps it only while the list has as many entries as before, since then its position says which one it was.
- **Parser, exported aliases:** an exported type alias is a marker helper, so its body is skipped rather than parsed (the parser can't read `Size`'s conditional type). Only non-exported aliases are expanded.

## reading.ts

- **`connections.json`:** what changes with Voyage but isn't a type is data: the name fields (`called`), the relations, and a meaning per reference (`means`, a sentence each way). A meaning is keyed by component and field path, where list and record levels add no segment. A reference inside variants has one per variant `type`, since the same field means something else in each effect or condition (a quest completed, a quest accepted); a reference without one reads by its field (`NPC.faction →`). A key a trigger script reads or writes only through `storage` shows as held on one side.
- **`names`, length:** a text whose lowercase form has another length is skipped, since positions found in one would not point into the other.
- **`names`, cost:** the index reads `history`, where a text the tables refused for its length is still held whole. So the matches of one text are sorted and swept once, and a value is passed on once per text however often it appears: a text of 100,000 characters repeating a one-letter name cost ten seconds before, and more memory than Node has with 300 entities of that name.
- **`search`, patterns:** a pattern runs in a `vm` context with a time limit, the only way to stop a regular expression in Node. The server has one thread, and a group repeated inside a repeated group never returns on a long text: without the limit one such search freezes every tool until the server restarts. Ordinary patterns answer in milliseconds on 1,600 entities, the slowest legitimate one measured took 0.9 seconds.
- **`title`, one line:** names and ids are printed on one line whatever they hold, since a name is creator text and would otherwise be able to write headings into the answer.

## tools.ts

- **`extras/`:** every `.ts` file there exports `extend(tools, current)`, called once at startup with the tools table, which it changes in place (add a tool, or wrap an existing one's `run`). `current` is passed in because tools.ts is the server's entry point and exports no values; an extra imports anything else from db.ts, reading.ts and voyage.ts, and reads its own keys with `secret`. The folder isn't on `main`, so branches that only add files there never conflict with it.
- **`world` create, mod:** a new mod is pulled straight after Voyage makes it, so it starts as Voyage's blank template instead of `minimal`. A mod is its difference from that template, so pushing `minimal` would empty the template's settings in every world that adds the mod.
- **`reopen`, no close:** switching worlds or environments leaves the old connection open, because a call still running (a push waiting on Voyage) holds it and writes through it once Voyage answers.
- **`settle`:** a leftover equal to the last synced copy is dropped when that copy is replaced, since Voyage had that value and has already put it where it belongs. One that differs was changed here and never pushed, so it stays listed.
- **`pull`, first pull:** a new world is compared with `minimal` ignoring nulls, since the database drops null fields (an open success band's `minScore: null`), so a fresh world never reads as having content of its own.
- **`jsonSchema`:** text lengths stay out of the tool schemas on purpose, because a visible limit anchors the writing. The database still enforces them.
- **`check`:** runs Voyage's validator at the publish stage. The draft stage allows 1.5x the size limits, so a world it passes can still fail to publish.
- **`adopt`:** after a push or import, Voyage's copy becomes the world, since Voyage may have renamed ids or converted fields.
- **`OLD_COLLECTIONS`:** Voyage gives old records generated ids and remaps references between them, but refuses the save when an entity already in the new format names an old key (a premade's traits). Rekeyed records carry their key as `name`, which its conversion matches references by, except `known-entity` trigger values and attribute stat modifiers' `variable` (a resource, a skill or an attribute name, so the conversion can't tell which): `rekey` swaps those, since Voyage saves and validates a dangling one silently, and the engine looks resources up by id. World lore keeps its key: the conversion drops every lore field but the text and titles it with the key.
- **`generate`:** the images folder is fixed when the call starts, since Gemini can take minutes and the active world may change meanwhile. `upload` fixes it the same way, since moderation can take a while too.
- **`modScope`:** `/mods/{shortId}/changes` names records by entity id, AI instructions as `<task> / <key>` (or the whole task), settings by their field, and a party's records under a `parties/<id>/<field>` section, so the scope set takes the ids, the fields and each field's second path segment. `custom` warns whether in scope or not.
- **`portraits`:** the server is unreferenced, so the tools still exit when Claude Code closes their input; otherwise it outlives the session and holds the port.
- **`import`, no `heroesVersion`:** a `tabs/` world without one is taken as V36: the last release of the old World Puppeteer targeted V36, and its validator told creators to remove the field.
- **`import`:** Voyage refuses to delete places and factions, and an import replaces every entity, so a linked world that already has a named realm, region, location, area or faction is refused. Other named records (a new world's skills, resources and story start) are fine.
- **`import`, refusals:** every call first sends the source to Voyage's `/validate` at the draft stage, which is what a save checks (schema, invariants, draft limits), and stops there on any error, so nothing is uploaded for a world Voyage won't take. It runs before `rekey`, so paths name the source's own keys; a source older than V36 still shows the ids Voyage's conversion gives it.
- **`import`, part files:** an old project could split a tab into `<part>.<tab>.json` files beside `<tab>.json` (the build counted a file as a part only when its base sat next to it). They merge the way that build did: the base first, then its parts alphabetically, since that order is the order Voyage runs triggers in. A name in a part that the base or an earlier part already holds is refused instead of overwritten.
- **`import`, images:** any http(s) string in the source that isn't on Voyage's own image hosts (`images.aidungeon.com`, a `b-cdn.net` pull zone) is fetched, and whatever turns out to be png, jpeg or webp is an image, whatever the host or field. Voyage takes no gif, so a gif is reported as not coming over.
- **`unfit`:** Voyage's upload limits (its OpenAPI `x-media-constraints`): at most 5 MB, and at least 600x600 for every target but `WORLD_COVER`. Checked before the upload and in the import report, so an image Voyage would refuse never takes an allowance.

## voyage.ts

- **`api`, If-Match:** compression layers can weaken the ETag (`W/"…"`), but the API's If-Match only accepts the quoted revision, so the `W/` is stripped.
- **`api`, idempotency key:** an exact retry must reuse its key; a new key would count as a second request.
- **`generated`:** Voyage's engine writes quest progress triggers under ids starting `__generated_quest_progress__/` and regenerates them itself. They aren't creator content and their ids aren't single path segments, so `surface` leaves them out of the world and `overlay` keeps Voyage's copy untouched on push while the quest it progresses is still in the world, and deletes it once that quest is gone.
- **`overlay`, optional settings:** a world that was never synced lacks Voyage's optional settings only because it was made here, so the push keeps Voyage's; once synced, a missing one was removed and the push removes it.
- **`merge`:** keys the schema doesn't know (runtime, embeddings) and Voyage's empty collections are kept from the server copy.
