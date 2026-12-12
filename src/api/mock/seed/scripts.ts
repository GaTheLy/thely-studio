import type { Script, ScriptBlock } from '../../../domain/types';
import { YEAR_DAILY } from './articleDraft';

type B = Partial<ScriptBlock> & { id: string };
const b = (x: B): ScriptBlock => ({ audio: '', author: 'user', userEdited: true, ...x });
const heading = (id: string, section: string) => b({ id, section });
const agent = (x: B) => b({ author: 'agent', userEdited: false, ...x });
const del = (x: B) => agent({ change: { kind: 'delete', by: 'agent', version: 3 }, ...x });
const ins = (x: B) => agent({ change: { kind: 'insert', by: 'agent', version: 3 }, ...x });

const script = (pieceId: string, version: number, blocks: ScriptBlock[]): Script => ({ pieceId, version, blocks });

/**
 * v2 is the script as it was before the agent's pending rewrite; v1 is the user's first
 * draft, before they added the scoring line and the winner.
 */
const withVersions = (s: Script): Script => {
  const v2 = s.blocks.filter((x) => x.change?.kind !== 'insert').map((x) => ({ ...x, change: undefined, comments: undefined }));
  const v1 = v2.filter((x) => x.id !== 'sb-nt-07' && x.id !== 'sb-nt-14' && x.id !== 'sb-nt-13');
  return { ...s, versions: [{ version: 1, at: '2026-12-08T10:20', blocks: v1 }, { version: 2, at: '2026-12-10T09:05', blocks: v2 }] };
};

