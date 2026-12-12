import { Outlet, useMatches } from 'react-router';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { AgentPanel } from './AgentPanel';
import { ToastHost } from './Toasts';

/** Routes opt in to the agent panel with `handle: { agentPanel: true }`. */
function useShowAgentPanel() {
  return useMatches().some((m) => (m.handle as { agentPanel?: boolean } | undefined)?.agentPanel);
}

export function AppShell() {
  const showAgent = useShowAgentPanel();
  return (
    <ToastHost>
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-auto bg-surface p-8">
          <Outlet />
        </main>
        {showAgent && <AgentPanel />}
      </div>
      <StatusBar />
    </div>
    </ToastHost>
  );
}
