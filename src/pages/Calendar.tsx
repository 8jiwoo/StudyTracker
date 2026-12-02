import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { addDays, addMonths, dayKey, daysInMonth, formatDuration, formatTime, monthStart, parseDay, sumRange, weekStart } from '../lib/time.ts';
import { typeInfo } from '../lib/grades.ts';
import { deadlines } from './Modules.tsx';
import { Icon } from '../components/Icon.tsx';
import { Segmented } from '../components/ui.tsx';
import { useDaySummary, useStudyItems } from '../components/DayTimeline.tsx';

/** Intensity level 0–4 relative to the daily goal (sequential, one hue). */
function level(ms: number, goalMs: number) {
  if (ms < 60_000) return 0;
  const r = ms / Math.max(goalMs, 3_600_000);
  return r < 0.25 ? 1 : r < 0.6 ? 2 : r < 1 ? 3 : 4;
}

/** YPT cell time: "3:05". */
const hm = (ms: number) => {
  const m = Math.floor(ms / 60_000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

/** Calendar ↔ Summary switch (they share one tab on phones). */
export function StatsSwitch({ current }: { current: 'calendar' | 'stats' }) {
  return (
    <Segmented
      full
      label="Stats view"
      value={current}
      onChange={(v) => (location.hash = '#/' + v)}
      options={[
        { value: 'calendar', label: 'Calendar' },
        { value: 'stats', label: 'Summary' },
      ]}
    />
  );
}

export function Calendar() {
  const { state } = useStore();
  const now = useNow(state.active ? 1000 : 60_000);
  const today = dayKey(now);
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const [month, setMonth] = useState(monthStart(today));
  const [selected, setSelected] = useState(today);
  const goalMs = state.goals.dailyMin * 60_000;

  const first = weekStart(month);
  const count = Math.ceil((((parseDay(month).getDay() + 6) % 7) + daysInMonth(month)) / 7) * 7;
  const cells = Array.from({ length: count }, (_, i) => addDays(first, i));
  const monthTotal = sumRange(totals, month, daysInMonth(month));
  const studiedDays = cells.filter((k) => k.startsWith(month.slice(0, 7)) && (totals.get(k) ?? 0) >= 60_000).length;

  const due = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deadlines>>();
    for (const d of deadlines(state.modules)) map.set(d.a.due!, [...(map.get(d.a.due!) ?? []), d]);
    return map;
  }, [state.modules]);

  const items = useStudyItems(state, now);
  const day = useDaySummary(items, selected);
  const weekdays = Array.from({ length: 7 }, (_, i) => parseDay(addDays(first, i)).toLocaleDateString([], { weekday: 'narrow' }));
  const selDue = due.get(selected) ?? [];
  const subject = (id: string) => state.subjects.find((s) => s.id === id);

  return (
    <div className="page">
      <StatsSwitch current="calendar" />

      <div className="cal-layout">
        <section aria-label="Month">
          <div className="acal-head">
            <div>
              <h1 className="t-large">{parseDay(month).toLocaleDateString([], { month: 'long' })}</h1>
              <span className="t-foot muted num">
                {parseDay(month).getFullYear()} · {formatDuration(monthTotal)} · {studiedDays} day{studiedDays === 1 ? '' : 's'} ·{' '}
                <span className="streak">
                  <Icon name="flame" size={11} fill /> {streak.current}
                </span>
              </span>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
                <Icon name="left" size={20} />
              </button>
              <button
                className="link"
                onClick={() => {
                  setMonth(monthStart(today));
                  setSelected(today);
                }}
              >
                Today
              </button>
              <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
                <Icon name="right" size={20} />
              </button>
            </div>
          </div>

          <div className="acal" role="grid" aria-label="Study calendar">
            {weekdays.map((w, i) => (
              <span key={i} className={'acal-wd' + (i >= 5 ? ' weekend' : '')} aria-hidden="true">
                {w}
              </span>
            ))}
            {cells.map((k) => {
              const inMonth = k.startsWith(month.slice(0, 7));
              const ms = totals.get(k) ?? 0;
              const dues = due.get(k) ?? [];
              return (
                <button
                  key={k}
                  role="gridcell"
                  className={`acal-cell${inMonth ? '' : ' out'}${k === today ? ' today' : ''}${k === selected ? ' selected' : ''}`}
                  aria-selected={k === selected}
                  aria-label={`${parseDay(k).toLocaleDateString([], { month: 'long', day: 'numeric' })}: ${formatDuration(ms)}${dues.length ? `, ${dues.length} due` : ''}`}
                  onClick={() => {
                    setSelected(k);
                    if (!inMonth) setMonth(monthStart(k));
                  }}
                >
                  <span className="acal-date">{parseDay(k).getDate()}</span>
                  {ms >= 60_000 && <span className={`acal-time num lv${level(ms, goalMs)}`}>{hm(ms)}</span>}
                  {dues.length > 0 && (
                    <span className="acal-dues" aria-hidden="true">
                      {dues.slice(0, 3).map((d) => (
                        <i key={d.a.id} style={{ background: d.module.color }} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="acal-day" aria-label="Day detail">
          <div className="acal-day-head">
            <h2 className="t-title">{parseDay(selected).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <strong className="num">{formatDuration(totals.get(selected) ?? 0)}</strong>
          </div>
          <dl className="acal-facts">
            <div>
              <dt>Max focus</dt>
              <dd className="num">{day.studied ? formatDuration(day.maxFocus) : '–'}</dd>
            </div>
            <div>
              <dt>Started</dt>
              <dd className="num">{day.studied ? formatTime(day.first) : '–'}</dd>
            </div>
            <div>
              <dt>Finished</dt>
              <dd className="num">{day.studied ? (state.active && day.last >= now - 1000 ? 'Now' : formatTime(day.last)) : '–'}</dd>
            </div>
          </dl>

          <ul className="acal-list">
            {day.bySubject.map(([id, ms]) => (
              <li key={id}>
                <span className="acal-bar" style={{ background: subject(id)?.color ?? 'var(--label-3)' }} />
                <span className="truncate">{subject(id)?.name ?? 'Deleted subject'}</span>
                <span className="muted num">{formatDuration(ms)}</span>
              </li>
            ))}
            {selDue.map(({ module, a }) => (
              <li key={a.id}>
                <span className="acal-bar due" style={{ background: module.color }} />
                <span className="truncate">
                  {a.name} <span className="muted">· {module.code}</span>
                </span>
                <span className="muted">
                  {typeInfo(a.type).label} · {a.weight}%
                </span>
              </li>
            ))}
            {!day.studied && selDue.length === 0 && <li className="muted">{selected > today ? 'Nothing due.' : 'No study recorded.'}</li>}
          </ul>
          {selected <= today && (
            <a className="link" href={'#/planner/' + selected}>
              Open study log <Icon name="right" size={14} />
            </a>
          )}
        </section>
      </div>
    </div>
  );
}
