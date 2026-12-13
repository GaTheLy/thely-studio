import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { availableHours } from '../../domain/capacity';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES } from '../../domain/format';
import { briefProgress, formatState, fullyMade, piecesOf, planOrder } from '../../domain/ideas';
import { STAGE_NAMES } from '../../domain/board';
import { insights } from '../../domain/insights';
import { planHours } from '../../domain/planner';
import { useDb, useToday } from '../../hooks/useDb';
import { Banner, Button, EmptyState, LinkButton, ListGroup, Segmented, Select, Skeleton, Table, Td, Text, Th, Tr } from '../../ui';
import { IdeasHeader } from './IdeasHeader';
import { WorkingSheet } from './WorkingSheet';

/**
 * The idea bank: ideas with something still to plan, their why now and how far each format's
 * brief has come. Ideas whose formats are all on the board move to "Made into pieces" below.
 */
export function IdeaBankScreen() {
  const db = useDb();
  const today = useToday();
  const navigate = useNavigate();
  const [list, setList] = useState('all');
  const [pillar, setPillar] = useState('');
  const [working, setWorking] = useState(false);
  const [showMade, setShowMade] = useState(false);

  if (!db.data) return <Skeleton rows={8} label="Loading ideas" />;
  const data = db.data;
  const { pillars, patterns } = data.settings.strategy;
  // Newest reason first.
  const everything = planOrder(Object.values(data.ideas));
  const made = everything.filter((i) => fullyMade(data, i));
  const all = everything.filter((i) => !fullyMade(data, i));
  const shown = all.filter(
    (i) =>
      (list === 'all' || i.listIds.includes(list)) &&
      (!pillar || i.pillarId === pillar),
  );
  const draft = Object.values(data.plans).filter((p) => p.status === 'draft').pop();

  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={data} />
      {draft && (
        <Banner action={<LinkButton size="sm" to={`/ideas/plans/${draft.id}`}>Open plan</LinkButton>}>
          Draft plan for the week of {fmtDay(draft.weekStart, true)}: {draft.slots.length} ideas, {planHours(draft)} h of {availableHours(draft.weekStart, data)} h.
        </Banner>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="List"
          value={list}
          onChange={setList}
          options={[{ value: 'all', label: 'All', count: all.length }, ...Object.values(data.ideaLists).map((l) => ({ value: l.id, label: l.name, count: all.filter((i) => i.listIds.includes(l.id)).length }))]}
        />
        <span className="flex-1" />
        <div className="w-40"><Select aria-label="Pillar" value={pillar} onChange={(e) => setPillar(e.target.value)}><option value="">All pillars</option>{pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>
      </div>

      {shown.length === 0 ? (
        <EmptyState>{all.length === 0 ? "No ideas yet. Ask the agent for ideas from this morning's finds, or add your own with New idea." : 'No ideas match these filters.'}</EmptyState>
      ) : (
        <Table label="Ideas" head={<><Th>Idea</Th><Th>Why now</Th><Th>Formats</Th></>}>
          {shown.map((i) => {
            return (
              <Tr key={i.id} onClick={() => navigate(`/ideas/${i.id}`)}>
                <Td>
                  <Link to={`/ideas/${i.id}`} onClick={(e) => e.stopPropagation()} className="rounded-tag"><Text as="span" variant="small">{i.title}</Text></Link>
                  <Text variant="caption" tone="muted">
                    {[pillars.find((x) => x.id === i.pillarId)?.name, patterns.find((x) => x.id === i.patternId)?.name].filter(Boolean).join(' · ') || 'No pillar yet'}
                  </Text>
                </Td>
                <Td>
                  {i.whyNow ? (
                    <>
                      <Text variant="caption" tone="secondary">{i.whyNow.text}</Text>
                      <Text variant="caption" tone="muted" mono>{i.whyNow.source} · {fmtDay(i.whyNow.at.slice(0, 10))}</Text>
                    </>
                  ) : <Text as="span" variant="caption" tone="faint">No find yet</Text>}
                </Td>
                <Td>
                  {i.formats.map((f) => {
                    const st = formatState(data, f);
                    const p = briefProgress(f);
                    return (
                      <span key={f.id} className="block whitespace-nowrap">
                        <Text as="span" variant="caption" tone={st.kind === 'bank' ? 'secondary' : 'muted'}>{FORMAT_NAMES[f.format]} · </Text>
                        <Text as="span" variant="caption" tone="muted">{st.kind === 'bank' ? `brief ${p.done} of ${p.total}` : st.kind === 'plan' ? 'in a plan' : STAGE_NAMES[st.piece.stage].toLowerCase()}</Text>
                      </span>
                    );
                  })}
                </Td>
              </Tr>
            );
          })}
        </Table>
      )}
      {made.length > 0 && (
        <div className="flex flex-col gap-3">
          <div><Button size="sm" variant="ghost" icon={showMade ? ChevronDown : ChevronRight} aria-expanded={showMade} onClick={() => setShowMade(!showMade)}>Made into pieces ({made.length})</Button></div>
          {showMade && (
            <ListGroup>
              {made.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <Link to={`/ideas/${i.id}`} className="min-w-48 flex-1 rounded-tag"><Text as="span" variant="small">{i.title}</Text></Link>
                  {piecesOf(data, i).map((p) => (
                    <Link key={p.id} to={`/pieces/${p.id}`} className="rounded-tag"><Text as="span" variant="caption" tone="muted">{FORMAT_NAMES[p.format]} · {STAGE_NAMES[p.stage]}</Text></Link>
                  ))}
                </div>
              ))}
            </ListGroup>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="caption" tone="muted">Patterns are general advice from the agent, not something your numbers have shown yet.</Text>
        {insights(data, today).length > 0 && <Button size="sm" variant="ghost" onClick={() => setWorking(true)}>What's working lately</Button>}
      </div>
      <WorkingSheet db={data} today={today} open={working} onClose={() => setWorking(false)} />
    </div>
  );
}
