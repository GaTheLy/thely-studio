import { Clapperboard, Copy, Heading, List, MessageSquare, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { changedToday } from '../../domain/changes';
import { timePart } from '../../domain/dates';
import { afterChanges, estimateTimes, hookBlock, isHeading, readAloud, reviewSummary, scriptRows, wordCount, type ScriptRow } from '../../domain/script';
import type { Db, ID, Piece, ScriptStyle, Task } from '../../domain/types';
import { useAgentState, useLearnVoiceFromPiece, useMakeShotList, useReviewChanges, useSendMessage, useSetScriptStyle, useToday } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, EmptyState, ReviewBar, Segmented, SelectionBar, Text, Tooltip } from '../../ui';
import { ScriptCompare } from './ScriptCompare';
import { ScriptDoc } from './ScriptDoc';
import { ScriptTable } from './ScriptTable';
import { ScriptVersions } from './ScriptVersions';
import { handleId, lineId, useRowSelection, useScriptOps, type LinesProps } from './useScriptOps';

const STYLES: { value: Exclude<ScriptStyle, 'none'>; label: string }[] = [
  { value: 'doc', label: 'Doc' },
  { value: 'two-column', label: 'Two columns' },
  { value: 'timed', label: 'Timed' },
];

/** Mac only: its own component so the phone never touches the style. */
function StyleSwitch({ pieceId, style }: { pieceId: ID; style: ScriptStyle }) {
  const setStyle = useSetScriptStyle();
  return <Segmented label="Script style" value={style} onChange={(s) => setStyle.mutate({ pieceId, style: s })} options={STYLES} />;
}

/**
 * The script (or an article's draft). Style is per piece and switching never loses text:
 * every line keeps its audio and visual whatever the style shows. Lines can be selected
 * (click a handle, Shift for a range, or Space and Shift with arrows) to comment on or delete.
 * `phone`: Doc view whatever the style, and no style switch or "Make a shot list" (both Mac only).
 */
