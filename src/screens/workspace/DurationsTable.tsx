import { FORMAT_NAMES, type Format } from '../../domain/format';
import type { Settings } from '../../domain/types';
import { Chip, FormatIcon, Input, Table, Td, Text, Th, Tr } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];
const GUESS = 'Starting guess, adjusts after your first 3 pieces';

/** How long each format takes, and over how many days. Rows without history say they're a starting guess. */
export function DurationsTable({ durations, onChange }: { durations: Settings['durations']; onChange: (next: Settings['durations']) => void }) {
  const set = (f: Format, patch: Partial<Settings['durations'][Format]>) => onChange({ ...durations, [f]: { ...durations[f], ...patch } });
  const num = (raw: string, min: number) => {
    const n = Number(raw);
    return Number.isFinite(n) && n >= min ? n : undefined;
  };
  return (
    <Table label="How long things take" head={<><Th>Format</Th><Th>Time</Th><Th>Spread over</Th><Th>Based on</Th></>}>
      {FORMATS.map((f) => {
        const d = durations[f];
        return (
          <Tr key={f}>
            <Td><span className="flex items-center gap-2 pt-2"><FormatIcon format={f} /><Text as="span" variant="small">{FORMAT_NAMES[f]}</Text></span></Td>
            <Td>
              <span className="flex items-center gap-2">
                <span className="w-18"><Input key={`${f}-h-${d.hours}`} inputMode="decimal" aria-label={`Hours for a ${FORMAT_NAMES[f].toLowerCase()}`} defaultValue={d.hours} onBlur={(e) => { const n = num(e.target.value, 0.5); if (n !== undefined && n !== d.hours) set(f, { hours: n }); }} /></span>
                <Text as="span" variant="caption" tone="muted">h</Text>
              </span>
            </Td>
            <Td>
              <span className="flex items-center gap-2">
                <span className="w-18"><Input key={`${f}-d-${d.spreadDays}`} inputMode="numeric" aria-label={`Days a ${FORMAT_NAMES[f].toLowerCase()} is spread over`} defaultValue={d.spreadDays} onBlur={(e) => { const n = num(e.target.value, 1); if (n !== undefined && n !== d.spreadDays) set(f, { spreadDays: Math.round(n) }); }} /></span>
                <Text as="span" variant="caption" tone="muted">{d.spreadDays === 1 ? 'day' : 'days'}</Text>
              </span>
            </Td>
            <Td><span className="block pt-2">{d.basedOn === null ? <span title={GUESS}><Chip>Starting guess</Chip></span> : <Text as="span" variant="caption" tone="muted" mono>{d.basedOn} {d.basedOn === 1 ? 'piece' : 'pieces'}</Text>}</span></Td>
          </Tr>
        );
      })}
    </Table>
  );
}
