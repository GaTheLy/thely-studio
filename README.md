# TheLy

![A minute to watch. A week to make.](.github/cover.jpg)

**Everything around content creation, in one place.** Say "TAY-lee".

A one minute video can take a week to make, and the same goes for articles, carousels and photo posts. TheLy is a desktop app that keeps all of that work together: ideas, research, a board, a calendar, scripts, shot lists, captions and results. An AI works inside it, using the Claude, ChatGPT or Gemini plan you already have.

## You decide

- **Nothing reaches your board until you approve it.** The AI plans around your weekly hours and days off, and you pick what to keep.
- **You accept or reject each change to a script.** If you've edited a line yourself, the AI can only suggest.
- **Every change it makes is shown, with an Undo.** If you've changed something since, Undo stops so your work isn't lost.
- **It never posts for you.** It prepares the caption, and you press post.
- **Your work is saved on your own computer.**

## How it works

- **The AI never touches the database.** It can only call a fixed set of named tools over a local MCP server. The app checks each call and does the writing.
- **Undo compares three states.** Each change stores the row before and after the AI's edit. If the row no longer matches "after", someone has edited it, and Undo refuses.
- **One backend, two homes.** The same code runs in memory for the browser demo and the tests, and over SQLite in the desktop app.
- **Rules are plain functions.** Capacity, days off and "a teaser can't go out before its video" live in `src/domain`, with no UI or database code, and are unit tested.
- **Three AI providers, one interface.** Claude, OpenAI Codex and Google Antigravity run through their own command line tools, or directly with an API key.

## Run it

```bash
npm install
npm run dev:app      # the desktop app, with hot reload
npm run dev          # the browser demo at http://localhost:5173, with a scripted AI
npm run typecheck && npm run lint && npm test
npm run dist:mac     # Mac .dmg files in release/  (dist:win for the Windows installer)
```

`CDE_AGENT=mock npm run dev:app` runs the desktop app with the scripted AI, so it costs nothing and works offline. The studio you see in the demo is made-up data, and there "today" is always Saturday 12 December 2026.

## Where things are

| Folder | What's in it |
|---|---|
| `src/domain` | Types and rules. No React, no database |
| `src/api` | The one interface the screens use, and the backend behind it |
| `src/screens`, `src/ui`, `src/shell` | The screens, the component kit and the app frame |
| `electron/main` | Windows, SQLite, the AI providers, research and media |
| `electron/mcp` | The MCP server that gives the AI its tools |

## Status

v1.0.3, December 2026. The Mac app is tested. The Windows installer is built but hasn't been tested yet. Using TheLy from a phone is unfinished (`src/mobile`, `ios/CDE`).

The code still uses the project's first name, CDE (Content Development Environment), in places such as `CdeApi` and `cde-mcp`.

## Stack

Electron, React, TypeScript (strict), Vite, Tailwind CSS, TanStack Query, SQLite (better-sqlite3 and Drizzle), the Claude Agent SDK and MCP. The unfinished iPhone app uses SwiftUI. Built with Claude Code.