export function ScriptTab({ db, piece, phone = false }: { db: Db; piece: Piece; phone?: boolean }) {
  const today = useToday();
  const toast = useToast();
  const article = piece.format === 'article';
  const script = db.scripts[piece.id] ?? { pieceId: piece.id, version: 1, blocks: [] };
  const rows = scriptRows(script.blocks);
  const ops = useScriptOps(piece.id, script.blocks);
  const selection = useRowSelection(rows);
  const review = useReviewChanges();
  const makeShots = useMakeShotList();
  const learnVoice = useLearnVoiceFromPiece();
  const send = useSendMessage();
  const agentWorking = useAgentState(`piece:${piece.id}`).data === 'working';
  const [active, setActive] = useState<ID>();
  const [commenting, setCommenting] = useState<LinesProps['commenting']>();
  const [byHand, setByHand] = useState(false);
  const [comparing, setComparing] = useState<number>();
  const [error, setError] = useState<string>();
  const style: ScriptStyle = article || phone ? 'doc' : piece.scriptStyle === 'none' ? 'doc' : piece.scriptStyle;
  const wps = db.settings.readingWordsPerSecond;

  const live = afterChanges(script.blocks);
  const words = live.reduce((n, b) => n + wordCount(b.audio), 0);
  const pending = reviewSummary(script.blocks);
  const draftChange = Object.values(db.changes).filter((c) => c.tool === 'save_draft' && c.target?.id === piece.id && !c.undone).pop();
  const tasks = new Map<ID, Task>(Object.values(db.tasks).flatMap((t) => (t.pieceId === piece.id && t.source?.kind === 'script-line' ? [[t.source.blockId, t]] : [])));
  const marks = changedToday(db, today);
  const changedTasks = new Set([...tasks.values()].filter((t) => marks.has(t.id)).map((t) => t.id));
  const times = new Map(estimateTimes(script.blocks.filter((b) => b.change?.kind !== 'delete'), wps).flatMap((b) => (b.time ? [[b.id, b.time]] : [])));
  const hasNotes = !article && script.blocks.some((b) => b.visual?.trim() && !isHeading(b) && !Object.values(db.shots).some((s) => s.scriptBlockId === b.id));
  const activeBlock = script.blocks.find((b) => b.id === active);
  const lastId = script.blocks.at(-1)?.id ?? null;
  const hook = hookBlock(script.blocks);
  const onError = (e: Error) => setError(e.message);
  // Line numbers count lines, not headings, so "On lines 4 to 6" matches what you see.
  const numbers = new Map(rows.filter((r) => !isHeading(r.block)).map((r, i) => [r.block.id, i + 1]));
  const lineNumber = (id: ID) => numbers.get(id) ?? numbers.get(rows.find((r) => r.kind === 'rewrite' && r.was.id === id)?.block.id ?? '') ?? 0;

  const fullScriptText = live
    .map((b) => (isHeading(b) ? `## ${b.section ?? ''}` : b.audio))
    .filter((s) => s.trim().length > 0)
    .join('\n\n');

  const copyFullScript = () => {
    if (!fullScriptText) return;
    void navigator.clipboard?.writeText(fullScriptText).then(() => {
      toast({ text: 'Full script copied to clipboard.' });
    });
  };

  const toggleHeading = () => {
    if (!activeBlock) return;
    if (isHeading(activeBlock)) ops.set(activeBlock.id, { audio: activeBlock.section ?? '', section: undefined });
    else ops.set(activeBlock.id, { section: activeBlock.audio || 'Section', audio: '' });
  };
  const toggleList = () => {
    if (!activeBlock || isHeading(activeBlock)) return;
    const t = activeBlock.audio;
    ops.set(activeBlock.id, { audio: t.startsWith('• ') ? t.slice(2) : `• ${t}` });
  };
  const commentOn = (picked: ScriptRow[]) => {
    const first = picked[0];
    if (first) setCommenting({ blockId: first.block.id, lines: picked.map((r) => r.block.id) });
  };
  const deleteRows = (picked: ScriptRow[]) => {
    const last = picked.at(-1);
    const after = last ? rows[rows.indexOf(last) + 1] : undefined;
    ops.removeRows(picked);
    selection.clear();
    setTimeout(() => after && document.getElementById(handleId(after.id))?.focus(), 50);
  };

  /** Keys on a handle: arrows move between rows (with Shift they extend the selection), Delete deletes, Enter edits, Escape clears. */
  const onHandleKey = (e: KeyboardEvent<HTMLButtonElement>, row: ScriptRow) => {
    const i = rows.indexOf(row);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const to = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (!to) return;
      if (e.shiftKey) selection.extend(row.id, to.id);
      document.getElementById(handleId(to.id))?.focus();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteRows(selection.selected.has(row.id) ? selection.rowsSelected : [row]);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById(lineId(row.id))?.focus();
    } else if (e.key === 'Escape') selection.clear();
  };

  const props: LinesProps = { pieceId: piece.id, script, rows, ops, selection, hookId: hook?.id, tasks, changedTasks, commenting, setCommenting, active, setActive, onHandleKey, lineNumber };

  return (
    <div className="flex flex-col gap-5">
      {/* Compact single-row script toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {!article && (phone
          ? <Text as="span" variant="caption" tone="muted">{piece.hasShotList ? 'Switch script style on your Mac.' : 'Switch script style or make a shot list on your Mac.'}</Text>
          : <StyleSwitch pieceId={piece.id} style={style} />)}
        {style === 'timed' && (
          <Segmented
            label="Times"
            value={byHand ? 'hand' : 'estimated'}
            onChange={(v) => setByHand(v === 'hand')}
            options={[{ value: 'estimated', label: 'Estimated' }, { value: 'hand', label: 'Manual' }]}
          />
        )}
        <span className="flex items-center">
          <Tooltip content="Toggle heading" side="top">
            <Button size="sm" variant="ghost" icon={Heading} aria-label="Heading: turn the line you were in into a heading, or back" disabled={!activeBlock} onClick={toggleHeading} />
          </Tooltip>
          <Tooltip content="Toggle bullet" side="top">
            <Button size="sm" variant="ghost" icon={List} aria-label="List item: add or remove a bullet on the line you were in" disabled={!activeBlock || isHeading(activeBlock)} onClick={toggleList} />
          </Tooltip>
          <Tooltip content="Comment on line" side="top">
            <Button size="sm" variant="ghost" icon={MessageSquare} aria-label="Comment on the line you were in" disabled={!activeBlock || isHeading(activeBlock)} onClick={() => activeBlock && setCommenting({ blockId: activeBlock.id, lines: [activeBlock.id] })} />
          </Tooltip>
        </span>
        <span className="flex-1" />
        {words > 0 && (
          <Text as="span" variant="caption" tone="muted" mono>
            {words.toLocaleString('en-GB')} {words === 1 ? 'word' : 'words'} · {readAloud(live, wps)}
          </Text>
        )}
        {fullScriptText && !phone && (
          <Tooltip content="Save your edits, hook, and CTA to Voice Memory" side="top">
            <Button
              size="sm"
              variant="ghost"
              icon={Sparkles}
              loading={learnVoice.isPending}
              onClick={() =>
                learnVoice.mutate(piece.id, {
                  onSuccess: (n) =>
                    toast({
                      text:
                        n > 0
                          ? `Learned ${n} voice ${n === 1 ? 'example' : 'examples'} from this piece.`
                          : 'No new voice examples found yet — edit a few lines first.',
                    }),
                })
              }
            >
              Learn my voice
            </Button>
          </Tooltip>
        )}
        {fullScriptText && (
          <Button size="sm" variant="default" icon={Copy} onClick={copyFullScript}>
            Copy script
          </Button>
        )}
        <ScriptVersions pieceId={piece.id} script={script} comparing={comparing} onCompare={setComparing} pendingVersion={pending.pending ? script.version - 1 : undefined} />
      </div>

      {pending.pending && comparing === undefined && (
        <ReviewBar
          actions={
            <>
              <Button size="sm" variant="ghost" onClick={() => setComparing(script.version - 1)}>Compare with v{script.version - 1}</Button>
              <Button size="sm" variant="ghost" onClick={() => review.mutate({ pieceId: piece.id, accept: false })}>Reject all</Button>
              <Button size="sm" variant="default" onClick={() => review.mutate({ pieceId: piece.id, accept: true })}>Accept all</Button>
            </>
          }
        >
          The agent rewrote {pending.rewrote} {pending.rewrote === 1 ? 'line' : 'lines'}{pending.cut ? ` and cut ${pending.cut}` : ''} in v{pending.version}{draftChange ? ` · ${timePart(draftChange.at)}` : ''}. Lines you typed in are untouched.
        </ReviewBar>
      )}
      {selection.selected.size > 0 && comparing === undefined && (
        <SelectionBar count={selection.selected.size}>
          <Button size="sm" icon={MessageSquare} onClick={() => commentOn(selection.rowsSelected)}>Comment</Button>
          <Button size="sm" variant="destructive-ghost" icon={Trash2} onClick={() => deleteRows(selection.rowsSelected)}>Delete</Button>
          <Button size="sm" variant="ghost" icon={X} aria-label="Clear selection" onClick={selection.clear} />
        </SelectionBar>
      )}
      {error && <Text variant="small" tone="secondary">{error}</Text>}

      {comparing !== undefined ? (
        <ScriptCompare pieceId={piece.id} script={script} version={comparing} onClose={() => setComparing(undefined)} />
      ) : script.blocks.length === 0 ? (
        <EmptyState
          action={
            <div className="flex flex-wrap gap-2">
              <Button icon={Plus} onClick={() => ops.addAfter(null)}>Start writing</Button>
              <Button
                variant="primary"
                icon={Sparkles}
                loading={agentWorking}
                disabled={send.isPending || agentWorking}
                onClick={() =>
                  send.mutate({
                    thread: `piece:${piece.id}`,
                    text: piece.format === 'article' ? 'Write a first draft of the article.' : 'Write a first draft of the script.',
                  })
                }
              >
                {agentWorking ? 'Writing a draft…' : 'Write a first draft'}
              </Button>
            </div>
          }
        >
          Write it yourself, or ask the agent for a first draft.
        </EmptyState>
      ) : style === 'doc' ? (
        <ScriptDoc {...props} notes={!article} />
      ) : (
        <ScriptTable {...props} timed={style === 'timed'} times={times} byHand={byHand} />
      )}

      {comparing === undefined && script.blocks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={Plus} onClick={() => ops.addAfter(lastId)}>Add line</Button>
          <Button size="sm" icon={Heading} onClick={() => ops.addAfter(lastId, { section: 'New section', audio: '' })}>Add section</Button>
          <span className="flex-1" />
          {hasNotes && !phone && <Button size="sm" icon={Clapperboard} loading={makeShots.isPending} onClick={() => makeShots.mutate(piece.id, { onError })}>Make a shot list</Button>}
        </div>
      )}
    </div>
  );
}
