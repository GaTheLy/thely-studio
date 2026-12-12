import { useState } from 'react';
import { Button, Composer, DayCell, FormatTint, Message, Receipt, Section, Text, Toast } from '../../ui';
import { Demo } from './Demo';

export function KitSchedule() {
  const [dropped, setDropped] = useState<string>();
  const [toast, setToast] = useState(true);
  const [sent, setSent] = useState<string[]>([]);

  return (
    <>
      <Section title="Days and dropping">
        <Demo label="DayCell: plain, today, day off, outside the month">
          <div className="grid w-full max-w-ideas grid-cols-4 gap-2">
            <DayCell label="Thu 17" fullLabel="Thu 17 Dec" onDropItem={(i) => setDropped(`${i.kind} ${i.id} on Thu 17`)}>
              <FormatTint family="video">08:30 LinkedIn teaser</FormatTint>
              <FormatTint family="neutral" outlined>18:00 Export due</FormatTint>
            </DayCell>
            <DayCell label="Sat 12" fullLabel="Sat 12 Dec" today onDropItem={(i) => setDropped(`${i.kind} ${i.id} on Sat 12`)} />
            <DayCell label="Fri 25" fullLabel="Fri 25 Dec" dayOff onDropItem={(i) => setDropped(`${i.kind} ${i.id} on Fri 25`)} />
            <DayCell label="1" fullLabel="Thu 1 Jan" muted onDropItem={() => undefined} />
          </div>
        </Demo>
        {dropped && <Text variant="small" tone="muted">Dropped {dropped}.</Text>}
      </Section>

      <Section title="Chat">
        <div className="flex w-agent flex-col gap-4">
          <Message role="user">Move the morning routine to Saturday</Message>
          <Message role="agent" after={<Receipt title="The morning routine that finally stuck" tool="reschedule" detail="Fri 18 → Sat 19 Dec, 19:00" onOpen={() => undefined} onUndo={() => undefined} />}>
            Moved "The morning routine that finally stuck" to Sat 19 Dec at 19:00.
          </Message>
          {sent.map((t, i) => <Message key={i} role="user">{t}</Message>)}
          <Composer placeholder="Ask the agent" context="Context: board and calendar" onSend={(t) => setSent((s) => [...s, t])} />
        </div>
      </Section>

      <Section title="Toast">
        <Demo label="after a user move">
          {toast ? (
            <Toast onClose={() => setToast(false)} action={<Button size="sm" onClick={() => setToast(false)}>Undo</Button>}>
              YouTube post for "The morning routine that finally stuck" now Sat 19 at 19:00.
            </Toast>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setToast(true)}>Show again</Button>
          )}
        </Demo>
      </Section>
    </>
  );
}
