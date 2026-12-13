import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

/** Hairline rows, 12 px muted headers. Compose with Th, Tr, Td. */
/** `cols` fixes the column widths (one width class per column, '' for the one that takes the rest), so long text wraps instead of moving columns. */
export function Table({ label, head, children, cols }: { label: string; head: ReactNode; children: ReactNode; cols?: string[] }) {
  return (
    <table aria-label={label} className={`w-full border-collapse text-left text-body ${cols ? 'table-fixed' : ''}`}>
      {cols && <colgroup>{cols.map((c, i) => <col key={i} className={c} />)}</colgroup>}
      <thead>
        <tr className="border-b border-line">{head}</tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function Th({ children, ...rest }: Omit<ThHTMLAttributes<HTMLTableCellElement>, 'className'>) {
  return (
    <th scope="col" className="px-2 py-2 text-caption font-normal text-ink-3" {...rest}>
      {children}
    </th>
  );
}

export function Tr({ children, selected, ...rest }: { children: ReactNode; selected?: boolean } & Omit<HTMLAttributes<HTMLTableRowElement>, 'className'>) {
  return (
    <tr className={`border-b border-line align-top last:border-b-0 ${rest.onClick ? 'cursor-pointer hover:bg-bg' : ''} ${selected ? 'bg-raised' : ''}`} {...rest}>
      {children}
    </tr>
  );
}

export function Td({ children, mono, ...rest }: Omit<TdHTMLAttributes<HTMLTableCellElement>, 'className'> & { mono?: boolean }) {
  return (
    <td className={`px-2 py-2 ${mono ? 'font-mono text-caption text-ink-2' : ''}`} {...rest}>
      {children}
    </td>
  );
}
