import type { LucideIcon } from 'lucide-react';
import { CalendarDays, Lightbulb, Moon, PanelLeftClose, Search, SlidersHorizontal, SquareKanban, Sun } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { boardColumns, STAGE_NAMES } from '../domain/board';
import { familyOf } from '../domain/format';
import { toMake } from '../domain/ideas';
import type { AgentProviderId } from '../domain/types';
import { providerLabel } from '../domain/workspace';
import { useAgentStatus, useDb, useToday } from '../hooks/useDb';
import { useTheme } from '../hooks/useTheme';
import { Button, FormatDot, Kbd, ProviderIcon, TheLyLogo, Tooltip } from '../ui';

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

export function Sidebar({ onClose, onOpenSearch, onNavigate }: { onClose: () => void; onOpenSearch: () => void; onNavigate?: () => void }) {
  const today = useToday();
  const db = useDb();
  const agentStatus = useAgentStatus();
  const { theme, toggleTheme } = useTheme();

  const ideas = db.data && toMake(db.data).length;
  const onBoard = db.data && Object.values(boardColumns(Object.values(db.data.pieces), Object.values(db.data.outputs), today)).flat().length;
  const recentPieces = db.data
    ? Object.values(db.data.pieces)
        .filter((p) => p.stage !== 'published')
        .slice(0, 6)
    : [];

  const activeProvider: AgentProviderId = db.data?.settings.agent.provider ?? 'claude';
  const realStatus = agentStatus.data && agentStatus.data.provider === activeProvider ? agentStatus.data : undefined;
  const signedIn = realStatus ? realStatus.signedIn : db.data?.settings.agent.signedIn !== false;
  const providerName = providerLabel(activeProvider);
  const modeLabel = db.data?.settings.agent.mode === 'api-key' ? 'API key' : 'CLI plan';

  return (
    <nav aria-label="Main" className="flex h-full w-sidebar shrink-0 flex-col gap-3 border-r border-line bg-raised p-3">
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
        <Tooltip content="Hide sidebar" side="right">
          <Button variant="ghost" size="sm" icon={PanelLeftClose} aria-label="Hide sidebar" onClick={onClose} />
        </Tooltip>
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

      {/* Bottom-pinned BYO-AI Provider Status + Light/Dark toggle */}
      <div className="mt-auto flex items-center gap-1.5 border-t border-line pt-3">
        <Link
          to="/workspace/setup"
          onClick={onNavigate}
          className="pressable flex min-w-0 flex-1 items-center gap-2 rounded-control bg-surface px-2.5 py-2 shadow-ring hover:bg-hover"
        >
          <ProviderIcon provider={activeProvider} size={15} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center gap-1.5 text-caption font-medium text-ink">
              <span className="truncate">{providerName}</span>
              <span className={`size-1.5 shrink-0 rounded-full ${signedIn ? 'bg-ok' : 'bg-ink-4'}`} aria-hidden />
            </span>
            <span className="truncate font-mono text-micro text-ink-3">
              {signedIn ? `Ready · ${modeLabel}` : 'Needs setup'}
            </span>
          </div>
        </Link>
        <Tooltip content={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'} side="top">
          <Button
            variant="default"
            size="md"
            icon={theme === 'dark' ? Sun : Moon}
            aria-label={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            onClick={toggleTheme}
          />
        </Tooltip>
      </div>
    </nav>
  );
}
