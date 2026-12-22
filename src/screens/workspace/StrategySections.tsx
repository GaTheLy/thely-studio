import { Plus, Trash2 } from 'lucide-react';
import type { Strategy } from '../../domain/types';
import { Button, EditableText, ListGroup, Section, Table, Td, Text, Th, Tr } from '../../ui';

const rid = () => `x-${crypto.randomUUID().slice(0, 8)}`;

/** A list of plain sentences, each editable, with add and remove. */
function SentenceList({ label, items, onChange, addLabel }: { label: string; items: string[]; onChange: (next: string[]) => void; addLabel: string }) {
  return (
    <div className="flex flex-col gap-2">
      {items.length > 0 && (
        <ListGroup>
          {items.map((g, i) => (
            <div key={`${i}-${g}`} className="flex items-start gap-2">
              <div className="flex-1"><EditableText label={`${label} ${i + 1}`} value={g} onCommit={(t) => onChange(t.trim() ? items.map((x, j) => (j === i ? t : x)) : items.filter((_, j) => j !== i))} /></div>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove "${g}"`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
            </div>
          ))}
        </ListGroup>
      )}
      <div><Button size="sm" icon={Plus} onClick={() => onChange([...items, 'New, edit me'])}>{addLabel}</Button></div>
    </div>
  );
}

/** The few things you post about. Ideas are filed and filtered by them. */
export function PillarsSection({ strategy: s, save }: { strategy: Strategy; save: (patch: Partial<Strategy>) => void }) {
  const pillar = (id: string, patch: Partial<Strategy['pillars'][number]>) => save({ pillars: s.pillars.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  return (
    <Section title="Pillars">
      <Text variant="small" tone="muted">The few things you post about. Ideas are filed and filtered by them.</Text>
      {s.pillars.length > 0 && (
        <Table label="Pillars" head={<><Th>Pillar</Th><Th>What it covers</Th><Th><span className="sr-only">Remove</span></Th></>}>
          {s.pillars.map((p) => (
            <Tr key={p.id}>
              <Td><EditableText label="Pillar name" value={p.name} onCommit={(name) => name.trim() && pillar(p.id, { name })} /></Td>
              <Td><EditableText label="What it covers" value={p.description} placeholder="What goes in this pillar" onCommit={(description) => pillar(p.id, { description })} /></Td>
              <Td><Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${p.name}`} onClick={() => save({ pillars: s.pillars.filter((x) => x.id !== p.id) })} /></Td>
            </Tr>
          ))}
        </Table>
      )}
      <div><Button size="sm" icon={Plus} onClick={() => save({ pillars: [...s.pillars, { id: rid(), name: 'New pillar', description: '' }] })}>Add a pillar</Button></div>
    </Section>
  );
}

/** Rules the agent checks every script and caption against. */
export function GuardrailsSection({ strategy: s, save }: { strategy: Strategy; save: (patch: Partial<Strategy>) => void }) {
  return (
    <Section title="Guardrails">
      <Text variant="small" tone="muted">Rules the agent checks every script and caption against, like "Say when a tool was given to me for free".</Text>
      <SentenceList label="Guardrail" items={s.guardrails} onChange={(guardrails) => save({ guardrails })} addLabel="Add a guardrail" />
    </Section>
  );
}
