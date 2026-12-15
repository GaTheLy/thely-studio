import { createBrowserRouter, createHashRouter, Navigate, type RouteObject } from 'react-router';
import { AppShell } from './shell/AppShell';
import { ErrorScreen } from './shell/ErrorScreen';
import { AgentScreen } from './mobile/AgentScreen';
import { BoardScreen as BoardTab } from './mobile/BoardScreen';
import { CalendarScreen as CalendarTab } from './mobile/CalendarScreen';
import { IdeaPage } from './mobile/IdeaPage';
import { IdeasScreen } from './mobile/IdeasScreen';
import { PhoneShell } from './mobile/PhoneShell';
import { PiecePage } from './mobile/PiecePage';
import { ShootScreen } from './mobile/ShootScreen';
import { ThreadScreen } from './mobile/ThreadScreen';
import { TodayScreen } from './mobile/TodayScreen';
import { LinkButton } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { KitScreen } from './screens/kit/KitScreen';
import { DebugScreen } from './screens/debug/DebugScreen';
import { BoardScreen } from './screens/board/BoardScreen';
import { CalendarScreen } from './screens/calendar/CalendarScreen';
import { IdeaBankScreen } from './screens/ideas/IdeaBankScreen';
import { IdeaScreen } from './screens/ideas/IdeaScreen';
import { FindsScreen } from './screens/ideas/FindsScreen';
import { WorkspaceScreen } from './screens/workspace/WorkspaceScreen';
import { PieceScreen } from './screens/piece/PieceScreen';
import { WelcomeScreen } from './screens/welcome/WelcomeScreen';

const agentPanel = { agentPanel: true };

const routes: RouteObject[] = [
  { path: '/welcome', element: <WelcomeScreen />, errorElement: <ErrorScreen fullPage /> },
  {
    path: '/m',
    element: <PhoneShell />,
    errorElement: <ErrorScreen fullPage />,
    children: [
      { index: true, element: <TodayScreen /> },
      // Old addresses: Capture and Share live in the + sheet now, and Shoot opens from Today.
      { path: 'today', element: <Navigate to="/m" replace /> },
      { path: 'capture', element: <Navigate to="/m?add=idea" replace /> },
      { path: 'share', element: <Navigate to="/m?add=link" replace /> },
      { path: 'shoot', element: <Navigate to="/m" replace /> },
      { path: 'shoot/:pieceId', element: <ShootScreen /> },
      { path: 'ideas', element: <IdeasScreen tab="ideas" /> },
      { path: 'ideas/finds', element: <IdeasScreen tab="finds" /> },
      { path: 'ideas/:ideaId', element: <IdeaPage /> },
      { path: 'board', element: <BoardTab /> },
      { path: 'pieces/:id', element: <PiecePage /> },
      { path: 'calendar', element: <CalendarTab /> },
      { path: 'agent', element: <AgentScreen /> },
      { path: 'agent/:thread', element: <ThreadScreen /> },
      { path: '*', element: <EmptyState action={<LinkButton size="lg" to="/m">Go to Today</LinkButton>}>This page doesn't exist.</EmptyState> },
    ],
  },
  {
    path: '/',
    element: <AppShell />,
    // If the shell itself fails, the whole window shows the error screen.
    errorElement: <ErrorScreen fullPage />,
    children: [
      {
        // A screen that fails shows the error screen inside the shell, so the sidebar still works.
        errorElement: <ErrorScreen />,
        children: [
      { index: true, element: <Navigate to="/ideas" replace /> },
      { path: 'ideas', handle: agentPanel, element: <IdeaBankScreen /> },
      { path: 'ideas/finds', handle: agentPanel, element: <FindsScreen /> },
      // Old addresses: plans are gone (ideas are made with Make it), and the inbox is Finds.
      { path: 'ideas/plans/*', element: <Navigate to="/ideas" replace /> },
      { path: 'ideas/inbox', element: <Navigate to="/ideas/finds" replace /> },
      { path: 'ideas/:ideaId', handle: agentPanel, element: <IdeaScreen /> },
      { path: 'board', handle: agentPanel, element: <BoardScreen /> },
      { path: 'calendar', handle: agentPanel, element: <CalendarScreen /> },
      { path: 'pieces/:id/:tab?', handle: agentPanel, element: <PieceScreen /> },
      { path: 'workspace', element: <Navigate to="/workspace/content" replace /> },
      { path: 'workspace/:tab', element: <WorkspaceScreen /> },
      { path: 'kit', element: <KitScreen /> },
      { path: 'debug', element: <DebugScreen /> },
      { path: '*', element: <EmptyState action={<LinkButton to="/board">Go to the board</LinkButton>}>This page doesn't exist.</EmptyState> },
        ],
      },
    ],
  },
];

// Built Electron loads index.html over file://, where BrowserRouter paths break on reload.
export const router = typeof window !== 'undefined' && 'cde' in window
  ? createHashRouter(routes)
  : createBrowserRouter(routes);
