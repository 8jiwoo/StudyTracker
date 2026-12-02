import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { activeSegments, addToDays, dayKey, formatClock, formatDuration, segmentsMs } from '../lib/time.ts';
import { pomodoroRound, startTimer, uid } from '../lib/timer.ts';
import { fmtPct, gradeFor, moduleStats } from '../lib/grades.ts';
import { Icon } from '../components/Icon.tsx';
import { Avatar, Group, Ring } from '../components/ui.tsx';
import { DayTimeline, useDaySummary, useStudyItems } from '../components/DayTimeline.tsx';
import { ClassCell, classesOn, weekdayIndex } from './Timetable.tsx';
import { deadlines, dueLabel, ModuleCode, withModuleSubject } from './Modules.tsx';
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

function greeting(h: number) {
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export function Home({ go, openFocus }: { go: (r: string) => void; openFocus: () => void }) {
  const { state } = useStore();
  const now = useNow(state.active ? 1000 : 30_000);
  const today = dayKey(now);
  const name = state.profile.name.trim();
  const classes = classesOn(state.timetable, weekdayIndex(now));
  const items = useStudyItems(state, now);
  const day = useDaySummary(items, today);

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
        <a href="#/profile" className="header-avatar" aria-label="Profile and settings">
          <Avatar emoji={state.profile.avatar} color={state.profile.avatarColor} photo={state.profile.photo} size={40} />
        </a>
      </header>

      <div className="home-grid">
        <div className="home-main">
          <Pomodoro now={now} openFocus={openFocus} />
          <StudyNotebook now={now} day={day} />
        </div>

        <div className="home-side">
          <Group
            title="Today's Classes"
            action={
              <button className="link" onClick={() => go('timetable')}>
                Timetable <Icon name="right" size={14} />
              </button>
            }
          >
            {classes.length === 0 ? (
              <p className="cell muted t-sub">{state.timetable.length ? 'No classes today.' : 'Add your timetable to see today’s classes here.'}</p>
            ) : (
              classes.map((c) => <ClassCell key={c.id} c={c} state={state} now={now} />)
            )}
          </Group>

          <ModulesGlance today={today} go={go} />

        </div>
      </div>
    </div>
  );
}

