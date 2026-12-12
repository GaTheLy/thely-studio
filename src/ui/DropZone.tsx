import { useState, type DragEvent, type ReactNode } from 'react';
import { isCdeDrag, readDrag, type DragItem } from './drag';

/** Something you can drop a card or calendar item on. Shows the selection ring while over. */
/** `onDropItem` also gets the drop event, so a time grid can read where it landed. */
export function DropZone({ onDropItem, label, children, fill = false }: { onDropItem: (item: DragItem, e: DragEvent<HTMLDivElement>) => void; label: string; children: ReactNode; fill?: boolean }) {
  const [over, setOver] = useState(false);
  return (
    <div
      aria-label={label}
      role="group"
      onDragOver={(e) => {
        if (!isCdeDrag(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const item = readDrag(e);
        if (item) onDropItem(item, e);
      }}
      className={`relative flex flex-col gap-2 rounded-card ${fill ? 'min-h-0 flex-1' : ''} ${over ? 'shadow-selected' : ''}`}
    >
      {children}
    </div>
  );
}
