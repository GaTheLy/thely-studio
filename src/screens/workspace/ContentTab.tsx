import type { Db, Strategy } from '../../domain/types';
import { useUpdateSettings } from '../../hooks/useDb';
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
  const save = (patch: Partial<Strategy>) => update.mutate({ strategy: { ...strategy, ...patch } });
  return (
    <div className="flex max-w-ideas flex-col gap-12">
      <PillarsSection strategy={strategy} save={save} />
      <TopicsSection db={db} />
      <VoiceSection settings={db.settings} />
      <GuardrailsSection strategy={strategy} save={save} />
    </div>
  );
}
