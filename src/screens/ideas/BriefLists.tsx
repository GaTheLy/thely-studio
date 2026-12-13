import type { Idea } from '../../domain/types';
import { useToggleBriefItem } from '../../hooks/useDb';
import { Checkbox, ListGroup, Section, Text } from '../../ui';

/** The idea's research, shared by every piece made from it: sources, the reading list, what to get first, and where it could go next. */
export function BriefLists({ idea }: { idea: Idea }) {
  const toggle = useToggleBriefItem();
  const { sources, learnFrom, needs, sequels } = idea.brief;
  const none = (text: string) => <Text variant="small" tone="faint">{text}</Text>;
  return (
    <div className="flex flex-col gap-8">
      <Text variant="small" tone="muted">The research below belongs to the idea, so every piece made from it shares it. Reading and needs become prep tasks for its first piece.</Text>
      <Section title="Learn from">
        {learnFrom.length === 0 ? none('No reading yet. Ask the agent to research this idea.') : (
          <ListGroup>
            {learnFrom.map((l, i) => (
              <div key={l.id} className="flex flex-col gap-0.5">
                <Checkbox label={<Text as="span" variant="small">{i + 1}. {l.title}</Text>} checked={l.done} onChange={() => toggle.mutate({ ideaId: idea.id, list: 'learnFrom', itemId: l.id })} />
                <div className="pl-6"><Text variant="caption" tone="muted">{l.why}</Text></div>
              </div>
            ))}
          </ListGroup>
        )}
      </Section>
      <Section title="Needs">
        {needs.length === 0 ? none('Nothing to get or make first.') : (
          <ListGroup>
            {needs.map((n) => <Checkbox key={n.id} label={<Text as="span" variant="small">{n.text}</Text>} checked={n.done} onChange={() => toggle.mutate({ ideaId: idea.id, list: 'needs', itemId: n.id })} />)}
          </ListGroup>
        )}
      </Section>
      <Section title="Sources">
        {sources.length === 0 ? none('No sources yet.') : (
          <ListGroup>
            {sources.map((s) => (
              <div key={s.id} className="flex flex-col">
                <Text variant="small">{s.title}</Text>
                {s.note && <Text variant="caption" tone="muted">{s.note}</Text>}
              </div>
            ))}
          </ListGroup>
        )}
        <Text variant="caption" tone="muted">We keep a short summary and the link, never the full page.</Text>
      </Section>
      {sequels.length > 0 && (
        <Section title="Sequel angles">
          <ListGroup>{sequels.map((s) => <Text key={s} variant="small">{s}</Text>)}</ListGroup>
        </Section>
      )}
    </div>
  );
}
