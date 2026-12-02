import { useState } from 'react';
import { useNow, useStore } from '../store.tsx';
import { addDays, dayKey, formatClock, parseDay } from '../lib/time.ts';
import { uid } from '../lib/timer.ts';
import { Icon } from '../components/Icon.tsx';
import { DayTimeline, useDaySummary, useStudyItems } from '../components/DayTimeline.tsx';

/** Date from "#/planner/2026-12-01", if present and valid. */
const hashDay = () => {
  const k = location.hash.split('/')[2];
  return k && /^\d{4}-\d{2}-\d{2}$/.test(k) ? k : null;
};

/**
 * YPT-style planner: each module/subject with the day's time and its to-dos on the left,
 * that day's study log on the right.
 */
export function Planner() {
  const { state, update } = useStore();
  const now = useNow(state.active ? 1000 : 30_000);
  const today = dayKey(now);
  const [key, setKey] = useState(() => hashDay() ?? today);
  const [text, setText] = useState('');
  const [moduleId, setModuleId] = useState('');
  const items = useStudyItems(state, now);
  const day = useDaySummary(items, key);
  const isToday = key === today;

  const timeOf = new Map(day.bySubject);
  const total = day.bySubject.reduce((t, [, ms]) => t + ms, 0);
  const linked = new Set(state.modules.map((m) => m.subjectId));
  // To-dos aren't dated, so they're shown on today's page only.
  const todosFor = (id: string | null) => (isToday ? state.todos.filter((t) => (id ? t.moduleId === id : !t.moduleId || !state.modules.some((m) => m.id === t.moduleId))) : []);
  const rows = [
    ...state.modules.map((m) => ({ key: m.id, color: m.color, name: m.code, title: m.name, ms: (m.subjectId && timeOf.get(m.subjectId)) || 0, todos: todosFor(m.id) })),
    ...state.subjects
      .filter((s) => !linked.has(s.id) && timeOf.has(s.id))
      .map((s) => ({ key: s.id, color: s.color, name: s.name, title: '', ms: timeOf.get(s.id)!, todos: [] as typeof state.todos })),
  ];
  const loose = todosFor(null);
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
  const go = (k: string) => {
    setKey(k);
    history.replaceState(null, '', '#/planner/' + k);
  };

  return (
    <div className="page">
      <header className="planner-head">
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => go(addDays(key, -1))} aria-label="Previous day">
            <Icon name="left" size={20} />
          </button>
          <h1 className="planner-date">{parseDay(key).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' })}</h1>
          <button className="icon-btn" onClick={() => go(addDays(key, 1))} disabled={key >= today} aria-label="Next day">
            <Icon name="right" size={20} />
          </button>
        </div>
        <strong className="planner-total num">{`${Math.floor(total / 3_600_000)}H ${Math.floor((total % 3_600_000) / 60_000)}M`}</strong>
      </header>
      {!isToday && (
        <button className="link" style={{ alignSelf: 'flex-start', marginTop: -16 }} onClick={() => go(today)}>
          Back to today
        </button>
      )}

      <div className="planner">
        <div className="nb-list">
          {rows.length === 0 && <p className="muted t-sub">Add modules to plan your day.</p>}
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
          {isToday && (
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
          )}
        </div>
        <DayTimeline state={state} day={day} nowHour={isToday ? new Date(now).getHours() : undefined} />
      </div>
    </div>
  );
}