export const scripts: Script[] = [
  script('piece-batch-filming', 1, []),
  script('piece-three-tab', 1, [
    heading('sb-tt-h1', 'Hook'),
    b({ id: 'sb-tt-01', audio: 'I never have more than three tabs open. Here is the rule.', visual: 'Close-up, browser with three tabs' }),
    b({ id: 'sb-tt-02', audio: 'One for what I am doing, one for what I need for it, one for anything else.' }),
    b({ id: 'sb-tt-03', audio: 'A fourth tab means one of the three is done. Close it first.', visual: 'Screen recording, closing a tab' }),
  ]),
  // Timed, v3: the agent rewrote 4 lines and cut 2, waiting for review. One comment. v1 and v2 are kept.
  withVersions(script('piece-note-takers', 3, [
    heading('sb-nt-h1', 'Hook'),
    b({ id: 'sb-nt-01', audio: 'I paid for four AI note-takers and used them in every meeting for a month.', time: { value: '00:00', pinned: true } }),
    del({ id: 'sb-nt-02', audio: 'Here is what I found out about each one of them.' }),
    ins({ id: 'sb-nt-03', audio: 'Only one of them is still on my laptop.' }),
    heading('sb-nt-h2', 'The test'),
    b({
      id: 'sb-nt-04',
      audio: 'Same meetings, same laptop, same mic, for 30 days.',
      visual: 'Wide, desk with laptop and mic',
      comments: [{ id: 'cm-nt-1', author: 'user', text: 'Say how many meetings that was', sentToAgent: false }],
    }),
    del({ id: 'sb-nt-05', audio: 'I recorded about sixty meetings in total, give or take a few.' }),
    ins({ id: 'sb-nt-06', audio: "That's 62 meetings, from five-minute stand-ups to two-hour workshops." }),
    agent({ id: 'sb-nt-07', audio: 'I scored each one on accuracy, summaries and what it costs.', visual: 'Screen recording, score sheet' }),
    del({ id: 'sb-nt-13', audio: 'Before we get into it, a quick word about how I set things up.' }),
    heading('sb-nt-h3', 'Results'),
    del({ id: 'sb-nt-08', audio: 'The first one was honestly pretty disappointing overall.' }),
    ins({ id: 'sb-nt-09', audio: 'The cheapest one missed every third name.' }),
    del({ id: 'sb-nt-10', audio: 'The second one did a lot better than I expected it to.' }),
    ins({ id: 'sb-nt-11', audio: 'The second caught names but wrote summaries nobody needed.' }),
    b({ id: 'sb-nt-14', audio: 'The winner is the one that asks before it records.', visual: 'Screen recording, consent prompt', time: { value: '01:10', pinned: true } }),
    del({ id: 'sb-nt-12', audio: 'Let me know in the comments which one you use.' }),
  ])),
  // Article: the full 1,240-word draft, all typed by the user.
  script(
    'piece-year-daily',
    1,
    YEAR_DAILY.flatMap(([section, paras], i) => [heading(`sb-yd-h${i + 1}`, section), ...paras.map((audio, j) => b({ id: `sb-yd-${i + 1}-${j + 1}`, audio }))]),
  ),
  script('piece-notion-obsidian', 1, [
    heading('sb-no-h1', 'Why I switched'),
    heading('sb-no-h2', 'What I miss about Notion'),
    heading('sb-no-h3', 'What Obsidian does better'),
    heading('sb-no-h4', 'Who should pick which'),
  ]),
  script('piece-shortcut', 1, [
    heading('sb-sc-h1', 'Hook'),
    b({ id: 'sb-sc-01', audio: 'One shortcut saves me an hour a week.', visual: 'Close-up' }),
    b({ id: 'sb-sc-02', audio: "Here's the problem it fixes." }),
    b({ id: 'sb-sc-03', audio: 'Every morning I opened the same six apps.', visual: 'Insert, hand on trackpad' }),
    heading('sb-sc-h2', 'The shortcut'),
    b({ id: 'sb-sc-04', audio: 'So I made one key do it.' }),
    b({ id: 'sb-sc-05', audio: 'It takes two minutes to set up.' }),
    b({ id: 'sb-sc-07', audio: 'Open Shortcuts, tap the plus.', visual: 'Screen recording' }),
    b({ id: 'sb-sc-08', audio: 'The exact setting is in the pinned comment.', visual: 'Screen recording' }),
    b({ id: 'sb-sc-06', audio: 'Now my desk is ready before my coffee is.', visual: 'Wide, kitchen to desk' }),
    b({ id: 'sb-sc-09', audio: 'Try it tomorrow morning.', visual: 'Screen recording' }),
  ]),
  script('piece-morning-routine', 4, [
    heading('sb-mr-h1', 'Hook'),
    b({ id: 'sb-mr-01', audio: 'I tried every morning routine on the internet for a year.', time: { value: '00:00', pinned: true }, visual: 'Close-up, alarm going off' }),
    b({ id: 'sb-mr-02', audio: 'This is the one that stuck, and why the others did not.', visual: 'Medium, kitchen' }),
    heading('sb-mr-h2', 'The routine'),
    b({ id: 'sb-mr-03', audio: 'Water first. Then light. Then one page of writing, never more.', time: { value: '00:30', pinned: true }, visual: 'B-roll, kettle pouring' }),
    b({ id: 'sb-mr-04', audio: 'No phone until the page is done.', visual: 'Insert, phone face down' }),
    heading('sb-mr-h3', 'Why it stuck'),
    b({ id: 'sb-mr-05', audio: 'It takes twelve minutes, so I can do it on a bad day.', time: { value: '03:02', pinned: true }, visual: 'B-roll, window light on desk' }),
    b({ id: 'sb-mr-06', audio: 'And it ends at my desk, so work starts on its own.', visual: 'Wide, walking to desk' }),
  ]),
  script('piece-subscriptions', 2, [
    b({ id: 'sb-sub-01', audio: 'This year I cancelled three subscriptions and did not miss any of them.' }),
    b({ id: 'sb-sub-02', audio: 'A second note app, a music service I used twice a month, and a meal kit.' }),
  ]),
  script('piece-phone-grey', 2, [
    b({ id: 'sb-pg-01', audio: 'My phone has been grey for three months.' }),
    b({ id: 'sb-pg-02', audio: 'Colour is what makes the icons pull at you.' }),
    b({ id: 'sb-pg-03', audio: 'Grey makes it a tool again.' }),
    b({ id: 'sb-pg-04', audio: 'The exact setting is in the pinned comment.' }),
  ]),
];
