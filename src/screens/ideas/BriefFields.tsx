import { BRIEF_LABELS, briefFields } from '../../domain/ideas';
import type { Idea } from '../../domain/types';
import { usePickHook, useResolveBriefSuggestion, useUpdateBriefField } from '../../hooks/useDb';
import { AgentCaret, EditableText, Radio, Section, Suggestion, Text } from '../../ui';

/** The brief's fields for this format. The agent's own text carries the caret; on fields you edited it can only suggest. */
export function BriefFields({ idea }: { idea: Idea }) {
  const update = useUpdateBriefField();
  const resolve = useResolveBriefSuggestion();
  const pick = usePickHook();
  return (
    <Section title="Brief">
      <div className="flex flex-col gap-6">
        {briefFields(idea.format).map((key) => {
          const f = idea.brief.fields[key];
          return (
            <div key={key} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1">
                <Text as="span" variant="caption" tone="muted">{BRIEF_LABELS[key]}</Text>
                {f?.author === 'agent' && f.text && <AgentCaret />}
              </div>
              <EditableText
                key={`${key}-${f?.text ?? ''}`}
                label={BRIEF_LABELS[key]}
                value={f?.text ?? ''}
                placeholder="Empty. Ask the agent, or write it yourself."
                size="reading"
                multiline
                onCommit={(text) => update.mutate({ ideaId: idea.id, key, text })}
              />
              {key === 'hook' && idea.brief.hookOptions && idea.brief.hookOptions.length > 0 && (
                <fieldset className="flex flex-col gap-1.5 pt-1">
                  <legend className="sr-only">Pick a hook</legend>
                  {idea.brief.hookOptions.map((o) => (
                    <Radio key={o.id} name={`hook-${idea.id}`} label={<Text as="span" variant="small" tone="secondary">{o.text}</Text>} checked={f?.text === o.text} onChange={() => pick.mutate({ ideaId: idea.id, optionId: o.id })} />
                  ))}
                </fieldset>
              )}
              {f?.suggestion && (
                <Suggestion text={f.suggestion.text} onAccept={() => resolve.mutate({ ideaId: idea.id, key, accept: true })} onDismiss={() => resolve.mutate({ ideaId: idea.id, key, accept: false })} />
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
