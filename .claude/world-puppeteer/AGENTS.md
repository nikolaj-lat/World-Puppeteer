# World Puppeteer code

Code that looks wrong may be on purpose. `.claude/rules/world-puppeteer-code.md` lists what is, by file and function; read it before judging.

## Code Review Rules

Everything worth fixing is P1, and so is anything that breaks a rule here. Leave out the rest.

### Dig past the diff

- Follow every changed value through all the code that reads or writes it, whether the diff touches it or not: opening a world, set, remove, pull, push, import, switching environments, session start.
- Work each path through with real inputs: lists, records keyed by any text, nested values, empty and missing ones, a second call, a call that failed halfway.
- A creator's content must never be lost, or left out of a report without them being told.
- Don't stop at the first findings. Report every real one, minor ones included.

### Coding principles

Report working code that breaks one of these. Name the principle and the smaller code that would do.

- The fewest lines that work: nothing that could be deleted, nothing that repeats a helper the code already has.
- No helper, abstraction, option or parameter with a single use.
- No guard for a case no caller can produce.
- Errors surface: no catch that hides one.
- No comments in `.ts` files. What needs explaining goes in `.claude/rules/world-puppeteer-code.md`.
- Works on Windows: paths are built with `node:path`, never by hand.
- Nothing that holds for only one world.
- No tests and no dependencies.
- New code goes where `.claude/rules/world-puppeteer-code.md` says.

### Recorded quirks

An entry in `.claude/rules/world-puppeteer-code.md` earns its place only by explaining code that looks wrong but is on purpose, mostly because of how Voyage, SQLite or a platform behaves. Report an entry the diff adds or changes, or one about code the diff changes, when it:

- says what the code already shows, or how something works in general;
- records a decision or a past version of the code;
- no longer matches the code.

Quote the entry and say whether to delete or shorten it.
