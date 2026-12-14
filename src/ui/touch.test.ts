import { expect, test } from 'vitest';
import { buttonClass } from './Button';

// The phone's 44 px tap targets live behind `touch:` (only inside [data-touch]); the Mac's classes stay as they were.
test('every button size reaches 44 px on the phone, icon-only ones in width too', () => {
  for (const size of ['lg', 'md', 'sm'] as const) {
    expect(buttonClass('default', size)).toContain('touch:min-h-touch');
    expect(buttonClass('ghost', size, true)).toContain('touch:min-w-touch');
    expect(buttonClass('ghost', size, false)).not.toContain('touch:min-w-touch');
  }
  const mac = buttonClass('ghost', 'sm', true).split(/\s+/).filter((c) => c && !c.startsWith('touch:'));
  expect(mac).toEqual(expect.arrayContaining(['h-7', 'w-7', 'px-0']));
});