/** Pick a module (or subject), pick a focus length, start. Shows live progress once running. */
function Pomodoro({ now, openFocus }: { now: number; openFocus: () => void }) {
  const { state, update } = useStore();
  const a = state.active;
  const p = state.settings.pomodoro;
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const todayMs = totals.get(dayKey(now)) ?? 0;
  const goalMs = state.goals.dailyMin * 60_000;
  const linked = new Set(state.modules.map((m) => m.subjectId));
  const options = [
    ...state.modules.map((m) => ({ value: 'm:' + m.id, label: `${m.code} — ${m.name}` })),
    ...state.subjects.filter((s) => !linked.has(s.id)).map((s) => ({ value: 's:' + s.id, label: `${s.icon ? s.icon + ' ' : ''}${s.name}` })),
  ];
  const [pick, setPick] = useState(options[0]?.value ?? '');
  const choice = options.some((o) => o.value === pick) ? pick : (options[0]?.value ?? '');

  const start = (pomodoro: boolean) => {
    if (!choice) return;
    const newId = uid();
    const t = Date.now();
    update((st) => {
      const [kind, id] = [choice.slice(0, 1), choice.slice(2)];
      if (kind === 's') return startTimer(st, id, t, pomodoro);
      const [next, sid] = withModuleSubject(st, id, newId);
      return startTimer(next, sid, t, pomodoro);
    });
  };
  const setFocus = (m: number) => update((s) => ({ ...s, settings: { ...s.settings, pomodoro: { ...s.settings.pomodoro, focusMin: m } } }));

  // Live view while a session runs.
  if (a) {
    const sub = state.subjects.find((s) => s.id === a.subjectId);
    const running = a.runningSince != null;
    const focusMs = p.focusMin * 60_000;
    const left = a.pomodoro && running ? focusMs - (now - a.runningSince!) : null;
    const breakLeft = !running && a.breakTargetMin && a.breakSince != null ? a.breakTargetMin * 60_000 - (now - a.breakSince) : null;
    const value = left != null ? 1 - left / focusMs : breakLeft != null ? 1 - breakLeft / (a.breakTargetMin! * 60_000) : goalMs ? todayMs / goalMs : 0;
    return (
      <section className="panel pomo" aria-label="Timer">
        <button className="pomo-dial" onClick={openFocus} aria-label="Open timer">
          <Ring value={value} color={running ? (sub?.color ?? 'var(--accent)') : 'var(--orange)'} stroke={6} />
          <span className="pomo-dial-inner">
            <span className="t-foot muted">{running ? (a.pomodoro ? `Focus · Round ${pomodoroRound(state)}` : 'Studying') : 'On break'}</span>
            <strong className="pomo-digits num">{formatClock(Math.abs(left ?? breakLeft ?? segmentsMs(activeSegments(a, now))))}</strong>
            <span className="t-foot muted truncate">{sub?.name}</span>
          </span>
        </button>
        <button className="btn btn-primary btn-block" onClick={openFocus}>
          Open Timer
        </button>
      </section>
    );
  }

  return (
    <section className="panel pomo" aria-label="Pomodoro">
      <div className="pomo-dial">
        <Ring value={goalMs ? todayMs / goalMs : 0} color="var(--accent)" stroke={6} />
        <span className="pomo-dial-inner">
          <span className="t-foot muted">Pomodoro</span>
          <strong className="pomo-digits num">{String(p.focusMin).padStart(2, '0')}:00</strong>
          <span className="t-foot muted num">
            Today {formatDuration(todayMs)} / {formatDuration(goalMs)}
          </span>
        </span>
      </div>
      <div className="pomo-controls">
        {options.length === 0 ? (
          <p className="t-sub muted" style={{ textAlign: 'center' }}>
            Add a module (or a subject in Profile) to start studying.
          </p>
        ) : (
          <select className="input" value={choice} onChange={(e) => setPick(e.target.value)} aria-label="What are you studying?">
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        <div className="chips" role="group" aria-label="Focus length" style={{ justifyContent: 'center' }}>
          {[25, 45, 50].map((m) => (
            <button key={m} className="chip" aria-pressed={p.focusMin === m} onClick={() => setFocus(m)}>
              {m} min
            </button>
          ))}
        </div>
        <button className="btn btn-primary btn-block" disabled={!choice} onClick={() => start(true)}>
          <Icon name="play" size={18} fill /> Start Focus
        </button>
        <button className="link" style={{ alignSelf: 'center' }} disabled={!choice} onClick={() => start(false)}>
          Or use a stopwatch (no fixed length)
        </button>
        <span className="t-foot muted" style={{ textAlign: 'center' }}>
          <span className="streak">
            <Icon name="flame" size={12} fill /> {streak.current} day streak
          </span>{' '}
          · {p.breakMin} min breaks, {p.longBreakMin} min after every {p.longEvery}
        </span>
      </div>
    </section>
  );
}

/**
 * YPT-style planner: each module/subject with today's time and its to-dos on the left,
 * the 10-minute study grid for the whole day on the right.
 */
function StudyNotebook({ now, day }: { now: number; day: ReturnType<typeof useDaySummary> }) {
  const { state, update } = useStore();
  const [text, setText] = useState('');
  const [moduleId, setModuleId] = useState('');
  const timeOf = new Map(day.bySubject);
  const total = day.bySubject.reduce((t, [, ms]) => t + ms, 0);
  const linked = new Set(state.modules.map((m) => m.subjectId));
  const rows = [
    ...state.modules.map((m) => ({ key: m.id, color: m.color, name: m.code, title: m.name, ms: (m.subjectId && timeOf.get(m.subjectId)) || 0, todos: state.todos.filter((t) => t.moduleId === m.id) })),
    ...state.subjects
      .filter((s) => !linked.has(s.id) && timeOf.has(s.id))
      .map((s) => ({ key: s.id, color: s.color, name: s.name, title: '', ms: timeOf.get(s.id)!, todos: [] as typeof state.todos })),
  ];
  const loose = state.todos.filter((t) => !t.moduleId || !state.modules.some((m) => m.id === t.moduleId));
  if (loose.length) rows.push({ key: 'other', color: 'var(--label-3)', name: 'Other', title: '', ms: 0, todos: loose });

  const add = () => {
    const t = text.trim();
    if (!t) return;
    const todo = { id: uid(), text: t, done: false, moduleId: moduleId || null, due: null, createdAt: Date.now() };
    update((s) => ({ ...s, todos: [...s.todos, todo] }));
    setText('');
  };
  const toggle = (id: string) => update((s) => ({ ...s, todos: s.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) }));
  const remove = (id: string) => update((s) => ({ ...s, todos: s.todos.filter((t) => t.id !== id) }));

  return (
    <section className="panel notebook" aria-label="Study planner">
      <header className="nb-head">
        <strong>{new Date(now).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' })}</strong>
        <strong className="num">{`${Math.floor(total / 3_600_000)}H ${Math.floor((total % 3_600_000) / 60_000)}M`}</strong>
      </header>
      <div className="nb-body">
        <div className="nb-list">
          {rows.map((r) => (
            <div key={r.key} className="nb-subject">
              <div className="nb-subject-head" title={r.title}>
                <span className="nb-bar" style={{ background: r.color }} />
                <span className="truncate">{r.name}</span>
                <span className="num nb-time">{formatClock(r.ms)}</span>
              </div>
              {r.todos.map((t) => (
                <div key={t.id} className={'nb-todo todo' + (t.done ? ' done' : '')}>
                  <button className="todo-check" role="checkbox" aria-checked={t.done} aria-label={t.text} onClick={() => toggle(t.id)}>
                    {t.done && <Icon name="check" size={12} />}
                  </button>
                  <span className="todo-text">{t.text}</span>
                  <button className="icon-btn todo-del" onClick={() => remove(t.id)} aria-label={`Delete ${t.text}`}>
                    <Icon name="x" size={12} />
                  </button>
                </div>
              ))}
            </div>
          ))}
          <form
            className="nb-add"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Icon name="plus" size={16} />
            <input className="input-bare" placeholder="To-do" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} aria-label="New to-do" />
            {state.modules.length > 0 && (
              <select className="select plain" value={moduleId} onChange={(e) => setModuleId(e.target.value)} aria-label="Module for this to-do">
                <option value="">Other</option>
                {state.modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code}
                  </option>
                ))}
              </select>
            )}
          </form>
        </div>
        <div className="nb-grid">
          <DayTimeline state={state} day={day} nowHour={new Date(now).getHours()} compact />
        </div>
      </div>
    </section>
  );
}

