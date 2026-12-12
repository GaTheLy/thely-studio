import { Clapperboard, Heading, List, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { changedToday } from '../../domain/changes';
import { fmtDay, timePart } from '../../domain/dates';
import { afterChanges, beforeChanges, estimateTimes, hookBlock, isHeading, readAloud, reviewSummary, wordCount } from '../../domain/script';
import type { Db, ID, Piece, ScriptStyle, Task } from '../../domain/types';
import { useMakeShotList, useReviewChanges, useSetScriptStyle, useToday } from '../../hooks/useDb';
import { Button, EmptyState, ReviewBar, Segmented, Select, Text } from '../../ui';
import { ScriptCompare } from './ScriptCompare';
import { ScriptDoc } from './ScriptDoc';
import { ScriptTable } from './ScriptTable';
import { useScriptOps } from './useScriptOps';

const STYLES: { value: Exclude<ScriptStyle, 'none'>; label: string }[] = [
  { value: 'doc', label: 'Doc' },
  { value: 'two-column', label: 'Two columns' },
  { value: 'timed', label: 'Timed' },
];

/**
 * The script (or an article's draft). Style is per piece and switching never loses text:
 * every line keeps its audio and visual whatever the style shows.
 */
export function ScriptTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const article = piece.format === 'article';
  const script = db.scripts[piece.id] ?? { pieceId: piece.id, version: 1, blocks: [] };
  const ops = useScriptOps(piece.id, script.blocks);
  const setStyle = useSetScriptStyle();
  const review = useReviewChanges();
  const makeShots = useMakeShotList();
  const [active, setActive] = useState<ID>();
  const [commenting, setCommenting] = useState<ID>();
  const [byHand, setByHand] = useState(false);
  const [compareWith, setCompareWith] = useState<number>();
  const [error, setError] = useState<string>();
  const style: ScriptStyle = article ? 'doc' : piece.scriptStyle === 'none' ? 'doc' : piece.scriptStyle;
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
  const versions = script.versions ?? [];
  const older = compareWith === undefined ? undefined : compareWith === script.version - 1 && pending.pending ? beforeChanges(script.blocks) : versions.find((v) => v.version === compareWith)?.blocks;
  const activeBlock = script.blocks.find((b) => b.id === active);
  const lastId = script.blocks.at(-1)?.id ?? null;
  const onError = (e: Error) => setError(e.message);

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

  const props = { pieceId: piece.id, script, ops, hookId: hookBlock(script.blocks)?.id, tasks, changedTasks, commenting, setCommenting, active, setActive };

  return (
    <div className={`flex flex-col gap-5 ${style === 'doc' ? 'mx-auto w-full max-w-doc' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        {!article && <Segmented label="Script style" value={style} onChange={(s) => setStyle.mutate({ pieceId: piece.id, style: s })} options={STYLES} />}
        {style === 'timed' && <Segmented label="Times" value={byHand ? 'hand' : 'estimated'} onChange={(v) => setByHand(v === 'hand')} options={[{ value: 'estimated', label: 'Estimated' }, { value: 'hand', label: 'Set by hand' }]} />}
        <span className="flex items-center">
          <Button size="sm" variant="ghost" icon={Heading} aria-label="Heading: turn the line you were in into a heading, or back" disabled={!activeBlock} onClick={toggleHeading} />
          <Button size="sm" variant="ghost" icon={List} aria-label="List item: add or remove a bullet on the line you were in" disabled={!activeBlock || isHeading(activeBlock)} onClick={toggleList} />
          <Button size="sm" variant="ghost" icon={MessageSquare} aria-label="Comment on the line you were in" disabled={!activeBlock || isHeading(activeBlock)} onClick={() => setCommenting(active)} />
        </span>
        <span className="flex-1" />
        <Text as="span" variant="caption" tone="muted" mono>{words.toLocaleString('en-GB')} words · {readAloud(live, wps)} read aloud</Text>
        {versions.length > 0 && (
          <div className="w-44">
            <Select aria-label="Versions" value={compareWith ?? ''} onChange={(e) => setCompareWith(e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">v{script.version}, current</option>
              {[...versions].reverse().map((v) => <option key={v.version} value={v.version}>Compare with v{v.version} · {fmtDay(v.at.slice(0, 10))}</option>)}
            </Select>
          </div>
        )}
      </div>

      {pending.pending && compareWith === undefined && (
        <ReviewBar
          actions={
            <>
              <Button size="sm" variant="ghost" onClick={() => setCompareWith(script.version - 1)}>Compare with v{script.version - 1}</Button>
              <Button size="sm" onClick={() => review.mutate({ pieceId: piece.id, accept: false }, { onError })}>Reject</Button>
              <Button size="sm" variant="primary" onClick={() => review.mutate({ pieceId: piece.id, accept: true }, { onError })}>Accept all</Button>
            </>
          }
        >
          The agent rewrote {pending.rewrote} {pending.rewrote === 1 ? 'line' : 'lines'}{pending.cut ? ` and cut ${pending.cut}` : ''} in v{pending.version}{draftChange ? ` · ${timePart(draftChange.at)}` : ''}. Lines you typed in are untouched.
        </ReviewBar>
      )}
      {error && <Text variant="small" tone="secondary">{error}</Text>}

      {older && compareWith !== undefined ? (
        <ScriptCompare older={{ title: `v${compareWith}`, blocks: older }} newer={{ title: pending.pending ? `v${script.version} with the agent's changes` : `v${script.version}, current`, blocks: live }} onClose={() => setCompareWith(undefined)} />
      ) : script.blocks.length === 0 ? (
        <EmptyState action={<Button icon={Plus} onClick={() => ops.addAfter(null)}>Start writing</Button>}>
          {article ? 'No draft yet. Start writing, or ask the agent in the panel.' : 'No script yet. Start writing, or ask the agent in the panel.'}
        </EmptyState>
      ) : style === 'doc' ? (
        <ScriptDoc {...props} notes={!article} />
      ) : (
        <ScriptTable {...props} timed={style === 'timed'} times={times} byHand={byHand} />
      )}

      {compareWith === undefined && script.blocks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={Plus} onClick={() => ops.addAfter(lastId)}>Add line</Button>
          <Button size="sm" icon={Heading} onClick={() => ops.addAfter(lastId, { section: 'New section', audio: '' })}>Add section</Button>
          <span className="flex-1" />
          {hasNotes && <Button size="sm" icon={Clapperboard} disabled={makeShots.isPending} onClick={() => makeShots.mutate(piece.id, { onError })}>Make a shot list</Button>}
        </div>
      )}
    </div>
  );
}
