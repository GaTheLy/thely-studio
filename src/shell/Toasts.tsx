import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Toaster, toast as sonnerToast } from 'sonner';
import { onSaveError } from '../hooks/saveErrors';
import { useTheme } from '../hooks/useTheme';
import { isTypingTarget, isUndoShortcut } from './undoShortcut';

interface ToastData { text: string; undo?: () => void }

const ToastContext = createContext<(t: ToastData) => void>(() => undefined);

/** Show a studio toast after a user action, e.g. "Moved to Sat 19. Undo". Supports Alt+Z undo. */
export const useToast = () => useContext(ToastContext);

export function ToastHost({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [liveText, setLiveText] = useState('');
  const latestUndo = useRef<{ fn: () => void; id: string | number } | null>(null);

  const show = useCallback((t: ToastData) => {
    setLiveText(t.text);
    const id = sonnerToast(t.text, {
      duration: t.undo ? 8000 : 4000,
      action: t.undo
        ? {
            label: 'Undo',
            onClick: () => {
              latestUndo.current = null;
              t.undo?.();
            },
          }
        : undefined,
      onDismiss: () => {
        if (latestUndo.current?.id === id) latestUndo.current = null;
      },
      onAutoClose: () => {
        if (latestUndo.current?.id === id) latestUndo.current = null;
      },
    });
    latestUndo.current = t.undo ? { fn: t.undo, id } : null;
  }, []);

  useEffect(() => onSaveError((text) => show({ text })), [show]);

  // Alt+Z presses the open toast's Undo, so it's reachable without a mouse before it closes.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const current = latestUndo.current;
      if (!current || !isUndoShortcut({ altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, isComposing: e.isComposing, code: e.code, typing: isTypingTarget(e.target) })) return;
      e.preventDefault();
      latestUndo.current = null;
      sonnerToast.dismiss(current.id);
      current.fn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Always in the page, so screen readers announce each new toast. */}
      <div role="status" className="sr-only">{liveText}</div>
      <Toaster theme={theme} position="bottom-center" offset={42} closeButton />
    </ToastContext.Provider>
  );
}
