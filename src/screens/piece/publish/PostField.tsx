import type { Output, OutputField } from '../../../domain/types';
import { useResolveOutputSuggestion, useUpdateOutput } from '../../../hooks/useDb';
import { EditableText, Suggestion, Text } from '../../../ui';

/**
 * One text field of a post, edited in place inside an unmistakable bordered field surface,
 * with a character count when the platform limits it.
 */
export function PostField({ output, field, label, limit, multiline, placeholder }: { output: Output; field: OutputField; label: string; limit?: number; multiline?: boolean; placeholder?: string }) {
  const update = useUpdateOutput();
  const resolve = useResolveOutputSuggestion();
  const value = output[field] ?? '';
  const over = limit !== undefined && value.length > limit;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Text as="span" variant="caption" tone="muted">{label}</Text>
        {limit !== undefined && (
          <Text as="span" variant="caption" tone={over ? 'default' : 'faint'} mono>
            {value.length} / {limit}{over ? ' · too long' : ''}
          </Text>
        )}
      </div>
      <div className="rounded-control bg-bg px-3 py-2 shadow-ring-strong transition-colors hover:bg-raised focus-within:bg-surface focus-within:shadow-selected">
        <EditableText
          key={`${field}-${value}`}
          label={`${label}, ${output.label}`}
          value={value}
          size="small"
          multiline={multiline}
          placeholder={placeholder ?? 'Write here, or ask the agent to draft captions…'}
          onCommit={(text) => update.mutate({ id: output.id, patch: { [field]: text } })}
        />
      </div>
      {output.suggestion?.field === field && (
        <Suggestion text={output.suggestion.text} onAccept={() => resolve.mutate({ outputId: output.id, accept: true })} onDismiss={() => resolve.mutate({ outputId: output.id, accept: false })} />
      )}
    </div>
  );
}

/** A comma-separated list (hashtags, tags), edited as one line inside a bordered field surface. */
export function ListField({ output, field, label, max }: { output: Output; field: 'hashtags' | 'tags'; label: string; max?: number }) {
  const update = useUpdateOutput();
  const items = output[field] ?? [];
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Text as="span" variant="caption" tone="muted">{label}</Text>
        {max !== undefined && <Text as="span" variant="caption" tone={items.length > max ? 'default' : 'faint'} mono>{items.length} / {max}</Text>}
      </div>
      <div className="rounded-control bg-bg px-3 py-2 shadow-ring-strong transition-colors hover:bg-raised focus-within:bg-surface focus-within:shadow-selected">
        <EditableText
          key={items.join(',')}
          label={`${label}, ${output.label}`}
          size="small"
          value={items.join(', ')}
          placeholder="Comma separated"
          onCommit={(text) => update.mutate({ id: output.id, patch: { [field]: text.split(',').map((t) => t.trim()).filter(Boolean).slice(0, max) } })}
        />
      </div>
    </div>
  );
}
