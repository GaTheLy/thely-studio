import { Check, X } from 'lucide-react';
import { isHeading, wordDiff, type ScriptRow } from '../../domain/script';
import { Button, DiffText, EditableText } from '../../ui';
import { lineId, type LinesProps } from './useScriptOps';

/** Accept or reject the agent's change on one line. */
export function ReviewButtons({ row, p }: { row: ScriptRow; p: LinesProps }) {
  const n = p.lineNumber(row.block.id);
  const [yes, no] = row.kind === 'cut' ? ['Cut it', 'Keep it'] : ['Accept', 'Reject'];
  return (
    <span className="flex shrink-0 gap-0.5">
      <Button size="sm" variant="ghost" icon={Check} aria-label={`${yes}: the agent's change to line ${n}`} title={yes} onClick={() => p.ops.review(row, true)} />
      <Button size="sm" variant="ghost" icon={X} aria-label={`${no}: the agent's change to line ${n}`} title={no} onClick={() => p.ops.review(row, false)} />
    </span>
  );
}

/**
 * A row's text. Your lines and headings are edited in place: Enter at the end starts the
 * next line, Backspace in an empty one deletes it. The agent's pending change reads as one
 * sentence (struck and underlined words) until you accept or reject it.
 */
export function RowText({ row, p, size, inlineReview }: { row: ScriptRow; p: LinesProps; size: 'reading' | 'reading-lg'; inlineReview: boolean }) {
  const b = row.block;
  const i = p.rows.indexOf(row);
  const above = p.rows.slice(0, i).reverse().find((r) => r.kind === 'line' || r.kind === 'added');
  const label = `Line ${p.lineNumber(b.id)}`;

  if (row.kind === 'line' && isHeading(b)) {
    return <EditableText id={lineId(row.id)} label="Heading" size={size === 'reading-lg' ? 'section' : 'card'} value={b.section ?? ''} onCommit={(t) => p.ops.set(b.id, { section: t })} onEnterAtEnd={() => p.ops.addAfter(b.id)} onBackspaceEmpty={() => p.ops.removeRows([row], above?.id)} />;
  }
  if (row.kind === 'line' || row.kind === 'added') {
    const text = (
      <EditableText
        id={lineId(row.id)}
        label={label}
        size={size}
        value={b.audio}
        placeholder="Write, or press Enter for a new line"
        change={row.kind === 'added' ? 'insert' : undefined}
        onCommit={(t) => p.ops.set(b.id, { audio: t })}
        onEnterAtEnd={() => p.ops.addAfter(b.id)}
        onBackspaceEmpty={() => p.ops.removeRows([row], above?.id)}
      />
    );
    return row.kind === 'added' && inlineReview ? <div className="flex items-start gap-2"><div className="min-w-0 flex-1">{text}</div><ReviewButtons row={row} p={p} /></div> : text;
  }
  const parts = row.kind === 'rewrite' ? wordDiff(row.was.audio, b.audio) : [{ kind: 'del' as const, text: b.audio }];
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1"><DiffText parts={parts} size={size} /></div>
      {inlineReview && <ReviewButtons row={row} p={p} />}
    </div>
  );
}
