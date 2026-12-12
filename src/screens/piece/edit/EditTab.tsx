import { Download, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtDay } from '../../../domain/dates';
import { brollRows, defaultChecklist, editorFile, EDITORS, exportSlots } from '../../../domain/edit';
import { slips } from '../../../domain/slips';
import type { Db, Piece, Settings } from '../../../domain/types';
import { useToday, useUpdatePiece, useUpdateSettings } from '../../../hooks/useDb';
import { Button, Checkbox, DecisionCard, DecisionGroup, EditableText, EmptyState, FileDrop, Input, Section, Table, Td, Text, Th, Tr } from '../../../ui';
import { SlipPanel } from './SlipPanel';

const download = (f: { filename: string; mime: string; content: string }) => {
  const url = URL.createObjectURL(new Blob([f.content], { type: f.mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: f.filename });
  a.click();
  URL.revokeObjectURL(url);
};

/** Editing prep for a video: the slip if there is one, the B-roll list, a checklist, the editor hand-off and exports. */
export function EditTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const update = useUpdatePiece();
  const settings = useUpdateSettings();
  const [draft, setDraft] = useState('');
  const slip = slips(db, today).find((s) => s.pieceId === piece.id);
  const rows = brollRows(db, piece.id);
  const checklist = piece.editChecklist ?? defaultChecklist(db, piece);
  const setList = (editChecklist: typeof checklist) => update.mutate({ id: piece.id, patch: { editChecklist } });
  const editor = db.settings.editorExport;
  const clips = Object.values(db.shots).filter((s) => s.pieceId === piece.id).reduce((n, s) => n + s.takes.length, 0);

  return (
    <div className="flex max-w-doc flex-col gap-10">
      {slip && <SlipPanel key={slip.id} slip={slip} />}

      <Section title="B-roll">
        {rows.length === 0 ? <EmptyState>No shots yet. B-roll comes from the shot list.</EmptyState> : (
          <Table label="B-roll" head={<><Th>#</Th><Th>Shot</Th><Th>Where it goes</Th><Th>Clip</Th></>}>
            {rows.map((r) => (
              <Tr key={r.shotId}>
                <Td mono>{String(r.n).padStart(2, '0')}</Td>
                <Td><Text variant="small">{r.description}</Text></Td>
                <Td mono>{r.at ?? '–'}</Td>
                <Td>{r.clip ? <Text variant="small"><Text as="span" variant="caption" mono>{r.clip}</Text> · {r.take}</Text> : <Text variant="caption" tone="faint">Not shot yet</Text>}</Td>
              </Tr>
            ))}
          </Table>
        )}
      </Section>

      <Section title="Checklist">
        <div className="flex flex-col gap-2">
          {checklist.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <span className="pt-0.5"><Checkbox label={<span className="sr-only">{item.text}</span>} checked={item.done} onChange={() => setList(checklist.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))} /></span>
              <div className="flex-1"><EditableText label="Checklist item" value={item.text} tone={item.done ? 'muted' : 'default'} onCommit={(text) => setList(text.trim() ? checklist.map((x) => (x.id === item.id ? { ...x, text } : x)) : checklist.filter((x) => x.id !== item.id))} /></div>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove "${item.text}"`} onClick={() => setList(checklist.filter((x) => x.id !== item.id))} />
            </div>
          ))}
          <div className="flex items-center gap-2">
            <div className="flex-1"><Input aria-label="New checklist item" placeholder="Add a step" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => {
              if (e.key === 'Enter' && draft.trim()) {
                setList([...checklist, { id: `ck-${Date.now()}`, text: draft.trim(), done: false }]);
                setDraft('');
              }
            }} /></div>
            <Button size="sm" icon={Plus} disabled={!draft.trim()} onClick={() => {
              setList([...checklist, { id: `ck-${Date.now()}`, text: draft.trim(), done: false }]);
              setDraft('');
            }}>Add</Button>
          </div>
        </div>
      </Section>

      <Section title="Send to your editor">
        <DecisionGroup legend="Which editor? CDE remembers your choice.">
          {EDITORS.map((e) => (
            <DecisionCard key={e.id} name="editor" value={e.id} checked={editor === e.id} onChange={(v) => settings.mutate({ editorExport: v as Settings['editorExport'] })} title={e.title} consequence={e.consequence} />
          ))}
        </DecisionGroup>
        <div className="flex items-center gap-3">
          <Button icon={Download} disabled={rows.length === 0} onClick={() => download(editorFile(editor, piece, rows))}>Download for {EDITORS.find((e) => e.id === editor)?.title}</Button>
          <Text variant="caption" tone="muted">There's no footage in the demo yet, so the XML formats are placeholders that list the clips.</Text>
        </div>
      </Section>

      <Section title="Exports">
        <div className="flex flex-col gap-3">
          {exportSlots(db, piece.id).map(({ slot, label }) => {
            const file = piece.exports?.[slot];
            const set = (name: string) => update.mutate({ id: piece.id, patch: { exports: { ...piece.exports, [slot]: { name, at: `${today}T08:30` } } } });
            return (
              <FileDrop key={slot} label={label} value={file && `${file.name} · ${fmtDay(file.at.slice(0, 10))}`} onFile={set}>
                <Input aria-label={`Link the ${label}`} placeholder="Or paste a link or a path" onBlur={(e) => e.target.value.trim() && set(e.target.value.trim())} />
              </FileDrop>
            );
          })}
        </div>
        <div className="flex flex-wrap items-baseline gap-2">
          <Text as="span" variant="caption" tone="muted">Footage folder</Text>
          <div className="min-w-0 flex-1"><EditableText label="Footage folder" size="small" value={piece.footageFolder ?? ''} placeholder={`${db.settings.footageFolder}/${piece.title}`} onCommit={(footageFolder) => update.mutate({ id: piece.id, patch: { footageFolder } })} /></div>
          <Text as="span" variant="caption" tone="muted" mono>{clips} {clips === 1 ? 'clip' : 'clips'}</Text>
        </div>
      </Section>
    </div>
  );
}
