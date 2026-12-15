import { describe, expect, it } from 'vitest';
import { parseMarkdownBlocks } from './markdown';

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
});
