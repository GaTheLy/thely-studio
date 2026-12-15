import { Fragment, type ReactNode } from 'react';

const INLINE_RE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

/** Renders inline bold, italic, and code spans as safe React nodes (no HTML injection). */
export function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE_RE);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={i} className="rounded-tag bg-raised px-1 font-mono text-caption text-ink">{part.slice(1, -1)}</code>;
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function renderLinesWithBreaks(lines: string[]): ReactNode[] {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInline(line)}
    </Fragment>
  ));
}

/**
 * Lightweight, safe Markdown renderer for agent chat replies.
 * Supports paragraphs, headings, bullet/numbered lists, bold, italic, and inline code.
 */
export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="flex flex-col gap-3 text-body text-ink">
      {blocks.map((block, idx) => {
        const lines = block.split('\n');
        const heading = lines.length === 1 ? /^(#{1,3})\s+(.+)$/.exec(lines[0] ?? '') : null;
        if (heading?.[2]) {
          return (
            <p key={idx} className="font-semibold text-ink">
              {renderInline(heading[2])}
            </p>
          );
        }

        if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={idx} className="flex list-disc flex-col gap-1 pl-5">
              {lines.map((l, i) => (
                <li key={i}>{renderInline(l.replace(/^\s*[-*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
          return (
            <ol key={idx} className="flex list-decimal flex-col gap-1 pl-5">
              {lines.map((l, i) => (
                <li key={i}>{renderInline(l.replace(/^\s*\d+\.\s+/, ''))}</li>
              ))}
            </ol>
          );
        }

        return <p key={idx}>{renderLinesWithBreaks(lines)}</p>;
      })}
    </div>
  );
}
