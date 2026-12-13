import { BRIEF_LABELS, briefFields } from '../../domain/ideas';
import { fmtDay } from '../../domain/dates';
import type { Idea, IdeaFormat } from '../../domain/types';
import { usePickHook, useResolveBriefSuggestion, useUpdateBriefField } from '../../hooks/useDb';
import { AgentCaret, EditableText, Radio, Suggestion, Text } from '../../ui';

/**
 * One format's brief: the fields that format needs. The agent's own text carries the caret;
 * on fields you edited it can only suggest. Once the format is a piece, the brief is the record
 * of how it started: you can still edit it, but the piece doesn't change.
 */
export function BriefFields({ idea, fmt }: { idea: Idea; fmt: IdeaFormat }) {
  const update = useUpdateBriefField();
  const resolve = useResolveBriefSuggestion();
  const pick = usePickHook();
  const ids = { ideaId: idea.id, formatId: fmt.id };
  return (
    <div className="flex flex-col gap-6">
      {fmt.pieceId && fmt.startedAt && (
        <Text variant="small" tone="muted">This brief started the piece on {fmtDay(fmt.startedAt.slice(0, 10))}. The piece's script is the working copy now; changes here don't change it.</Text>
      )}
      {briefFields(fmt.format).map((key) => {
        const f = fmt.brief.fields[key];
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              <Text as="span" variant="caption" tone="muted">{BRIEF_LABELS[key]}</Text>
              {f?.author === 'agent' && f.text && <AgentCaret />}
            </div>
            <EditableText
              key={`${fmt.id}-${key}-${f?.text ?? ''}`}
              label={BRIEF_LABELS[key]}
              value={f?.text ?? ''}
              placeholder="Empty. Ask the agent, or write it yourself."
              size="reading"
              multiline
              onCommit={(text) => update.mutate({ ...ids, key, text })}
            />
            {key === 'hook' && fmt.brief.hookOptions && fmt.brief.hookOptions.length > 0 && (
              <fieldset className="flex flex-col gap-1.5 pt-1">
                <legend className="sr-only">Pick a hook</legend>
                {fmt.brief.hookOptions.map((o) => (
                  <Radio key={o.id} name={`hook-${fmt.id}`} label={<Text as="span" variant="small" tone="secondary">{o.text}</Text>} checked={f?.text === o.text} onChange={() => pick.mutate({ ...ids, optionId: o.id })} />
                ))}
              </fieldset>
            )}
            {f?.suggestion && (
              <Suggestion text={f.suggestion.text} onAccept={() => resolve.mutate({ ...ids, key, accept: true })} onDismiss={() => resolve.mutate({ ...ids, key, accept: false })} />
            )}
          </div>
        );
      })}
    </div>
  );
}
