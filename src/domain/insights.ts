import { addDays, datePart, timePart } from './dates';
import type { Db, ID, Insight, ISODate, Output, Result } from './types';

/** Fewer outputs with numbers than this and "What's working" shows its empty state. */
export const INSIGHTS_MIN_RESULTS = 5;
const MIN_GROUP = 3;

const ratioText = (r: number) => (Math.round(r) === 2 ? 'twice' : `${Math.round(r)}x`);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = Math.round;

/**
 * Patterns from numbers the creator typed in, over the last 30 days. Each insight
 * names its basis. Nothing here reads comments or analytics CDE doesn't have.
 */
export function insights(db: Db, today: ISODate): Insight[] {
  const since = addDays(today, -30);
  const outputs = Object.values(db.outputs).filter((o) => o.scheduledAt && datePart(o.scheduledAt) >= since && datePart(o.scheduledAt) <= today);
  const withResult = outputs.flatMap((o) => {
    const r = db.results[o.id];
    return r ? [{ o, r }] : [];
  });
  if (withResult.length < INSIGHTS_MIN_RESULTS) return [];

  const out: Insight[] = [];
  const topic = topicSaves(db, withResult);
  if (topic) out.push(topic);
  const vertical = reelsVsTiktok(withResult);
  if (vertical) out.push(vertical);
  const linkedin = linkedinMornings(withResult);
  if (linkedin) out.push(linkedin);
  return out;
}

type Pair = { o: Output; r: Result };

function topicSaves(db: Db, rows: Pair[]): Insight | undefined {
  const savesByPiece = new Map<ID, number>();
  for (const { o, r } of rows) savesByPiece.set(o.pieceId, (savesByPiece.get(o.pieceId) ?? 0) + (r.saves ?? 0));
  let best: Insight | undefined;
  let bestRatio = 2;
  for (const t of Object.values(db.topics)) {
    const inTopic = [...savesByPiece].filter(([id]) => db.pieces[id]?.topicId === t.id).map(([, s]) => s);
    const others = [...savesByPiece].filter(([id]) => db.pieces[id]?.topicId !== t.id).map(([, s]) => s);
    if (inTopic.length < MIN_GROUP || others.length < MIN_GROUP) continue;
    const ratio = avg(inTopic) / Math.max(avg(others), 1);
    if (ratio < bestRatio) continue;
    bestRatio = ratio;
    const name = t.shortName.toLowerCase();
    best = {
      id: `insight-topic-${t.id}`,
      title: `${t.shortName} posts get ${ratioText(ratio)} the saves`,
      basis: `${inTopic.length} ${name} posts, ${others.length} others`,
      bars: [
        { label: t.shortName, value: round(avg(inTopic)), strong: true },
        { label: 'Others', value: round(avg(others)), strong: false },
      ],
      action: { label: `Make more ${name} posts`, to: '/ideas' },
    };
  }
  return best;
}

function reelsVsTiktok(rows: Pair[]): Insight | undefined {
  const by = (p: Output['platform']) => new Map(rows.filter(({ o }) => o.platform === p).map(({ o, r }) => [o.pieceId, r]));
  const reels = by('reels');
  const tiktok = by('tiktok');
  const both = [...reels.keys()].filter((id) => tiktok.has(id));
  if (both.length < MIN_GROUP) return undefined;
  const sum = (m: Map<ID, Result>, k: 'saves' | 'views') => both.reduce((s, id) => s + (m.get(id)?.[k] ?? 0), 0);
  const [rs, ts, rv, tv] = [sum(reels, 'saves'), sum(tiktok, 'saves'), sum(reels, 'views'), sum(tiktok, 'views')];
  if (!(rs > ts && tv > rv)) return undefined;
  return {
    id: 'insight-reels-tiktok',
    title: 'Reels gets the saves, TikTok gets the views',
    basis: `${both.length} vertical videos`,
    bars: [
      { label: 'Reels saves', value: rs, strong: true },
      { label: 'TikTok saves', value: ts, strong: false },
      { label: 'TikTok views', value: tv, strong: true },
      { label: 'Reels views', value: rv, strong: false },
    ],
  };
}

function linkedinMornings(rows: Pair[]): Insight | undefined {
  const li = rows.filter(({ o }) => o.platform === 'linkedin' && o.scheduledAt);
  const early = li.filter(({ o }) => o.scheduledAt && timePart(o.scheduledAt) < '09:00').map(({ r }) => r.comments ?? 0);
  const late = li.filter(({ o }) => o.scheduledAt && timePart(o.scheduledAt) >= '09:00').map(({ r }) => r.comments ?? 0);
  if (early.length < MIN_GROUP || late.length < MIN_GROUP) return undefined;
  const ratio = avg(early) / Math.max(avg(late), 1);
  if (ratio < 1.5) return undefined;
  return {
    id: 'insight-linkedin-morning',
    title: `LinkedIn before 9:00 gets ${ratioText(ratio)} the comments`,
    basis: `${early.length} posts before 9:00, ${late.length} after`,
    bars: [
      { label: 'Before 9:00', value: round(avg(early)), strong: true },
      { label: 'After 9:00', value: round(avg(late)), strong: false },
    ],
    action: { label: 'Schedule LinkedIn at 08:30', to: '/workspace/planning' },
  };
}
