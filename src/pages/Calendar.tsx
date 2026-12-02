import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { addDays, addMonths, dayKey, daysInMonth, formatDuration, formatTime, monthStart, parseDay, sumRange, weekStart } from '../lib/time.ts';
import { typeInfo } from '../lib/grades.ts';
import { deadlines, ModuleCode } from './Modules.tsx';
import { Icon } from '../components/Icon.tsx';
import { Group } from '../components/ui.tsx';
import { DayTimeline, useDaySummary, useStudyItems } from '../components/DayTimeline.tsx';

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

  const weekdays = Array.from({ length: 7 }, (_, i) => parseDay(addDays(first, i)).toLocaleDateString([], { weekday: 'short' }));
  const selTotal = totals.get(selected) ?? 0;
  const selDue = due.get(selected) ?? [];
  const studied = day.studied;

  return (
    <div className="page">
      <header className="nav-header">
        <div>
          <span className="eyebrow">
            <span className="streak">
              <Icon name="flame" size={13} fill /> {streak.current} day streak
            </span>{' '}
            · best {streak.longest}
          </span>
          <h1 className="t-large">Calendar</h1>
        </div>
      </header>

      <div className="cal-layout">
        <section className="panel ycal" aria-label="Month">
          <div className="cal-head">
            <button className="icon-btn filled" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
              <Icon name="left" size={18} />
            </button>
            <div className="ycal-title">
              <h2 className="t-title">{parseDay(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}</h2>
              <span className="t-foot muted num">
                {formatDuration(monthTotal)} · {studiedDays} day{studiedDays === 1 ? '' : 's'} studied
              </span>
            </div>
            <button className="icon-btn filled" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
              <Icon name="right" size={18} />
            </button>
          </div>

          <div className="ycal-grid" role="grid" aria-label="Study calendar">
            {weekdays.map((w, i) => (
              <span key={i} className={'cal-wd' + (i === 6 ? ' sun' : i === 5 ? ' sat' : '')} aria-hidden="true">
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
                  className={`ycal-cell lv${level(ms, goalMs)}${inMonth ? '' : ' out'}${k === today ? ' today' : ''}${k === selected ? ' selected' : ''}${k > today ? ' future' : ''}`}
                  aria-selected={k === selected}
                  aria-label={`${parseDay(k).toLocaleDateString([], { month: 'long', day: 'numeric' })}: ${formatDuration(ms)}${dues.length ? `, ${dues.length} due` : ''}`}
                  onClick={() => {
                    setSelected(k);
                    if (!inMonth) setMonth(monthStart(k));
                  }}
                >
                  <span className="ycal-date">{parseDay(k).getDate()}</span>
                  <span className="ycal-time num">{ms >= 60_000 ? hm(ms) : ''}</span>
                  {dues.length > 0 && (
                    <span className="ycal-dues" aria-hidden="true">
                      {dues.slice(0, 3).map((d) => (
                        <i key={d.a.id} style={{ background: d.module.color }} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="legend" aria-hidden="true">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className={`legend-cell lv${l}`} />
            ))}
            <span>Goal met</span>
            <span className="legend-due">
              <i /> Deadline
            </span>
          </div>
        </section>

        <div className="stack" style={{ gap: 32 }}>
          <section className="panel" aria-label="Day detail">
            <div className="ycal-dayhead">
              <h2 className="t-title">{parseDay(selected).toLocaleDateString([], { weekday: 'short', month: 'long', day: 'numeric' })}</h2>
              <span className="ycal-total num">{formatDuration(selTotal)}</span>
            </div>
            <div className="ycal-facts">
              <div>
                <span>Max focus</span>
                <strong className="num">{studied ? formatDuration(day.maxFocus) : '–'}</strong>
              </div>
              <div>
                <span>Started</span>
                <strong className="num">{studied ? formatTime(day.first) : '–'}</strong>
              </div>
              <div>
                <span>Finished</span>
                <strong className="num">{studied ? (state.active && day.last >= now - 1000 ? 'Now' : formatTime(day.last)) : '–'}</strong>
              </div>
            </div>

            <DayTimeline state={state} day={day} />
          </section>

          {selDue.length > 0 && (
            <Group title="Due This Day">
              {selDue.map(({ module, a }) => (
                <div key={a.id} className="cell" style={{ '--inset': '84px' } as React.CSSProperties}>
                  <ModuleCode m={module} />
                  <span className="cell-label">
                    <span className="truncate">{a.name}</span>
                    <span className="t-foot">
                      {typeInfo(a.type).label} · {a.weight}% of module
                    </span>
                  </span>
                  <span className="cell-value">{a.score != null ? `${a.score}/${a.outOf}` : ''}</span>
                </div>
              ))}
            </Group>
          )}
        </div>
      </div>
    </div>
  );
}
