import { describe, expect, it } from 'vitest';
import { formatMath, parseMarkdownBlocks } from './markdown';

describe('Markdown block parser', () => {
  it('parses multi-paragraph blockquotes with empty > separator lines', () => {
    const md = [
      'Here is the rewrite:',
      '',
      '> First paragraph line.',
      '>',
      '> Second paragraph line.',
      '>',
      '> Third line.',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks).toEqual([
      { type: 'p', lines: ['Here is the rewrite:'] },
      {
        type: 'quote',
        paragraphs: [
          ['First paragraph line.'],
          ['Second paragraph line.'],
          ['Third line.'],
        ],
      },
    ]);
  });

  it('parses headings, lists, fenced code blocks, and horizontal rules', () => {
    const md = [
      '## Next steps',
      '- First item',
      '- Second item',
      '',
      '1. Step one',
      '2. Step two',
      '',
      '```',
      'code line',
      '```',
      '---',
    ].join('\n');

    const blocks = parseMarkdownBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'ul', 'ol', 'code', 'hr']);
  });

  it('parses tables, and leaves a lone | line as text', () => {
    expect(parseMarkdownBlocks('Your week:\n| Day | Piece |\n|---|:--|\n| Thu 17 | **Three questions** |\n\n| not a table |')).toEqual([
      { type: 'p', lines: ['Your week:'] },
      { type: 'table', head: ['Day', 'Piece'], rows: [['Thu 17', '**Three questions**']] },
      { type: 'p', lines: ['| not a table |'] },
    ]);
  });

  it('formats common LaTeX math expressions into readable Unicode', () => {
    expect(formatMath('p \\approx n')).toBe('p ≈ n');
    expect(formatMath('p \\gg n')).toBe('p ≫ n');
    expect(formatMath('O(n^2) \\le \\epsilon_i')).toBe('O(n²) ≤ εᵢ');
    expect(formatMath('\\frac{a}{b} \\to \\infty')).toBe('a/b → ∞');
  });
});
