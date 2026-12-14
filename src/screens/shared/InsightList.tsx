import { phonePath } from '../../domain/phone';
import type { Insight } from '../../domain/types';
import { useBase } from '../../hooks/useBase';
import { LinkButton, Progress, Text } from '../../ui';

/** "What's working": each insight with its basis, a small bar comparison and an action. */
export function InsightList({ list, onAction }: { list: Insight[]; onAction?: () => void }) {
  const phone = useBase() === '/m';
  return (
    <div className="flex flex-col gap-6">
      {list.map((i) => {
        const max = Math.max(...i.bars.map((b) => b.value), 1);
        return (
          <section key={i.id} className="flex flex-col gap-2">
            <Text variant="card">{i.title}</Text>
            <Text variant="caption" tone="muted" mono>Based on {i.basis}</Text>
            {i.bars.map((b) => (
              <div key={b.label} className="flex flex-col gap-1">
                <div className="flex justify-between"><Text as="span" variant="caption" tone={b.strong ? 'default' : 'muted'}>{b.label}</Text><Text as="span" variant="caption" tone="muted" mono>{b.value}</Text></div>
                <Progress label={b.label} value={b.value / max} />
              </div>
            ))}
            {i.action && <Action label={i.action.label} to={phone ? phonePath(i.action.to) : i.action.to} onAction={onAction} />}
          </section>
        );
      })}
    </div>
  );
}

/** An insight's action. On the phone, one with no phone page (Workspace) says where to do it instead. */
function Action({ label, to, onAction }: { label: string; to: string | undefined; onAction?: () => void }) {
  if (!to) return <Text variant="caption" tone="muted">{label}. Change this on your Mac.</Text>;
  return <div><LinkButton size="sm" to={to} onClick={onAction}>{label}</LinkButton></div>;
}
