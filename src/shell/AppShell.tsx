import { PanelLeftOpen, PanelRightOpen } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation, useMatches } from 'react-router';
import { useDb } from '../hooks/useDb';
import { useStoredFlag } from '../hooks/useStoredFlag';
import { Button } from '../ui';
import { AgentPanel } from './AgentPanel';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { ToastHost } from './Toasts';

/** Routes opt in to the agent panel with `handle: { agentPanel: true }`. */
function useAgentPanelRoute() {
  return useMatches().some((m) => (m.handle as { agentPanel?: boolean } | undefined)?.agentPanel);
}

export function AppShell() {
  const agentRoute = useAgentPanelRoute();
  const [sidebarOpen, setSidebarOpen] = useStoredFlag('cde.layout.sidebar', true);
  const [agentOpen, setAgentOpen] = useStoredFlag('cde.layout.agent', true);
  const showAgent = agentRoute && agentOpen;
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

  return (
    <ToastHost>
      <div className="flex h-full flex-col">
        <div className="flex min-h-0 flex-1">
          {sidebarOpen && <Sidebar onClose={() => setSidebarOpen(false)} />}
          <main ref={main} className="relative min-w-0 flex-1 overflow-auto bg-bg p-8">
            {/* Reopen buttons sit in the page's top corners, clear of the header. */}
            {!sidebarOpen && (
              <div className="absolute top-2 left-2">
                <Button variant="ghost" size="sm" icon={PanelLeftOpen} aria-label="Show sidebar" onClick={() => setSidebarOpen(true)} />
              </div>
            )}
            {agentRoute && !agentOpen && (
              <div className="absolute top-2 right-2">
                <Button variant="ghost" size="sm" icon={PanelRightOpen} aria-label="Show agent panel" onClick={() => setAgentOpen(true)} />
              </div>
            )}
            <Outlet />
          </main>
          {showAgent && <AgentPanel onClose={() => setAgentOpen(false)} />}
        </div>
        <StatusBar />
      </div>
    </ToastHost>
  );
}
