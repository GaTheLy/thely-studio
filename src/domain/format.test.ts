import { expect, test } from 'vitest';
import { familyOf } from './format';
import { capacityLabel } from './capacity';

test('familyOf groups formats by colour family', () => {
  expect(familyOf('long-video')).toBe('video');
  expect(familyOf('short')).toBe('video');
  expect(familyOf('article')).toBe('article');
  expect(familyOf('carousel')).toBe('photo');
  expect(familyOf('photo')).toBe('photo');
});

test('capacityLabel formats hours and flags overload', () => {
  expect(capacityLabel(11, 12)).toEqual({ label: '11 h planned · 12 h available', over: false });
  expect(capacityLabel(12, 12).over).toBe(false);
  expect(capacityLabel(14.5, 12)).toEqual({ label: '14.5 h planned · 12 h available', over: true });
});

test('isTimecode accepts m:ss and rejects bad seconds', async () => {
  const { isTimecode } = await import('./time');
  expect(['00:28', '3:47', '120:00'].every(isTimecode)).toBe(true);
  expect(['0:60', '28', '00:2', 'ab:cd', ''].some(isTimecode)).toBe(false);
});
