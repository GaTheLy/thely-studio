import { ArrowRight, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { defaultTab, nextStage, outputsLabel, pieceTabs, STAGE_NAMES, stageFlow, TAB_NAMES, TAB_OPENS, tabOpen, type PieceTab } from '../../domain/board';
import { datePart, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { siblings } from '../../domain/ideas';
import type { Db, Piece, Platform, Stage } from '../../domain/types';
import { useDb, useMoveStage, useRemovePieces, useRestoreRows, useUpdatePiece } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import {
  BackLink,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EditableText,
  EmptyState,
  LinkButton,
  LoadError,
  PlatformIcon,
  Skeleton,
  StageSteps,
  Tabs,
  Text,
  TextLink,
} from '../../ui';
import { EditTab } from './edit/EditTab';
import { PhotosTab } from './PhotosTab';
import { PostsSheet } from './PostsSheet';
import { PublishTab } from './publish/PublishTab';
import { ResearchTab } from './ResearchTab';
import { ResultsTab } from './results/ResultsTab';
import { ScriptTab } from './ScriptTab';
import { ShotListTab } from './ShotListTab';

/** "Long video · YouTube, plus a vertical cut · out Tue 22 Dec" */
function subtitle(piece: Piece, db: Db) {
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const main = outputs.filter((o) => o.kind === 'main' && o.scheduledAt).map((o) => o.scheduledAt ?? '').sort()[0];
  const date = main ? datePart(main) : piece.targetDate;
  return [FORMAT_NAMES[piece.format], outputsLabel(outputs), date && `out ${fmtDay(date, true)}`].filter(Boolean).join(' · ');
}

/** The button that moves a piece on, by where it's going. */
const NEXT_LABEL: Record<Exclude<Stage, 'published'>, string> = {
  queued: 'Queue it', writing: 'Start writing', production: 'Start production', editing: 'Start editing', scheduled: 'Ready to schedule',
};

/**
 * One piece: compact 2-row studio header with its stages as a waterfall, then stage-gated tabs
 * (Research, then Script, Shot list, Edit, Publish kit, Results).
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
  // ?posts=1 opens the Posts sheet, where each post gets its date (the calendar tray's Enter).
  const [postsOpen, setPostsOpen] = useState(() => new URLSearchParams(location.search).has('posts'));

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading the piece" />;
  const data = db.data;
  const piece = data.pieces[id];
  if (!piece) return <EmptyState action={<LinkButton to="/board">Go to the board</LinkButton>}>This piece isn't here any more. It may have been removed or undone.</EmptyState>;
  const tabs = pieceTabs(piece);
  if (!tab || !tabs.includes(tab as PieceTab) || !tabOpen(piece, tab as PieceTab)) return <Navigate to={`/pieces/${id}/${defaultTab(piece)}`} replace />;
  const current = tab as PieceTab;
  const next = nextStage(piece);
  const family = siblings(data, piece);
  const platforms: Platform[] = [...new Set(Object.values(data.outputs).filter((o) => o.pieceId === piece.id).map((o) => o.platform))];
  const showFamilyNote = family.idea && (family.idea.title.trim() !== piece.title.trim() || family.others.length > 0);

  const setStage = (stage: Stage, open?: PieceTab) => {
    const prev = piece.stage;
    move.mutate({ id, stage });
    if (open) navigate(`/pieces/${id}/${open}`);
    toast({ text: `"${piece.title}" is in ${STAGE_NAMES[stage]}.`, undo: () => move.mutate({ id, stage: prev }) });
  };
  const onRemove = () =>
    remove.mutate([piece.id], {
      onSuccess: (rows) => {
        navigate('/board');
        toast({ text: `Removed "${piece.title}".`, undo: () => void restore.mutateAsync(rows).catch(() => undefined) });
      },
    });
  // Going forward opens the tab that stage adds, so the next job is right there.
  const opens = (stage: Stage) => tabs.find((t) => TAB_OPENS[t] === stage);
  const steps = [
    ...(piece.ideaId && data.ideas[piece.ideaId] ? [{ id: 'idea', label: 'Idea', to: `/ideas/${piece.ideaId}` }] : []),
    ...stageFlow(piece).map((st) => ({ id: st, label: STAGE_NAMES[st] })),
  ];

  return (
    <div className="flex flex-col gap-5 pb-12">
      {/* Compact 2-row studio header */}
      <header className="flex flex-col gap-3">
        {/* Row 1: Breadcrumb + Platform badges + Overflow menu */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <BackLink to="/board">Board / {STAGE_NAMES[piece.stage]}</BackLink>
            {platforms.length > 0 && (
              <span className="flex items-center gap-1.5 rounded-chip bg-raised px-2 py-0.5 shadow-ring">
                {platforms.map((platform) => (
                  <PlatformIcon key={platform} platform={platform} size={13} />
                ))}
              </span>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" icon={MoreHorizontal} aria-label="Piece actions" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem icon={Pencil} onSelect={() => setPostsOpen(true)}>
                Edit posts &amp; dates
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem icon={Trash2} destructive disabled={remove.isPending} onSelect={onRemove}>
                Remove piece
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Row 2: Title & subtitle left, single emerald primary CTA pinned top-right */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <EditableText key={piece.title} label="Title" value={piece.title} size="page" onCommit={(title) => title.trim() && update.mutate({ id, patch: { title } })} />
            <Text variant="small" tone="muted">{subtitle(piece, data)}</Text>
            {showFamilyNote && family.idea && (
              <Text variant="caption" tone="muted">
                From <TextLink to={`/ideas/${family.idea.id}`}>{family.idea.title}</TextLink>
                {family.others.length > 0 && (
                  <>
                    {' · Also: '}
                    {family.others.map((o, i) => (
                      <span key={o.id}>
                        {i > 0 && ', '}
                        <TextLink to={`/pieces/${o.id}`}>{FORMAT_NAMES[o.format]}</TextLink> ({STAGE_NAMES[o.stage]})
                      </span>
                    ))}
                  </>
                )}
              </Text>
            )}
          </div>
          {next && next !== 'published' && (
            <div className="shrink-0 pt-0.5">
              <Button variant="primary" icon={ArrowRight} loading={move.isPending} onClick={() => setStage(next, opens(next))}>
                {NEXT_LABEL[next]}
              </Button>
            </div>
          )}
        </div>

        {/* Stage waterfall */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <StageSteps steps={steps} current={piece.stage} onBack={(st) => setStage(st as Stage)} />
          {next === 'published' && (
            <Text as="span" variant="caption" tone="muted">
              Press "I posted it" in <TextLink to={`/pieces/${id}/publish`}>Publish kit</TextLink> once live.
            </Text>
          )}
        </div>
      </header>

      {/* Stage-gated tabs waterfall */}
      <Tabs label="Piece" items={tabs.map((t) => ({ id: t, label: TAB_NAMES[t], to: `/pieces/${id}/${t}`, locked: tabOpen(piece, t) ? undefined : `Opens at ${STAGE_NAMES[TAB_OPENS[t]]}` }))} />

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
