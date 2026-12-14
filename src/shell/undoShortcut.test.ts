import { expect, test } from 'vitest';
import { isUndoShortcut } from './undoShortcut';

const key = (over: Partial<Parameters<typeof isUndoShortcut>[0]> = {}) => ({ altKey: true, ctrlKey: false, metaKey: false, isComposing: false, code: 'KeyZ', typing: false, ...over });

test('Alt+Z undoes the toast, but never while typing or with other modifiers', () => {
  expect(isUndoShortcut(key())).toBe(true);
  expect(isUndoShortcut(key({ typing: true }))).toBe(false); // Option+Z types "Ω" or "ż" in a field
  expect(isUndoShortcut(key({ ctrlKey: true }))).toBe(false); // AltGr on Windows
  expect(isUndoShortcut(key({ metaKey: true }))).toBe(false);
  expect(isUndoShortcut(key({ isComposing: true }))).toBe(false);
  expect(isUndoShortcut(key({ altKey: false }))).toBe(false);
  expect(isUndoShortcut(key({ code: 'KeyX' }))).toBe(false);
});
