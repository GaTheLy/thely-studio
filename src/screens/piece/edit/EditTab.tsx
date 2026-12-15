import { Download, Printer } from 'lucide-react';
import { fmtDay } from '../../../domain/dates';
import { brollCsv, brollRows, exportSlots, type BrollRow } from '../../../domain/edit';
import { slipFor } from '../../../domain/slips';
import type { Db, Piece } from '../../../domain/types';
import { useSaveExport, useToday, useUpdatePiece } from '../../../hooks/useDb';
import { useToast } from '../../../shell/Toasts';
import { Button, EmptyState, FileDrop, Input, LinkButton, Section, Table, Td, Text, Th, Tr } from '../../../ui';
import { SlipPanel } from './SlipPanel';
import { FolderBar } from '../FolderBar';

/** Prints just the B-roll list, in a plain page of its own. */
const printList = (title: string, rows: BrollRow[]) => {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) return;
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  w.document.write(`<title>${esc(title)}: B-roll</title><h2>${esc(title)}: B-roll</h2><table border="1" cellpadding="6" cellspacing="0"><tr><th>#</th><th>Shot</th><th>Where it goes</th><th>Clip</th></tr>${rows
    .map((r) => `<tr><td>${String(r.n).padStart(2, '0')}</td><td>${esc(r.description)}</td><td>${r.at ?? ''}</td><td>${esc(r.clip ? `${r.clip} (${r.take ?? ''})` : 'Not shot yet')}</td></tr>`)
    .join('')}</table>`);
  w.document.close();
  w.print();
};

/** Editing prep for a video: the slip if there is one, the B-roll list, the hand-off and exports. */
export function EditTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const update = useUpdatePiece();
  const saveExport = useSaveExport();
  const toast = useToast();
  const slip = slipFor(db, today, piece.id);
  const rows = brollRows(db, piece.id);

  return (
    <div className="flex max-w-doc flex-col gap-10">
      {slip && <SlipPanel key={slip.id} slip={slip} />}

      <Section title="B-roll">
        {rows.length === 0 ? <EmptyState action={<LinkButton size="sm" to={`/pieces/${piece.id}/shots`}>Open the shot list</LinkButton>}>No shots yet. B-roll comes from the shot list.</EmptyState> : (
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

      <Section title="Hand-off">
        <Text variant="small" tone="muted">The B-roll list for whoever edits: each shot, where it goes and which take to use.</Text>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            icon={Download}
            disabled={rows.length === 0 || saveExport.isPending}
            onClick={() =>
              saveExport.mutate(brollCsv(piece, rows), {
                onSuccess: (res) => {
                  if (res.saved && res.path) {
                    const name = res.path.split('/').pop() ?? res.path;
                    toast({ text: `Saved ${name}.` });
                  }
                },
              })
            }
          >
            Download the B-roll list
          </Button>
          <Button icon={Printer} disabled={rows.length === 0} onClick={() => printList(piece.title, rows)}>Print</Button>
        </div>
        <Text variant="caption" tone="muted">Timelines for CapCut, Premiere, Final Cut and Resolve come once CDE can read your footage.</Text>
      </Section>

      <Section title="Exports">
        <div className="flex flex-col gap-3">
          {exportSlots(db, piece.id).map(({ slot, label }) => {
            const file = piece.exports?.[slot];
            const set = (name: string) => update.mutate({ id: piece.id, patch: { exports: { ...piece.exports, [slot]: { name, at: `${today}T08:30` } } } });
            return (
              <FileDrop key={slot} label={label} hint="Drop a file to link it, or paste where it is" value={file && `${file.name} · ${fmtDay(file.at.slice(0, 10))}`} onFile={set}>
                <Input aria-label={`Link the ${label}`} placeholder="Or paste a link or a path" onBlur={(e) => e.target.value.trim() && set(e.target.value.trim())} />
              </FileDrop>
            );
          })}
        </div>
        <FolderBar db={db} piece={piece} />
      </Section>
    </div>
  );
}
