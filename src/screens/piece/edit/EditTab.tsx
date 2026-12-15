import { Download, FolderOpen, FolderOutput, Play, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { fmtDay } from '../../../domain/dates';
import { brollCsv, brollRows, exportSlots, fmtDuration, roughCutSec, type BrollRow } from '../../../domain/edit';
import { slipFor } from '../../../domain/slips';
import { fcpxmlTimeline, premiereXmlTimeline } from '../../../domain/timelines';
import type { Db, Piece } from '../../../domain/types';
import { useChooseMediaFile, useExportCapCutFolder, usePrintHtml, useSaveExport, useToday, useUpdatePiece } from '../../../hooks/useDb';
import { useToast } from '../../../shell/Toasts';
import { Button, EmptyState, FileDrop, LinkButton, Section, Table, Td, Text, Th, Tr } from '../../../ui';
import { FolderBar } from '../FolderBar';
import { guessMediaKind, MediaPreview, type PreviewItem } from './MediaPreview';
import { SlipPanel } from './SlipPanel';

/** Plain printable HTML table for the B-roll list. */
const brollPrintHtml = (title: string, rows: BrollRow[]) => {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<h2>${esc(title)}: B-roll</h2><table><tr><th>#</th><th>Shot</th><th>Where it goes</th><th>Clip</th></tr>${rows
    .map((r) => `<tr><td>${String(r.n).padStart(2, '0')}</td><td>${esc(r.description)}</td><td>${r.at ?? ''}</td><td>${esc(r.clip ? `${r.clip}${r.durationSec ? ` (${fmtDuration(r.durationSec)})` : ''}` : 'Not shot yet')}</td></tr>`)
    .join('')}</table>`;
};

/** Editing prep for a video: the slip if there is one, the B-roll list, the hand-off, exports, and live preview. */
export function EditTab({ db, piece }: { db: Db; piece: Piece }) {
  const today = useToday();
  const update = useUpdatePiece();
  const chooseMedia = useChooseMediaFile();
  const saveExport = useSaveExport();
  const exportCapCut = useExportCapCutFolder();
  const printHtml = usePrintHtml();
  const toast = useToast();
  const [selectedPreview, setSelectedPreview] = useState<string>();
  const slip = slipFor(db, today, piece.id);
  const rows = brollRows(db, piece.id);
  const hasLinkedClips = rows.some((r) => Boolean(r.clip));
  const totalSec = roughCutSec(rows);
  const slots = exportSlots(db, piece.id);
  const footageByName = new Map((piece.footage ?? []).map((f) => [f.name, f]));

  const previewItems: PreviewItem[] = [];
  for (const { slot, label } of slots) {
    const file = piece.exports?.[slot];
    if (!file) continue;
    const diskPath = file.path ?? (file.name.startsWith('/') ? file.name : undefined);
    previewItems.push({
      id: `export:${slot}`,
      label,
      name: file.name.split('/').pop() ?? file.name,
      path: diskPath,
      kind: guessMediaKind(diskPath ?? file.name),
    });
  }
  for (const r of rows) {
    if (!r.clip) continue;
    const f = footageByName.get(r.clip);
    const diskPath = piece.footageFolder ? `${piece.footageFolder.replace(/\/$/, '')}/${r.clip}` : undefined;
    previewItems.push({
      id: `shot:${r.shotId}`,
      label: `Shot ${String(r.n).padStart(2, '0')}`,
      name: r.clip,
      path: diskPath,
      kind: f?.kind ?? guessMediaKind(r.clip),
      durationSec: r.durationSec,
      width: f?.width,
      height: f?.height,
    });
  }

  return (
    <div className="flex flex-col gap-8 @5xl:flex-row @5xl:items-start">
      <div className="flex min-w-0 max-w-doc flex-1 flex-col gap-10">
        {slip && <SlipPanel key={slip.id} slip={slip} />}

        <Section title="B-roll">
          {totalSec > 0 && (
            <Text variant="caption" tone="muted" mono>
              Rough cut · {fmtDuration(totalSec)}
            </Text>
          )}
          {rows.length === 0 ? <EmptyState action={<LinkButton size="sm" to={`/pieces/${piece.id}/shots`}>Open the shot list</LinkButton>}>No shots yet. B-roll comes from the shot list.</EmptyState> : (
            <Table label="B-roll" head={<><Th>#</Th><Th>Shot</Th><Th>Where it goes</Th><Th>Clip</Th></>}>
              {rows.map((r) => (
                <Tr key={r.shotId}>
                  <Td mono>{String(r.n).padStart(2, '0')}</Td>
                  <Td><Text variant="small">{r.description}</Text></Td>
                  <Td mono>{r.at ?? '–'}</Td>
                  <Td>
                    {r.clip ? (
                      <div className="flex items-center gap-1.5">
                        <Text variant="small">
                          <Text as="span" variant="caption" mono>{r.clip}</Text>
                          {r.durationSec ? <Text as="span" variant="caption" tone="muted" mono> · {fmtDuration(r.durationSec)}</Text> : null}
                          {r.take ? ` · ${r.take}` : ''}
                        </Text>
                        {piece.footageFolder && (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Play}
                            aria-label={`Preview ${r.clip}`}
                            onClick={() => setSelectedPreview(`shot:${r.shotId}`)}
                          />
                        )}
                      </div>
                    ) : <Text variant="caption" tone="faint">Not shot yet</Text>}
                  </Td>
                </Tr>
              ))}
            </Table>
          )}
        </Section>

        <Section title="Hand-off">
          <Text variant="small" tone="muted">Export your kept takes in script order into your editor, or share a B-roll sheet.</Text>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              icon={Download}
              disabled={!hasLinkedClips || saveExport.isPending}
              onClick={() =>
                saveExport.mutate(fcpxmlTimeline(piece, rows), {
                  onSuccess: (res) => {
                    if (res.saved && res.path) toast({ text: `Saved ${res.path.split('/').pop() ?? res.path}.` });
                  },
                  onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }),
                })
              }
            >
              Final Cut / Resolve (.fcpxml)
            </Button>
            <Button
              icon={Download}
              disabled={!hasLinkedClips || saveExport.isPending}
              onClick={() =>
                saveExport.mutate(premiereXmlTimeline(piece, rows), {
                  onSuccess: (res) => {
                    if (res.saved && res.path) toast({ text: `Saved ${res.path.split('/').pop() ?? res.path}.` });
                  },
                  onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }),
                })
              }
            >
              Premiere (.xml)
            </Button>
            <Button
              icon={FolderOutput}
              disabled={!hasLinkedClips || exportCapCut.isPending}
              onClick={() =>
                exportCapCut.mutate(piece.id, {
                  onSuccess: (res) => {
                    if (res.saved) toast({ text: `Exported ${res.count} numbered clips for CapCut.` });
                  },
                  onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }),
                })
              }
            >
              CapCut folder
            </Button>
            <Button
              variant="ghost"
              icon={Download}
              disabled={rows.length === 0 || saveExport.isPending}
              onClick={() =>
                saveExport.mutate(brollCsv(piece, rows), {
                  onSuccess: (res) => {
                    if (res.saved && res.path) toast({ text: `Saved ${res.path.split('/').pop() ?? res.path}.` });
                  },
                  onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }),
                })
              }
            >
              B-roll CSV
            </Button>
            <Button
              variant="ghost"
              icon={Printer}
              disabled={rows.length === 0 || printHtml.isPending}
              onClick={() =>
                printHtml.mutate(
                  { title: `${piece.title}: B-roll`, html: brollPrintHtml(piece.title, rows) },
                  { onError: (e) => toast({ text: e instanceof Error ? e.message : String(e) }) },
                )
              }
            >
              Print
            </Button>
          </div>
          {!hasLinkedClips && rows.length > 0 && (
            <Text variant="caption" tone="muted">Link clips to your shots first to unlock editor timelines.</Text>
          )}
        </Section>

        <Section title="Exports">
          <div className="flex flex-col gap-3">
            {slots.map(({ slot, label }) => {
              const file = piece.exports?.[slot];
              const set = (name: string, path?: string) => {
                update.mutate({
                  id: piece.id,
                  patch: {
                    exports: {
                      ...piece.exports,
                      [slot]: { name, ...(path ? { path } : {}), at: `${today}T08:30` },
                    },
                  },
                });
                setSelectedPreview(`export:${slot}`);
              };
              const onDrop = (raw: string) => {
                const trimmed = raw.trim();
                if (!trimmed) return;
                const isPath = trimmed.startsWith('/');
                set(isPath ? (trimmed.split('/').pop() ?? trimmed) : trimmed, isPath ? trimmed : undefined);
              };
              const pick = () =>
                chooseMedia.mutate(undefined, {
                  onSuccess: (picked) => {
                    if (picked) set(picked.name, picked.path);
                  },
                });
              const clear = () => {
                const next = Object.fromEntries(Object.entries(piece.exports ?? {}).filter(([k]) => k !== slot));
                update.mutate({ id: piece.id, patch: { exports: next } });
              };
              return (
                <FileDrop key={slot} label={label} hint="Drop a video or photo here, or choose a file" value={file && `${file.name} · ${fmtDay(file.at.slice(0, 10))}`} onFile={onDrop}>
                  <div className="flex items-center gap-2">
                    <Button size="sm" icon={FolderOpen} disabled={chooseMedia.isPending} onClick={pick}>
                      {file ? 'Change file' : 'Choose file'}
                    </Button>
                    {file && (
                      <Button size="sm" variant="ghost" icon={X} aria-label={`Remove ${label}`} onClick={clear}>
                        Remove
                      </Button>
                    )}
                  </div>
                </FileDrop>
              );
            })}
          </div>
          <FolderBar db={db} piece={piece} />
        </Section>
      </div>

      {previewItems.length > 0 && (
        <div className="w-full shrink-0 @5xl:sticky @5xl:top-6 @5xl:w-88">
          <MediaPreview items={previewItems} selectedId={selectedPreview} onSelect={setSelectedPreview} />
        </div>
      )}
    </div>
  );
}
