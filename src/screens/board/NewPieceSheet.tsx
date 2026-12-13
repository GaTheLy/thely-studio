import { useState } from 'react';
import { useNavigate } from 'react-router';
import { PLATFORM_NAMES } from '../../domain/board';
import { FORMAT_NAMES, type Format } from '../../domain/format';
import { FORMAT_PLATFORMS, openFormats, planOrder } from '../../domain/ideas';
import type { Db, Platform } from '../../domain/types';
import { useCreatePiece } from '../../hooks/useDb';
import { Button, Checkbox, Field, Input, Select, Sheet, Text } from '../../ui';

const FORMATS = Object.keys(FORMAT_NAMES) as Format[];

/**
 * The user's own new piece. Every piece belongs to an idea, so it starts from one you pick (one
 * of its formats, or another format of it) or a new idea with this title. It goes through the
 * same handoff as an approved plan: the brief starts the script and the captions.
 */
export function NewPieceSheet({ db, open, onClose }: { db: Db; open: boolean; onClose: () => void }) {
  const [ideaId, setIdeaId] = useState('');
  const [title, setTitle] = useState('');
  const [choice, setChoice] = useState('');
  const [platforms, setPlatforms] = useState<Platform[] | null>(null);
  const create = useCreatePiece();
  const navigate = useNavigate();

  const idea = ideaId ? db.ideas[ideaId] : undefined;
  const ideas = planOrder(Object.values(db.ideas).filter((i) => openFormats(db, i).length > 0 || i.formats.length === 0));
  const unmade = idea ? openFormats(db, idea) : [];
  // A choice is one of the idea's formats still to make (its id), or a format name for a new one.
  const fromIdea = unmade.find((f) => f.id === choice);
  const format: Format = fromIdea?.format ?? (FORMATS.includes(choice as Format) ? (choice as Format) : (unmade[0]?.format ?? 'short'));
  const fit = FORMAT_PLATFORMS[format];
  const picked = (platforms ?? fromIdea?.platforms ?? db.settings.templates[format].platforms).filter((p) => fit.includes(p));
  const reset = () => {
    setIdeaId('');
    setTitle('');
    setChoice('');
    setPlatforms(null);
  };

  return (
    <Sheet open={open} onClose={onClose} title="New piece">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const formatId = fromIdea?.id ?? (!choice && unmade[0] ? unmade[0].id : undefined);
          create.mutate({ title: idea ? (title.trim() || idea.title) : title, format, platforms: picked, ideaId: idea?.id, ideaFormatId: formatId }, {
            onSuccess: (id) => {
              onClose();
              reset();
              navigate(`/pieces/${id}`);
            },
          });
        }}
      >
        <Field label="From which idea?" hint="Every piece belongs to an idea. Pick one, or start a new one here.">
          <Select value={ideaId} onChange={(e) => { setIdeaId(e.target.value); setChoice(''); setPlatforms(null); }}>
            <option value="">A new idea</option>
            {ideas.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </Select>
        </Field>
        <Field label={idea ? 'Title (optional)' : 'Title'}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={idea ? idea.title : "What's it called?"} required={!idea} />
        </Field>
        <Field label="Format">
          <Select value={choice || (unmade[0]?.id ?? format)} onChange={(e) => { setChoice(e.target.value); setPlatforms(null); }}>
            {unmade.length > 0 && (
              <optgroup label="From the idea, with its brief">
                {unmade.map((f) => <option key={f.id} value={f.id}>{FORMAT_NAMES[f.format]}</option>)}
              </optgroup>
            )}
            <optgroup label={idea ? 'Another format of it' : 'Format'}>
              {FORMATS.map((f) => <option key={f} value={f}>{FORMAT_NAMES[f]}</option>)}
            </optgroup>
          </Select>
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2"><Text as="span" variant="small">Where it goes</Text></legend>
          {fit.map((p) => (
            <Checkbox key={p} label={PLATFORM_NAMES[p]} checked={picked.includes(p)} onChange={() => setPlatforms(picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p])} />
          ))}
          <Text variant="caption" tone="muted">Only places a {FORMAT_NAMES[format].toLowerCase()} can go. Each gets its own caption.</Text>
        </fieldset>
        <Text variant="small" tone="muted">{fromIdea || (idea && !choice && unmade[0]) ? 'It goes into Queued, and its brief starts the script and the captions.' : 'It goes into Queued with your template for this format.'} A vertical cut, a teaser or a cross-post can be added from the piece's Posts.</Text>
        <div><Button type="submit" variant="primary" disabled={create.isPending || (!idea && !title.trim()) || picked.length === 0}>Create piece</Button></div>
      </form>
    </Sheet>
  );
}
