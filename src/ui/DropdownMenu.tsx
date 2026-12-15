import { DropdownMenu as RadixDropdownMenu } from 'radix-ui';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export const DropdownMenu = RadixDropdownMenu.Root;
export const DropdownMenuTrigger = RadixDropdownMenu.Trigger;

export function DropdownMenuContent({
  children,
  align = 'end',
  sideOffset = 6,
}: {
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
}) {
  return (
    <RadixDropdownMenu.Portal>
      <RadixDropdownMenu.Content
        align={align}
        sideOffset={sideOffset}
        className="z-50 min-w-44 rounded-card bg-surface p-1 text-small text-ink shadow-elevated focus:outline-none"
      >
        {children}
      </RadixDropdownMenu.Content>
    </RadixDropdownMenu.Portal>
  );
}

export function DropdownMenuItem({
  icon: Icon,
  destructive = false,
  disabled = false,
  onSelect,
  children,
}: {
  icon?: LucideIcon;
  destructive?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  children: ReactNode;
}) {
  return (
    <RadixDropdownMenu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={`flex cursor-pointer items-center gap-2 rounded-control px-2.5 py-1.5 text-small outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 ${
        destructive ? 'text-danger focus:bg-danger-tint' : 'text-ink focus:bg-hover'
      }`}
    >
      {Icon && <Icon size={14} strokeWidth={1.75} aria-hidden />}
      <span className="flex-1">{children}</span>
    </RadixDropdownMenu.Item>
  );
}

export function DropdownMenuSeparator() {
  return <RadixDropdownMenu.Separator className="my-1 h-px bg-line" />;
}
