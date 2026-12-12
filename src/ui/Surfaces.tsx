import { Children, type HTMLAttributes, type ReactNode } from 'react';

/** `onClick` makes the whole card a click target (pair it with a real link inside for keyboard users). */
export function Card({ children, selected, compact, onClick, ...rest }: { children: ReactNode; selected?: boolean; compact?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'className'>) {
  return (
    <div
      onClick={onClick}
      className={`min-w-0 rounded-card bg-surface ${compact ? 'p-3' : 'p-4'} ${selected ? 'shadow-selected' : 'shadow-card'} ${onClick ? 'cursor-pointer hover:bg-bg' : ''}`}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Larger container for trays and grouped tools. */
export function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-panel bg-surface p-5 shadow-card">{children}</div>;
}

/** Rows separated by inset hairlines. Each child is one row. */
export function ListGroup({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <ul className="rounded-card bg-surface shadow-card">
      {rows.map((row, i) => (
        <li key={i}>
          {i > 0 && <hr className="mx-4 border-line" />}
          <div className="px-4 py-3">{row}</div>
        </li>
      ))}
    </ul>
  );
}
