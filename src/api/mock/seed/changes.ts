import type { AgentChange, ChatMessage } from '../../../domain/types';
import { backpropYoutube, pieces, teaser } from './pieces';

const backprop = pieces.find((p) => p.id === 'piece-backprop');

// This morning: Abelito asked to move the backprop explanation to Friday and add a LinkedIn teaser.
export const changes: AgentChange[] = [
  {
    id: 'ch-sc-pin',
    at: '2026-12-11T16:20',
    tool: 'add_task',
    summary: 'Pin a comment with the notebook link',
    detail: 'Dot product · the script promises it in shot 08',
    target: { kind: 'task', id: 'task-sc-pin' },
    undo: [{ table: 'tasks', id: 'task-sc-pin', before: null }],
    undone: false,
  },
  {
    id: 'ch-mr-reschedule',
    at: '2026-12-12T08:10',
    tool: 'reschedule',
    summary: 'The backprop explanation that finally stuck',
    detail: 'Thu 17 → Fri 18 Dec, 19:00',
    target: { kind: 'output', id: 'out-mr-youtube' },
    undo: [
      { table: 'outputs', id: 'out-mr-youtube', before: { ...backpropYoutube, scheduledAt: '2026-12-17T19:00' } },
      { table: 'pieces', id: 'piece-backprop', before: backprop && { ...backprop, targetDate: '2026-12-17' } },
    ],
    undone: false,
  },
  {
    id: 'ch-mr-teaser',
    at: '2026-12-12T08:11',
    tool: 'add_output',
    summary: 'Added a LinkedIn teaser',
    detail: 'Thu 17 Dec, 08:30 · links to the YouTube video',
    target: { kind: 'output', id: 'out-mr-teaser' },
    undo: [{ table: 'outputs', id: 'out-mr-teaser', before: null }],
    undone: false,
  },
  {
    id: 'ch-mr-teaser-draft',
    at: '2026-12-12T08:12',
    tool: 'save_draft',
    summary: 'Teaser says "out Friday" until the video is out',
    detail: 'LinkedIn teaser caption · task to add the link Fri 18, 19:00',
    target: { kind: 'output', id: 'out-mr-teaser' },
    undo: [
      { table: 'outputs', id: 'out-mr-teaser', before: { ...teaser, caption: undefined, status: 'draft' } },
      { table: 'tasks', id: 'task-mr-link', before: null },
    ],
    undone: false,
  },
];

export const messages: ChatMessage[] = [
  { id: 'msg-b1', thread: 'board', role: 'user', text: 'Move the backprop explanation video to Friday and add a LinkedIn teaser.', changeIds: [], at: '2026-12-12T08:09' },
  {
    id: 'msg-b2',
    thread: 'board',
    role: 'agent',
    text: 'Moved the backprop explanation video to Fri 18 at 19:00. The export on Thu 17 now has a day of slack.',
    changeIds: ['ch-mr-reschedule'],
    at: '2026-12-12T08:10',
  },
  {
    id: 'msg-b3',
    thread: 'board',
    role: 'agent',
    text: 'Added a LinkedIn teaser for Thu 17 at 08:30. The video is not out then, so the teaser says "out Friday at 19:00", and there is a task to add the link on Fri 18 at 19:00.',
    changeIds: ['ch-mr-teaser', 'ch-mr-teaser-draft'],
    at: '2026-12-12T08:12',
  },
];
