import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { fmtDay } from '../../domain/dates';
import { familyOf, FORMAT_NAMES } from '../../domain/format';
import { filterIdeas, isMade, piecesOf, planOrder } from '../../domain/ideas';
import { STAGE_NAMES } from '../../domain/board';
import { insights } from '../../domain/insights';
import type { Db, Idea } from '../../domain/types';
import { useDb, useRestoreRows, useToday } from '../../hooks/useDb';
import { useRemoveIdea, useRemoveList, useRestoreList } from '../../hooks/useIdeas';
import { useToast } from '../../shell/Toasts';
import { Button, EmptyState, FormatDot, ListGroup, LoadError, Segmented, Select, Skeleton, Table, Td, Text, Th, Tr } from '../../ui';
import { IdeasHeader } from './IdeasHeader';
import { MakeItSheet } from './MakeItSheet';
import { WorkingSheet } from './WorkingSheet';

/** What an idea was made as: each piece as "Format · Stage", linking to it. */
function MadeAs({ db, idea }: { db: Db; idea: Idea }) {
  const pieces = piecesOf(db, idea);
  if (pieces.length === 0) return <Text as="span" variant="caption" tone="muted">Not made yet</Text>;
  return pieces.map((p) => (
    <Link key={p.id} to={`/pieces/${p.id}`} onClick={(e) => e.stopPropagation()} className="block whitespace-nowrap rounded-tag">
      <Text as="span" variant="caption" tone="muted">{FORMAT_NAMES[p.format]} · {STAGE_NAMES[p.stage]}</Text>
    </Link>
  ));
}

/**
 * The idea bank: ideas with nothing made yet, their why now, and Make it on each row. Ideas
 * something was made from move to "Made into pieces" below.
 */
export function IdeaBankScreen() {
  const db = useDb();
  const today = useToday();
  const navigate = useNavigate();
  const [list, setList] = useState('all');
  const [pillar, setPillar] = useState('');
  const [working, setWorking] = useState(false);
  const [showMade, setShowMade] = useState(false);
  const [making, setMaking] = useState<string>();
  const removeList = useRemoveList();
  const restore = useRestoreList();
  const removeIdea = useRemoveIdea();
  const restoreRows = useRestoreRows();
  const toast = useToast();

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading ideas" />;
  const data = db.data;
  const { pillars } = data.settings.strategy;
  // Newest reason first.
  const everything = planOrder(Object.values(data.ideas));
  const made = everything.filter((i) => isMade(data, i));
  const all = everything.filter((i) => !isMade(data, i));
  const shown = filterIdeas(all, list, pillar);

  return (
    <div className="flex flex-col gap-6">
      <IdeasHeader db={data} />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="List"
          value={list}
          onChange={setList}
          options={[{ value: 'all', label: 'All', count: all.length }, ...Object.values(data.ideaLists).map((l) => ({ value: l.id, label: l.name, count: filterIdeas(all, l.id).length }))]}
        />
        {list !== 'all' && data.ideaLists[list] && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const name = data.ideaLists[list]?.name ?? 'the list';
              removeList.mutate(list, {
                onSuccess: (removed) => {
                  setList('all');
                  toast({ text: `Removed the list "${name}". Its ideas are still here.`, undo: () => void restore.mutateAsync(removed).catch(() => undefined) });
                },
              });
            }}
          >
            Remove list
          </Button>
        )}
        <span className="flex-1" />
        <div className="w-40"><Select aria-label="Pillar" value={pillar} onChange={(e) => setPillar(e.target.value)}><option value="">All pillars</option>{pillars.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></div>
      </div>

      {shown.length === 0 ? (
        <EmptyState>
          {all.length > 0
            ? 'No ideas match these filters.'
            : made.length > 0
              ? 'Every idea here has been made. Add a new one, or ask the agent for ideas from your research.'
              : 'No ideas yet. Add one, or ask the agent for ideas from your research.'}
        </EmptyState>
      ) : (
        <Table label="Ideas" head={<><Th>Idea</Th><Th>Why now</Th><Th>Make</Th></>}>
          {shown.map((i) => {
            return (
              <Tr key={i.id} onClick={() => navigate(`/ideas/${i.id}`)}>
                <Td>
                  <Link to={`/ideas/${i.id}`} onClick={(e) => e.stopPropagation()} className="rounded-tag"><Text as="span" variant="small">{i.title}</Text></Link>
                  <Text variant="caption" tone="muted">
                    {pillars.find((x) => x.id === i.pillarId)?.name ?? 'No pillar yet'}
                  </Text>
                </Td>
                <Td>
                  {i.whyNow ? (
                    <>
                      <Text variant="caption" tone="secondary">{i.whyNow.text}</Text>
                      {i.brief.sources[0]?.url && /^https?:\/\//i.test(i.brief.sources[0].url) ? (
                        <a
                          href={i.brief.sources[0].url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-block font-mono text-caption text-ink-3 underline decoration-line underline-offset-2 hover:text-ink"
                        >
                          {i.whyNow.source} · {fmtDay(i.whyNow.at.slice(0, 10))}
                        </a>
                      ) : (
                        <Text variant="caption" tone="muted" mono>{i.whyNow.source} · {fmtDay(i.whyNow.at.slice(0, 10))}</Text>
                      )}
                    </>
                  ) : <Text as="span" variant="caption" tone="faint">No find yet</Text>}
                </Td>
                <Td>
                  {/* Real buttons, outside the row's link: they open Make it or remove the idea, not navigate. */}
                  <div className="flex flex-col items-start gap-1">
                    <div className="flex items-center gap-1">
                      <Button size="sm" aria-label={`Make it: "${i.title}"`} onClick={(e) => { e.stopPropagation(); setMaking(i.id); }}>Make it</Button>
                      <Button
                        size="sm"
                        variant="destructive-ghost"
                        icon={Trash2}
                        aria-label={`Remove "${i.title}"`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeIdea.mutate(i.id, {
                            onSuccess: (rows) =>
                              toast({
                                text: `Removed "${i.title}".`,
                                undo: () => void restoreRows.mutateAsync(rows).catch(() => undefined),
                              }),
                          });
                        }}
                      />
                    </div>
                    {i.suggestedFormat && (
                      <span className="inline-flex items-center gap-1.5 text-caption text-ink-3">
                        <FormatDot family={familyOf(i.suggestedFormat)} />
                        <span>{FORMAT_NAMES[i.suggestedFormat]} suggested</span>
                      </span>
                    )}
                  </div>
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
                  <MadeAs db={data} idea={i} />
                </div>
              ))}
            </ListGroup>
          )}
        </div>
      )}
      {insights(data, today).length > 0 && <div><Button size="sm" variant="ghost" onClick={() => setWorking(true)}>What's working lately</Button></div>}
      <WorkingSheet db={data} today={today} open={working} onClose={() => setWorking(false)} />
      {making && data.ideas[making] && <MakeItSheet db={data} idea={data.ideas[making]} open onClose={() => setMaking(undefined)} />}
    </div>
  );
}