function ModulesGlance({ today, go }: { today: string; go: (r: string) => void }) {
  const { state } = useStore();
  const next = deadlines(state.modules).filter(({ a }) => a.score == null && a.due! >= today);
  return (
    <Group
      title="Modules"
      action={
        <button className="link" onClick={() => go('modules')}>
          All <Icon name="right" size={14} />
        </button>
      }
    >
      {state.modules.length === 0 ? (
        <button className="cell action" onClick={() => go('modules')}>
          <Icon name="plus" size={18} /> Add Your Modules
        </button>
      ) : (
        state.modules.map((m) => {
          const c = moduleStats(m).current;
          const d = next.find((x) => x.module.id === m.id);
          return (
            <button key={m.id} className="cell" style={{ '--inset': '84px' } as React.CSSProperties} onClick={() => go('modules')}>
              <ModuleCode m={m} />
              <span className="cell-label">
                <span className="truncate">{m.name}</span>
                <span className={'t-foot' + (d?.a.due === today ? ' due-today' : '')}>{d ? `${d.a.name} · ${dueLabel(d.a.due!, today)}` : 'Nothing due'}</span>
              </span>
              <span className="module-grade">
                <strong>{c == null ? '—' : gradeFor(c).grade}</strong>
                <span className="t-foot muted num">{c == null ? '' : fmtPct(c) + '%'}</span>
              </span>
            </button>
          );
        })
      )}
    </Group>
  );
}
