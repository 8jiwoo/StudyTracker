import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { activeSegments, addDays, addToDays, dayKey, formatClock, formatDuration, parseDay, sumRange, weekStart } from '../lib/time.ts';
import { startTimer, uid } from '../lib/timer.ts';
import { Icon } from '../components/Icon.tsx';
import { BarChart } from '../components/BarChart.tsx';
import { Group, ProgressBar, Ring } from '../components/ui.tsx';
import { COLORS, SubjectEditor } from '../components/Subjects.tsx';
import type { Segment } from '../types.ts';

const QUICK = [
  { name: 'Math', icon: '📐' },
  { name: 'English', icon: '📖' },
  { name: 'Science', icon: '🧪' },
  { name: 'Coding', icon: '💻' },
];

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

function greeting(h: number) {
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function Home({ go, openFocus }: { go: (r: string) => void; openFocus: () => void }) {
  const { state, update } = useStore();
  const a = state.active;
  const now = useNow(a ? 1000 : 30_000);
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const today = dayKey(now);
  const todayMs = totals.get(today) ?? 0;
  const weekMs = sumRange(totals, weekStart(today), 7);
  const bySubject = useSubjectToday(now);
  const [adding, setAdding] = useState(false);
  const goalMs = state.goals.dailyMin * 60_000;
  const weekGoalMs = state.goals.weeklyMin * 60_000;
  const pct = goalMs ? todayMs / goalMs : 0;
  const name = state.profile.name.trim();

  const week = Array.from({ length: 7 }, (_, i) => {
    const k = addDays(weekStart(today), i);
    const d = parseDay(k);
    const v = totals.get(k) ?? 0;
    return { key: k, label: d.toLocaleDateString([], { weekday: 'narrow' }), value: v, muted: k > today, tip: `${d.toLocaleDateString([], { weekday: 'long' })} · ${formatDuration(v)}` };
  });

  const quickAdd = (q: (typeof QUICK)[number], i: number) =>
    update((s) => ({ ...s, subjects: [...s.subjects, { id: uid(), name: q.name, icon: q.icon, color: COLORS[(i * 3 + 6) % COLORS.length] }] }));

  return (
    <div className="page">
      <header className="nav-header">
        <div>
          <span className="eyebrow">{new Date(now).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <h1 className="t-large">
            {greeting(new Date(now).getHours())}
            {name && `, ${name}`}
          </h1>
        </div>
      </header>

      <div className="home-grid">
        <div className="home-main">
          <section className="today" aria-label="Today">
            <div className="today-ring">
              <Ring value={pct} color={pct >= 1 ? 'var(--green)' : 'var(--accent)'} stroke={11} />
              <div className="today-ring-inner">
                <strong className="num">{Math.min(999, Math.round(pct * 100))}%</strong>
                <span>of {formatDuration(goalMs)}</span>
              </div>
            </div>
            <div className="today-text">
              <span className="t-foot muted">Studied today</span>
              <span className="today-digits">{formatClock(todayMs)}</span>
              <span className="t-sub muted">
                <span className="streak">
                  <Icon name="flame" size={14} fill />
                  {streak.current}
                </span>{' '}
                day streak
                {goalMs > todayMs && <> · {formatDuration(goalMs - todayMs)} to go</>}
              </span>
            </div>
          </section>

          {state.subjects.length === 0 ? (
            <div className="group-body onboard">
              <h2 className="t-title">What are you studying?</h2>
              <p className="muted t-sub">Add a subject, then tap play to start the timer.</p>
              <div className="chips">
                {QUICK.map((q, i) => (
                  <button key={q.name} className="chip" onClick={() => quickAdd(q, i)}>
                    {q.icon} {q.name}
                  </button>
                ))}
                <button className="chip" onClick={() => setAdding(true)}>
                  <Icon name="plus" size={14} /> Custom
                </button>
              </div>
            </div>
          ) : (
            <Group title="Subjects" big>
              {state.subjects.map((s) => {
                const ms = bySubject.get(s.id) ?? 0;
                const isActive = a?.subjectId === s.id;
                const running = isActive && a?.runningSince != null;
                return (
                  <button
                    key={s.id}
                    className={'cell subject-cell' + (isActive ? ' active' : '')}
                    style={{ '--c': s.color } as React.CSSProperties}
                    disabled={!!a && !isActive}
                    onClick={() => (isActive ? openFocus() : update((st) => startTimer(st, s.id, Date.now())))}
                    aria-label={isActive ? `Open ${s.name} timer` : `Start studying ${s.name}`}
                  >
                    <span className="play">
                      <Icon name={running ? 'pause' : 'play'} size={18} fill />
                    </span>
                    <span className="cell-label">
                      <span className="t-headline">
                        {s.icon && <span aria-hidden="true">{s.icon} </span>}
                        {s.name}
                      </span>
                      {isActive && <span className={'t-foot live' + (running ? '' : ' rest')}>{running ? 'Studying now' : 'On break'}</span>}
                    </span>
                    <span className={'subject-time' + (ms ? '' : ' zero')}>{formatClock(ms)}</span>
                  </button>
                );
              })}
              {!a && (
                <button className="cell action" onClick={() => setAdding(true)}>
                  <Icon name="plus" size={18} /> Add Subject
                </button>
              )}
            </Group>
          )}
        </div>

        <div className="home-side">
          <Group title="Goals">
            <div className="cell goal-cell">
              <div className="row between">
                <span>Today</span>
                <span className="cell-value t-sub">
                  {formatDuration(todayMs)} of {formatDuration(goalMs)}
                </span>
              </div>
              <ProgressBar value={pct} color={pct >= 1 ? 'var(--green)' : undefined} />
            </div>
            <div className="cell goal-cell">
              <div className="row between">
                <span>This week</span>
                <span className="cell-value t-sub">
                  {formatDuration(weekMs)} of {formatDuration(weekGoalMs)}
                </span>
              </div>
              <ProgressBar value={weekGoalMs ? weekMs / weekGoalMs : 0} color={weekGoalMs && weekMs >= weekGoalMs ? 'var(--green)' : undefined} />
            </div>
          </Group>

          <Group
            title="This Week"
            action={
              <button className="link" onClick={() => go('stats')}>
                Show More <Icon name="right" size={14} />
              </button>
            }
          >
            <div className="panel">
              <BarChart title="Study time this week" data={week} height={120} activeKey={today} reference={goalMs || undefined} referenceLabel="Goal" />
            </div>
          </Group>
        </div>
      </div>

      {adding && <SubjectEditor open subject={null} onClose={() => setAdding(false)} />}
    </div>
  );
}
