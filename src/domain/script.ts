import { isTimecode } from './time';
import type { ScriptBlock } from './types';

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

const toSeconds = (t: string) => {
  const [m, s] = t.split(':').map(Number);
  return (m ?? 0) * 60 + (s ?? 0);
};
const toTimecode = (sec: number) => {
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Fills unpinned times from word counts at `wps` words per second. Pinned times
 * stay as typed, and later estimates continue from them. Headings get no time.
 */
export function estimateTimes(blocks: ScriptBlock[], wps: number): ScriptBlock[] {
  let clock = 0;
  return blocks.map((b) => {
    if (b.section && !b.audio.trim()) return b;
    const pinned = b.time?.pinned && isTimecode(b.time.value);
    const start = pinned && b.time ? toSeconds(b.time.value) : clock;
    clock = start + wordCount(b.audio) / wps;
    return pinned ? b : { ...b, time: { value: toTimecode(start), pinned: false } };
  });
}

/** Read-aloud length of a script, as a timecode. */
export const readAloud = (blocks: ScriptBlock[], wps: number) => toTimecode(blocks.reduce((s, b) => s + wordCount(b.audio), 0) / wps);
