import { Plus, Trash2 } from 'lucide-react';
import type { BrandVoice, Settings } from '../../domain/types';
import { defaultWpsForLanguage, isIndonesianLanguage } from '../../domain/workspace';
import { useUpdateSettings } from '../../hooks/useDb';
import { AgentCaret, Button, EditableText, ListGroup, Section, Text } from '../../ui';
import { TagEditor } from './TagEditor';

/** Who it's for, how you sound, language & register, samples, and words you never use. */
export function VoiceSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const v = settings.voice;
  const save = (patch: Partial<BrandVoice>) => update.mutate({ voice: { ...v, ...patch, author: 'user' } });
  const isId = isIndonesianLanguage(v.language);
  const samples = v.samples ?? [];

  const setLanguage = (language: 'id' | 'en') => {
    update.mutate({
      voice: { ...v, language, author: 'user' },
      readingWordsPerSecond: defaultWpsForLanguage(language),
    });
  };

  return (
    <div className="flex flex-col gap-8">
      {v.author === 'agent' && (
        <div className="flex items-center gap-1.5">
          <AgentCaret />
          <Text variant="small" tone="secondary">{v.basedOn ? `Drafted by the agent from ${v.basedOn} of your posts.` : 'Starting guess, adjusts after your first 3 pieces.'} Change anything; once you do, it's yours.</Text>
        </div>
      )}

      <Section title="Content language">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={isId ? 'primary' : 'default'} onClick={() => setLanguage('id')}>
            Bahasa Indonesia
          </Button>
          <Button size="sm" variant={!isId ? 'primary' : 'default'} onClick={() => setLanguage('en')}>
            English
          </Button>
          <Text variant="caption" tone="muted" mono>
            Pace: {settings.readingWordsPerSecond} words/sec
          </Text>
        </div>
        <Text variant="caption" tone="muted">
          Sets the default script language, speaking pace ({isId ? '2.1 wps for Indonesian' : '2.6 wps for English'}), and local research feeds.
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

      <Section title="Writing samples">
        <Text variant="caption" tone="muted">
          Paste a short script intro or caption you actually wrote. The agent uses these to match your rhythm.
        </Text>
        {samples.length > 0 && (
          <ListGroup>
            {samples.map((sample, i) => (
              <div key={`sample-${i}`} className="flex items-start gap-3">
                <Text as="span" variant="small" tone="muted" mono>{i + 1}</Text>
                <div className="flex-1">
                  <EditableText
                    label={`Sample ${i + 1}`}
                    size="reading"
                    multiline
                    value={sample}
                    onCommit={(t) =>
                      save({
                        samples: t.trim()
                          ? samples.map((x, j) => (j === i ? t.trim().slice(0, 2000) : x))
                          : samples.filter((_, j) => j !== i),
                      })
                    }
                  />
                </div>
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove sample ${i + 1}`} onClick={() => save({ samples: samples.filter((_, j) => j !== i) })} />
              </div>
            ))}
          </ListGroup>
        )}
        <div>
          <Button size="sm" icon={Plus} onClick={() => save({ samples: [...samples, 'Paste a short script intro or caption here'] })}>
            Add a sample
          </Button>
        </div>
      </Section>

      <Section title="Words you never use">
        <TagEditor items={v.avoid} label="Add a word you never use" addLabel="Add" placeholder="game-changer" onChange={(avoid) => save({ avoid })} />
      </Section>
    </div>
  );
}
