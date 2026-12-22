import type { Shot, Take } from '../../../domain/types';

type S = Pick<Shot, 'id' | 'pieceId' | 'order' | 'framing' | 'line' | 'description' | 'location'> & Partial<Shot>;
const shot = (s: S): Shot => ({ done: false, takes: [], userEdited: false, ...s });
const takes = (prefix: string, n: number, kept: number): Take[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}-t${i + 1}`, clip: `${prefix.toUpperCase()}_T${i + 1}.mov`, durationSec: 6 + i, kept: i + 1 === kept }));

const SC = 'piece-dot-product';
const MR = 'piece-backprop';
const DS = 'piece-desk-setup';

// Dot product: 9 shots, 2 shot. Shot 01 has 4 takes with take 3 kept.
const dotProduct: Shot[] = [
  shot({ id: 'shot-sc-01', pieceId: SC, order: 1, group: 'Camera', framing: 'close-up', line: 'One picture makes the dot product click.', scriptBlockId: 'sb-sc-01', description: 'Face to camera, laptop edge in frame', location: 'Desk', done: true, takes: takes('sc01', 4, 3) }),
  shot({ id: 'shot-sc-02', pieceId: SC, order: 2, group: 'Camera', framing: 'medium', line: "Here's the problem it fixes.", scriptBlockId: 'sb-sc-02', description: 'Lean back, gesture at the screen', location: 'Desk', done: true, takes: takes('sc02', 1, 1) }),
  shot({ id: 'shot-sc-03', pieceId: SC, order: 3, group: 'Camera', framing: 'insert', line: 'Most of us memorise the formula and move on.', scriptBlockId: 'sb-sc-03', description: 'Hand writing the formula on paper', location: 'Desk' }),
  shot({ id: 'shot-sc-04', pieceId: SC, order: 4, group: 'Camera', framing: 'medium', line: 'So let me draw it instead.', scriptBlockId: 'sb-sc-04', description: 'Pick up the marker, look back at camera', location: 'Desk' }),
  shot({ id: 'shot-sc-05', pieceId: SC, order: 5, group: 'Camera', framing: 'close-up', line: 'It takes two arrows and a shadow.', scriptBlockId: 'sb-sc-05', description: 'Face to camera', location: 'Desk' }),
  shot({ id: 'shot-sc-06', pieceId: SC, order: 6, group: 'Camera', framing: 'wide', line: 'Now every similarity score is just a shadow.', scriptBlockId: 'sb-sc-06', description: 'Step back from the whiteboard, both arrows drawn', location: 'Whiteboard' }),
  shot({ id: 'shot-sc-07', pieceId: SC, order: 7, group: 'Screen recordings', framing: 'screen', line: 'Drag one arrow and watch the shadow.', scriptBlockId: 'sb-sc-07', description: 'Notebook, dragging one vector', location: 'Mac' }),
  shot({ id: 'shot-sc-08', pieceId: SC, order: 8, group: 'Screen recordings', framing: 'screen', line: 'The full notebook is in the pinned comment.', scriptBlockId: 'sb-sc-08', description: 'Notebook, top to bottom', location: 'Mac' }),
  shot({ id: 'shot-sc-09', pieceId: SC, order: 9, group: 'Screen recordings', framing: 'screen', line: 'Try it with two vectors of your own.', scriptBlockId: 'sb-sc-09', description: 'Two new vectors, the shadow moves', location: 'Mac' }),
];

// Backprop: everything filmed except the 2 B-roll shots.
const backprop: Shot[] = [
  shot({ id: 'shot-mr-01', pieceId: MR, order: 1, group: 'Camera', framing: 'close-up', line: 'I tried every backprop explanation on the internet.', scriptBlockId: 'sb-mr-01', description: 'Page of symbols, pen tapping', location: 'Desk', done: true, takes: takes('mr01', 3, 2) }),
  shot({ id: 'shot-mr-02', pieceId: MR, order: 2, group: 'Camera', framing: 'medium', line: 'This is the one that stuck.', scriptBlockId: 'sb-mr-02', description: 'Talking at the whiteboard', location: 'Whiteboard', done: true, takes: takes('mr02', 2, 2) }),
  shot({ id: 'shot-mr-03', pieceId: MR, order: 3, group: 'Camera', framing: 'insert', line: 'No calculus until the picture is clear.', scriptBlockId: 'sb-mr-04', description: 'Notebook, one neuron drawn', location: 'Desk', done: true, takes: takes('mr03', 1, 1) }),
  shot({ id: 'shot-mr-04', pieceId: MR, order: 4, group: 'Camera', framing: 'wide', line: 'And it ends in real code.', scriptBlockId: 'sb-mr-06', description: 'Sit down, open the laptop', location: 'Desk', done: true, takes: takes('mr04', 2, 1) }),
  shot({ id: 'shot-mr-05', pieceId: MR, order: 5, group: 'B-roll', framing: 'insert', line: 'Start with one neuron.', scriptBlockId: 'sb-mr-03', description: 'Pencil drawing a neuron, top-down', location: 'Desk' }),
  shot({ id: 'shot-mr-06', pieceId: MR, order: 6, group: 'B-roll', framing: 'wide', line: 'It takes twelve minutes.', scriptBlockId: 'sb-mr-05', description: 'Window light moving across the notebook', location: 'Desk' }),
];

const FRAMES = [
  'Before: wide from the door', 'Before: cable mess under the desk', 'Before: monitor on books', 'Before: chair and clutter',
  'After: wide from the door', 'After: cable tray, close', 'After: monitor arm', 'After: lamp on, evening',
  'After: desk mat and keyboard', 'After: plant and shelf', 'After: chair tucked in', 'Side by side: same angle',
];

const desk: Shot[] = FRAMES.map((description, i) =>
  shot({ id: `shot-ds-${String(i + 1).padStart(2, '0')}`, pieceId: DS, order: i + 1, group: 'Frames', framing: i % 4 === 0 ? 'wide' : 'insert', line: '', description, location: 'Desk' }),
);

export const shots: Shot[] = [...dotProduct, ...backprop, ...desk];
