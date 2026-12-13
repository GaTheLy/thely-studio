import { useState } from 'react';
import type { ID, Script, ScriptBlock, Task } from '../../domain/types';
import { useAddComment, usePickScriptHook, useRemoveComment, useResolveSuggestion, useSendComment } from '../../hooks/useDb';
import { AgentCaret, Button, Input, Radio, ScriptComment, Suggestion, Text } from '../../ui';

/** "On lines 4 to 6", or "On lines 2, 5 and 7" when they aren't next to each other. */
function scopeOf(lines: ID[], lineNumber: (id: ID) => number) {
  const ns = lines.map(lineNumber).filter((n) => n > 0).sort((a, b) => a - b);
  const runs = ns.every((n, i) => i === 0 || n === (ns[i - 1] ?? 0) + 1);
  if (runs && ns.length > 1) return `On lines ${ns[0] ?? ''} to ${ns.at(-1) ?? ''}`;
  return `On lines ${ns.slice(0, -1).join(', ')} and ${ns.at(-1) ?? ''}`;
}

/**
 * Everything under a line: the agent's hook options (on the hook), its suggestion
 * (the only way it touches a line you typed in), comments, and an after-posting task.
 */
export function BlockExtras({
  pieceId,
  script,
  block,
  isHook,
  task,
  taskChanged,
  commenting,
  commentLines,
  onDoneCommenting,
  lineNumber,
}: {
  pieceId: ID;
  script: Script;
  block: ScriptBlock;
  isHook: boolean;
  task?: Task;
  taskChanged: boolean;
  commenting: boolean;
  /** When commenting on a selection: every line it covers. */
  commentLines?: ID[];
  onDoneCommenting: () => void;
  lineNumber: (blockId: ID) => number;
}) {
  const pick = usePickScriptHook();
  const resolve = useResolveSuggestion();
  const add = useAddComment();
  const removeComment = useRemoveComment();
  const send = useSendComment();
  const [draft, setDraft] = useState('');
  const options = isHook ? (script.hookOptions ?? []) : [];
  const comments = block.comments ?? [];
  if (!options.length && !block.suggestion && !comments.length && !commenting && !task) return null;

  const save = () => {
    if (draft.trim()) add.mutate({ pieceId, blockId: block.id, text: draft.trim(), lines: commentLines });
    setDraft('');
    onDoneCommenting();
  };

  return (
    <div className="flex flex-col gap-2 pt-1">
      {options.length > 0 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="flex items-center gap-1 pb-1"><AgentCaret kind="suggested" /><Text as="span" variant="caption" tone="muted">Hook options</Text></legend>
          {options.map((o) => (
            <Radio key={o.id} name={`hook-${pieceId}`} label={<Text as="span" variant="small" tone="secondary">{o.text}</Text>} checked={block.audio === o.text} onChange={() => pick.mutate({ pieceId, optionId: o.id })} />
          ))}
        </fieldset>
      )}
      {block.suggestion && (
        <Suggestion
          text={block.suggestion.text}
          onAccept={() => block.suggestion && resolve.mutate({ kind: 'script', id: block.suggestion.id, accept: true })}
          onDismiss={() => block.suggestion && resolve.mutate({ kind: 'script', id: block.suggestion.id, accept: false })}
        />
      )}
      {comments.map((c) => (
        <ScriptComment
          key={c.id}
          text={c.text}
          scope={c.lines && c.lines.length > 1 ? scopeOf(c.lines, lineNumber) : undefined}
          sent={c.sentToAgent}
          onSend={() => send.mutate({ pieceId, blockId: block.id, commentId: c.id })}
          onResolve={() => removeComment.mutate({ pieceId, blockId: block.id, commentId: c.id })}
        />
      ))}
      {commenting && (
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <Input
              autoFocus
              aria-label={commentLines && commentLines.length > 1 ? `Comment on ${commentLines.length} lines` : 'Comment on this line'}
              placeholder={commentLines && commentLines.length > 1 ? `A note on these ${commentLines.length} lines` : 'A note for yourself, or for the agent'}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save();
                if (e.key === 'Escape') onDoneCommenting();
              }}
            />
          </div>
          <Button size="sm" onClick={save}>Add comment</Button>
          <Button size="sm" variant="ghost" onClick={onDoneCommenting}>Cancel</Button>
        </div>
      )}
      {task && (
        <div className="flex items-center gap-1">
          {taskChanged && <AgentCaret />}
          <Text as="span" variant="caption" tone="muted">After posting: {task.title}{task.done ? ' (done)' : ''}</Text>
        </div>
      )}
    </div>
  );
}
