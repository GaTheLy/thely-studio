import { PLATFORM_NAMES } from '../../domain/board';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import type { Platform, ScriptStyle, Settings } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
import { Chip, FormatIcon, Section, Select, Table, Td, Text, Th, Toggle, Tr } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];
const STYLES: Record<ScriptStyle, string> = { doc: 'Doc', 'two-column': 'Two columns', timed: 'Timed', none: 'No script' };

/** What a new piece of each format starts with. Each piece can still switch style. */
export function TemplatesTab({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const set = (f: Format, patch: Partial<Settings['templates'][Format]>) => update.mutate({ templates: { ...settings.templates, [f]: { ...settings.templates[f], ...patch } } });
  return (
    <div className="flex max-w-ideas flex-col gap-6">
      <Section title="Templates">
        <Text variant="small" tone="muted">What a new piece starts with. Each piece can still switch style, and nothing you wrote is lost.</Text>
        <Table label="Templates" head={<><Th>Template</Th><Th>Platforms</Th><Th>Script style</Th><Th>Shot list</Th><Th>Times</Th></>}>
          {FORMATS.map((f) => {
            const t = settings.templates[f];
            const missing = (Object.keys(PLATFORM_NAMES) as Platform[]).filter((p) => !t.platforms.includes(p));
            return (
              <Tr key={f}>
                <Td><span className="flex items-center gap-2 pt-2"><FormatIcon format={f} /><Text as="span" variant="small">{FORMAT_NAMES[f]}</Text></span></Td>
                <Td>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap gap-1">
                      {t.platforms.map((p) => <Chip key={p} onRemove={t.platforms.length > 1 ? () => set(f, { platforms: t.platforms.filter((x) => x !== p) }) : undefined}>{PLATFORM_NAMES[p]}</Chip>)}
                    </div>
                    {missing.length > 0 && (
                      <div className="w-32">
                        <Select aria-label={`Add a platform to ${FORMAT_NAMES[f]}`} value="" onChange={(e) => e.target.value && set(f, { platforms: [...t.platforms, e.target.value as Platform] })}>
                          <option value="">Add…</option>
                          {missing.map((p) => <option key={p} value={p}>{PLATFORM_NAMES[p]}</option>)}
                        </Select>
                      </div>
                    )}
                  </div>
                </Td>
                <Td>
                  <div className="w-36">
                    <Select aria-label={`Script style for ${FORMAT_NAMES[f]}`} value={t.scriptStyle} onChange={(e) => set(f, { scriptStyle: e.target.value as ScriptStyle })}>
                      {(Object.keys(STYLES) as ScriptStyle[]).map((s) => <option key={s} value={s}>{STYLES[s]}</option>)}
                    </Select>
                  </div>
                </Td>
                <Td><span className="block pt-2"><Toggle label={<span className="sr-only">Shot list for {FORMAT_NAMES[f]}</span>} checked={t.shotList} onChange={() => set(f, { shotList: !t.shotList })} /></span></Td>
                <Td>
                  <div className="w-32">
                    <Select aria-label={`Times for ${FORMAT_NAMES[f]}`} value={t.times} onChange={(e) => set(f, { times: e.target.value as 'estimated' | 'off' })}>
                      <option value="estimated">Estimated</option>
                      <option value="off">Off</option>
                    </Select>
                  </div>
                </Td>
              </Tr>
            );
          })}
        </Table>
      </Section>
    </div>
  );
}
