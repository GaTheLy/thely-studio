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
  script('piece-friday-training', 1, []),
  script('piece-three-questions', 1, [
    heading('sb-tt-h1', 'Hook'),
    b({ id: 'sb-tt-01', audio: 'I ask every AI paper three questions before I read it. Here they are.', visual: 'Close-up, a printed paper with notes' }),
    b({ id: 'sb-tt-02', audio: 'What was broken before, what did they change, and how do they know it worked.' }),
    b({ id: 'sb-tt-03', audio: "If the abstract can't answer all three, I save it for later.", visual: 'Screen recording, highlighting an abstract' }),
  ]),
  // Timed, v3: the agent rewrote 4 lines and cut 2, waiting for review. One comment. v1 and v2 are kept.
  withVersions(script('piece-ai-tutors', 3, [
    heading('sb-nt-h1', 'Hook'),
    b({ id: 'sb-nt-01', audio: 'I paid for four AI tutors and used them to relearn linear algebra for a month.', time: { value: '00:00', pinned: true } }),
    del({ id: 'sb-nt-02', audio: 'Here is what I found out about each one of them.' }),
    ins({ id: 'sb-nt-03', audio: 'Only one of them is still on my laptop.' }),
    heading('sb-nt-h2', 'The test'),
    b({
      id: 'sb-nt-04',
      audio: 'Same problems, same notebook, same hour, for 30 days.',
      visual: 'Wide, desk with laptop and notebook',
      comments: [{ id: 'cm-nt-1', author: 'user', text: 'Say how many problems that was', sentToAgent: false }],
    }),
    del({ id: 'sb-nt-05', audio: 'I worked through about sixty problems in total, give or take a few.' }),
    ins({ id: 'sb-nt-06', audio: "That's 62 problems, from dot products to eigenvectors." }),
    agent({ id: 'sb-nt-07', audio: 'I scored each one on accuracy, explanations and what it costs.', visual: 'Screen recording, score sheet' }),
    del({ id: 'sb-nt-13', audio: 'Before we get into it, a quick word about how I set things up.' }),
    heading('sb-nt-h3', 'Results'),
    del({ id: 'sb-nt-08', audio: 'The first one was honestly pretty disappointing overall.' }),
    ins({ id: 'sb-nt-09', audio: 'The cheapest one got every third proof wrong.' }),
    del({ id: 'sb-nt-10', audio: 'The second one did a lot better than I expected it to.' }),
    ins({ id: 'sb-nt-11', audio: 'The second got the answers right but never showed why.' }),
    b({ id: 'sb-nt-14', audio: 'The winner is the one that asks before it answers.', visual: 'Screen recording, the tutor asks a question back', time: { value: '01:10', pinned: true } }),
    del({ id: 'sb-nt-12', audio: 'Let me know in the comments which one you use.' }),
  ])),
  // Article: the full 1,240-word draft, all typed by the user.
  script(
    'piece-year-daily',
    1,
    YEAR_DAILY.flatMap(([section, paras], i) => [heading(`sb-yd-h${i + 1}`, section), ...paras.map((audio, j) => b({ id: `sb-yd-${i + 1}-${j + 1}`, audio }))]),
  ),
  script('piece-pytorch-mlx', 1, [
    heading('sb-no-h1', 'Why I tried both'),
    heading('sb-no-h2', 'What I miss about PyTorch'),
    heading('sb-no-h3', 'What MLX does better'),
    heading('sb-no-h4', 'Who should pick which'),
  ]),
  script('piece-dot-product', 1, [
    heading('sb-sc-h1', 'Hook'),
    b({ id: 'sb-sc-01', audio: 'One picture makes the dot product click.', visual: 'Close-up' }),
    b({ id: 'sb-sc-02', audio: "Here's the problem it fixes." }),
    b({ id: 'sb-sc-03', audio: 'Most of us memorise the formula and move on.', visual: 'Insert, hand writing the formula' }),
    heading('sb-sc-h2', 'The picture'),
    b({ id: 'sb-sc-04', audio: 'So let me draw it instead.' }),
    b({ id: 'sb-sc-05', audio: 'It takes two arrows and a shadow.' }),
    b({ id: 'sb-sc-07', audio: 'Drag one arrow and watch the shadow.', visual: 'Screen recording' }),
    b({ id: 'sb-sc-08', audio: 'The full notebook is in the pinned comment.', visual: 'Screen recording' }),
    b({ id: 'sb-sc-06', audio: 'Now every similarity score is just a shadow.', visual: 'Wide, whiteboard with two arrows' }),
    b({ id: 'sb-sc-09', audio: 'Try it with two vectors of your own.', visual: 'Screen recording' }),
  ]),
  script('piece-backprop', 4, [
    heading('sb-mr-h1', 'Hook'),
    b({ id: 'sb-mr-01', audio: 'I tried every backprop explanation on the internet.', time: { value: '00:00', pinned: true }, visual: 'Close-up, a page full of symbols' }),
    b({ id: 'sb-mr-02', audio: 'This is the one that stuck, and why the others did not.', visual: 'Medium, at the whiteboard' }),
    heading('sb-mr-h2', 'The explanation'),
    b({ id: 'sb-mr-03', audio: 'Start with one neuron. Then one mistake. Then ask who caused it.', time: { value: '00:30', pinned: true }, visual: 'B-roll, pencil drawing a neuron' }),
    b({ id: 'sb-mr-04', audio: 'No calculus until the picture is clear.', visual: 'Insert, notebook page' }),
    heading('sb-mr-h3', 'Why it stuck'),
    b({ id: 'sb-mr-05', audio: 'It takes twelve minutes, so I can redraw it from memory.', time: { value: '03:02', pinned: true }, visual: 'B-roll, window light on desk' }),
    b({ id: 'sb-mr-06', audio: 'And it ends in real code, so you can run it yourself.', visual: 'Wide, sitting down at the laptop' }),
  ]),
  script('piece-subscriptions', 2, [
    b({ id: 'sb-sub-01', audio: 'This year I cancelled three AI subscriptions and did not miss any of them.' }),
    b({ id: 'sb-sub-02', audio: 'A second chatbot, an image tool I used twice a month, and a GPU rental I forgot about.' }),
  ]),
  script('piece-academy-day', 2, [
    b({ id: 'sb-pg-01', audio: 'This is a normal day at the Apple Developer Academy.' }),
    b({ id: 'sb-pg-02', audio: 'Half of it is code. The other half is talking to people about a problem.' }),
    b({ id: 'sb-pg-03', audio: 'Nobody hands you the answer. That is the point.' }),
    b({ id: 'sb-pg-04', audio: 'The application link is in the pinned comment.' }),
  ]),
];
