// A failed write anywhere shows one toast, unless the mutation shows its own error (meta.handlesError).

type Listener = (text: string) => void;
const listeners = new Set<Listener>();

export const SAVE_FAILED = "Couldn't save that. Nothing changed.";

/** What the toast says: the error's own sentence when it has one, else the generic line. */
export function saveErrorText(err: unknown, meta?: Record<string, unknown>): string | undefined {
  if (meta?.handlesError) return undefined;
  const msg = err instanceof Error ? err.message.trim() : '';
  return msg && /[.?]$/.test(msg) ? msg : SAVE_FAILED;
}

export const reportSaveError = (text: string) => listeners.forEach((l) => l(text));
export function onSaveError(l: Listener) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
