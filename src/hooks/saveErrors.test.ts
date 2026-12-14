import { expect, test } from 'vitest';
import { SAVE_FAILED, saveErrorText } from './saveErrors';

test('a failed save says what happened, unless the screen shows its own error', () => {
  expect(saveErrorText(new Error('Your Mac is asleep. Wake it to do this.'))).toBe('Your Mac is asleep. Wake it to do this.');
  expect(saveErrorText(new Error('ECONNRESET'))).toBe(SAVE_FAILED);
  expect(saveErrorText('weird')).toBe(SAVE_FAILED);
  expect(saveErrorText(new Error('Nope.'), { handlesError: true })).toBeUndefined();
});
