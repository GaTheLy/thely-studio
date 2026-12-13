import type { LucideIcon } from 'lucide-react';
import { CalendarDays, ChevronUp, Lightbulb, PanelLeftClose, Search, SlidersHorizontal, SquareKanban } from 'lucide-react';
import { NavLink } from 'react-router';
import { boardColumns } from '../domain/board';
import { toMake } from '../domain/ideas';
import { useDb, useToday } from '../hooks/useDb';
import { Button, Kbd } from '../ui';

function NavRow({ to, icon: Icon, label, count }: { to: string; icon: LucideIcon; label: string; count?: number }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex h-9 items-center gap-2.5 rounded-control px-2.5 text-body ${
          isActive ? 'bg-surface text-ink shadow-ring' : 'text-ink-2 hover:bg-hover hover:text-ink'
        }`
      }
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden />
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="font-mono text-caption text-ink-3">{count}</span>}
    </NavLink>
  );
}

export function Sidebar({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const db = useDb();
  // Ideas with nothing made yet.
  const ideas = db.data && toMake(db.data).length;
  const onBoard = db.data && Object.values(boardColumns(Object.values(db.data.pieces), Object.values(db.data.outputs), today)).flat().length;
  return (
    <nav aria-label="Main" className="flex w-sidebar shrink-0 flex-col gap-4 border-r border-line bg-raised p-3">
      <div className="flex items-center gap-2 pt-0.5 pl-1.5">
        <span className="flex size-6 items-center justify-center rounded-chip bg-ink text-surface" aria-hidden>
          <ChevronUp size={14} strokeWidth={2.5} />
        </span>
        <span className="text-section text-ink">CDE</span>
        {db.data && <span className="ml-auto truncate text-small text-ink-3">{db.data.settings.studioName}</span>}
        <Button variant="ghost" size="sm" icon={PanelLeftClose} aria-label="Hide sidebar" onClick={onClose} />
      </div>
      {/* ponytail: search is spec'd only as "⌘K" in PRODUCT.md; disabled until a milestone defines it */}
      <button type="button" disabled aria-label="Search" className="flex h-9 items-center gap-2 rounded-control bg-surface px-2.5 text-body text-ink-3 shadow-ring">
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <span className="flex-1 text-left">Search</span>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </button>
      <div className="flex flex-col gap-1">
        <NavRow to="/ideas" icon={Lightbulb} label="Ideas" count={ideas} />
        <NavRow to="/board" icon={SquareKanban} label="Board" count={onBoard} />
        <NavRow to="/calendar" icon={CalendarDays} label="Calendar" />
      </div>
      <div className="mt-auto">
        <NavRow to="/workspace" icon={SlidersHorizontal} label="Workspace" />
      </div>
    </nav>
  );
}
