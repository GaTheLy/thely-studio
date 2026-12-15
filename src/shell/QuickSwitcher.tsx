import { Dialog as RadixDialog } from 'radix-ui';
import { CalendarDays, FileText, Lightbulb, Moon, Search, SlidersHorizontal, SquareKanban, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { STAGE_NAMES } from '../domain/board';
import { familyOf, FORMAT_NAMES } from '../domain/format';
import { useDb } from '../hooks/useDb';
import { useTheme } from '../hooks/useTheme';
import { FormatDot, Kbd } from '../ui';

interface QuickItem {
  id: string;
  group: 'Pieces' | 'Ideas' | 'Navigate';
  label: string;
  meta?: string;
  format?: ReturnType<typeof familyOf>;
  onSelect: () => void;
}

export function QuickSwitcher({ open, onOpenChange }: { open: boolean; onOpenChange: (next: boolean) => void }) {
  const db = useDb();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  // Global Cmd+K / Ctrl+K shortcut.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const close = () => {
    setQuery('');
    setActiveIndex(0);
    onOpenChange(false);
  };

  const items = useMemo<QuickItem[]>(() => {
    const go = (to: string) => () => {
      navigate(to);
      close();
    };
    const nav: QuickItem[] = [
      { id: 'nav-ideas', group: 'Navigate', label: 'Ideas', meta: 'Idea bank', onSelect: go('/ideas') },
      { id: 'nav-board', group: 'Navigate', label: 'Board', meta: 'Pipeline', onSelect: go('/board') },
      { id: 'nav-calendar', group: 'Navigate', label: 'Calendar', meta: 'Schedule', onSelect: go('/calendar') },
      { id: 'nav-setup', group: 'Navigate', label: 'Workspace · Setup & AI Provider', meta: 'Settings', onSelect: go('/workspace/setup') },
      {
        id: 'nav-theme',
        group: 'Navigate',
        label: theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode',
        meta: 'Appearance',
        onSelect: () => {
          toggleTheme();
          close();
        },
      },
    ];
    if (!db.data) return nav;
    const pieces: QuickItem[] = Object.values(db.data.pieces).map((p) => ({
      id: `piece-${p.id}`,
      group: 'Pieces',
      label: p.title,
      meta: `${FORMAT_NAMES[p.format]} · ${STAGE_NAMES[p.stage]}`,
      format: familyOf(p.format),
      onSelect: go(`/pieces/${p.id}`),
    }));
    const ideas: QuickItem[] = Object.values(db.data.ideas).map((i) => ({
        id: `idea-${i.id}`,
        group: 'Ideas',
        label: i.title,
        meta: i.suggestedFormat ? FORMAT_NAMES[i.suggestedFormat] : 'Idea',
        format: i.suggestedFormat ? familyOf(i.suggestedFormat) : undefined,
        onSelect: go(`/ideas/${i.id}`),
      }));
    return [...pieces, ...ideas, ...nav];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.data, navigate, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items.filter((item) => item.label.toLowerCase().includes(q) || (item.meta?.toLowerCase().includes(q) ?? false)).slice(0, 14);
  }, [items, query]);

  const clampedIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[clampedIndex]) {
      e.preventDefault();
      filtered[clampedIndex].onSelect();
    }
  };

  return (
    <RadixDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setQuery('');
          setActiveIndex(0);
        }
        onOpenChange(next);
      }}
    >
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim" />
        <RadixDialog.Content
          aria-label="Quick switcher"
          className="fixed top-20 left-1/2 z-50 flex w-full max-w-modal -translate-x-1/2 flex-col overflow-hidden rounded-panel bg-surface shadow-elevated focus:outline-none"
        >
          <RadixDialog.Title className="sr-only">Search pieces, ideas, and screens</RadixDialog.Title>
          <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <Search size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onInputKeyDown}
              placeholder="Jump to a piece, idea, or screen…"
              className="min-w-0 flex-1 bg-transparent text-body text-ink placeholder:text-ink-4 focus:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>
          <div className="max-h-80 overflow-auto p-2">
            {filtered.length === 0 ? (
              <div className="px-3 py-8 text-center text-small text-ink-3">No matching pieces or ideas.</div>
            ) : (
              <ul role="listbox" className="flex flex-col gap-0.5">
                {filtered.map((item, idx) => {
                  const selected = idx === clampedIndex;
                  return (
                    <li key={item.id} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onSelect}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 text-left text-small transition-colors ${
                          selected ? 'bg-hover text-ink' : 'text-ink-2 hover:bg-hover hover:text-ink'
                        }`}
                      >
                        <span className="flex size-4 shrink-0 items-center justify-center">
                          {item.format ? (
                            <FormatDot family={item.format} />
                          ) : item.id === 'nav-ideas' ? (
                            <Lightbulb size={14} className="text-ink-3" />
                          ) : item.id === 'nav-board' ? (
                            <SquareKanban size={14} className="text-ink-3" />
                          ) : item.id === 'nav-calendar' ? (
                            <CalendarDays size={14} className="text-ink-3" />
                          ) : item.id === 'nav-setup' ? (
                            <SlidersHorizontal size={14} className="text-ink-3" />
                          ) : item.id === 'nav-theme' ? (
                            theme === 'dark' ? <Sun size={14} className="text-ink-3" /> : <Moon size={14} className="text-ink-3" />
                          ) : (
                            <FileText size={14} className="text-ink-3" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-ink">{item.label}</span>
                        {item.meta && <span className="shrink-0 font-mono text-micro text-ink-3">{item.meta}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
