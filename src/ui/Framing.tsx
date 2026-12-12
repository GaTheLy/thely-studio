import type { Shot } from '../domain/types';
import { Select } from './Form';

type Framing = Shot['framing'];

export const FRAMING_NAMES: Record<Framing, string> = { 'close-up': 'Close-up', medium: 'Medium', wide: 'Wide', insert: 'Insert', screen: 'Screen' };

/** A 24 × 16 diagram of the framing: how much of a person fills the frame, a hand insert, or a screen. */
export function FramingIcon({ framing }: { framing: Framing }) {
  const person = { 'close-up': { r: 5, cy: 10, body: 0 }, medium: { r: 3, cy: 7, body: 5 }, wide: { r: 1.5, cy: 8, body: 3 } } as const;
  return (
    <svg width="24" height="16" viewBox="0 0 24 16" aria-hidden className="shrink-0 text-ink-3">
      <rect x="0.5" y="0.5" width="23" height="15" rx="2" fill="none" stroke="currentColor" />
      {framing === 'insert' && <rect x="8" y="6" width="8" height="5" rx="1" fill="currentColor" />}
      {framing === 'screen' && <rect x="5" y="3" width="14" height="9" rx="1" fill="none" stroke="currentColor" />}
      {framing in person && (() => {
        const p = person[framing as keyof typeof person];
        return (
          <>
            <circle cx="12" cy={p.cy} r={p.r} fill="currentColor" />
            {p.body > 0 && <rect x={12 - p.body} y={p.cy + p.r + 0.5} width={p.body * 2} height={16 - p.cy - p.r} rx="1" fill="currentColor" />}
          </>
        );
      })()}
    </svg>
  );
}

/** The framing dropdown, drawn with its diagram. */
export function FramingSelect({ value, onChange, label }: { value: Framing; onChange: (f: Framing) => void; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <FramingIcon framing={value} />
      <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as Framing)}>
        {(Object.keys(FRAMING_NAMES) as Framing[]).map((f) => <option key={f} value={f}>{FRAMING_NAMES[f]}</option>)}
      </Select>
    </span>
  );
}
