import { Plus, Trash2 } from 'lucide-react';
import type { BrandVoice, Settings } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
import { AgentCaret, Button, EditableText, ListGroup, Section, Text } from '../../ui';
import { TagEditor } from './TagEditor';

/** Who it's for, how you sound, and words you never use. Once you edit it, it's yours. */
export function VoiceSection({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const v = settings.voice;
  const save = (patch: Partial<BrandVoice>) => update.mutate({ voice: { ...v, ...patch, author: 'user' } });

  return (
    <div className="flex flex-col gap-8">
      {v.author === 'agent' && (
        <div className="flex items-center gap-1.5">
          <AgentCaret />
          <Text variant="small" tone="secondary">{v.basedOn ? `Drafted by the agent from ${v.basedOn} of your posts.` : 'Starting guess, adjusts after your first 3 pieces.'} Change anything; once you do, it's yours.</Text>
        </div>
      )}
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

      <Section title="Words you never use">
        <TagEditor items={v.avoid} label="Add a word you never use" addLabel="Add" placeholder="game-changer" onChange={(avoid) => save({ avoid })} />
      </Section>
    </div>
  );
}
