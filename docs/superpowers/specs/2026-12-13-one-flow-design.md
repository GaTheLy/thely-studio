# One flow: from idea to posted

Status: approved direction (A, with Notes and formats chosen at Make it). Date: 13 Dec 2026.

## Why

CDE grew three overlapping ways onto the board (Idea → Add to plan → approve; the agent's "Plan next week" → approve; Board → New piece) and five nouns a creator has to learn (finds, ideas with formats, plans, pieces, posts). The idea page and a queued piece hold almost the same things now that the per-format brief is gone, and the Plan page repeats dates the calendar and the Queued column already show. Half-finished overlaps confuse people more than a missing feature does.

CDE ships to many creators. Some plan a whole week in one sitting; many (the product owner included) pick up one idea when it feels ready. Both must use the same path, with or without the agent.

## Goals

- One path from end to end: **capture → develop → make it → make → publish → learn**, with one door between thinking and making.
- Each screen has one job: Ideas is for thinking, the Board is for making, the Calendar is for when.
- Every step works by hand and with the agent, and both end in the same state.
- Planning a whole week is the same action as making one idea, applied to several.

## Non-goals

- No new screen. This removes screens and buttons and adds one sheet.
- No change to the piece's stages and tabs (script, shots, edit, publish, results), the calendar, or the phone routes (M8 fits as-is: `/m/capture` makes an idea).
- No editing of a week's proposal row by row before approving it. Dates are changed afterwards on the calendar or board, as any other move.

## Anti-goals (failure even if it works)

- Two ways to get a piece onto the board.
- A "plan" the creator has to manage as its own thing, with versions and a status.
- The agent putting anything on the board without the creator approving it (product rule 4).
- A creator who never uses the agent finding a dead end (nowhere to write, nothing to click).

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | Ideas for thinking, Board for making, one step between (**Make it**). Plans and Board > New piece go away. | Still two screens, but each has one job. Ideas keeps a table, lists and filters that scale to a backlog of 80+. | **Picked** |
| B | One board with Ideas as its first column. | Most literal waterfall, but a real backlog floods the column; finds, lists and research have no room; an idea with three formats has to split mid-drag. | Rejected |
| C | One card per idea all the way through, formats as tracks inside it. | Columns stop meaning anything once one format is posted and another is still in writing; calendar and publish kit get complex. | Rejected |

Decided with the product owner: A; a **Notes** field on the idea; formats are chosen at **Make it**, not ahead of time on the idea.

## The flow

```
CAPTURE        DEVELOP          MAKE IT              MAKE                PUBLISH          LEARN
New idea   →   Idea page    →   one sheet:       →   Board           →   Publish kit  →   Results
anywhere, or   notes, research  format(s), where     Queued, Writing,    reminders,       numbers typed in,
the agent      (you or the      each goes, a date    Production,         "I posted it"    what's working,
suggests       agent)           within your hours    Editing                              "Make a follow-up"
                                                                                          → back to Ideas
```

- **One at a time:** open an idea → Make it.
- **A whole week:** the agent's "Fill my week" proposes several Make its in one preview; untick what you don't want; approve. The result is identical to doing them one by one.

## Nouns after the change

| Noun | What it is | Lives on |
|---|---|---|
| Find | Raw material from research: a source, a count, a research brief | Ideas > Finds tab |
| Idea | The story: title, pillar, pattern, why now, notes, research | Ideas |
| Piece | One format of an idea being made, with stages and tabs | Board, piece page |
| Post (output) | Where a piece goes out: platform, time, caption | Piece > Publish kit, Calendar |

**Plan is removed as a thing.** The planner (capacity, days off, work days) stays as pure domain logic and powers date suggestions, the overload check and "Fill my week".

## Each step

### 1. Capture
- **New idea** is one sheet, opened from Ideas (header), the Board (header, replacing New piece), search/command (later) and `/m/capture` (M8). Fields: title (required), pillar (optional), notes (optional).
- A **"Make it now"** option in the same sheet reveals the Make it fields (below) for creators who already know what they're making. It creates the idea and makes it in one go. It is the same path, compressed, not a second door.
- From a find: "Make it an idea" (Finds tab) opens the sheet with the title and why now filled in.
- With the agent: "Give me ideas from today's finds" creates ideas in a list (existing `suggest_ideas`), each with a receipt, why now from its find, a pillar where one fits, a general pattern, and a **suggested format** (pre-selected later at Make it). They stay in Ideas until the creator makes them.

### 2. Develop (idea page `/ideas/:ideaId`)
Top to bottom:
1. Breadcrumb, editable title, pillar, pattern (labelled "General pattern"), why now with its source.
2. **Make it** (the page's one primary button).
3. **Notes**: one free-text area, the creator's own. The agent never writes here (it has nothing to suggest into it either). Notes travel with the idea and show on each piece's Research tab.
4. **Made as**: only once something is made. Each piece with its format, platforms and stage ("Short · TikTok, Reels, Shorts · Writing"), linking to the piece, plus "Make another format" (opens Make it).
5. **Research**, shared by everything made from the idea: sources, Learn from (ticked off), Needs (ticked off), sequel angles.
6. Remove idea (only when nothing has been made from it), with Undo.

The idea's agent thread is for research and thinking ("Research this", "What's the angle?"). Asked for a script, hook or caption, it says those are written on the piece once it's made.

### 3. Make it (the only door to the Board)
A sheet, opened from the idea page, an idea row in the bank, New idea ("Make it now") and "Make another format".

- **Formats**: tick one or more (the suggested format, if any, is pre-ticked; formats already made from this idea are shown as made). Each ticked format shows:
  - **Where it goes**: platforms limited to `FORMAT_PLATFORMS`, defaulting to the creator's template.
  - **Publish date**: suggested by the planner (the first day that fits the creator's hours, days off, one main post a day and the format's time). Editable with a date input.
- **Capacity line** for each week touched: "Week of Mon 14: 9 h of 12 h with this". 
- **When it doesn't fit** (rule 6): the line turns into a short note with choices: use the next date that fits (named), make it a short instead (when that fits), or make it anyway. Nothing is made until the creator presses the button.
- Button: **Make it** (or "Make 2 pieces").
- Effect (user write, toast with Undo and "Open the piece"): one piece per format in Queued, linked to the idea; main posts dated at the platform's default time; shoot and edit blocks on the calendar (planner work split); prep tasks from the idea's open reading and needs, once per idea (first piece only). The creator stays on the idea page, which now shows the pieces under Made as.
- Every piece starts with an **empty script**.

### 4. Fill my week (the agent, several Make its at once)
- Asked in the Ideas thread ("Fill my week", "Plan next week"; also a suggestion chip in that thread's empty state). The agent runs the planner over ideas with nothing made yet (newest reason first, using each idea's suggested format or the template default) for the week `planWeek` picks, and replies with a **proposal card** in the panel:
  - a line on the week (days off, existing commitments, why this week),
  - one row per proposed piece: tick box (ticked), title, format, publish date, hours,
  - the capacity meter for the ticked rows,
  - **Make N** (primary) and **Not now**.
- Unticking a row drops it; the others keep their dates. Nothing changes until Make N.
- Make N runs the agent tool `make_pieces` (today's `queue_plan`, renamed): the same effect as Make it for each ticked row, as **one receipt with Undo** in the panel and the accent caret on each new piece.
- "Add a desk tour video too" in the Ideas thread: the agent makes a new idea (receipt) and replies with a one-row proposal card. If it would overload the week, the card carries the overload choices (a short instead, the next week, make it anyway) instead of a Make button, and nothing is made until one is picked.
- A proposal card is a snapshot. If the data changes before it's approved (an idea was made by hand meanwhile), approving skips rows whose idea already has that format made and says so.

### 5. Make (Board and piece)
- The Board shows pieces only. Header: counts, format filter, **New idea**. The Queued column caption becomes "Made from an idea, not started yet".
- The piece page's stage steps start with **Idea**, linking back to the idea.
- **Script tab, empty**: "Write it yourself, or ask the agent for a first draft", with a **Write a first draft** button that sends that request in the piece's thread (existing `draftStarter`, receipt with Undo). This replaces the starter script plan approval used to write, so every piece starts the same way.
- Research tab: the idea's notes, finds and research.

### 6. Publish and 7. Learn
Unchanged, plus one link back: the Results tab gets **Make a follow-up**, which opens New idea with the title prefilled from the idea's first sequel angle (or "<piece title>, part 2") and linked to this piece's finds.

## Data and API changes

- `Plan`, `PlanSlot` as stored data, `db.plans`, `Piece.planId`, AgentChange target `plan`, and `ChatChoice.planId`: removed. The planner's slot type stays inside `src/domain/planner.ts` as the proposal it returns.
- `Idea.formats` / `IdeaFormat` and `Piece.ideaFormatId`: removed. What an idea became is derived from pieces (`piecesOf`). Two pieces of one idea may share a format (a second short is allowed).
- `Idea` gains `notes: string` (user-only) and `suggestedFormat?: Format` (from the agent, or the creator's last pick).
- `ChatChoice` becomes a union: `overload` (now about a one-row proposal) and `proposal` (rows, week, notes). The card resolves with the ticked row ids.
- CdeApi:
  - add `makeIt({ ideaId, pieces: { format, platforms, publishDate }[] }): Promise<ID[]>` (user write, toast Undo),
  - add `suggestDates(ideaId, formats[]): …` or compute in a domain function the sheet calls through a hook (builder's call; must not duplicate planner logic in the component),
  - add `removeIdea(id)`, `updateIdea` accepts `notes`,
  - `createIdea` drops `format`, accepts `notes` and an optional `makeNow` payload (or the sheet calls `createIdea` then `makeIt`, builder's call),
  - `answerChoice` handles the proposal card (ticked ids) and runs `make_pieces`,
  - remove `createPiece`, `addIdeaToPlan`, `addIdeaFormat`, `updateIdeaFormat`, `removeIdeaFormat`, `approvePlan`, `updatePlanSlot`, `addPlanSlot`, `removePlanSlot`, `reorderPlanSlots`.
- Tools: `queue_plan` → `make_pieces`; `propose_plan` no longer writes (the proposal lives in the message); `create_content` stays for an explicit request.
- Db version 9 (`cde.db.v9`); older data is replaced by the seed.

## Screens removed or changed

| Removed | Replaced by |
|---|---|
| Ideas > Plans tab, `/ideas/plans`, `/ideas/plans/:planId` (PlanScreen, PlansScreen, PlanSections, PlanEditTable) | Make it sheet; proposal card in the panel; calendar for dates |
| Draft plan line above the idea table | Nothing |
| Board > New piece (NewPieceSheet) | New idea, with "Make it now" |
| IdeaFormats (formats ahead of time, Add to plan, remove format) | Make it; Made as |
| Inbox tab name; sidebar Ideas count = finds | Finds tab; sidebar counts ideas with nothing made yet |

Idea bank table columns: Idea (title, pillar · pattern), Why now, **Made as** ("Not made yet", or each piece's format and stage), and a row **Make it** button. "Made into pieces (N)" fold stays for ideas with something made.

## Product rules and docs to change

- Rule 4 → "Nothing reaches the board without the user approving it. Every piece is made from an idea through Make it, by the user or through an agent proposal the user approves (one idea or a whole week)."
- Rule 7 → drop "and the plan": "The calendar is derived from the same data as the publish kit and the piece's work days."
- Rule 13 → "When a piece slips (a task past its date that endangers a deadline) …".
- PRODUCT.md: rewrite §2 Ideas (bank, idea page, Make it, Fill my week; remove the plan page), §3 Board header, piece script empty state, Results follow-up.
- DOMAIN.md: types, tool table, mock agent behaviour (Fill my week, add, make), handoff, seed (no plan), db v9.
- DESIGN.md: the proposal card and the Make it sheet as patterns built from existing kit parts (Sheet, Checkbox, Select, Input type date, capacity meter, ListGroup).
- ROADMAP.md: M4's done check becomes "Fill my week → Make 4 creates 4 pieces, 7 posts and the shoot and edit blocks, nothing on 25 or 31 Dec, and Undo removes it all"; M4b loses the plan page; add **M7b. One flow** before M8 with the done check below.

## Seed

- Remove `plan-w50`; its two queued pieces keep their dates and come from their ideas as now.
- Ideas get `notes` (empty for most; one or two with a line so the field is visible) and `suggestedFormat` where the agent suggested them. The desk idea keeps two formats' worth of intent as a note, not as formats.
- Seed messages and changes that point at plans are rewritten as a `make_pieces` receipt.

## Done when (M7b)

- An idea goes New idea → notes → Make it (short + carousel, dates suggested inside the week's hours) → two pieces in Queued with posts, blocks and prep tasks; Undo removes all of it.
- "Fill my week" shows a proposal card; unticking one row and pressing Make creates the rest with one receipt; Undo removes them.
- A request that overloads the week offers choices including "make it anyway", and changes nothing until one is picked.
- No route, button or copy mentions a plan as a thing; there is no New piece button; the sidebar count is ideas.
- With "Start empty", the flow works without the agent from New idea to a published post.
- typecheck, lint, tests pass; checked at 1440 × 900 and 1280 × 800.

## Settled calls (made while writing this; the product owner can overturn any)

- **Every piece starts with an empty script**, including pieces from Fill my week. The first draft is one click on the Script tab. This removes the last difference between the two ways in.
- **Piece title** defaults to the idea's title and is renamed on the piece; two pieces of one idea show "1 of 2 from …" as now.
- **Extra posts** (vertical cut, teaser, cross-post) aren't part of Make it; they're added from the piece's Posts, as now.
- **Date suggestion** searches from tomorrow, week by week, using the planner's rules; the proposal for Fill my week uses `planWeek` as now.
- **Making one idea through the agent** ("make the desk idea a short for Thursday") is a one-row proposal card, so the creator approves it like any other.
- **Remove idea** exists only for ideas with nothing made, because a backlog the agent fills needs a way out; Undo brings it back.
- **New idea on the Board** header replaces New piece, so the Board still has a way in that goes through an idea.
- **Notes** are plain text saved on blur, like other editable fields.

## Left to the builder

- Component split for the Make it sheet and the proposal card (keep files under ~250 lines).
- Whether date suggestion is a hook over a pure domain function or an API read (no planner logic in components either way).
- Exact copy, within the copy rules.
- Test layout: move the plan approval tests to `make_pieces` and Make it; keep the planner unit tests as they are.
