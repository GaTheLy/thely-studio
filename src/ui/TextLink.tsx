import { ChevronDown, ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from './Button';

/** The one style for an inline link: ink, underline on hover. Router `to`, or an outside `href` (opens a new tab). */
export function TextLink({ to, href, children }: { to?: string; href?: string; children: ReactNode }) {
  const cls = 'rounded-tag text-ink underline-offset-2 hover:underline touch:inline-flex touch:min-h-touch touch:items-center';
  return href ? <a href={href} target="_blank" rel="noreferrer" className={cls}>{children}</a> : <Link to={to ?? '#'} className={cls}>{children}</Link>;
}

/** "‹ Board": the way back from a detail page, on the Mac and the phone. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 self-start rounded-tag text-small text-ink-3 hover:text-ink touch:min-h-touch">
      <ChevronLeft size={14} aria-hidden />
      {children}
    </Link>
  );
}

/** Show / hide toggle for a section: a ghost button with a chevron that turns when open. */
export function Disclosure({ open, onToggle, children, controls }: { open: boolean; onToggle: () => void; children: ReactNode; controls?: string }) {
  return (
    <span className="[&_svg]:transition-transform aria-expanded:[&_svg]:rotate-180">
      <Button variant="ghost" size="sm" icon={ChevronDown} aria-expanded={open} aria-controls={controls} onClick={onToggle}>
        {children}
      </Button>
    </span>
  );
}
