import { Children, type ReactNode } from 'react';

export function Card({ children, selected }: { children: ReactNode; selected?: boolean }) {
  return (
    <div className={`rounded-card bg-surface p-4 ${selected ? 'shadow-selected' : 'shadow-card'}`}>{children}</div>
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
