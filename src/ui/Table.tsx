import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

/** Hairline rows, 12 px muted headers. Compose with Th, Tr, Td. */
export function Table({ label, head, children }: { label: string; head: ReactNode; children: ReactNode }) {
  return (
    <table aria-label={label} className="w-full border-collapse text-left text-body">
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

export function Tr({ children, ...rest }: { children: ReactNode } & Omit<HTMLAttributes<HTMLTableRowElement>, 'className'>) {
  return (
    <tr className={`border-b border-line align-top last:border-b-0 ${rest.onClick ? 'cursor-pointer hover:bg-bg' : ''}`} {...rest}>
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
