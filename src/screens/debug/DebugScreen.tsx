import { useState } from 'react';
import { boardColumns, outputsLabel, PLATFORM_NAMES } from '../../domain/board';
import { fmtDay } from '../../domain/dates';
import { useChanges, useDb, useResetDemo, useToday, useUndoChange } from '../../hooks/useDb';
import { Banner, Button, Chip, EmptyState, LoadError, PageHeader, Receipt, ReceiptList, Section, Skeleton, Table, Td, Text, Th, Tr } from '../../ui';

/** Developer page: what's in the mock db, and Undo for every agent change. */
export function DebugScreen() {
  const db = useDb();
  const changes = useChanges();
  const undo = useUndoChange();
  const reset = useResetDemo();
  const today = useToday();
  const [error, setError] = useState<string>();

  const onUndo = (id: string) => {
    setError(undefined);
    undo.mutate(id, { onError: (e) => setError(e.message) });
  };

  if (!db.data) return db.isError ? <LoadError /> : <Skeleton rows={8} label="Loading the mock database" />;
  const data = db.data;
  const pieces = Object.values(boardColumns(Object.values(data.pieces), Object.values(data.outputs), today)).flat();
  const outputs = Object.values(data.outputs).filter((o) => pieces.some((p) => p.id === o.pieceId));

  return (
    <div className="flex flex-col gap-12 pb-12">
      <PageHeader
        title="Debug"
        subtitle={`The mock database. Today is ${fmtDay(today, true)} ${today.slice(0, 4)}.`}
        actions={
          <>
            <Button onClick={() => reset.mutate('empty')} disabled={reset.isPending}>Start empty</Button>
            <Button onClick={() => reset.mutate('seed')} disabled={reset.isPending}>Reset demo data</Button>
          </>
        }
      />
      {error && <Banner>{error}</Banner>}

      <Section title={`Agent changes · ${changes.data?.length ?? 0}`}>
        {changes.data?.length ? (
          <div className="max-w-ideas">
            <ReceiptList>
              {changes.data.map((c) => (
                <Receipt key={c.id} title={c.summary} tool={c.tool} detail={`${c.detail} · ${c.at.slice(5).replace('T', ' ')}`} undone={c.undone} onUndo={() => onUndo(c.id)} />
              ))}
            </ReceiptList>
          </div>
        ) : (
          <EmptyState>No agent changes yet. They appear here as soon as the agent does something.</EmptyState>
        )}
      </Section>

      <Section title={`Pieces on the board · ${pieces.length}`}>
        {pieces.length ? (
          <Table label="Pieces" head={<><Th>Title</Th><Th>Format</Th><Th>Stage</Th><Th>Target</Th><Th>Outputs</Th></>}>
            {pieces.map((p) => (
              <Tr key={p.id}>
                <Td>{p.title}</Td>
                <Td mono>{p.format}</Td>
                <Td mono>{p.stage}</Td>
                <Td mono>{p.targetDate ?? '–'}</Td>
                <Td><Text variant="small" tone="secondary">{outputsLabel(Object.values(data.outputs).filter((o) => o.pieceId === p.id))}</Text></Td>
              </Tr>
            ))}
          </Table>
        ) : (
          <EmptyState>No pieces yet. Making an idea in Ideas puts pieces here.</EmptyState>
        )}
      </Section>

      <Section title={`Outputs · ${outputs.length}`}>
        {outputs.length === 0 ? (
          <EmptyState>No outputs yet. Each piece's posts appear here once it has a platform.</EmptyState>
        ) : (
          <Table label="Outputs" head={<><Th>Piece</Th><Th>Output</Th><Th>Platform</Th><Th>Scheduled</Th><Th>Status</Th></>}>
            {outputs.map((o) => (
              <Tr key={o.id}>
                <Td><Text variant="small">{data.pieces[o.pieceId]?.title}</Text></Td>
                <Td><Chip>{o.label}</Chip></Td>
                <Td mono>{PLATFORM_NAMES[o.platform]}</Td>
                <Td mono>{o.scheduledAt?.replace('T', ' ') ?? 'Not scheduled'}</Td>
                <Td mono>{o.status}</Td>
              </Tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
