# Setup Guide

Follow these steps in order.

## Step 1: Install an Editor

Install one of the following:

- [VS Code](https://code.visualstudio.com/)
- [Cursor](https://www.cursor.com/)

## Step 2: Install Node.js

Node runs the World Puppeteer's world database, tools and hooks. Version 22.18 or newer is needed (it runs TypeScript directly); the LTS release is fine.

**macOS** (using Homebrew):
```bash
brew install node
```

**Windows** (using winget):
```bash
winget install OpenJS.NodeJS.LTS
```

Or download directly from [nodejs.org](https://nodejs.org/en/download) (LTS version).

Verify it installed:
```bash
node --version
```

## Step 3: Install the Claude Code Extension

1. Open VS Code or Cursor
2. Go to the Extensions panel (`Cmd+Shift+X` on macOS, `Ctrl+Shift+X` on Windows)
3. Search for **Claude Code**
4. Click Install

## Step 4: Open the Project

Open this folder in your editor and start a Claude Code session. On the first start Claude Code asks to enable the project's `world-puppeteer` MCP server: allow it. Hooks set everything else up automatically.

Tell the World Puppeteer about the world you want to build. Each world gets its own folder in `.claude/worlds/` (kept out of git), and one checkout can hold as many worlds as you like.

## Step 5 (Optional): Voyage Creator API

Connect directly to Voyage: create and link worlds, pull and push them, Voyage's own validation, official image uploads, and the moderation preflight.

1. Create an API key in [Voyage Studio](https://voyage.io/studio) by opening its Settings in the bottom right, and in the "API keys" section writing in a label like `World Puppeteer` before clicking Generate and copying the key.

2. Open `.claude/secrets.env` and paste your key directly after the `=`:

   ```
   VOYAGE_CREATOR_API_KEY=your-key-here
   ```

   An environment variable of the same name takes precedence over the file, for running World Puppeteer as a service.

3. In a Claude Code session, paste your world's link and ask to work on it, e.g.:

   > Let's work on https://voyage.io/world/AbCdEfGhIjKl/my-world

   That links a world here to it and pulls it in. Nothing reaches Voyage until you approve a push, and you can keep editing in Voyage Studio too: both sides' edits merge on every pull and push. A world started here can be linked to a new Voyage world instead; its first push replaces Studio's starting template.

## Step 6 (Optional): Gemini Image Generation

To generate images (portraits, covers, etc.) using Google Gemini:

1. Get an API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

2. Open `.claude/secrets.env` and paste your key directly after the `=`:

   ```
   GEMINI_API_KEY=your-key-here
   ```

## Coming From an Older Version

A world from the old version lives in `tabs/` and stays untouched. Ask the World Puppeteer to import it: it creates a Voyage world, sends the old document there for Voyage to convert, and pulls the result into a new world.
