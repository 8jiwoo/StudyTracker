import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { activeSegments, addToDays, dayKey, formatClock, formatDuration, segmentsMs } from '../lib/time.ts';
import { pomodoroRound, startTimer, uid } from '../lib/timer.ts';
import { Icon } from '../components/Icon.tsx';
import { Avatar, Ring, Segmented } from '../components/ui.tsx';
import { withModuleSubject } from './Modules.tsx';
import type { Segment } from '../types.ts';

/** Today's study time per subject (committed + live). */
export function useSubjectToday(now: number) {
  const { state } = useStore();
  const today = dayKey(now);
  return useMemo(() => {
    const out = new Map<string, number>();
    const add = (id: string, segs: Segment[]) => {
      const ms = addToDays(new Map(), segs).get(today) ?? 0;
      if (ms) out.set(id, (out.get(id) ?? 0) + ms);
    };
    for (const s of state.sessions) add(s.subjectId, s.segments);
    if (state.active) add(state.active.subjectId, activeSegments(state.active, now));
    return out;
  }, [state.sessions, state.active, now, today]);
}

/** Today: the Pomodoro, and each module's study time with a button to start it. */
export function Home({ go, openFocus }: { go: (r: string) => void; openFocus: () => void }) {
  const { state, update } = useStore();
  const a = state.active;
  const now = useNow(a ? 1000 : 30_000);
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const bySubject = useSubjectToday(now);
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>('pomodoro');
  const p = state.settings.pomodoro;
  const todayMs = totals.get(dayKey(now)) ?? 0;
  const goalMs = state.goals.dailyMin * 60_000;

  const linked = new Set(state.modules.map((m) => m.subjectId));
  const rows = [
    ...state.modules.map((m) => ({ key: 'm:' + m.id, subjectId: m.subjectId, color: m.color, name: m.code, sub: m.name })),
    ...state.subjects.filter((s) => !linked.has(s.id)).map((s) => ({ key: 's:' + s.id, subjectId: s.id as string | null, color: s.color, name: s.name, sub: '' })),
  ];

  const start = (key: string) => {
    if (a) return openFocus();
    const newId = uid();
    const t = Date.now();
    const pomodoro = mode === 'pomodoro';
    update((st) => {
      const id = key.slice(2);
      if (key.startsWith('s:')) return startTimer(st, id, t, pomodoro);
      const [next, sid] = withModuleSubject(st, id, newId);
      return startTimer(next, sid, t, pomodoro);
    });
  };
  const setFocus = (m: number) => update((s) => ({ ...s, settings: { ...s.settings, pomodoro: { ...s.settings.pomodoro, focusMin: m } } }));

  // Dial: live focus/break countdown while a session runs, otherwise the chosen length.
  let label = mode === 'pomodoro' ? 'Pomodoro' : 'Stopwatch';
  let digits = mode === 'pomodoro' ? `${String(p.focusMin).padStart(2, '0')}:00` : formatClock(0);
  let value = goalMs ? todayMs / goalMs : 0;
  let ringColor = 'var(--accent)';
  const activeSub = a ? state.subjects.find((s) => s.id === a.subjectId) : null;
  if (a) {
    const running = a.runningSince != null;
    const focusMs = p.focusMin * 60_000;
    const left = a.pomodoro && running ? Math.max(0, focusMs - (now - a.runningSince!)) : null;
    const breakLeft = !running && a.breakTargetMin && a.breakSince != null ? a.breakTargetMin * 60_000 - (now - a.breakSince) : null;
    label = running ? (a.pomodoro ? `Focus · Round ${pomodoroRound(state)}` : 'Studying') : 'On break';
    digits = formatClock(Math.abs(left ?? breakLeft ?? segmentsMs(activeSegments(a, now))));
    value = left != null ? 1 - left / focusMs : breakLeft != null ? 1 - breakLeft / (a.breakTargetMin! * 60_000) : value;
    ringColor = running ? (activeSub?.color ?? 'var(--accent)') : 'var(--orange)';
  }

  return (
    <div className="page today-page">
      <header className="nav-header">
        <div>
          <span className="eyebrow">{new Date(now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <h1 className="t-large num">{formatClock(todayMs)}</h1>
        </div>
        <a href="#/profile" className="header-avatar" aria-label="Profile and settings">
          <Avatar emoji={state.profile.avatar} color={state.profile.avatarColor} photo={state.profile.photo} size={40} />
        </a>
      </header>

      <section className="pomo" aria-label="Timer">
        {!a && <Segmented label="Timer mode" value={mode} onChange={setMode} options={[{ value: 'pomodoro', label: 'Pomodoro' }, { value: 'stopwatch', label: 'Stopwatch' }]} />}
        <button className="pomo-dial" onClick={a ? openFocus : undefined} disabled={!a} aria-label={a ? 'Open timer' : undefined}>
          <Ring value={value} color={ringColor} stroke={4} />
          <span className="pomo-dial-inner">
            <span className="t-foot muted">{label}</span>
            <strong className="pomo-digits num">{digits}</strong>
            <span className="t-foot muted truncate">{a ? activeSub?.name : `Goal ${formatDuration(goalMs)}`}</span>
          </span>
        </button>
        {!a && mode === 'pomodoro' && (
          <div className="chips" role="group" aria-label="Focus length">
            {[25, 45, 50].map((m) => (
              <button key={m} className="chip" aria-pressed={p.focusMin === m} onClick={() => setFocus(m)}>
                {m} min
              </button>
            ))}
          </div>
        )}
        <span className="t-foot muted">
          <span className="streak">
            <Icon name="flame" size={12} fill /> {streak.current} day streak
          </span>
          {mode === 'pomodoro' && !a && ` · ${p.breakMin} min breaks, ${p.longBreakMin} min every ${p.longEvery}`}
        </span>
      </section>

      <section className="group" aria-label="Modules">
        <div className="group-body">
          {rows.map((r) => {
            const ms = (r.subjectId && bySubject.get(r.subjectId)) || 0;
            const isActive = !!a && a.subjectId === r.subjectId;
            return (
              <button key={r.key} className={'cell today-row' + (isActive ? ' active' : '')} disabled={!!a && !isActive} onClick={() => start(r.key)} style={{ '--c': r.color } as React.CSSProperties} aria-label={isActive ? `Open timer for ${r.name}` : `Start ${r.name}`}>
                <span className="today-play">
                  <Icon name={isActive ? 'pause' : 'play'} size={14} fill />
                </span>
                <span className="cell-label">
                  <span className="t-headline truncate">{r.name}</span>
                  {r.sub && <span className="t-foot truncate">{r.sub}</span>}
                </span>
                <span className={'today-time num' + (ms ? '' : ' zero')}>{formatClock(ms)}</span>
              </button>
            );
          })}
          <button className="cell action" onClick={() => go('modules')}>
            <Icon name="plus" size={18} /> {rows.length ? 'Add Module' : 'Add your modules to start'}
          </button>
        </div>
      </section>
    </div>
  );
}
