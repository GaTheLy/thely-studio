import { useState } from 'react';
import type { ID, Script, ScriptBlock, Task } from '../../domain/types';
import { useAddComment, usePickScriptHook, useRemoveComment, useResolveSuggestion, useSendComment } from '../../hooks/useDb';
import { AgentCaret, Button, Input, Radio, ScriptComment, Suggestion, Text } from '../../ui';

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
  onDoneCommenting,
}: {
  pieceId: ID;
  script: Script;
  block: ScriptBlock;
  isHook: boolean;
  task?: Task;
  taskChanged: boolean;
  commenting: boolean;
  onDoneCommenting: () => void;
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
    if (draft.trim()) add.mutate({ pieceId, blockId: block.id, text: draft.trim() });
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
              aria-label="Comment on this line"
              placeholder="A note for yourself, or for the agent"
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
