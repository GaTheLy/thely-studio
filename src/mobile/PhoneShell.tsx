import type { LucideIcon } from 'lucide-react';
import { Bell, Clapperboard, Mic } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';

function Tab({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-caption ${
          isActive ? 'text-ink' : 'text-ink-3'
        }`
      }
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden />
      {label}
    </NavLink>
  );
}

/** Phone routes render at 390 px wide, sharing the desktop's mock db. */
export function PhoneShell() {
  return (
    <div className="flex h-full justify-center bg-bg">
      <div className="flex h-full w-phone flex-col bg-surface shadow-ring">
        <main className="flex-1 overflow-auto p-4">
          <Outlet />
        </main>
        <nav aria-label="Phone" className="flex border-t border-line">
          <Tab to="/m/capture" icon={Mic} label="Capture" />
          <Tab to="/m/shoot" icon={Clapperboard} label="Shoot" />
          <Tab to="/m/today" icon={Bell} label="Today" />
        </nav>
      </div>
    </div>
  );
}
