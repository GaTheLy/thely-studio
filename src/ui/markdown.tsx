import { Fragment, type ReactNode } from 'react';

const INLINE_RE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;

/** Renders inline bold, italic, strikethrough, code, and safe http(s) links as React nodes. */
export function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE_RE);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return <del key={i} className="text-ink-3 line-through">{part.slice(2, -2)}</del>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={i} className="rounded-tag bg-raised px-1 font-mono text-caption text-ink">{part.slice(1, -1)}</code>;
    }
    const link = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (link?.[1] && link[2]) {
      return (
        <a key={i} href={link[2]} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-ink-2">
          {link[1]}
        </a>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export type MdBlock =
  | { type: 'heading'; text: string }
  | { type: 'hr' }
  | { type: 'code'; text: string }
  | { type: 'quote'; paragraphs: string[][] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; lines: string[] };

const isBlank = (l: string) => l.trim().length === 0;
const isFence = (l: string) => /^\s*```/.test(l);
const isQuote = (l: string) => /^\s*>\s?/.test(l);
const isUl = (l: string) => /^\s*[-*]\s+/.test(l);
const isOl = (l: string) => /^\s*\d+\.\s+/.test(l);
const isHr = (l: string) => /^\s*([-*_])\1{2,}\s*$/.test(l);
const headingText = (l: string) => /^(#{1,3})\s+(.+)$/.exec(l)?.[2];

/** Pure line-by-line Markdown block parser (zero external deps, XSS-safe). */
export function parseMarkdownBlocks(raw: string): MdBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (isBlank(line)) {
      i++;
      continue;
    }

    if (isFence(line)) {
      i++;
      const codeLines: string[] = [];
      while (i < lines.length && !isFence(lines[i] ?? '')) {
        codeLines.push(lines[i] ?? '');
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', text: codeLines.join('\n') });
      continue;
    }

    if (isHr(line)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    const h = headingText(line);
    if (h) {
      blocks.push({ type: 'heading', text: h });
      i++;
      continue;
    }

    if (isQuote(line)) {
      const paragraphs: string[][] = [];
      let current: string[] = [];
      while (i < lines.length && isQuote(lines[i] ?? '')) {
        const inner = (lines[i] ?? '').replace(/^\s*>\s?/, '');
        if (isBlank(inner)) {
          if (current.length) {
            paragraphs.push(current);
            current = [];
          }
        } else {
          current.push(inner);
        }
        i++;
      }
      if (current.length) paragraphs.push(current);
      if (paragraphs.length) blocks.push({ type: 'quote', paragraphs });
      continue;
    }

    if (isUl(line)) {
      const items: string[] = [];
      while (i < lines.length && isUl(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (isOl(line)) {
      const items: string[] = [];
      while (i < lines.length && isOl(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const pLines: string[] = [];
    while (
      i < lines.length &&
      !isBlank(lines[i] ?? '') &&
      !isFence(lines[i] ?? '') &&
      !isHr(lines[i] ?? '') &&
      !headingText(lines[i] ?? '') &&
      !isQuote(lines[i] ?? '') &&
      !isUl(lines[i] ?? '') &&
      !isOl(lines[i] ?? '')
    ) {
      pLines.push(lines[i] ?? '');
      i++;
    }
    if (pLines.length) blocks.push({ type: 'p', lines: pLines });
  }

  return blocks;
}

function renderLines(lines: string[]): ReactNode[] {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {renderInline(line)}
    </Fragment>
  ));
}

/**
 * Lightweight, safe Markdown renderer for agent chat replies.
 * Supports paragraphs, headings, blockquotes, lists, code blocks, horizontal rules, and inline formatting.
 */
export function Markdown({ text }: { text: string }) {
  const blocks = parseMarkdownBlocks(text);
  return (
    <div className="flex flex-col gap-3 text-body text-ink">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading':
            return <p key={idx} className="font-semibold text-ink">{renderInline(block.text)}</p>;
          case 'hr':
            return <hr key={idx} className="border-line" />;
          case 'code':
            return (
              <pre key={idx} className="overflow-x-auto rounded-card bg-raised p-3 font-mono text-caption text-ink">
                <code>{block.text}</code>
              </pre>
            );
          case 'quote':
            return (
              <blockquote key={idx} className="flex flex-col gap-2 rounded-card bg-raised px-3 py-2 text-body text-ink-2">
                {block.paragraphs.map((p, pi) => (
                  <p key={pi}>{renderLines(p)}</p>
                ))}
              </blockquote>
            );
          case 'ul':
            return (
              <ul key={idx} className="flex list-disc flex-col gap-1 pl-5">
                {block.items.map((item, ii) => <li key={ii}>{renderInline(item)}</li>)}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx} className="flex list-decimal flex-col gap-1 pl-5">
                {block.items.map((item, ii) => <li key={ii}>{renderInline(item)}</li>)}
              </ol>
            );
          case 'p':
            return <p key={idx}>{renderLines(block.lines)}</p>;
        }
      })}
    </div>
  );
}
