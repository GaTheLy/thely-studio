# TheLy

A desktop studio for content creators, with an AI agent working inside it. Ideas and research, a board, a calendar, scripts, shot lists, editing hand-off, publishing kits and results live in one app on your own computer. Creators bring their own AI (Claude, OpenAI or Gemini). Every change the agent makes shows a receipt and can be undone, and everything it makes can also be changed by hand.

**Status:** v1.0.2 (22 December 2026). Mac (Apple silicon and Intel) and Windows installers.

**In progress:** using TheLy from a phone. The code is in the repo (`src/mobile`, `electron/main/phoneServer.ts`, `ios/CDE`), but it isn't finished, so don't count on it or advertise it yet.

**About the name:** the product is TheLy. It started as CDE (Content Development Environment), and the code still says so: `CdeApi`, `cde-mcp`, `cde.sqlite`, `ios/CDE`. They mean the same thing.

## Run it

```bash
npm install
npm run dev:app      # the desktop app, with hot reload
npm run dev          # the browser demo at http://localhost:5173, with a scripted agent; /m for the unfinished phone screens
npm run typecheck && npm run lint && npm test
npm run dist:mac     # Mac .dmg files in release/  (dist:win for the Windows installer)
```

`CDE_AGENT=mock npm run dev:app` runs the desktop app with the scripted agent, so it costs nothing and works offline. In the browser demo, `?reset=1` on any address restores the demo data, and "today" is always Saturday 12 December 2026.

## Release

Push a `v*` tag. GitHub Actions runs the checks, builds the Mac and Windows installers, and makes a **draft** release for you to publish. Signing switches on by itself when the certificate secrets exist.

## Docs

| File | What it covers |
|---|---|
| `CLAUDE.md` | The rules for working in this repo, including the 14 product rules |
| `docs/HANDOVER.md` | Where things stand, how the product owner works, known problems |
| `docs/UNDER-THE-HOOD.md` | How the app works and why it was built this way |
| `docs/thely-ai-handbook.html` | Interactive guide to the AI side. Open it in a browser |
| `docs/PRODUCT.md` | Every screen, and how to know it's right |
| `docs/DOMAIN.md` | Data model, rules, the API and the agent's tools |
| `docs/DESIGN.md` | Tokens, type, components, copy |
| `docs/ROADMAP.md` | What's done, what's next |
| `docs/SOCIAL-CONNECTOR-CAPABILITIES.md` | What TikTok and Instagram links can and can't give us |
| `docs/FUTURE-VISUAL-SIGNATURE.md` | A deferred idea |
| `docs/superpowers/specs/` | Approved designs, with the reasons behind them |
| `docs/archive/` | Finished plans and old audits. History, not instructions |

## Stack

Electron, React 19, TypeScript (strict), Vite, Tailwind CSS 4, TanStack Query, SQLite (better-sqlite3 + Drizzle), the Claude Agent SDK, and MCP. The unfinished iPhone app uses SwiftUI.
