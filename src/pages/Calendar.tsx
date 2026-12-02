import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { activeSegments, addDays, addMonths, dayKey, daysInMonth, formatDuration, formatTime, monthStart, parseDay, segmentsMs, sumRange, weekStart } from '../lib/time.ts';
import { Icon } from '../components/Icon.tsx';
import { EmptyState, Group } from '../components/ui.tsx';

/** Intensity level 0–4 relative to the daily goal (sequential, one hue). */
function level(ms: number, goalMs: number) {
  if (ms < 60_000) return 0;
  const r = ms / Math.max(goalMs, 3_600_000);
  return r < 0.25 ? 1 : r < 0.6 ? 2 : r < 1 ? 3 : 4;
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
  const studied = (k: string) => (totals.get(k) ?? 0) >= 60_000;
  const studiedDays = cells.filter((k) => k.startsWith(month.slice(0, 7)) && studied(k)).length;

  const daySessions = useMemo(() => {
    const touches = (segs: [number, number][]) => segs.some(([a, b]) => dayKey(a) === selected || dayKey(b - 1) === selected);
    const list = state.sessions
      .filter((s) => touches(s.segments))
      .map((s) => ({ id: s.id, subjectId: s.subjectId, start: s.segments[0][0], end: s.segments[s.segments.length - 1][1], ms: segmentsMs(s.segments), live: false }));
    if (state.active) {
      const segs = activeSegments(state.active, now);
      if (segs.length && touches(segs)) list.push({ id: 'live', subjectId: state.active.subjectId, start: segs[0][0], end: now, ms: segmentsMs(segs), live: true });
    }
    return list.sort((a, b) => a.start - b.start);
  }, [state.sessions, state.active, selected, now]);

  const weekdays = Array.from({ length: 7 }, (_, i) => parseDay(addDays(first, i)).toLocaleDateString([], { weekday: 'narrow' }));
  const selDate = parseDay(selected);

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
        <section className="panel" aria-label="Month">
          <div className="cal-head">
            <div>
              <h2 className="t-title">{parseDay(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}</h2>
              <span className="t-foot muted num">
                {formatDuration(monthTotal)} · {studiedDays} day{studiedDays === 1 ? '' : 's'} studied
              </span>
            </div>
            <div className="pager">
              <button className="icon-btn filled" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
                <Icon name="left" size={18} />
              </button>
              <button className="icon-btn filled" onClick={() => setMonth(addMonths(month, 1))} disabled={addMonths(month, 1) > today} aria-label="Next month">
                <Icon name="right" size={18} />
              </button>
            </div>
          </div>

          <div className="cal-grid" role="grid" aria-label="Study calendar">
            {weekdays.map((w, i) => (
              <span key={i} className="cal-wd" aria-hidden="true">
                {w}
              </span>
            ))}
            {cells.map((k) => {
              const inMonth = k.startsWith(month.slice(0, 7));
              const ms = totals.get(k) ?? 0;
              // Join consecutive studied days into a streak band (not across week rows).
              const linkR = studied(k) && studied(addDays(k, 1)) && parseDay(k).getDay() !== 0;
              return (
                <button
                  key={k}
                  role="gridcell"
                  className={`cal-cell lv${level(ms, goalMs)}${inMonth ? '' : ' out'}${k === today ? ' today' : ''}${k === selected ? ' selected' : ''}${linkR ? ' link-r' : ''}`}
                  disabled={k > today}
                  aria-selected={k === selected}
                  aria-label={`${parseDay(k).toLocaleDateString([], { month: 'long', day: 'numeric' })}: ${formatDuration(ms)}`}
                  onClick={() => setSelected(k)}
                >
                  {parseDay(k).getDate()}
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
          </div>
        </section>

        <Group
          title={selDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          action={<span className="t-foot muted num" style={{ paddingRight: 16 }}>{formatDuration(totals.get(selected) ?? 0)}</span>}
        >
          {daySessions.length === 0 ? (
            <EmptyState icon="calendar" title="No Sessions" body={selected === today ? 'Nothing recorded yet today.' : 'A rest day.'} />
          ) : (
            daySessions.map((s) => {
              const sub = state.subjects.find((x) => x.id === s.subjectId);
              return (
                <div key={s.id} className="cell" style={{ '--inset': '32px' } as React.CSSProperties}>
                  <span className="timeline-bar" style={{ background: sub?.color ?? 'var(--fill-3)' }} />
                  <div className="cell-label">
                    <span>
                      {sub?.name ?? 'Deleted subject'}
                      {s.live && <span className="badge">Live</span>}
                    </span>
                    <span className="t-foot">
                      {formatTime(s.start)} – {s.live ? 'now' : formatTime(s.end)}
                    </span>
                  </div>
                  <span className="cell-value">{formatDuration(s.ms)}</span>
                </div>
              );
            })
          )}
        </Group>
      </div>
    </div>
  );
}
