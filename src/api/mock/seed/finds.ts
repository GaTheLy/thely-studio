import type { Find, Topic } from '../../../domain/types';

export const topics: Topic[] = [
  { id: 'topic-engineer', name: 'Life as an AI engineer', shortName: 'Engineer life', sources: ['r/cscareerquestions', 'r/MachineLearning', 'Engineer Notes Weekly'], newToday: 8 },
  { id: 'topic-math', name: 'Math for machine learning', shortName: 'Math', sources: ['r/learnmath', 'r/math', 'r/learnmachinelearning'], newToday: 6 },
  { id: 'topic-academy', name: 'Apple Developer Academy', shortName: 'Academy', sources: ['r/swift', 'r/iOSProgramming'], newToday: 3 },
  { id: 'topic-ai', name: 'AI and machine learning', shortName: 'AI', sources: ['Hacker News', 'r/LocalLLaMA', 'Small Models Weekly'], newToday: 4 },
];

const T = '2026-12-12T07:00';
const topicName = (id: string) => topics.find((t) => t.id === id)?.name ?? '';
const inTopic = (id: string) => `In ${topicName(id)}, one of your topics`;

/** [topicId, source, title, public count note?] */
type Row = [string, string, string, string?];

// 21 new this morning: the first three are the ones shown on Ideas.
const today: Row[] = [
  ['topic-engineer', 'r/cscareerquestions', 'What does your week as an AI engineer really look like?', '400 upvotes in a day'],
  ['topic-math', 'r/learnmath', 'Eigenvectors, explained in six drawings'],
  ['topic-ai', 'Hacker News', 'A 3B model that runs on a laptop with no internet'],
  ['topic-engineer', 'r/MachineLearning', 'How do you explain a model to someone who only wants a yes or no?', '212 upvotes in a day'],
  ['topic-engineer', 'r/MachineLearning', 'Six months of keeping a failed-experiments log'],
  ['topic-engineer', 'Engineer Notes Weekly', 'Code review for notebooks, one year later'],
  ['topic-engineer', 'r/cscareerquestions', 'The checklist that fixed my Monday deploys'],
  ['topic-engineer', 'r/cscareerquestions', 'Do you still write tests for training code?', '150 upvotes in a day'],
  ['topic-engineer', 'Engineer Notes Weekly', 'A no-new-models month at a small team'],
  ['topic-engineer', 'r/MachineLearning', 'Experiment trackers, ranked by a tired user'],
  ['topic-math', 'r/learnmachinelearning', 'Math first or code first? Long thread with examples', '320 upvotes in a day'],
  ['topic-math', 'r/math', 'Good free books for linear algebra this year'],
  ['topic-math', 'r/learnmath', 'Why the determinant is an area'],
  ['topic-math', 'r/learnmath', 'Drawing gradients by hand'],
  ['topic-math', 'r/learnmath', 'Bayes with coloured squares instead of formulas'],
  ['topic-academy', 'r/swift', 'Preparing for the Academy: a 30-day log'],
  ['topic-academy', 'r/iOSProgramming', 'Notes on learning by challenge, a year in'],
  ['topic-academy', 'r/swift', 'Pair programming your first SwiftUI app'],
  ['topic-ai', 'r/LocalLLaMA', 'Prompt templates people actually keep using'],
  ['topic-ai', 'r/LocalLLaMA', 'Moving a side project to a local model'],
  ['topic-ai', 'Small Models Weekly', 'On-device speech recognition gets smaller'],
];

