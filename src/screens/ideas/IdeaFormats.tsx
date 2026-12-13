import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PLATFORM_NAMES, STAGE_NAMES } from '../../domain/board';
import { fmtDay } from '../../domain/dates';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { briefProgress, formatState } from '../../domain/ideas';
import type { Db, Idea, IdeaFormat } from '../../domain/types';
import { useAddIdeaFormat, useAddIdeaToPlan, useRemoveIdeaFormat } from '../../hooks/useDb';
import { useToast } from '../../shell/Toasts';
import { Button, FormatIcon, LinkButton, ListGroup, Section, Select, Text } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/**
 * The idea's formats: the ways you'll tell it. Each one says where it stands (not planned, in
 * a plan, on the board, posted) and what's next; a format reaches the board through a plan.
 */
export function IdeaFormats({ db, idea, open, onOpen }: { db: Db; idea: Idea; open?: IdeaFormat; onOpen: (formatId: string) => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const addToPlan = useAddIdeaToPlan();
  const addFormat = useAddIdeaFormat();
  const remove = useRemoveIdeaFormat();
  const [adding, setAdding] = useState<Format | ''>('');
  const onError = (e: Error) => toast({ text: e.message });

  return (
    <Section title="Formats">
      <Text variant="small" tone="muted">One idea, told in as many formats as you like. Each format has its own brief and becomes its own piece on the board.</Text>
      <ListGroup>
        {idea.formats.map((f) => {
          const state = formatState(db, f);
          const p = briefProgress(f);
          const posted = state.kind === 'piece' && state.piece.stage === 'published';
          return (
            <div key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" onClick={() => onOpen(f.id)} aria-pressed={open?.id === f.id} className="flex min-w-48 flex-1 items-center gap-2 rounded-tag text-left">
                <FormatIcon format={f.format} />
                <span className="flex flex-col">
                  <Text as="span" variant="small">{FORMAT_NAMES[f.format]}{open?.id === f.id ? ' · open below' : ''}</Text>
                  <Text as="span" variant="caption" tone="muted">{f.platforms.map((x) => PLATFORM_NAMES[x]).join(', ')} · brief {p.done} of {p.total}</Text>
                </span>
              </button>
              <Text as="span" variant="caption" tone="muted">
                {state.kind === 'bank' ? 'Not planned yet'
                  : state.kind === 'plan' ? `In the plan for ${fmtDay(state.date, true)}`
                  : posted ? 'Posted'
                  : `On the board · ${STAGE_NAMES[state.piece.stage]}`}
              </Text>
              {state.kind === 'bank' && (
                <span className="flex gap-1">
                  <Button size="sm" disabled={addToPlan.isPending} onClick={() => addToPlan.mutate({ ideaId: idea.id, formatId: f.id }, { onSuccess: (planId) => navigate(`/ideas/plans/${planId}`), onError })}>Add to plan</Button>
                  {idea.formats.length > 1 && <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove the ${FORMAT_NAMES[f.format].toLowerCase()}`} onClick={() => remove.mutate({ ideaId: idea.id, formatId: f.id }, { onError })} />}
                </span>
              )}
              {state.kind === 'plan' && <LinkButton size="sm" to={`/ideas/plans/${state.planId}`}>Open the plan</LinkButton>}
              {state.kind === 'piece' && <LinkButton size="sm" to={`/pieces/${state.piece.id}`}>Open the piece</LinkButton>}
            </div>
          );
        })}
      </ListGroup>
      <div className="flex items-center gap-2">
        <div className="w-44">
          <Select aria-label="Another format" value={adding} onChange={(e) => setAdding(e.target.value as Format | '')}>
            <option value="">Another format…</option>
            {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
          </Select>
        </div>
        <Button size="sm" icon={Plus} disabled={!adding || addFormat.isPending} onClick={() => adding && addFormat.mutate({ ideaId: idea.id, format: adding }, { onSuccess: (id) => { setAdding(''); onOpen(id); }, onError })}>Add format</Button>
      </div>
    </Section>
  );
}
