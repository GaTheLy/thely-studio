import { useState } from 'react';
import { Button, Composer, DayCell, DayNumber, Popover, FormatLegend, FormatMarker, FormatTint, Message, MessageTime, Receipt, ReceiptList, Section, Text, Toast, TrayChip } from '../../ui';
import { Demo } from './Demo';

export function KitSchedule() {
  const [dropped, setDropped] = useState<string>();
  const [toast, setToast] = useState(true);
  const [sent, setSent] = useState<string[]>([]);
  const [pop, setPop] = useState<HTMLElement | null>(null);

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
        <Demo label="DayCell column: Next 7 days strip">
          <div className="grid w-full max-w-ideas grid-cols-3 gap-2">
            <DayCell variant="column" label="Sat 12" fullLabel="Sat 12 Dec" today onDropItem={(i) => setDropped(`${i.kind} ${i.id} on Sat 12`)} />
            <DayCell variant="column" label="Sun 13" fullLabel="Sun 13 Dec" onDropItem={(i) => setDropped(`${i.kind} ${i.id} on Sun 13`)}>
              <FormatTint family="video">19:00 · YouTube</FormatTint>
            </DayCell>
            <DayCell variant="column" label="Fri 25" fullLabel="Fri 25 Dec" dayOff onDropItem={() => undefined} />
          </div>
        </Demo>
        <Demo label="FormatMarker, FormatLegend, TrayChip">
          <FormatMarker family="video" /> <FormatMarker family="article" hollow /> <FormatMarker family="neutral" hollow />
          <FormatLegend note="Filled: a post, one per platform. Outline: shoot, edit or target" />
          <TrayChip family="article" draggable onDragStart={() => undefined}>PyTorch vs MLX</TrayChip>
        </Demo>
        <Demo label="DayNumber, Popover">
          <DayNumber>7</DayNumber><DayNumber today>12</DayNumber><DayNumber muted>30</DayNumber><DayNumber>1 Dec</DayNumber>
          <Button size="sm" onClick={(e) => setPop(e.currentTarget)}>3 more</Button>
          {pop && (
            <Popover anchor={pop} title="Fri 4 Dec" onClose={() => setPop(null)}>
              <FormatTint family="video" dense>12:00 · TikTok</FormatTint>
              <FormatTint family="video" dense>18:00 · Shorts</FormatTint>
            </Popover>
          )}
        </Demo>
        {dropped && <Text variant="small" tone="muted">Dropped {dropped}.</Text>}
      </Section>

      <Section title="Chat">
        <div className="flex w-agent flex-col gap-4">
          <MessageTime>Today, 16:42</MessageTime>
          <Message role="user">Move the backprop explanation to Saturday</Message>
          <Message role="agent" after={<ReceiptList><Receipt title="The backprop explanation that finally stuck" tool="reschedule" detail="Fri 18 → Sat 19 Dec, 19:00" onOpen={() => undefined} onUndo={() => undefined} /></ReceiptList>}>
            Moved "The backprop explanation that finally stuck" to Sat 19 Dec at 19:00.
          </Message>
          {sent.map((t, i) => <Message key={i} role="user">{t}</Message>)}
          <Composer context="Context: board" onSend={(t) => setSent((s) => [...s, t])} />
        </div>
      </Section>

      <Section title="Toast">
        <Demo label="after a user move">
          {toast ? (
            <Toast onClose={() => setToast(false)} action={<Button size="sm" onClick={() => setToast(false)}>Undo</Button>}>
              YouTube post for "The backprop explanation that finally stuck" now Sat 19 at 19:00.
            </Toast>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setToast(true)}>Show again</Button>
          )}
        </Demo>
      </Section>
    </>
  );
}
