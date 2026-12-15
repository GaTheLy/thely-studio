import { Check, MessageSquare, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { FORMAT_NAMES } from '../../domain/format';
import type { Db, IdeaPitch } from '../../domain/types';
import { useCreateIdea } from '../../hooks/useIdeas';
import { useToast } from '../Toasts';
import { Button, Card, Text } from '../../ui';

/**
 * Interactive pitch card in chat: the creator can talk through any pitched idea before deciding,
 * or save only the 1-3 winners straight into their Ideas bank.
 */
export function PitchCard({
  items,
  db,
  busy,
  onTalk,
}: {
  items: IdeaPitch[];
  db: Db;
  busy: boolean;
  onTalk: (pitch: IdeaPitch) => void;
}) {
  const createIdea = useCreateIdea();
  const toast = useToast();

  const savedByTitle = new Map<string, string>();
  for (const idea of Object.values(db.ideas)) {
    savedByTitle.set(idea.title.trim().toLowerCase(), idea.id);
  }

  return (
    <Card>
      <ul className="flex flex-col divide-y divide-line">
        {items.map((item) => {
          const savedId = savedByTitle.get(item.title.trim().toLowerCase());
          return (
            <li key={item.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <Text variant="small">{item.title}</Text>
                {item.suggestedFormat && (
                  <span className="shrink-0">
                    <Text as="span" variant="caption" tone="muted">
                      {FORMAT_NAMES[item.suggestedFormat]}
                    </Text>
                  </span>
                )}
              </div>
              {item.angle && (
                <Text variant="caption" tone="secondary">
                  {item.angle}
                </Text>
              )}
              <div className="flex items-center gap-1.5 pt-1">
                {savedId ? (
                  <Link
                    to={`/ideas/${savedId}`}
                    className="inline-flex items-center gap-1 rounded-tag border border-line bg-raised px-2 py-0.5 text-caption text-ink-2 hover:text-ink"
                  >
                    <Check className="size-3" aria-hidden />
                    Saved
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    icon={Plus}
                    disabled={createIdea.isPending}
                    onClick={() =>
                      createIdea.mutate(
                        {
                          title: item.title,
                          notes: item.angle || undefined,
                          suggestedFormat: item.suggestedFormat,
                        },
                        { onSuccess: () => toast({ text: `Saved "${item.title}" to Ideas.` }) },
                      )
                    }
                  >
                    Save
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={MessageSquare}
                  disabled={busy}
                  onClick={() => onTalk(item)}
                >
                  Talk
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
