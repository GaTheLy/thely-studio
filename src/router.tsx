import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from './shell/AppShell';
import { ErrorScreen } from './shell/ErrorScreen';
import { PhoneShell } from './mobile/PhoneShell';
import { EmptyState } from './ui/EmptyState';
import { KitScreen } from './screens/kit/KitScreen';
import { DebugScreen } from './screens/debug/DebugScreen';
import { BoardScreen } from './screens/board/BoardScreen';
import { CalendarScreen } from './screens/calendar/CalendarScreen';
import { IdeaBankScreen } from './screens/ideas/IdeaBankScreen';
import { IdeaScreen } from './screens/ideas/IdeaScreen';
import { InboxScreen } from './screens/ideas/InboxScreen';
import { PlanScreen } from './screens/ideas/PlanScreen';
import { PlansScreen } from './screens/ideas/PlansScreen';
import { WorkspaceScreen } from './screens/workspace/WorkspaceScreen';
import { PieceScreen } from './screens/piece/PieceScreen';
import { WelcomeScreen } from './screens/welcome/WelcomeScreen';

// ponytail: each screen is an EmptyState until its milestone gives it a folder in src/screens.
const soon = (text: string) => <EmptyState>{text}</EmptyState>;
const agentPanel = { agentPanel: true };

export const router = createBrowserRouter([
  { path: '/welcome', element: <WelcomeScreen />, errorElement: <ErrorScreen fullPage /> },
  {
    path: '/m',
    element: <PhoneShell />,
    errorElement: <ErrorScreen fullPage />,
    children: [
      { index: true, element: <Navigate to="capture" replace /> },
      { path: 'capture', element: soon('Capture, for voice and typed ideas, is coming in M8.') },
      { path: 'share', element: soon('Saving links from the share sheet is coming in M8.') },
      { path: 'shoot', element: soon("Today's shoot list is coming in M8.") },
      { path: 'shoot/:pieceId', element: soon('The shoot list with takes is coming in M8.') },
      { path: 'today', element: soon('Post reminders with captions ready to copy are coming in M8.') },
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
      { path: 'ideas/inbox', handle: agentPanel, element: <InboxScreen /> },
      { path: 'ideas/plans', handle: agentPanel, element: <PlansScreen /> },
      { path: 'ideas/plans/:planId', handle: agentPanel, element: <PlanScreen /> },
      { path: 'ideas/:ideaId', handle: agentPanel, element: <IdeaScreen /> },
      { path: 'board', handle: agentPanel, element: <BoardScreen /> },
      { path: 'calendar', handle: agentPanel, element: <CalendarScreen /> },
      { path: 'pieces/:id/:tab?', handle: agentPanel, element: <PieceScreen /> },
      { path: 'workspace', element: <Navigate to="/workspace/agent" replace /> },
      { path: 'workspace/:tab', element: <WorkspaceScreen /> },
      { path: 'kit', element: <KitScreen /> },
      { path: 'debug', element: <DebugScreen /> },
      { path: '*', element: soon("This page doesn't exist. Use the sidebar to go back.") },
        ],
      },
    ],
  },
]);
