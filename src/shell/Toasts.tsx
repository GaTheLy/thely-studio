import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { onSaveError } from '../hooks/saveErrors';
import { Button, Toast } from '../ui';

interface ToastData { text: string; undo?: () => void }

const ToastContext = createContext<(t: ToastData) => void>(() => undefined);

/** Show a note after a user action, e.g. "Moved to Sat 19. Undo". One at a time; it closes after 8 s, but never while hovered or focused. */
export const useToast = () => useContext(ToastContext);

export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastData & { key: number }>();
  const held = useRef(false);
  useEffect(() => onSaveError((text) => setToast({ text, key: Date.now() })), []);
  useEffect(() => {
    if (!toast) return;
    const tick = () => (held.current ? (t = setTimeout(tick, 1000)) : setToast(undefined));
    let t = setTimeout(tick, 8000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ToastContext.Provider value={(t) => setToast({ ...t, key: Date.now() })}>
      {children}
      {toast && (
        // On the phone: inside the 390 px column, just above the tab bar.
        <div className="fixed bottom-10 left-1/2 z-10 -translate-x-1/2 touch:bottom-14 touch:w-phone touch:px-4" onMouseEnter={() => (held.current = true)}
          onMouseLeave={() => (held.current = false)}
          onFocus={() => (held.current = true)}
          onBlur={() => (held.current = false)}
        >
          <Toast
            key={toast.key}
            onClose={() => setToast(undefined)}
            action={
              toast.undo && (
                <Button size="sm" onClick={() => {
                  toast.undo?.();
                  setToast(undefined);
                }}>
                  Undo
                </Button>
              )
            }
          >
            {toast.text}
          </Toast>
        </div>
      )}
    </ToastContext.Provider>
  );
}
