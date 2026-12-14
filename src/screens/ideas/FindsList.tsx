import { useState } from 'react';
import { fmtDay } from '../../domain/dates';
import type { Db } from '../../domain/types';
import { useSendMessage } from '../../hooks/useDb';
import { Button, Chip, EmptyState, ListGroup, Text } from '../../ui';
import { NewIdeaSheet, type NewIdeaInitial } from './NewIdeaSheet';

/**
 * Every find and research brief. "Make it an idea" opens New idea with the find filled in; "Talk about this" asks the agent.
 * `phone` stacks each row, uses the phone's 44 px buttons, opens New idea from the bottom and goes to the phone's idea page.
 */
export function FindsList({ db, phone = false }: { db: Db; phone?: boolean }) {
  const send = useSendMessage();
  const [from, setFrom] = useState<NewIdeaInitial>();
  const used = new Set(Object.values(db.ideas).flatMap((i) => i.findIds));
  const finds = Object.values(db.finds).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const size = phone ? 'lg' : 'sm';

  return (
    <>
      {finds.length === 0 ? (
        <EmptyState>No finds yet. Finds from your research topics arrive each morning, and briefs you ask for land here too.</EmptyState>
      ) : (
        <ListGroup>
          {finds.map((f) => (
            <div key={f.id} className={phone ? 'flex flex-col gap-2' : 'flex items-start gap-3'}>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Text variant="caption" tone="muted" mono>{f.kind === 'brief' ? `Brief · ${f.sourceCount} sources` : f.source} · {fmtDay(f.savedAt.slice(0, 10))}</Text>
                <Text variant="small">{f.title}</Text>
                <Text variant="caption" tone="muted">{f.why}</Text>
              </div>
              {/* On the Mac the buttons sit in the row itself; on the phone they wrap below the text. */}
              <div className={phone ? 'flex flex-wrap items-center gap-2' : 'contents'}>
                {used.has(f.id) ? (
                  <Chip>Already an idea</Chip>
                ) : (
                  f.kind === 'find' && (
                    <Button size={size} onClick={() => setFrom({ title: f.title, fromFindId: f.id })}>
                      Make it an idea
                    </Button>
                  )
                )}
                <Button size={size} variant="ghost" onClick={() => send.mutate({ thread: 'ideas', text: `Tell me about "${f.title}"` })}>Talk about this</Button>
              </div>
            </div>
          ))}
        </ListGroup>
      )}
      <NewIdeaSheet db={db} open={Boolean(from)} initial={from} onClose={() => setFrom(undefined)} placement={phone ? 'bottom' : 'right'} base={phone ? '/m' : ''} />
    </>
  );
}
