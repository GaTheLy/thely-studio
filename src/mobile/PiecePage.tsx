import { ChevronLeft, MessageSquare, Video } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { defaultTab, openTabs, STAGE_NAMES, TAB_NAMES, type PieceTab } from '../domain/board';
import { FORMAT_NAMES } from '../domain/format';
import { keptLabel, shootGroups, shotNumber } from '../domain/phone';
import { slipFor } from '../domain/slips';
import type { Db, Piece } from '../domain/types';
import { useDb, useToday } from '../hooks/useDb';
import { SlipPanel } from '../screens/piece/edit/SlipPanel';
import { PhotosTab } from '../screens/piece/PhotosTab';
import { PublishTab } from '../screens/piece/publish/PublishTab';
import { ResearchTab } from '../screens/piece/ResearchTab';
import { ResultsTab } from '../screens/piece/results/ResultsTab';
import { ScriptTab } from '../screens/piece/ScriptTab';
import { EmptyState, LinkButton, Section, Skeleton, Tabs, Text } from '../ui';

/** The shot list on the phone: read only, with Start filming. Building or reordering it is Mac only. */
function Shots({ db, piece }: { db: Db; piece: Piece }) {
  const groups = shootGroups(db, piece.id);
  return (
    <div className="flex flex-col gap-4">
      <div><LinkButton to={`/m/shoot/${piece.id}`} variant="primary" size="lg" icon={Video}>Start filming</LinkButton></div>
      <Text variant="caption" tone="muted">Build or reorder the shot list on your Mac.</Text>
      {([['Camera', groups.camera], ['Screen recordings', groups.screen]] as const).map(([title, shots]) => shots.length > 0 && (
        <Section key={title} title={title}>
          <ul className="flex flex-col">
            {shots.map((s) => (
              <li key={s.id} className="flex min-h-11 items-center gap-3">
                <Text as="span" variant="caption" tone="muted" mono>{shotNumber(s)}</Text>
                <span className="min-w-0 flex-1"><Text as="span" variant="small">{s.line || s.description}</Text></span>
                <Text as="span" variant="caption" tone={s.takes.length ? 'secondary' : 'muted'}>{keptLabel(s)}</Text>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

/** One piece on the phone: its slip first if it has one, then the Mac's tabs, adjusted for the phone. */
export function PiecePage() {
  const { id = '' } = useParams();
  const db = useDb();
  const today = useToday();
  const [picked, setPicked] = useState<PieceTab>();
  const back = <div><LinkButton to="/m/board" variant="ghost" size="lg" icon={ChevronLeft}>Board</LinkButton></div>;

  if (!db.data) return <Skeleton rows={8} label="Loading the piece" />;
  const data = db.data;
  const piece = data.pieces[id];
  if (!piece) return <div className="flex flex-col gap-2">{back}<EmptyState>This piece isn't here any more.</EmptyState></div>;
  const tabs = openTabs(piece);
  // A tab closed by a move back on the Mac falls back to the stage's tab.
  const tab = picked && tabs.includes(picked) ? picked : defaultTab(piece);
  const slip = slipFor(data, today, piece.id);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        {back}
        <div className="flex flex-col gap-0.5">
          <Text as="h1" variant="section">{piece.title}</Text>
          <Text variant="caption" tone="muted">{FORMAT_NAMES[piece.format]} · {STAGE_NAMES[piece.stage]}</Text>
        </div>
        <div><LinkButton to={`/m/agent/${encodeURIComponent(`piece:${piece.id}`)}`} size="lg" icon={MessageSquare}>Chat</LinkButton></div>
      </div>
      {slip && <SlipPanel key={slip.id} slip={slip} />}
      <div className="-mx-4 overflow-x-auto px-4">
        <Tabs label="Piece" value={tab} onChange={(t) => setPicked(tabs.find((x) => x === t))} items={tabs.map((t) => ({ id: t, label: TAB_NAMES[t] }))} />
      </div>
      {(tab === 'script' || tab === 'draft') && <ScriptTab db={data} piece={piece} phone />}
      {tab === 'shots' && <Shots db={data} piece={piece} />}
      {tab === 'photos' && <PhotosTab db={data} piece={piece} />}
      {tab === 'research' && <ResearchTab db={data} piece={piece} />}
      {tab === 'edit' && <Text tone="secondary">Open this on your Mac. It works with the footage files there.</Text>}
      {tab === 'publish' && <PublishTab db={data} piece={piece} />}
      {tab === 'results' && <ResultsTab db={data} piece={piece} />}
    </div>
  );
}
