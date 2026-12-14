import { expect, test } from 'vitest';
import { linkLabel, toLink } from './urls';

test('a pasted or typed address is a link; ordinary text is not', () => {
  expect(toLink('https://www.reddit.com/r/battlestations/')).toBe('https://www.reddit.com/r/battlestations/');
  expect(toLink('wirecutter.com/reviews/chairs')).toBe('https://wirecutter.com/reviews/chairs');
  expect(toLink('Borrow a tripod')).toBeUndefined();
  expect(toLink('Read the guide.')).toBeUndefined();
  expect(toLink('localhost')).toBeUndefined();
  expect(toLink('')).toBeUndefined();
});

test('a link reads short: the site and its path, no www', () => {
  expect(linkLabel('https://www.reddit.com/r/battlestations/')).toBe('reddit.com/r/battlestations');
  expect(linkLabel('https://www.nytimes.com/wirecutter/')).toBe('nytimes.com/wirecutter');
});
