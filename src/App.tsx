import { useEffect, useRef, useState } from 'react';
import { useDayTotals, useNow, useStore } from './store.tsx';
import { activeSegments, dayKey, formatClock, formatDuration, segmentsMs, sumRange, weekStart } from './lib/time.ts';
import { notify } from './lib/notify.ts';
import { pomodoroTick } from './lib/timer.ts';
import { Icon } from './components/Icon.tsx';
import { Avatar } from './components/ui.tsx';
import { FocusPill, FocusScreen } from './components/FocusScreen.tsx';
import { Home } from './pages/Home.tsx';
import { Stats } from './pages/Stats.tsx';
import { Calendar } from './pages/Calendar.tsx';
import { Groups } from './pages/Groups.tsx';
import { Profile } from './pages/Profile.tsx';
import { Modules } from './pages/Modules.tsx';
import { Timetable } from './pages/Timetable.tsx';
import { Planner } from './pages/Planner.tsx';

const ROUTES = [
  { id: 'home', label: 'Today', icon: 'home' },
  { id: 'planner', label: 'Planner', icon: 'grid' },
  { id: 'timetable', label: 'Timetable', icon: 'clock' },
  { id: 'modules', label: 'Modules', icon: 'book' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  { id: 'stats', label: 'Summary', icon: 'chart' },
  { id: 'groups', label: 'Groups', icon: 'users' },
  { id: 'profile', label: 'Profile', icon: 'person' },
] as const;

type Route = (typeof ROUTES)[number]['id'];

/** Phone tab bar: five tabs. Calendar and Summary share "Stats"; Groups opens from Summary, Profile from Today. */
const TABS: { id: Route; label: string; icon: string; also: Route[] }[] = [
  { id: 'home', label: 'Today', icon: 'home', also: ['home', 'profile'] },
  { id: 'planner', label: 'Planner', icon: 'grid', also: ['planner'] },
  { id: 'timetable', label: 'Timetable', icon: 'clock', also: ['timetable'] },
  { id: 'modules', label: 'Modules', icon: 'book', also: ['modules'] },
  { id: 'calendar', label: 'Stats', icon: 'chart', also: ['calendar', 'stats', 'groups'] },
];

const readRoute = (): Route => {
  const r = location.hash.replace('#/', '').split('/')[0];
  return (ROUTES.some((x) => x.id === r) ? r : 'home') as Route;
};

/** Theme, tab title, goal alerts, reminders and break-over alerts — independent of the visible page. */
function useBackground() {
  const { state, update, toast } = useStore();
  const a = state.active;
  const now = useNow(a ? 1000 : 30_000);
  const totals = useDayTotals(now);
  const today = dayKey(now);
  const todayMs = totals.get(today) ?? 0;
  const week = weekStart(today);
  const weekMs = sumRange(totals, week, 7);
  const breakAlerted = useRef<number | null>(null);

  useEffect(() => {
    const t = state.settings.theme;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = t === 'dark' || (t === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#000000' : '#ffffff'));
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [state.settings.theme]);

  const running = a?.runningSince != null;
  const sub = a ? state.subjects.find((s) => s.id === a.subjectId) : null;
  useEffect(() => {
    document.title = a ? `${running ? '▶' : '☕'} ${formatClock(segmentsMs(activeSegments(a, now)))} · ${sub?.name ?? ''}` : 'StudyTracker';
  }, [a, now, running, sub]);

  const alert = (title: string, body: string) => {
    if (!notify(title, body) || document.visibilityState === 'visible') toast(`${title} — ${body}`);
  };

  useEffect(() => {
    if (!state.settings.notifyGoal) return;
    const goal = state.goals.dailyMin * 60_000;
    if (goal && todayMs >= goal && state.meta.goalNotifiedDay !== today) {
      update((s) => ({ ...s, meta: { ...s.meta, goalNotifiedDay: today } }));
      alert('Daily goal reached 🎉', `You studied ${formatDuration(todayMs)} today.`);
    }
    const wGoal = state.goals.weeklyMin * 60_000;
    if (wGoal && weekMs >= wGoal && state.meta.weeklyNotifiedWeek !== week) {
      update((s) => ({ ...s, meta: { ...s.meta, weeklyNotifiedWeek: week } }));
      alert('Weekly goal reached 🏆', `${formatDuration(weekMs)} this week.`);
    }
  }, [todayMs >= state.goals.dailyMin * 60_000, weekMs >= state.goals.weeklyMin * 60_000, today]); // eslint-disable-line

  useEffect(() => {
    const s = state.settings;
    if (!s.reminderEnabled || state.meta.reminderDay === today || a || todayMs >= 60_000) return;
    const [h, m] = s.reminderTime.split(':').map(Number);
    const d = new Date(now);
    if (d.getHours() * 60 + d.getMinutes() < h * 60 + m) return;
    update((st) => ({ ...st, meta: { ...st.meta, reminderDay: today } }));
    alert('Time to study', 'You haven’t logged any study time today. A short session keeps your streak alive.');
  }, [now]); // eslint-disable-line

  // Pomodoro: end the focus block on time (also catches up after the app was closed).
  useEffect(() => {
    if (!a?.pomodoro || a.runningSince == null) return;
    if (now - a.runningSince < state.settings.pomodoro.focusMin * 60_000) return;
    update((s) => pomodoroTick(s, Date.now()));
    alert('Focus block done 🍅', 'Time for a break.');
  }, [now]); // eslint-disable-line

  useEffect(() => {
    if (!a || running || !a.breakTargetMin || a.breakSince == null) return;
    if (now - a.breakSince >= a.breakTargetMin * 60_000 && breakAlerted.current !== a.breakSince) {
      breakAlerted.current = a.breakSince;
      alert('Break’s over', `Back to ${sub?.name ?? 'studying'}?`);
    }
  }, [now]); // eslint-disable-line
}

export function App() {
  const { state } = useStore();
  const [route, setRoute] = useState<Route>(readRoute);
  useBackground();

  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const go = (r: string) => (location.hash = '#/' + r);
  const a = state.active;
  // Starting a session opens the full-screen timer; the user may minimise it.
  const [focusHidden, setFocusHidden] = useState(false);
  const hasActive = !!a;
  useEffect(() => setFocusHidden(false), [hasActive]);
  const live = a && <span className={'nav-live' + (a.runningSince != null ? '' : ' paused')} aria-label={a.runningSince != null ? 'Timer running' : 'On break'} />;

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <img src="icon-192.png" alt="" />
          StudyTracker
        </div>
        {ROUTES.map((r) => (
          <a key={r.id} href={'#/' + r.id} className="nav-item" aria-current={route === r.id ? 'page' : undefined}>
            <Icon name={r.icon} size={20} />
            <span>{r.label}</span>
            {r.id === 'home' && live}
          </a>
        ))}
        <a href="#/profile" className="sidebar-me">
          <Avatar emoji={state.profile.avatar} color={state.profile.avatarColor} photo={state.profile.photo} size={32} />
          <span className="truncate">{state.profile.name.trim() || 'Set your name'}</span>
        </a>
      </nav>

      <main className="main" key={route}>
        {route === 'home' && <Home go={go} openFocus={() => setFocusHidden(false)} />}
        {route === 'stats' && <Stats />}
        {route === 'calendar' && <Calendar />}
        {route === 'planner' && <Planner />}
        {route === 'timetable' && <Timetable />}
        {route === 'modules' && <Modules openFocus={() => setFocusHidden(false)} />}
        {route === 'groups' && <Groups />}
        {route === 'profile' && <Profile />}
      </main>

      {a && !focusHidden && <FocusScreen onMinimize={() => setFocusHidden(true)} />}
      {a && focusHidden && <FocusPill onOpen={() => setFocusHidden(false)} />}

      <nav className="tabbar glass" aria-label="Main">
        {TABS.map((r) => (
          <a key={r.id} href={'#/' + r.id} className="tab" aria-current={r.also.includes(route) ? 'page' : undefined}>
            <span className="tab-icon">
              <Icon name={r.icon} size={22} />
              {r.id === 'home' && live}
            </span>
            <span>{r.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
