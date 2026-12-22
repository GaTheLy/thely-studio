import { Fragment, type ReactNode } from 'react';

const MATH_SYMBOLS: Record<string, string> = {
  approx: '≈',
  gg: '≫',
  ll: '≪',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  neq: '≠',
  ne: '≠',
  equiv: '≡',
  sim: '∼',
  propto: '∝',
  pm: '±',
  mp: '∓',
  times: '×',
  cdot: '·',
  div: '÷',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  iff: '⇔',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  forall: '∀',
  exists: '∃',
  infty: '∞',
  nabla: '∇',
  partial: '∂',
  sum: '∑',
  prod: '∏',
  int: '∫',
  sqrt: '√',
  dots: '…',
  ldots: '…',
  cdots: '⋯',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  omega: 'ω',
  Delta: 'Δ',
  Sigma: 'Σ',
  Omega: 'Ω',
  Theta: 'Θ',
  Lambda: 'Λ',
  Pi: 'Π',
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ',
};

const SUBSCRIPTS: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', n: 'ₙ', m: 'ₘ', t: 'ₜ', x: 'ₓ',
};

/** Converts common inline LaTeX math expressions (e.g. `p \approx n`, `p \gg n`, `O(n^2)`) into clean Unicode. */
export function formatMath(tex: string): string {
  let s = tex.trim();
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|mathcal|mathbb)\{([^{}]+)\}/g, '$1');
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, a: string, b: string) => {
    const left = a.trim().length > 1 && /\s/.test(a.trim()) ? `(${a.trim()})` : a.trim();
    const right = b.trim().length > 1 && /\s/.test(b.trim()) ? `(${b.trim()})` : b.trim();
    return `${left}/${right}`;
  });
  s = s.replace(/\\([A-Za-z]+)/g, (_m, cmd: string) => MATH_SYMBOLS[cmd] ?? cmd);
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, exp: string) => {
    const mapped = [...exp].map((ch) => SUPERSCRIPTS[ch]).join('');
    return mapped.length === exp.length ? mapped : `^(${exp})`;
  });
  s = s.replace(/\^([0-9ni+-])/g, (_m, ch: string) => SUPERSCRIPTS[ch] ?? `^${ch}`);
  s = s.replace(/_\{([^{}]+)\}/g, (_m, sub: string) => {
    const mapped = [...sub].map((ch) => SUBSCRIPTS[ch]).join('');
    return mapped.length === sub.length ? mapped : `_${sub}`;
  });
  s = s.replace(/_([0-9ijkmnx])/g, (_m, ch: string) => SUBSCRIPTS[ch] ?? `_${ch}`);
  return s.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

const INLINE_RE =
  /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|~~[^~\n]+~~|`[^`\n]+`|\$\$[^$\n]+\$\$|\$(?!\s)(?:[^$\n]*[\\A-Za-z^_=<>][^$\n]*)(?<!\s)\$|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;

/** Renders inline bold, italic, strikethrough, code, LaTeX math, and safe http(s) links as React nodes. */
export function renderInline(text: string): ReactNode[] {
  const parts = text.split(INLINE_RE);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i} className="font-semibold text-ink">{renderInline(part.slice(2, -2))}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={i} className="italic">{renderInline(part.slice(1, -1))}</em>;
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return <del key={i} className="text-ink-3 line-through">{part.slice(2, -2)}</del>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={i} className="rounded-tag bg-raised px-1 font-mono text-caption text-ink">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
      return <span key={i} className="rounded-tag bg-raised px-1.5 font-mono text-caption text-ink">{formatMath(part.slice(2, -2))}</span>;
    }
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      return <span key={i} className="rounded-tag bg-raised px-1 font-mono text-caption text-ink">{formatMath(part.slice(1, -1))}</span>;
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
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'p'; lines: string[] };

const isBlank = (l: string) => l.trim().length === 0;
const isFence = (l: string) => /^\s*```/.test(l);
const isQuote = (l: string) => /^\s*>\s?/.test(l);
const isUl = (l: string) => /^\s*[-*]\s+/.test(l);
const isOl = (l: string) => /^\s*\d+\.\s+/.test(l);
const isHr = (l: string) => /^\s*([-*_])\1{2,}\s*$/.test(l);
const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isTableRule = (l: string) => /^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(l);
const cells = (l: string) => l.trim().slice(1, -1).split('|').map((c) => c.trim());
const headingText = (l: string) => /^(#{1,4})\s+(.+)$/.exec(l)?.[2];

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

    const isTable = (at: number) => isRow(lines[at] ?? '') && isTableRule(lines[at + 1] ?? '');
    if (isTable(i)) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isRow(lines[i] ?? '')) {
        rows.push(cells(lines[i] ?? ''));
        i++;
      }
      blocks.push({ type: 'table', head, rows });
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
      !isOl(lines[i] ?? '') &&
      !isTable(i)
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
 * Lightweight, safe Markdown renderer shared across chat messages, research notes, and briefs.
 * Supports paragraphs, headings, blockquotes, lists, tables, code blocks, horizontal rules, and inline formatting.
 */
export function Markdown({ text, className = 'text-body text-ink' }: { text: string; className?: string }) {
  const blocks = parseMarkdownBlocks(text);
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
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
          case 'table':
            return (
              <div key={idx} className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-caption">
                  <thead>
                    <tr>{block.head.map((c, ci) => <th key={ci} scope="col" className="border-b border-line py-1.5 pr-3 font-medium text-ink-3">{renderInline(c)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {block.rows.map((r, ri) => (
                      <tr key={ri}>{r.map((c, ci) => <td key={ci} className="border-b border-line py-1.5 pr-3 align-top">{renderInline(c)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'p':
            return <p key={idx}>{renderLines(block.lines)}</p>;
        }
      })}
    </div>
  );
}
