import { Link, Navigate, useParams } from 'react-router';
import { defaultTab, outputsLabel, pieceTabs, STAGE_NAMES, type PieceTab } from '../../domain/board';
import { datePart, fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { STAGES, type Db, type Piece, type Stage } from '../../domain/types';
import { useDb, useMoveStage, useUpdatePiece } from '../../hooks/useDb';
import { EditableText, EmptyState, Select, Skeleton, Tabs, Text } from '../../ui';
import { ResearchTab } from './ResearchTab';
import { ScriptTab } from './ScriptTab';
import { ShotListTab } from './ShotListTab';
import { EditTab } from './edit/EditTab';
import { PublishTab } from './publish/PublishTab';
import { ResultsTab } from './results/ResultsTab';

const TAB_LABELS: Record<PieceTab, string> = { script: 'Script', draft: 'Draft', shots: 'Shot list', edit: 'Edit', publish: 'Publish kit', research: 'Research', results: 'Results' };

/** "Long video · YouTube, plus a vertical cut · out Tue 22 Dec" */
function subtitle(piece: Piece, db: Db) {
  const outputs = Object.values(db.outputs).filter((o) => o.pieceId === piece.id);
  const main = outputs.filter((o) => o.kind === 'main' && o.scheduledAt).map((o) => o.scheduledAt ?? '').sort()[0];
  const date = main ? datePart(main) : piece.targetDate;
  return [FORMAT_NAMES[piece.format], outputsLabel(outputs), date && `out ${fmtDay(date, true)}`].filter(Boolean).join(' · ');
}

/** One piece: header, then tabs by format (Script or Draft, Shot list, Edit, Publish kit, Research, Results). */
export function PieceScreen() {
  const { id = '', tab } = useParams();
  const db = useDb();
  const update = useUpdatePiece();
  const move = useMoveStage();

  if (!db.data) return <Skeleton rows={8} label="Loading the piece" />;
  const data = db.data;
  const piece = data.pieces[id];
  if (!piece) return <EmptyState>This piece doesn't exist any more. It may have been undone.</EmptyState>;
  const tabs = pieceTabs(piece);
  if (!tab || !tabs.includes(tab as PieceTab)) return <Navigate to={`/pieces/${id}/${defaultTab(piece)}`} replace />;
  const current = tab as PieceTab;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="flex flex-col gap-2">
        <Text variant="small" tone="muted"><Link to="/board" className="rounded-tag hover:text-ink">Board / {STAGE_NAMES[piece.stage]}</Link></Text>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <EditableText key={piece.title} label="Title" value={piece.title} size="page" onCommit={(title) => title.trim() && update.mutate({ id, patch: { title } })} />
            <Text tone="muted">{subtitle(piece, data)}</Text>
          </div>
          <div className="w-36">
            <Select aria-label="Stage" value={piece.stage} onChange={(e) => move.mutate({ id, stage: e.target.value as Stage })}>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_NAMES[s]}</option>)}
            </Select>
          </div>
        </div>
      </div>
      <Tabs label="Piece" items={tabs.map((t) => ({ id: t, label: TAB_LABELS[t], to: `/pieces/${id}/${t}` }))} />
      {(current === 'script' || current === 'draft') && <ScriptTab db={data} piece={piece} />}
      {current === 'shots' && <ShotListTab db={data} piece={piece} />}
      {current === 'research' && <ResearchTab db={data} piece={piece} />}
      {current === 'edit' && <EditTab db={data} piece={piece} />}
      {current === 'publish' && <PublishTab db={data} piece={piece} />}
      {current === 'results' && <ResultsTab db={data} piece={piece} />}
    </div>
  );
}
