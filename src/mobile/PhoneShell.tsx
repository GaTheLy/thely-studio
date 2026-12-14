import type { LucideIcon } from 'lucide-react';
import { Calendar, Columns3, House, Lightbulb, MessageSquare, Plus } from 'lucide-react';
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router';
import { ToastHost } from '../shell/Toasts';
import { Button } from '../ui';
import { PlusSheet, type PlusChoice } from './PlusSheet';

function Tab({ to, icon: Icon, label, end }: { to: string; icon: LucideIcon; label: string; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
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

// The tabs the + shows on: Today, Ideas (and its Finds) and Board.
const PLUS_ON = ['/m', '/m/ideas', '/m/ideas/finds', '/m/board'];
const CHOICES: PlusChoice[] = ['idea', 'link', 'chat'];

/** Phone routes render at 390 px wide, sharing the desktop's mock db. `?add=idea|link|chat` opens the + sheet. */
export function PhoneShell() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const add = params.get('add');
  const setAdd = (value: string | null) =>
    setParams((p) => { if (value === null) p.delete('add'); else p.set('add', value); return p; }, { replace: true });

  const plus = PLUS_ON.includes(pathname.replace(/\/$/, ''));

  // data-touch: everything inside, sheets and toasts too, gets the phone's 44 px tap targets (see `touch:` and `tap`).
  return (
    <div data-touch className="h-full">
      <ToastHost>
        <div className="flex h-full justify-center bg-bg">
          <div className="flex h-full w-phone flex-col bg-surface shadow-ring">
            <div className="relative min-h-0 flex-1">
              {/* Room under the page for the + button, where it shows. */}
              <main className={`h-full overflow-auto p-4 ${plus ? 'pb-20' : ''}`}>
                <Outlet />
              </main>
              {plus && (
                <div className="absolute right-4 bottom-4">
                  <Button size="lg" variant="primary" icon={Plus} aria-label="Add" onClick={() => setAdd('')} />
                </div>
              )}
            </div>
            <nav aria-label="Phone" className="flex border-t border-line">
              <Tab to="/m" end icon={House} label="Today" />
              <Tab to="/m/ideas" icon={Lightbulb} label="Ideas" />
              <Tab to="/m/board" icon={Columns3} label="Board" />
              <Tab to="/m/calendar" icon={Calendar} label="Calendar" />
              <Tab to="/m/agent" icon={MessageSquare} label="Agent" />
            </nav>
          </div>
          <PlusSheet open={add !== null} initial={CHOICES.find((c) => c === add)} onClose={() => setAdd(null)} />
        </div>
      </ToastHost>
    </div>
  );
}
