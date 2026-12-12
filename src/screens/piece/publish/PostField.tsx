import type { Output, OutputField } from '../../../domain/types';
import { useResolveOutputSuggestion, useUpdateOutput } from '../../../hooks/useDb';
import { EditableText, Suggestion, Text } from '../../../ui';

/**
 * One text field of a post, edited in place, with a character count when the platform
 * limits it. Typing in it makes it yours; the agent's suggestion for it shows underneath.
 */
export function PostField({ output, field, label, limit, multiline, placeholder }: { output: Output; field: OutputField; label: string; limit?: number; multiline?: boolean; placeholder?: string }) {
  const update = useUpdateOutput();
  const resolve = useResolveOutputSuggestion();
  const value = output[field] ?? '';
  const over = limit !== undefined && value.length > limit;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <Text as="span" variant="caption" tone="muted">{label}</Text>
        {limit !== undefined && <Text as="span" variant="caption" tone={over ? 'default' : 'faint'} mono>{value.length} / {limit}{over ? ' · too long' : ''}</Text>}
      </div>
      <EditableText key={`${field}-${value}`} label={`${label}, ${output.label}`} value={value} size="small" multiline={multiline} placeholder={placeholder ?? 'Empty. Write it, or ask the agent to draft captions.'} onCommit={(text) => update.mutate({ id: output.id, patch: { [field]: text } })} />
      {output.suggestion?.field === field && (
        <Suggestion text={output.suggestion.text} onAccept={() => resolve.mutate({ outputId: output.id, accept: true })} onDismiss={() => resolve.mutate({ outputId: output.id, accept: false })} />
      )}
    </div>
  );
}

/** A comma-separated list (hashtags, tags), edited as one line. */
export function ListField({ output, field, label, max }: { output: Output; field: 'hashtags' | 'tags'; label: string; max?: number }) {
  const update = useUpdateOutput();
  const items = output[field] ?? [];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <Text as="span" variant="caption" tone="muted">{label}</Text>
        {max !== undefined && <Text as="span" variant="caption" tone={items.length > max ? 'default' : 'faint'} mono>{items.length} / {max}</Text>}
      </div>
      <EditableText
        key={items.join(',')}
        label={`${label}, ${output.label}`}
        size="small"
        value={items.join(', ')}
        placeholder="Comma separated"
        onCommit={(text) => update.mutate({ id: output.id, patch: { [field]: text.split(',').map((t) => t.trim()).filter(Boolean).slice(0, max) } })}
      />
    </div>
  );
}
