import type { Shot, Take } from '../../../domain/types';

type S = Pick<Shot, 'id' | 'pieceId' | 'order' | 'framing' | 'line' | 'description' | 'location'> & Partial<Shot>;
const shot = (s: S): Shot => ({ done: false, takes: [], userEdited: false, ...s });
const takes = (prefix: string, n: number, kept: number): Take[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}-t${i + 1}`, clip: `${prefix.toUpperCase()}_T${i + 1}.mov`, durationSec: 6 + i, kept: i + 1 === kept }));

const SC = 'piece-shortcut';
const MR = 'piece-morning-routine';
const DS = 'piece-desk-setup';

// One shortcut: 9 shots, 2 shot. Shot 01 has 4 takes with take 3 kept.
const shortcut: Shot[] = [
  shot({ id: 'shot-sc-01', pieceId: SC, order: 1, group: 'Camera', framing: 'close-up', line: 'One shortcut saves me an hour a week.', scriptBlockId: 'sb-sc-01', description: 'Face to camera, laptop edge in frame', location: 'Desk', done: true, takes: takes('sc01', 4, 3) }),
  shot({ id: 'shot-sc-02', pieceId: SC, order: 2, group: 'Camera', framing: 'medium', line: "Here's the problem it fixes.", scriptBlockId: 'sb-sc-02', description: 'Lean back, gesture at the screen', location: 'Desk', done: true, takes: takes('sc02', 1, 1) }),
  shot({ id: 'shot-sc-03', pieceId: SC, order: 3, group: 'Camera', framing: 'insert', line: 'Every morning I opened the same six apps.', scriptBlockId: 'sb-sc-03', description: 'Hand on trackpad, apps opening', location: 'Desk' }),
  shot({ id: 'shot-sc-04', pieceId: SC, order: 4, group: 'Camera', framing: 'medium', line: 'So I made one key do it.', scriptBlockId: 'sb-sc-04', description: 'Press the key, look back at camera', location: 'Desk' }),
  shot({ id: 'shot-sc-05', pieceId: SC, order: 5, group: 'Camera', framing: 'close-up', line: 'It takes two minutes to set up.', scriptBlockId: 'sb-sc-05', description: 'Face to camera', location: 'Desk' }),
  shot({ id: 'shot-sc-06', pieceId: SC, order: 6, group: 'Camera', framing: 'wide', line: 'Now my desk is ready before my coffee is.', scriptBlockId: 'sb-sc-06', description: 'Walk from kitchen to desk, mug in hand', location: 'Kitchen' }),
  shot({ id: 'shot-sc-07', pieceId: SC, order: 7, group: 'Screen recordings', framing: 'screen', line: 'Open Shortcuts, tap the plus.', scriptBlockId: 'sb-sc-07', description: 'Shortcuts app, new shortcut', location: 'Mac' }),
  shot({ id: 'shot-sc-08', pieceId: SC, order: 8, group: 'Screen recordings', framing: 'screen', line: 'The exact setting is in the pinned comment.', scriptBlockId: 'sb-sc-08', description: 'Settings panel, blur the account name', location: 'Mac' }),
  shot({ id: 'shot-sc-09', pieceId: SC, order: 9, group: 'Screen recordings', framing: 'screen', line: 'Try it tomorrow morning.', scriptBlockId: 'sb-sc-09', description: 'Shortcut running, apps opening at once', location: 'Mac' }),
];

// Morning routine: everything filmed except the 2 B-roll shots.
const morning: Shot[] = [
  shot({ id: 'shot-mr-01', pieceId: MR, order: 1, group: 'Camera', framing: 'close-up', line: 'I tried every morning routine on the internet for a year.', scriptBlockId: 'sb-mr-01', description: 'Alarm going off, hand reaching', location: 'Bedroom', done: true, takes: takes('mr01', 3, 2) }),
  shot({ id: 'shot-mr-02', pieceId: MR, order: 2, group: 'Camera', framing: 'medium', line: 'This is the one that stuck.', scriptBlockId: 'sb-mr-02', description: 'Talking in the kitchen', location: 'Kitchen', done: true, takes: takes('mr02', 2, 2) }),
  shot({ id: 'shot-mr-03', pieceId: MR, order: 3, group: 'Camera', framing: 'insert', line: 'No phone until the page is done.', scriptBlockId: 'sb-mr-04', description: 'Phone face down next to notebook', location: 'Desk', done: true, takes: takes('mr03', 1, 1) }),
  shot({ id: 'shot-mr-04', pieceId: MR, order: 4, group: 'Camera', framing: 'wide', line: 'And it ends at my desk.', scriptBlockId: 'sb-mr-06', description: 'Walk to desk, sit down', location: 'Hall', done: true, takes: takes('mr04', 2, 1) }),
  shot({ id: 'shot-mr-05', pieceId: MR, order: 5, group: 'B-roll', framing: 'insert', line: 'Water first.', scriptBlockId: 'sb-mr-03', description: 'Kettle pouring, top-down', location: 'Kitchen' }),
  shot({ id: 'shot-mr-06', pieceId: MR, order: 6, group: 'B-roll', framing: 'wide', line: 'It takes twelve minutes.', scriptBlockId: 'sb-mr-05', description: 'Window light moving across the desk', location: 'Desk' }),
];

const FRAMES = [
  'Before: wide from the door', 'Before: cable mess under the desk', 'Before: monitor on books', 'Before: chair and clutter',
  'After: wide from the door', 'After: cable tray, close', 'After: monitor arm', 'After: lamp on, evening',
  'After: desk mat and keyboard', 'After: plant and shelf', 'After: chair tucked in', 'Side by side: same angle',
];

const desk: Shot[] = FRAMES.map((description, i) =>
  shot({ id: `shot-ds-${String(i + 1).padStart(2, '0')}`, pieceId: DS, order: i + 1, group: 'Frames', framing: i % 4 === 0 ? 'wide' : 'insert', line: '', description, location: 'Desk' }),
);

export const shots: Shot[] = [...shortcut, ...morning, ...desk];
