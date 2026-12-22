import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Shot } from '../../domain/types';
import { Button, CopyButton, DiffText, DragHandle, SelectionBar, StageSteps, EditableText, FeedPreview, FileDrop, FilmingNote, FramingIcon, FramingSelect, ReviewBar, RowTools, ScriptComment, Section, Text, ThumbnailSketch } from '../../ui';
import { Demo } from './Demo';

export function KitScript() {
  const [note, setNote] = useState('Close-up, a page full of symbols');
  const [sent, setSent] = useState(false);
  const [framing, setFraming] = useState<Shot['framing']>('medium');
  const [moved, setMoved] = useState<string>();
  const [file, setFile] = useState<string>();
  return (
    <Section title="Script and shot list">
      <Demo label="EditableText change">
        <div className="flex w-100 flex-col gap-1">
          <EditableText label="Removed line" change="delete" size="reading" value="I worked through about sixty problems in total, give or take a few." onCommit={() => undefined} />
          <EditableText label="Added line" change="insert" size="reading" value="That's 62 problems, from dot products to eigenvectors." onCommit={() => undefined} />
        </div>
      </Demo>
      <Demo label="DiffText (a pending rewrite as one sentence)">
        <div className="w-160">
          <DiffText parts={[{ kind: 'same', text: 'The first one was ' }, { kind: 'del', text: 'honestly pretty ' }, { kind: 'same', text: 'disappointing.' }]} />
          <DiffText parts={[{ kind: 'del', text: 'Here is what I found out about each one of them.' }, { kind: 'same', text: ' ' }, { kind: 'ins', text: 'Only one of them is still on my laptop.' }]} />
        </div>
      </Demo>
      <Demo label="SelectionBar">
        <div className="w-160"><SelectionBar count={3}><Button size="sm">Comment</Button><Button size="sm">Delete</Button></SelectionBar></div>
      </Demo>
      <Demo label="StageSteps">
        <StageSteps current="writing" onBack={() => undefined} steps={[{ id: 'idea', label: 'Idea', to: '/ideas' }, { id: 'queued', label: 'Queued' }, { id: 'writing', label: 'Writing' }, { id: 'production', label: 'Production' }, { id: 'scheduled', label: 'Scheduled' }, { id: 'published', label: 'Published' }]} />
      </Demo>
      <Demo label="ReviewBar">
        <div className="w-160">
          <ReviewBar actions={<><Button size="sm" variant="ghost">Compare with v2</Button><Button size="sm">Reject</Button><Button size="sm" variant="primary">Accept all</Button></>}>
            The agent rewrote 4 lines and cut 2 in v3 · 16:51. Lines you typed in are untouched.
          </ReviewBar>
        </div>
      </Demo>
      <Demo label="FilmingNote">
        <FilmingNote label="Filming note" value={note} onCommit={setNote} />
        <FilmingNote label="Empty filming note" value="" onCommit={() => undefined} />
      </Demo>
      <Demo label="ScriptComment">
        <div className="w-100">
          <ScriptComment text="Say how many problems that was" sent={sent} onSend={() => setSent(true)} onResolve={() => setSent(false)} />
        </div>
      </Demo>
      <Demo label="DragHandle and RowTools (hover the row)">
        <div className="group flex w-100 items-start gap-2">
          <RowTools>
            <DragHandle id="kit-row" label="this row" onMove={(d) => setMoved(d < 0 ? 'up' : 'down')} />
            <Button size="sm" variant="ghost" icon={Trash2} aria-label="Delete this row" />
          </RowTools>
          <Text variant="reading">A row with tools that show on hover or focus.{moved ? ` Moved ${moved}.` : ''}</Text>
        </div>
      </Demo>
      <Demo label="FramingIcon and FramingSelect">
        {(['close-up', 'medium', 'wide', 'insert', 'screen'] as const).map((f) => <FramingIcon key={f} framing={f} />)}
        <div className="w-34"><FramingSelect label="Framing" value={framing} onChange={setFraming} /></div>
      </Demo>
      <Demo label="CopyButton">
        <CopyButton text="Twelve minutes, every morning, even on bad days." />
        <CopyButton label="Copy as HTML" text="<p>Hello</p>" />
        <CopyButton text="" />
      </Demo>
      <Demo label="ThumbnailSketch">
        <div className="grid w-160 grid-cols-3 gap-3">
          <ThumbnailSketch text="12 MINUTES" />
          <ThumbnailSketch text="1 NEURON / 1 MISTAKE" />
          <ThumbnailSketch text="BEFORE / AFTER" />
        </div>
      </Demo>
      <Demo label="FeedPreview">
        <div className="w-100">
          <FeedPreview name="Abelito's studio" text="I tried every backprop explanation on the internet. One stuck. The full video is out Friday at 19:00. Here is the part nobody tells you about routines" more cover="Cover image" />
        </div>
      </Demo>
      <Demo label="FileDrop (drop a file from your desktop)">
        <div className="w-100"><FileDrop label="16:9 master" value={file} onFile={setFile} /></div>
      </Demo>
    </Section>
  );
}
