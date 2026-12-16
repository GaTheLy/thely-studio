import { PanelLeftOpen, PanelRightOpen, Search } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Navigate, Outlet, useLocation, useMatches } from 'react-router';
import { useDb } from '../hooks/useDb';
import { useStoredFlag } from '../hooks/useStoredFlag';
import { Button, TheLyLogo, TooltipProvider } from '../ui';
import { AgentPanel } from './AgentPanel';
import { QuickSwitcher } from './QuickSwitcher';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { ToastHost } from './Toasts';

/** Routes opt in to the agent panel with `handle: { agentPanel: true }`. */
function useAgentPanelRoute() {
  return useMatches().some((m) => (m.handle as { agentPanel?: boolean } | undefined)?.agentPanel);
}

function isNarrowViewport(breakpoint: number) {
  return typeof window !== 'undefined' && window.innerWidth < breakpoint;
}

const AGENT_WIDTH_KEY = 'cde.layout.agentWidth';
const DEFAULT_AGENT_WIDTH = 380;
const MIN_AGENT_WIDTH = 300;
const MAX_AGENT_WIDTH = 680;
const MIN_MAIN_WIDTH = 420;

function clampAgentWidth(w: number): number {
  const maxByViewport = typeof window !== 'undefined' ? Math.max(MIN_AGENT_WIDTH, window.innerWidth - MIN_MAIN_WIDTH) : MAX_AGENT_WIDTH;
  return Math.round(Math.min(Math.max(w, MIN_AGENT_WIDTH), Math.min(MAX_AGENT_WIDTH, maxByViewport)));
}

