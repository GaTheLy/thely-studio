import type { Find, Topic } from '../../../domain/types';

export const topics: Topic[] = [
  { id: 'topic-remote', name: 'Remote work habits', shortName: 'Remote work', sources: ['r/WorkFromHome', 'r/digitalnomad', 'Remote Weekly'], newToday: 8 },
  { id: 'topic-desk', name: 'Desks on a budget', shortName: 'Desk', sources: ['r/battlestations', 'r/malelivingspace', 'Wirecutter'], newToday: 6 },
  { id: 'topic-focus', name: 'Focus and attention', shortName: 'Focus', sources: ['r/productivity', 'Cal Newport blog'], newToday: 3 },
  { id: 'topic-tools', name: 'Calendar and note tools', shortName: 'Tools', sources: ['The Verge', 'r/ObsidianMD', 'r/Notion'], newToday: 4 },
];

const T = '2026-12-12T07:00';
const topicName = (id: string) => topics.find((t) => t.id === id)?.name ?? '';
const inTopic = (id: string) => `In ${topicName(id)}, one of your topics`;

/** [topicId, source, title, public count note?] */
type Row = [string, string, string, string?];

// 21 new this morning: the first three are the ones shown on Ideas.
const today: Row[] = [
  ['topic-remote', 'r/WorkFromHome', 'People who tried a four-day week, and what changed', '400 upvotes in a day'],
  ['topic-desk', 'r/battlestations', "A desk under $300 that doesn't look cheap"],
  ['topic-tools', 'The Verge', 'Calendar apps add automatic scheduling'],
  ['topic-remote', 'r/WorkFromHome', 'How do you stop working when your office is your bedroom?', '212 upvotes in a day'],
  ['topic-remote', 'r/digitalnomad', 'Six months working from a different city each month'],
  ['topic-remote', 'Remote Weekly', 'Async stand-ups, one year later'],
  ['topic-remote', 'r/WorkFromHome', 'My lunch break rule that fixed my afternoons'],
  ['topic-remote', 'r/WorkFromHome', 'Do you dress for work at home?', '150 upvotes in a day'],
  ['topic-remote', 'Remote Weekly', 'The quiet hours policy at a 40-person company'],
  ['topic-remote', 'r/digitalnomad', 'Coworking day passes, ranked by a frequent user'],
  ['topic-desk', 'r/battlestations', 'Monitor arm or riser? Long thread with photos', '320 upvotes in a day'],
  ['topic-desk', 'Wirecutter', 'The best cheap office chairs this year'],
  ['topic-desk', 'r/malelivingspace', 'A corner desk in a studio flat'],
  ['topic-desk', 'r/battlestations', 'Cable trays from a hardware store'],
  ['topic-desk', 'r/battlestations', 'Lighting a desk for video calls on a budget'],
  ['topic-focus', 'r/productivity', 'Phone in another room: a 30-day log'],
  ['topic-focus', 'Cal Newport blog', 'Notes on slow productivity, a year in'],
  ['topic-focus', 'r/productivity', 'Single-tasking with a paper list'],
  ['topic-tools', 'r/ObsidianMD', 'Daily notes templates people actually keep using'],
  ['topic-tools', 'r/Notion', 'Moving a team wiki out of Notion'],
  ['topic-tools', 'The Verge', 'Note apps add meeting transcription'],
];

// 37 older finds still in the inbox.
const older: Row[] = [
  ['topic-remote', 'r/WorkFromHome', 'Standing meetings, but remote'],
  ['topic-remote', 'Remote Weekly', 'Writing a team handbook in a week'],
  ['topic-remote', 'r/digitalnomad', 'Time zones: overlapping two hours is enough'],
  ['topic-remote', 'r/WorkFromHome', 'Walking pads, six months in'],
  ['topic-remote', 'Remote Weekly', 'No-meeting Wednesdays, measured'],
  ['topic-remote', 'r/WorkFromHome', 'The commute you build yourself'],
  ['topic-remote', 'r/digitalnomad', 'Packing a work bag for one week away'],
  ['topic-remote', 'Remote Weekly', 'How remote teams onboard new people'],
  ['topic-remote', 'r/WorkFromHome', 'Ending the day with a shutdown list'],
  ['topic-remote', 'r/WorkFromHome', 'Sharing a home office with a partner'],
  ['topic-desk', 'r/battlestations', 'Before and after: a rented flat desk'],
  ['topic-desk', 'Wirecutter', 'Desk lamps that are kind to your eyes'],
  ['topic-desk', 'r/battlestations', 'One monitor or two, again'],
  ['topic-desk', 'r/malelivingspace', 'A fold-away desk for small rooms'],
  ['topic-desk', 'r/battlestations', 'Desk mats that survive coffee'],
  ['topic-desk', 'Wirecutter', 'Budget webcams compared'],
  ['topic-desk', 'r/battlestations', 'A secondhand desk restored'],
  ['topic-desk', 'r/battlestations', 'Plants that live on a desk'],
  ['topic-desk', 'r/malelivingspace', 'Hiding a desk in a living room'],
  ['topic-focus', 'r/productivity', 'Timeboxing with a kitchen timer'],
  ['topic-focus', 'Cal Newport blog', 'The case for fewer projects'],
  ['topic-focus', 'r/productivity', 'Grey-scale phone experiments'],
  ['topic-focus', 'r/productivity', 'Music for focus: does it help?'],
  ['topic-focus', 'Cal Newport blog', 'Weekly planning in 20 minutes'],
  ['topic-focus', 'r/productivity', 'Email twice a day, a month later'],
  ['topic-focus', 'r/productivity', 'Morning pages, honestly'],
  ['topic-focus', 'r/productivity', 'Saying no without guilt'],
  ['topic-focus', 'Cal Newport blog', 'Deep work hours for parents'],
  ['topic-tools', 'r/ObsidianMD', 'Obsidian sync options compared'],
  ['topic-tools', 'r/Notion', 'Notion templates for content calendars'],
  ['topic-tools', 'The Verge', 'Shortcuts gets new automation triggers'],
  ['topic-tools', 'r/ObsidianMD', 'Plugins worth keeping after a year'],
  ['topic-tools', 'r/Notion', 'Databases vs pages for a reading list'],
  ['topic-tools', 'The Verge', 'Browser tab managers are back'],
  ['topic-tools', 'r/ObsidianMD', 'Linking notes without a system'],
  ['topic-tools', 'The Verge', 'Calendar sharing across apps finally works'],
  ['topic-tools', 'r/Notion', 'Moving from Notion to plain files'],
];

const WHY: Record<number, string> = {
  1: 'Your desk posts got 3x the saves of everything else this month',
  2: 'New in Calendar and note tools, one of your topics',
};
const TODAY_IDS: Record<number, string> = { 0: 'find-four-day', 1: 'find-desk-300', 2: 'find-calendar-auto' };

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
