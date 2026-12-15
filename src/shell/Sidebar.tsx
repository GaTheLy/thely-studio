import type { LucideIcon } from 'lucide-react';
import { CalendarDays, Command, Lightbulb, Moon, PanelLeftClose, Search, Settings, SlidersHorizontal, SquareKanban, Sun } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { boardColumns, STAGE_NAMES } from '../domain/board';
import { familyOf } from '../domain/format';
import { toMake } from '../domain/ideas';
import { useDb, useToday } from '../hooks/useDb';
import { useTheme } from '../hooks/useTheme';
import { FormatDot, Kbd, TheLyLogo, Tooltip } from '../ui';

function NavRow({ to, icon: Icon, label, count, onNavigate }: { to: string; icon: LucideIcon; label: string; count?: number; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `pressable flex h-9 items-center gap-2.5 rounded-control px-2.5 text-small font-medium ${
          isActive ? 'bg-surface text-ink shadow-ring' : 'text-ink-2 hover:bg-hover hover:text-ink'
        }`
      }
    >
      <Icon size={15} strokeWidth={1.75} aria-hidden />
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && <span className="font-mono text-caption tabular-nums text-ink-3">{count}</span>}
    </NavLink>
  );
}

const FOOTER_ICON_CLASS =
  'pressable flex size-7 cursor-pointer items-center justify-center rounded-chip text-ink-3 hover:bg-hover hover:text-ink';

export function Sidebar({ onClose, onOpenSearch, onNavigate }: { onClose: () => void; onOpenSearch: () => void; onNavigate?: () => void }) {
  const today = useToday();
  const db = useDb();
  const { theme, toggleTheme } = useTheme();

  const ideas = db.data && toMake(db.data).length;
  const onBoard = db.data && Object.values(boardColumns(Object.values(db.data.pieces), Object.values(db.data.outputs), today)).flat().length;
  const recentPieces = db.data
    ? Object.values(db.data.pieces)
        .filter((p) => p.stage !== 'published')
        .slice(0, 6)
    : [];

  return (
    <nav aria-label="Main" className="flex h-full w-sidebar shrink-0 flex-col gap-3 border-r border-line bg-raised p-3 pb-2">
      {/* Brand header: [Ga] TheLy */}
      <div className="flex items-center gap-2 pt-0.5 pl-1">
        <Link to="/ideas" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2 rounded-control py-0.5 pr-1 hover:opacity-90">
          <TheLyLogo size={24} />
          <div className="flex min-w-0 flex-col">
            <span className="text-section leading-none tracking-tight text-ink">TheLy</span>
            {db.data?.settings.studioName && (
              <span className="truncate text-micro text-ink-3">{db.data.settings.studioName}</span>
            )}
          </div>
        </Link>
      </div>

      {/* Working Cmd+K Quick Switcher trigger */}
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search pieces and ideas"
        className="pressable flex h-9 cursor-pointer items-center gap-2 rounded-control bg-surface px-2.5 text-small text-ink-3 shadow-ring hover:bg-hover hover:text-ink"
      >
        <Search size={14} strokeWidth={1.75} aria-hidden />
        <span className="flex-1 text-left">Search…</span>
        <Kbd>⌘K</Kbd>
      </button>

      {/* Primary navigation */}
      <div className="flex flex-col gap-0.5">
        <NavRow to="/ideas" icon={Lightbulb} label="Ideas" count={ideas} onNavigate={onNavigate} />
        <NavRow to="/board" icon={SquareKanban} label="Board" count={onBoard} onNavigate={onNavigate} />
        <NavRow to="/calendar" icon={CalendarDays} label="Calendar" onNavigate={onNavigate} />
        <NavRow to="/workspace" icon={SlidersHorizontal} label="Workspace" onNavigate={onNavigate} />
      </div>

      {/* Active pieces quick history */}
      {recentPieces.length > 0 && (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden pt-2">
          <span className="px-2.5 font-mono text-micro uppercase tracking-wider text-ink-4">Active pieces</span>
          <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
            {recentPieces.map((piece) => (
              <NavLink
                key={piece.id}
                to={`/pieces/${piece.id}`}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `group flex items-center gap-2 rounded-control px-2.5 py-1.5 text-small transition-colors ${
                    isActive ? 'bg-surface text-ink shadow-ring' : 'text-ink-2 hover:bg-hover hover:text-ink'
                  }`
                }
              >
                <FormatDot family={familyOf(piece.format)} />
                <span className="min-w-0 flex-1 truncate">{piece.title}</span>
                <span className="shrink-0 font-mono text-micro text-ink-4">{STAGE_NAMES[piece.stage].slice(0, 4)}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      {/* Ultra-minimal Orca-inspired bottom icon strip */}
      <div className="mt-auto flex items-center justify-between border-t border-line pt-2">
        <div className="flex items-center gap-1">
          <Tooltip content="Workspace & AI setup" side="top">
            <Link to="/workspace/setup" onClick={onNavigate} aria-label="Workspace & AI setup" className={FOOTER_ICON_CLASS}>
              <Settings size={15} strokeWidth={1.75} aria-hidden />
            </Link>
          </Tooltip>
          <Tooltip content="Quick switcher (⌘K)" side="top">
            <button type="button" onClick={onOpenSearch} aria-label="Quick switcher" className={FOOTER_ICON_CLASS}>
              <Command size={15} strokeWidth={1.75} aria-hidden />
            </button>
          </Tooltip>
        </div>
        <div className="flex items-center gap-1">
          <Tooltip content={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'} side="top">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
              className={FOOTER_ICON_CLASS}
            >
              {theme === 'dark' ? <Sun size={15} strokeWidth={1.75} aria-hidden /> : <Moon size={15} strokeWidth={1.75} aria-hidden />}
            </button>
          </Tooltip>
          <Tooltip content="Hide sidebar" side="top">
            <button type="button" onClick={onClose} aria-label="Hide sidebar" className={FOOTER_ICON_CLASS}>
              <PanelLeftClose size={15} strokeWidth={1.75} aria-hidden />
            </button>
          </Tooltip>
        </div>
      </div>
    </nav>
  );
}
