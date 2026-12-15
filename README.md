# CDE, Content Development Environment

A workspace for content creators that runs the creator's own Claude Code as an agent: ideas and research, a board, a calendar, scripts, shot lists, editing prep, publishing kits and results. Every change the agent makes shows a receipt and can be undone, and everything it makes can also be changed by hand.

**Status:** Phase 1 (every screen, Mac and phone, against a mock backend in the browser) is done. Phase 2 (a real Mac app with Electron and SQLite) is designed and approved, not started.

## Start here

1. `docs/HANDOVER.md`: where things stand, what to do next, how the product owner works.
2. `CLAUDE.md`: the rules for working in this repo (architecture, design system, the 14 product rules).
3. `docs/ROADMAP.md`: phases and milestones.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 (Mac screens); /m for the phone screens
npm run typecheck
npm run lint
npm test
npm run build
```

Add `?reset=1` to any address to restore the demo data. The mock's "today" is Saturday 12 December 2026.

## Docs

| File | What it covers |
|---|---|
| `docs/PRODUCT.md` | Screens, flows and the checklist for each |
| `docs/DOMAIN.md` | Data model, derived rules, agent tools, seed data |
| `docs/DESIGN.md` | Tokens, type, components, layout, copy |
| `docs/ROADMAP.md` | Milestones, done-when checks, later phases |
| `docs/superpowers/specs/` | Approved designs, with the reasons behind them |
| `docs/superpowers/plans/` | Implementation plans that built them |

## Stack

Vite, React 19, TypeScript (strict), React Router, TanStack Query, Tailwind CSS 4 (tokens only), Vitest. Phase 2 adds Electron, electron-vite, better-sqlite3 and Drizzle.
