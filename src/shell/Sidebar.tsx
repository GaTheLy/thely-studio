import type { LucideIcon } from 'lucide-react';
import { CalendarDays, Lightbulb, Search, Settings, SquareKanban } from 'lucide-react';
import { NavLink } from 'react-router';

function NavRow({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex h-8 items-center gap-2 rounded-control px-2 text-body ${
          isActive ? 'bg-hover text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
        }`
      }
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden />
      {label}
    </NavLink>
  );
}

export function Sidebar() {
  return (
    <nav aria-label="Main" className="flex w-sidebar shrink-0 flex-col gap-4 border-r border-line bg-raised p-3">
      <div className="px-2 pt-1 text-card text-ink">CDE</div>
      {/* ponytail: search is spec'd only as "⌘K" in PRODUCT.md; disabled until a milestone defines it */}
      <button
        type="button"
        disabled
        className="flex h-8 items-center gap-2 rounded-control bg-surface px-2 text-small text-ink-4 shadow-ring"
      >
        <Search size={14} strokeWidth={1.75} aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <span className="font-mono text-micro">⌘K</span>
      </button>
      <div className="flex flex-col gap-0.5">
        <NavRow to="/ideas" icon={Lightbulb} label="Ideas" />
        <NavRow to="/board" icon={SquareKanban} label="Board" />
        <NavRow to="/calendar" icon={CalendarDays} label="Calendar" />
      </div>
      <div className="mt-auto">
        <NavRow to="/workspace" icon={Settings} label="Workspace" />
      </div>
    </nav>
  );
}