// 37 older finds still in Finds.
const older: Row[] = [
  ['topic-engineer', 'r/MachineLearning', 'Stand-ups when every run takes six hours'],
  ['topic-engineer', 'Engineer Notes Weekly', 'Writing a model card in an hour'],
  ['topic-engineer', 'r/cscareerquestions', 'From software engineer to AI engineer, what changed'],
  ['topic-engineer', 'r/MachineLearning', 'Labelling your own data for a day'],
  ['topic-engineer', 'Engineer Notes Weekly', 'No-training Fridays, measured'],
  ['topic-engineer', 'r/cscareerquestions', 'The portfolio project that got questions'],
  ['topic-engineer', 'r/MachineLearning', 'What to pack for your first ML conference'],
  ['topic-engineer', 'Engineer Notes Weekly', 'How small teams onboard ML engineers'],
  ['topic-engineer', 'r/MachineLearning', 'Ending the day with an experiment note'],
  ['topic-engineer', 'r/cscareerquestions', 'Sharing a GPU with your whole team'],
  ['topic-math', 'r/learnmath', 'Before and after: my linear algebra notes'],
  ['topic-math', 'r/math', 'Proofs that are kind to beginners'],
  ['topic-math', 'r/learnmath', 'Rows or columns, again'],
  ['topic-math', 'r/learnmachinelearning', 'Matrix shapes without tears'],
  ['topic-math', 'r/learnmath', 'Flashcards that survived finals'],
  ['topic-math', 'r/math', 'Visual proofs, compared'],
  ['topic-math', 'r/learnmath', 'Relearning calculus at work'],
  ['topic-math', 'r/learnmath', 'A chain rule picture that helped'],
  ['topic-math', 'r/learnmachinelearning', 'Hiding the hard math in a good plot'],
  ['topic-academy', 'r/swift', 'Timeboxing a prototype with a kitchen timer'],
  ['topic-academy', 'r/iOSProgramming', 'The case for a smaller first app'],
  ['topic-academy', 'r/swift', 'Accessibility from day one'],
  ['topic-academy', 'r/swift', 'Designers and developers at one table'],
  ['topic-academy', 'r/iOSProgramming', 'Weekly critique in 20 minutes'],
  ['topic-academy', 'r/swift', 'Interviewing users twice a week, a month later'],
  ['topic-academy', 'r/swift', 'Learning Swift, honestly'],
  ['topic-academy', 'r/swift', 'Saying no to one more feature'],
  ['topic-academy', 'r/iOSProgramming', 'Presenting an app in three minutes'],
  ['topic-ai', 'r/LocalLLaMA', 'Quantisation options compared'],
  ['topic-ai', 'Small Models Weekly', 'Fine-tuning on a single laptop'],
  ['topic-ai', 'Hacker News', 'Agents that ask before they act'],
  ['topic-ai', 'r/LocalLLaMA', 'Evals worth keeping after a year'],
  ['topic-ai', 'Hacker News', 'Vector search or plain search for notes'],
  ['topic-ai', 'Small Models Weekly', 'Tokenisers are interesting again'],
  ['topic-ai', 'r/LocalLLaMA', 'Running a model on an old Mac'],
  ['topic-ai', 'Hacker News', 'Reading papers with a friend'],
  ['topic-ai', 'r/LocalLLaMA', 'Moving from the cloud to plain files'],
];

const WHY: Record<number, string> = {
  1: 'Your math posts got 3x the saves of everything else this month',
  2: 'New in AI and machine learning, one of your topics',
};
const TODAY_IDS: Record<number, string> = { 0: 'find-engineer-week', 1: 'find-eigenvectors', 2: 'find-small-models' };

export const finds: Find[] = [
  ...today.map(([topicId, source, title, count], i): Find => ({
    id: TODAY_IDS[i] ?? `find-today-${i}`,
    topicId,
    kind: 'find',
    source,
    title,
    why: WHY[i] ?? (count ? `${inTopic(topicId)} · ${count}` : inTopic(topicId)),
    savedAt: T,
  })),
  ...older.map(([topicId, source, title], i): Find => ({
    id: `find-older-${i}`,
    topicId,
    kind: 'find',
    source,
    title,
    why: inTopic(topicId),
    savedAt: `2026-12-${String(11 - (i % 10)).padStart(2, '0')}T07:00`,
  })),
];
