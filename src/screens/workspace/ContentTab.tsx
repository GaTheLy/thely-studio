import { changedToday } from '../../domain/changes';
import type { Db, Strategy } from '../../domain/types';
import { useToday, useUpdateSettings } from '../../hooks/useDb';
import { AgentCaret, Text } from '../../ui';
import { GuardrailsSection, PillarsSection } from './StrategySections';
import { TopicsSection } from './TopicsSection';
import { VoiceSection } from './VoiceSection';

/**
 * What you make and how it sounds, in one place: the pillars you post about, the topics the
 * agent watches for ideas, your voice and the guardrails it checks every script and caption against.
 */
export function ContentTab({ db }: { db: Db }) {
  const update = useUpdateSettings();
  const strategy = db.settings.strategy;
  const marks = changedToday(db, useToday());
  const save = (patch: Partial<Strategy>) => update.mutate({ strategy: { ...strategy, ...patch } });
  return (
    <div className="flex w-full flex-col gap-12">
      {(marks.has('strategy') || marks.has('voice')) && (
        <div className="flex items-center gap-1.5">
          <AgentCaret />
          <Text variant="small" tone="secondary">The agent added to this today. See what, or undo it, under "changes today" at the bottom of the window.</Text>
        </div>
      )}
      <PillarsSection strategy={strategy} save={save} />
      <TopicsSection db={db} />
      <VoiceSection settings={db.settings} />
      <GuardrailsSection strategy={strategy} save={save} />
    </div>
  );
}
