/** Alt+Z presses the open toast's Undo. Never while typing (Option+Z types a letter on many keyboards) or with other modifiers (AltGr arrives as Ctrl+Alt). */
export function isUndoShortcut(e: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; isComposing: boolean; code: string; typing: boolean }) {
  return e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing && !e.typing && e.code === 'KeyZ';
}

/** Is focus in a place where a key press types text? */
export const isTypingTarget = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
