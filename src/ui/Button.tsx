import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

type Variant = 'default' | 'primary' | 'ghost';
type Size = 'lg' | 'md' | 'sm';

const VARIANT: Record<Variant, string> = {
  default: 'bg-surface text-ink shadow-ring-strong hover:bg-raised',
  primary: 'bg-ink text-surface hover:bg-ink-2',
  ghost: 'text-ink-2 hover:bg-hover hover:text-ink',
};
const SIZE: Record<Size, string> = {
  // The phone's size: a 44 px tap target.
  lg: 'h-11 gap-2 rounded-control px-4 text-body',
  md: 'h-9 gap-2 rounded-control px-3 text-body',
  sm: 'h-7 gap-1.5 rounded-chip px-2 text-small',
};
const ICON_ONLY: Record<Size, string> = { lg: 'w-11 px-0', md: 'w-9 px-0', sm: 'w-7 px-0' };

export function buttonClass(variant: Variant = 'default', size: Size = 'md', iconOnly = false) {
  return `inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:text-ink-4 disabled:shadow-ring ${
    variant === 'primary' ? 'disabled:bg-raised' : ''
  } ${VARIANT[variant]} ${SIZE[size]} ${iconOnly ? `${ICON_ONLY[size]} touch:min-w-touch` : ''} touch:min-h-touch`;
}

interface Common {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
}
/** Icon-only buttons must say what they do. */
type Content = { children: ReactNode; 'aria-label'?: string } | { children?: undefined; 'aria-label': string };

export type ButtonProps = Common & Content & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>;

export function Button({ variant, size = 'md', icon: Icon, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, !children)} {...rest}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.75} aria-hidden />}
      {children}
    </button>
  );
}

export type LinkButtonProps = Common & Content & Omit<LinkProps, 'children' | 'className'>;

export function LinkButton({ variant, size = 'md', icon: Icon, children, ...rest }: LinkButtonProps) {
  return (
    <Link className={buttonClass(variant, size, !children)} {...rest}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.75} aria-hidden />}
      {children}
    </Link>
  );
}

/** A button that opens another site or app in a new tab ("Open Instagram"). Says so to screen readers. */
export function ExternalButton({ href, variant, size = 'md', icon: Icon, children }: { href: string; variant?: Variant; size?: Size; icon?: LucideIcon; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass(variant, size)}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} strokeWidth={1.75} aria-hidden />}
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
