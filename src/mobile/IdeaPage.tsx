import { ArrowRight, ChevronLeft, MessageSquare, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { isMade, piecesOf } from '../domain/ideas';
import { useDb } from '../hooks/useDb';
import { BriefLists } from '../screens/ideas/BriefLists';
import { IdeaLists } from '../screens/ideas/IdeaLists';
import { IdeaNotes } from '../screens/ideas/IdeaNotes';
import { IdeaTitle } from '../screens/ideas/IdeaTitle';
import { MadeAs } from '../screens/ideas/MadeAs';
import { MakeItSheet } from '../screens/ideas/MakeItSheet';
import { useRemoveIdeaWithUndo } from '../screens/ideas/useRemoveIdeaWithUndo';
import { Button, EmptyState, LinkButton, LoadError, Skeleton, Text } from '../ui';

/** One idea on the phone: the Mac's idea page, stacked. Everything edits in place. */
export function IdeaPage() {
  const { ideaId = '' } = useParams();
  const db = useDb();
  const remove = useRemoveIdeaWithUndo('/m/ideas');
  const [making, setMaking] = useState(false);
  const back = <div><LinkButton to="/m/ideas" variant="ghost" size="lg" icon={ChevronLeft}>Ideas</LinkButton></div>;

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading the idea" />;
  const data = db.data;
  const idea = data.ideas[ideaId];
  if (!idea) return <div className="flex flex-col gap-2">{back}<EmptyState>This idea isn't here any more. It may have been removed or undone.</EmptyState></div>;
  const made = isMade(data, idea);
  const pieces = piecesOf(data, idea);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        {back}
        <IdeaTitle idea={idea} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="lg" icon={ArrowRight} onClick={() => setMaking(true)}>{made ? 'Make another format' : 'Make it'}</Button>
          <LinkButton to={`/m/agent/${encodeURIComponent(`idea:${idea.id}`)}`} size="lg" icon={MessageSquare}>Chat</LinkButton>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Text variant="small" tone="muted">Lists</Text>
        <IdeaLists db={data} idea={idea} />
      </div>
      {/* Keyed by the saved notes too, so an Undo or a change on the Mac shows in the field. */}
      <IdeaNotes key={`${idea.id}:${idea.notes}`} idea={idea} />
      <BriefLists idea={idea} />
      {pieces.length > 0 && <MadeAs db={data} ideaTitle={idea.title} pieces={pieces} />}
      {!made && <div><Button variant="ghost" size="lg" icon={Trash2} disabled={remove.pending} onClick={() => remove.remove(idea)}>Remove idea</Button></div>}
      <MakeItSheet db={data} idea={idea} open={making} onClose={() => setMaking(false)} />
    </div>
  );
}