function readStoredAgentWidth(): number {
  try {
    const raw = window.localStorage.getItem(AGENT_WIDTH_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? clampAgentWidth(parsed) : DEFAULT_AGENT_WIDTH;
  } catch {
    return DEFAULT_AGENT_WIDTH;
  }
}

export function AppShell() {
  const agentRoute = useAgentPanelRoute();
  const [sidebarOpen, setSidebarOpen] = useStoredFlag('cde.layout.sidebar', !isNarrowViewport(1024));
  const [agentOpen, setAgentOpen] = useStoredFlag('cde.layout.agent', !isNarrowViewport(1280));
  const [agentWidth, setAgentWidth] = useState<number>(readStoredAgentWidth);
  const [resizingAgent, setResizingAgent] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const showAgent = agentRoute && agentOpen;
  const needsDesktopReopenBar = !sidebarOpen || (agentRoute && !agentOpen);

  useEffect(() => {
    const onResize = () => setAgentWidth((w) => clampAgentWidth(w));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startResizeAgent = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setResizingAgent(true);
    const startX = e.clientX;
    const startWidth = agentWidth;
    const onMove = (ev: PointerEvent) => {
      const next = clampAgentWidth(startWidth + (startX - ev.clientX));
      setAgentWidth(next);
    };
    const onUp = (ev: PointerEvent) => {
      setResizingAgent(false);
      const finalWidth = clampAgentWidth(startWidth + (startX - ev.clientX));
      setAgentWidth(finalWidth);
      try {
        window.localStorage.setItem(AGENT_WIDTH_KEY, String(finalWidth));
      } catch {
        // ignore storage failures
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const resetAgentWidth = () => {
    const next = clampAgentWidth(DEFAULT_AGENT_WIDTH);
    setAgentWidth(next);
    try {
      window.localStorage.setItem(AGENT_WIDTH_KEY, String(next));
    } catch {
      // ignore storage failures
    }
  };

  // A new page starts at its top, not where the last one was scrolled to. A piece's tabs
  // (/pieces/:id/:tab) are the same page, so only the first two parts of the path count.
  const main = useRef<HTMLElement>(null);
  const page = useLocation().pathname.split('/').slice(0, 3).join('/');
  useEffect(() => {
    // A block body: newer browsers return a promise from scrollTo, which React would take as a cleanup.
    main.current?.scrollTo(0, 0);
  }, [page]);

  // A new creator (an empty db, after "Start empty") starts at first run.
  const firstRun = useDb((db) => !db.settings.firstRunDone);
  if (firstRun.data) return <Navigate to="/welcome" replace />;

  const closeSidebarOnNarrow = () => {
    if (isNarrowViewport(1024)) setSidebarOpen(false);
  };

  return (
    <TooltipProvider>
      <ToastHost>
        <div className="flex h-full flex-col bg-bg text-ink">
          {/* Compact top utility bar on mobile / narrow viewports */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line bg-raised px-3 lg:hidden">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" icon={PanelLeftOpen} aria-label="Show sidebar" onClick={() => setSidebarOpen(true)} />
              <TheLyLogo size={20} />
              <span className="text-card tracking-tight text-ink">TheLy</span>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" icon={Search} aria-label="Search" onClick={() => setSearchOpen(true)} />
              {agentRoute && (
                <Button variant="ghost" size="sm" icon={PanelRightOpen} aria-label="Show agent panel" onClick={() => setAgentOpen(!agentOpen)} />
              )}
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1">
            {/* Left Rail: docked on >= lg, off-canvas drawer on < lg */}
            {sidebarOpen && (
              <>
                <div className="fixed inset-0 z-30 bg-scrim lg:hidden" onClick={() => setSidebarOpen(false)} aria-hidden />
                <div className="fixed inset-y-0 left-0 z-40 flex lg:static lg:z-auto">
                  <Sidebar
                    onClose={() => setSidebarOpen(false)}
                    onOpenSearch={() => setSearchOpen(true)}
                    onNavigate={closeSidebarOnNarrow}
                  />
                </div>
              </>
            )}

            {/* Main Studio Canvas (@container enables container-aware inner layouts) */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
              {/* Non-overlapping desktop reopen bar when either side rail is collapsed */}
              {needsDesktopReopenBar && (
                <div className="hidden shrink-0 items-center justify-between border-b border-line px-4 py-1.5 sm:px-6 lg:flex lg:px-8">
                  <div>
                    {!sidebarOpen && (
                      <Button variant="ghost" size="sm" icon={PanelLeftOpen} onClick={() => setSidebarOpen(true)}>
                        Show sidebar
                      </Button>
                    )}
                  </div>
                  <div>
                    {agentRoute && !agentOpen && (
                      <Button variant="ghost" size="sm" icon={PanelRightOpen} onClick={() => setAgentOpen(true)}>
                        Agent
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <main ref={main} className="@container relative min-w-0 flex-1 overflow-auto bg-bg p-4 sm:p-6 lg:p-8">
                <Outlet />
              </main>
            </div>

            {/* Right Agent Panel: docked & resizable on >= xl, off-canvas drawer on < xl */}
            {showAgent && (
              <>
                <div className="fixed inset-0 z-30 bg-scrim xl:hidden" onClick={() => setAgentOpen(false)} aria-hidden />
                <div
                  className="fixed inset-y-0 right-0 z-40 flex max-w-full xl:static xl:z-auto"
                  style={{ width: `${agentWidth}px` }}
                >
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize agent panel"
                    title="Drag to resize · Double-click to reset"
                    onPointerDown={startResizeAgent}
                    onDoubleClick={resetAgentWidth}
                    className={`hidden w-1.5 shrink-0 cursor-col-resize select-none transition-colors xl:block ${
                      resizingAgent ? 'bg-cta' : 'bg-transparent hover:bg-line-strong'
                    }`}
                  />
                  <AgentPanel onClose={() => setAgentOpen(false)} />
                </div>
              </>
            )}
          </div>

          <StatusBar />
          <QuickSwitcher open={searchOpen} onOpenChange={setSearchOpen} />
        </div>
      </ToastHost>
    </TooltipProvider>
  );
}
