import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import type { BrandVoice, Settings, VoiceReference } from '../../domain/types';
import { defaultWpsForLanguage, isIndonesianLanguage } from '../../domain/workspace';
import { useChooseReferenceFile, useUpdateSettings } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { AgentCaret, Button, EditableText, ListGroup, Section, Text } from '../../ui';
import { TagEditor } from './TagEditor';

const MAX_REFERENCES = 3;

/** Who it's for, how you sound, default language & register, up to 3 reference docs, and words you never use. */
export function VoiceSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const pickFile = useChooseReferenceFile();
  const toast = useToast();
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const v = settings.voice;
  const save = (patch: Partial<BrandVoice>) => update.mutate({ voice: { ...v, ...patch, author: 'user' } });

  const lang = v.language ?? 'auto';
  const isId = isIndonesianLanguage(lang);
  const isEn = lang === 'en';
  const isAuto = !isId && !isEn;

  // Combine attached references with any legacy pasted samples for display.
  const refs: VoiceReference[] = v.references ?? (v.samples ?? []).map((text, i) => ({
    id: `sample-${i}`,
    name: `Pasted sample ${i + 1}`,
    text,
    kind: 'paste' as const,
  }));

  const saveRefs = (next: VoiceReference[]) => save({ references: next.slice(0, MAX_REFERENCES), samples: undefined });

  const setLanguage = (language: 'auto' | 'id' | 'en') => {
    update.mutate({
      voice: { ...v, language, author: 'user' },
      ...(language === 'auto' ? {} : { readingWordsPerSecond: defaultWpsForLanguage(language) }),
    });
  };

  const attachFile = () => {
    pickFile.mutate(undefined, {
      onSuccess: (file) => {
        if (!file) return;
        const entry: VoiceReference = {
          id: `ref-${Date.now()}`,
          name: file.name,
          text: file.text,
          kind: 'file',
        };
        saveRefs([...refs, entry]);
        toast({ text: `Attached "${file.name}" as a voice reference.` });
      },
      onError: (err) => {
        toast({ text: err instanceof Error ? err.message : "Couldn't read that file." });
      },
    });
  };

  const addPasted = () => {
    const clean = pasteText.trim();
    if (!clean) return;
    const entry: VoiceReference = {
      id: `ref-${Date.now()}`,
      name: `Pasted sample ${refs.length + 1}`,
      text: clean.slice(0, 3000),
      kind: 'paste',
    };
    saveRefs([...refs, entry]);
    setPasteText('');
    setPasting(false);
  };

  return (
    <div className="flex flex-col gap-8">
      {v.author === 'agent' && (
        <div className="flex items-center gap-1.5">
          <AgentCaret />
          <Text variant="small" tone="secondary">{v.basedOn ? `Drafted by the agent from ${v.basedOn} of your posts.` : 'Starting guess, adjusts after your first 3 pieces.'} Change anything; once you do, it's yours.</Text>
        </div>
      )}

      <Section title="Default language">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={isAuto ? 'primary' : 'default'} onClick={() => setLanguage('auto')}>
            Auto (match my prompt)
          </Button>
          <Button size="sm" variant={isId ? 'primary' : 'default'} onClick={() => setLanguage('id')}>
            Bahasa Indonesia
          </Button>
          <Button size="sm" variant={isEn ? 'primary' : 'default'} onClick={() => setLanguage('en')}>
            English
          </Button>
          <Text variant="caption" tone="muted" mono>
            Pace: {settings.readingWordsPerSecond} words/sec
          </Text>
        </div>
        <Text variant="caption" tone="muted">
          You never need to change this to switch languages — just ask the agent in English or Bahasa Indonesia anytime and it switches automatically.
        </Text>
      </Section>

      <Section title="Speaking register">
        <EditableText
          label="Speaking register"
          size="reading"
          value={v.register ?? ''}
          placeholder={isId ? 'e.g. Bahasa Indonesia santai (aku/kamu, istilah tech Inggris)' : 'e.g. Conversational, direct, no corporate jargon'}
          onCommit={(register) => save({ register: register.trim() || undefined })}
        />
      </Section>

      <Section title="Who it's for">
        <EditableText label="Who it's for" size="reading" multiline value={v.audience} placeholder="The people you make this for, in a sentence" onCommit={(audience) => save({ audience })} />
      </Section>

      <Section title="How you sound">
        {v.rules.length > 0 && (
          <ListGroup>
            {v.rules.map((r, i) => (
              <div key={`${i}-${r}`} className="flex items-start gap-3">
                <Text as="span" variant="small" tone="muted" mono>{i + 1}</Text>
                <div className="flex-1"><EditableText label={`Rule ${i + 1}`} value={r} onCommit={(t) => save({ rules: t.trim() ? v.rules.map((x, j) => (j === i ? t : x)) : v.rules.filter((_, j) => j !== i) })} /></div>
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove rule ${i + 1}`} onClick={() => save({ rules: v.rules.filter((_, j) => j !== i) })} />
              </div>
            ))}
          </ListGroup>
        )}
        <div><Button size="sm" icon={Plus} onClick={() => save({ rules: [...v.rules, 'New rule, edit me'] })}>Add a rule</Button></div>
      </Section>

      <Section title={`Voice references (${refs.length}/${MAX_REFERENCES})`}>
        <Text variant="caption" tone="muted">
          Attach 1–3 past scripts, captions, or YouTube/CapCut subtitle files (.txt, .md, .srt, .vtt, .docx, .rtf). CDE extracts your spoken words so the agent matches your real cadence.
        </Text>
        {refs.length > 0 && (
          <ListGroup>
            {refs.map((ref) => (
              <div key={ref.id} className="flex items-start gap-3">
                <FileText className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Text as="span" variant="small">{ref.name}</Text>
                    <Text as="span" variant="caption" tone="faint" mono>{ref.text.length} chars</Text>
                  </div>
                  <div className="line-clamp-2"><Text variant="caption" tone="muted">{ref.text}</Text></div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  aria-label={`Remove ${ref.name}`}
                  onClick={() => saveRefs(refs.filter((x) => x.id !== ref.id))}
                />
              </div>
            ))}
          </ListGroup>
        )}
        {refs.length < MAX_REFERENCES && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" icon={Upload} disabled={pickFile.isPending} onClick={attachFile}>
              {pickFile.isPending ? 'Reading…' : 'Attach reference file'}
            </Button>
            {!pasting && (
              <Button size="sm" variant="ghost" icon={Plus} onClick={() => setPasting(true)}>
                Or paste text
              </Button>
            )}
          </div>
        )}
        {pasting && refs.length < MAX_REFERENCES && (
          <div className="flex flex-col gap-2">
            <textarea
              rows={4}
              aria-label="Paste a voice reference"
              placeholder="Paste a script intro, newsletter excerpt, or caption you wrote..."
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              className="w-full rounded-sm border border-line bg-surface p-2 text-small text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
            />
            <div className="flex gap-2">
              <Button size="sm" variant="primary" disabled={!pasteText.trim()} onClick={addPasted}>Save reference</Button>
              <Button size="sm" variant="ghost" onClick={() => { setPasting(false); setPasteText(''); }}>Cancel</Button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Words you never use">
        <TagEditor items={v.avoid} label="Add a word you never use" addLabel="Add" placeholder="game-changer" onChange={(avoid) => save({ avoid })} />
      </Section>
    </div>
  );
}
