import { ArrowRight, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { defaultTab, nextStage, outputsLabel, pieceTabs, STAGE_NAMES, stageFlow, TAB_OPENS, tabOpen, type PieceTab } from '../../domain/board';
import { datePart, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import type { Db, Piece, Stage } from '../../domain/types';
import { useDb, useMoveStage, useRemovePieces, useRestoreRows, useUpdatePiece } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, EditableText, EmptyState, Skeleton, StageSteps, Tabs, Text } from '../../ui';
import { ResearchTab } from './ResearchTab';
import { ScriptTab } from './ScriptTab';
import { ShotListTab } from './ShotListTab';
import { PhotosTab } from './PhotosTab';
import { PostsSheet } from './PostsSheet';
import { siblings } from '../../domain/ideas';
import { EditTab } from './edit/EditTab';
import { PublishTab } from './publish/PublishTab';
import { ResultsTab } from './results/ResultsTab';

const TAB_LABELS: Record<PieceTab, string> = { script: 'Script', draft: 'Draft', shots: 'Shot list', photos: 'Photos', edit: 'Edit', publish: 'Publish kit', research: 'Research', results: 'Results' };

/** "Long video · YouTube, plus a vertical cut · out Tue 22 Dec" */
function subtitle(piece: Piece, db: Db) {
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const main = outputs.filter((o) => o.kind === 'main' && o.scheduledAt).map((o) => o.scheduledAt ?? '').sort()[0];
  const date = main ? datePart(main) : piece.targetDate;
  return [FORMAT_NAMES[piece.format], outputsLabel(outputs), date && `out ${fmtDay(date, true)}`].filter(Boolean).join(' · ');
}

/** The button that moves a piece on, by where it's going. */
const NEXT_LABEL: Record<Stage, string> = {
  queued: 'Queue it', writing: 'Start writing', production: 'Start production', editing: 'Start editing', scheduled: 'Ready to schedule', published: 'Mark as published',
};

/**
 * One piece: header with its stages as a waterfall, then tabs. Tabs open as the piece moves
 * on (Research, then Script, Shot list, Edit, Publish kit, Results) and stay open after.
 */
export function PieceScreen() {
  const { id = '', tab } = useParams();
  const db = useDb();
  const update = useUpdatePiece();
  const move = useMoveStage();
  const remove = useRemovePieces();
  const restore = useRestoreRows();
  const navigate = useNavigate();
  const toast = useToast();
  const [postsOpen, setPostsOpen] = useState(false);

  if (!db.data) return <Skeleton rows={8} label="Loading the piece" />;
  const data = db.data;
  const piece = data.pieces[id];
  if (!piece) return <EmptyState>This piece doesn't exist any more. It may have been undone.</EmptyState>;
  const tabs = pieceTabs(piece);
  if (!tab || !tabs.includes(tab as PieceTab) || !tabOpen(piece, tab as PieceTab)) return <Navigate to={`/pieces/${id}/${defaultTab(piece)}`} replace />;
  const current = tab as PieceTab;
  const next = nextStage(piece);
  const family = siblings(data, piece);
  const setStage = (stage: Stage, open?: PieceTab) => {
    const prev = piece.stage;
    move.mutate({ id, stage }, { onError: (e) => toast({ text: e.message }) });
    if (open) navigate(`/pieces/${id}/${open}`);
    toast({ text: `"${piece.title}" is in ${STAGE_NAMES[stage]}.`, undo: () => move.mutate({ id, stage: prev }) });
  };
  // Going forward opens the tab that stage adds, so the next job is right there.
  const opens = (stage: Stage) => tabs.find((t) => TAB_OPENS[t] === stage);
  const steps = [
    ...(piece.ideaId && data.ideas[piece.ideaId] ? [{ id: 'idea', label: 'Idea', to: `/ideas/${piece.ideaId}` }] : []),
    ...stageFlow(piece).map((st) => ({ id: st, label: STAGE_NAMES[st] })),
  ];

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col gap-2">
        <Text variant="small" tone="muted"><Link to="/board" className="rounded-tag hover:text-ink">Board / {STAGE_NAMES[piece.stage]}</Link></Text>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <EditableText key={piece.title} label="Title" value={piece.title} size="page" onCommit={(title) => title.trim() && update.mutate({ id, patch: { title } })} />
            <div className="flex flex-wrap items-center gap-2">
              <Text tone="muted">{subtitle(piece, data)}</Text>
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setPostsOpen(true)}>Posts</Button>
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate([piece.id], {
                    onSuccess: (rows) => {
                      navigate('/board');
                      toast({ text: `Removed "${piece.title}".`, undo: () => void restore.mutateAsync(rows).catch((e: Error) => toast({ text: e.message })) });
                    },
                    onError: (e) => toast({ text: e.message }),
                  })
                }
              >
                Remove piece
              </Button>
            </div>
            {family.idea && (
              <Text variant="small" tone="muted">
                From the idea <Link to={`/ideas/${family.idea.id}`} className="rounded-tag text-ink hover:underline">{family.idea.title}</Link>
                {family.others.length > 0 && <>{'. Also: '}{family.others.map((o, i) => <span key={o.id}>{i > 0 && ', '}<Link to={`/pieces/${o.id}`} className="rounded-tag text-ink hover:underline">{FORMAT_NAMES[o.format]}</Link> ({STAGE_NAMES[o.stage]})</span>)}</>}
                .
              </Text>
            )}
          </div>
        </div>
      </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <StageSteps steps={steps} current={piece.stage} onBack={(st) => setStage(st as Stage)} />
          {next && next !== 'published' ? (
            <Button variant="primary" icon={ArrowRight} disabled={move.isPending} onClick={() => setStage(next, opens(next))}>{NEXT_LABEL[next]}</Button>
          ) : next === 'published' ? (
            <Text as="span" variant="caption" tone="muted">Published once its main post is out. Tap "I posted it" in the Publish kit.</Text>
          ) : null}
        </div>
      <Tabs label="Piece" items={tabs.map((t) => ({ id: t, label: TAB_LABELS[t], to: `/pieces/${id}/${t}`, locked: tabOpen(piece, t) ? undefined : `Opens at ${STAGE_NAMES[TAB_OPENS[t]]}` }))} />
      {(current === 'script' || current === 'draft') && <ScriptTab db={data} piece={piece} />}
      {current === 'shots' && <ShotListTab db={data} piece={piece} />}
      {current === 'photos' && <PhotosTab db={data} piece={piece} />}
      {current === 'research' && <ResearchTab db={data} piece={piece} />}
      <PostsSheet db={data} piece={piece} open={postsOpen} onClose={() => setPostsOpen(false)} />
      {current === 'edit' && <EditTab db={data} piece={piece} />}
      {current === 'publish' && <PublishTab db={data} piece={piece} />}
      {current === 'results' && <ResultsTab db={data} piece={piece} />}
    </div>
  );
}
