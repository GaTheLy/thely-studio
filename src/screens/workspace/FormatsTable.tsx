import { PLATFORM_NAMES } from '../../domain/board';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { FORMAT_PLATFORMS } from '../../domain/ideas';
import type { ScriptStyle, Settings } from '../../domain/types';
import { Chip, FormatIcon, Select, Table, Td, Text, Th, Toggle, Tr } from '../../ui';
import { DurationBasis, DurationInputs } from './DurationsTable';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];
const STYLES: Record<ScriptStyle, string> = { doc: 'Doc', 'two-column': 'Two columns', timed: 'Timed', none: 'No script' };

/**
 * One row per format: how long it takes you (the planner places shoot and edit days with it) and
 * what a new piece of it starts with (where it goes, script style, shot list). A piece can still
 * change any of these.
 */
export function FormatsTable({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const time = (f: Format, patch: Partial<Settings['durations'][Format]>) => onChange({ durations: { ...settings.durations, [f]: { ...settings.durations[f], ...patch } } });
  const start = (f: Format, patch: Partial<Settings['templates'][Format]>) => onChange({ templates: { ...settings.templates, [f]: { ...settings.templates[f], ...patch } } });

  return (
    <Table label="Formats" head={<><Th>Format</Th><Th>Time it takes you</Th><Th>Goes to</Th><Th>Script</Th><Th>Shot list</Th></>}>
      {FORMATS.map((f) => {
        const t = settings.templates[f];
        const more = FORMAT_PLATFORMS[f].filter((p) => !t.platforms.includes(p));
        return (
          <Tr key={f}>
            <Td><span className="flex items-center gap-2 pt-2"><FormatIcon format={f} /><Text as="span" variant="small">{FORMAT_NAMES[f]}</Text></span></Td>
            <Td>
              <div className="flex flex-col gap-1">
                <DurationInputs format={f} value={settings.durations[f]} onChange={(patch) => time(f, patch)} />
                <span><DurationBasis basedOn={settings.durations[f].basedOn} /></span>
              </div>
            </Td>
            <Td>
              <div className="flex flex-col gap-1.5 pt-1">
                <div className="flex flex-wrap gap-1">
                  {t.platforms.map((p) => <Chip key={p} onRemove={t.platforms.length > 1 ? () => start(f, { platforms: t.platforms.filter((x) => x !== p) }) : undefined}>{PLATFORM_NAMES[p]}</Chip>)}
                </div>
                {more.length > 0 && (
                  <div className="w-28">
                    <Select aria-label={`Add a platform to ${FORMAT_NAMES[f]}`} value="" onChange={(e) => { const p = more.find((x) => x === e.target.value); if (p) start(f, { platforms: [...t.platforms, p] }); }}>
                      <option value="">Add…</option>
                      {more.map((p) => <option key={p} value={p}>{PLATFORM_NAMES[p]}</option>)}
                    </Select>
                  </div>
                )}
              </div>
            </Td>
            <Td>
              <div className="w-32">
                <Select aria-label={`Script style for ${FORMAT_NAMES[f]}`} value={t.scriptStyle} onChange={(e) => start(f, { scriptStyle: e.target.value as ScriptStyle })}>
                  {(Object.keys(STYLES) as ScriptStyle[]).map((s) => <option key={s} value={s}>{STYLES[s]}</option>)}
                </Select>
              </div>
            </Td>
            <Td><span className="block pt-2"><Toggle label={<span className="sr-only">Shot list for {FORMAT_NAMES[f]}</span>} checked={t.shotList} onChange={() => start(f, { shotList: !t.shotList })} /></span></Td>
          </Tr>
        );
      })}
    </Table>
  );
}
