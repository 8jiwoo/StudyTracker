import { useMemo, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import {
  activeSegments, addDays, addMonths, addToDays, dayKey, daysInMonth, formatDuration, hourlyForDay, monthStart,
  parseDay, segmentsMs, sumRange, weekStart,
} from '../lib/time.ts';
import type { Segment } from '../types.ts';
import { BarChart, type Bar } from '../components/BarChart.tsx';
import { EmptyState, Group, Segmented } from '../components/ui.tsx';
import { Icon } from '../components/Icon.tsx';
import { StatsSwitch } from './Calendar.tsx';
import { SubjectDot } from '../components/Subjects.tsx';

type Period = 'day' | 'week' | 'month';

function periodRange(p: Period, anchor: string): { from: string; days: number } {
  if (p === 'day') return { from: anchor, days: 1 };
  if (p === 'week') return { from: weekStart(anchor), days: 7 };
  return { from: monthStart(anchor), days: daysInMonth(anchor) };
}

function shift(p: Period, anchor: string, dir: number) {
  if (p === 'day') return addDays(anchor, dir);
  if (p === 'week') return addDays(anchor, dir * 7);
  return addMonths(anchor, dir);
}

function periodTitle(p: Period, anchor: string, today: string) {
  const d = parseDay(anchor);
  if (p === 'day') return anchor === today ? 'Today' : anchor === addDays(today, -1) ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  if (p === 'week') {
    const f = parseDay(weekStart(anchor));
    const t = parseDay(addDays(weekStart(anchor), 6));
    if (weekStart(anchor) === weekStart(today)) return 'This week';
    return `${f.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${t.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  }
  return d.toLocaleDateString([], { month: 'long', year: 'numeric' });
}

export function Stats() {
  const { state } = useStore();
  const now = useNow(state.active ? 1000 : 60_000);
  const today = dayKey(now);
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, setAnchor] = useState(today);
  const { from, days } = periodRange(period, anchor);
  const to = addDays(from, days); // exclusive
  const total = sumRange(totals, from, days);
  const prev = periodRange(period, shift(period, anchor, -1));
  const prevTotal = sumRange(totals, prev.from, prev.days);
  const atLatest = periodRange(period, shift(period, anchor, 1)).from > today;

  // Days that have started within this period (so the average isn't diluted by the future).
  const elapsedDays = Math.max(1, Math.min(days, Math.round((parseDay(today).getTime() - parseDay(from).getTime()) / 86_400_000) + 1));

  const allSegments = useMemo(() => {
    const list: { subjectId: string; segs: Segment[] }[] = state.sessions.map((s) => ({ subjectId: s.subjectId, segs: s.segments }));
    if (state.active) list.push({ subjectId: state.active.subjectId, segs: activeSegments(state.active, now) });
    return list;
  }, [state.sessions, state.active, now]);

  const bySubject = useMemo(() => {
    const m = new Map<string, number>();
    for (const { subjectId, segs } of allSegments) {
      const d = addToDays(new Map(), segs);
      let t = 0;
      for (const [k, v] of d) if (k >= from && k < to) t += v;
      if (t) m.set(subjectId, (m.get(subjectId) ?? 0) + t);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [allSegments, from, to]);

  const longest = useMemo(() => {
    let best = 0;
    for (const { segs } of allSegments) {
      const k = dayKey(segs[0]?.[0] ?? 0);
      if (segs.length && k >= from && k < to) best = Math.max(best, segmentsMs(segs));
    }
    return best;
  }, [allSegments, from, to]);

  const allTime = useMemo(() => [...totals.values()].reduce((a, b) => a + b, 0), [totals]);

  const chart: Bar[] = useMemo(() => {
    if (period === 'day') {
      const hours = hourlyForDay(allSegments.flatMap((x) => x.segs), from);
      return hours.map((v, h) => ({ key: String(h), label: h % 6 === 0 ? `${h}:00` : '', value: v, tip: `${h}:00–${h + 1}:00 · ${formatDuration(v)}` }));
    }
    return Array.from({ length: days }, (_, i) => {
      const k = addDays(from, i);
      const d = parseDay(k);
      const v = totals.get(k) ?? 0;
      return {
        key: k,
        label: period === 'week' ? d.toLocaleDateString([], { weekday: 'short' }) : String(d.getDate()),
        value: v,
        muted: k > today,
        tip: `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${formatDuration(v)}`,
      };
    });
  }, [period, from, days, totals, allSegments, today]);

  const weekly: Bar[] = useMemo(() => {
    const thisWeek = weekStart(today);
    return Array.from({ length: 12 }, (_, i) => {
      const k = addDays(thisWeek, (i - 11) * 7);
      const v = sumRange(totals, k, 7);
      const d = parseDay(k);
      return { key: k, label: d.toLocaleDateString([], { month: 'numeric', day: 'numeric' }), value: v, tip: `Week of ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${formatDuration(v)}` };
    });
  }, [totals, today]);

  const delta = total - prevTotal;
  const goalRef = period === 'day' ? undefined : state.goals.dailyMin * 60_000;

  if (state.sessions.length === 0 && !state.active) {
    return (
      <div className="page">
        <StatsSwitch current="stats" />
        <div className="group-body">
          <EmptyState icon="chart" title="No Study Time Yet" body="Finish your first session to see daily, weekly and monthly trends here." />
        </div>
      </div>
    );
  }

  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);

  return (
    <div className="page">
      <StatsSwitch current="stats" />
      <header className="nav-header">
        <h1 className="t-large">Summary</h1>
        <a href="#/groups" className="btn btn-small groups-link">
          <Icon name="users" size={16} /> Groups
        </a>
      </header>

      <Segmented
        full
        label="Period"
        value={period}
        onChange={(p) => {
          setPeriod(p);
          setAnchor(today);
        }}
        options={[
          { value: 'day', label: 'D' },
          { value: 'week', label: 'W' },
          { value: 'month', label: 'M' },
        ]}
      />

      <section className="panel stat-hero" aria-label="Period total">
        <div className="stat-head">
          <div>
            <div className="stat-caption">Total</div>
            <div className="stat-big">
              {h > 0 && (
                <>
                  {h}
                  <small>hr</small>
                </>
              )}
              {m}
              <small>min</small>
            </div>
            <div className="stat-range">{periodTitle(period, anchor, today)}</div>
          </div>
          <div className="pager">
            <button className="icon-btn filled" onClick={() => setAnchor(shift(period, anchor, -1))} aria-label="Previous period">
              <Icon name="left" size={18} />
            </button>
            <button className="icon-btn filled" onClick={() => setAnchor(shift(period, anchor, 1))} disabled={atLatest} aria-label="Next period">
              <Icon name="right" size={18} />
            </button>
          </div>
        </div>
        <BarChart
          key={period + anchor}
          title={`Study time, ${periodTitle(period, anchor, today)}`}
          data={chart}
          height={200}
          activeKey={period === 'day' ? undefined : today}
          reference={goalRef}
          referenceLabel="Daily goal"
          labelEvery={period === 'month' ? 5 : period === 'day' ? 6 : 1}
        />
      </section>

      <div className="stats-grid">
        <Group title="Highlights" footer={prevTotal === 0 && total === 0 ? undefined : `${delta >= 0 ? 'Up' : 'Down'} ${formatDuration(Math.abs(delta))} from the previous ${period}.`}>
          <div className="cell">
            <span className="grow">Daily Average</span>
            <span className="cell-value">{formatDuration(total / elapsedDays)}</span>
          </div>
          <div className="cell">
            <span className="grow">Longest Session</span>
            <span className="cell-value">{formatDuration(longest)}</span>
          </div>
          <div className="cell">
            <span className="grow">Current Streak</span>
            <span className="cell-value">
              {streak.current} day{streak.current === 1 ? '' : 's'}
            </span>
          </div>
          <div className="cell">
            <span className="grow">Best Streak</span>
            <span className="cell-value">
              {streak.longest} day{streak.longest === 1 ? '' : 's'}
            </span>
          </div>
          <div className="cell">
            <span className="grow">All Time</span>
            <span className="cell-value">{formatDuration(allTime)}</span>
          </div>
        </Group>

        <Group title="Subjects">
          {bySubject.length === 0 ? (
            <div className="cell muted">No study time in this period.</div>
          ) : (
            bySubject.map(([id, ms]) => {
              const s = state.subjects.find((x) => x.id === id);
              if (!s) return null;
              const pct = total ? ms / total : 0;
              return (
                <div key={id} className="cell" style={{ '--inset': '58px' } as React.CSSProperties}>
                  <span className="subject-badge" style={{ background: s.color + '24', color: s.color }}>
                    {s.icon || <SubjectDot s={s} />}
                  </span>
                  <div className="grow">
                    <div className="row between">
                      <span>{s.name}</span>
                      <span className="cell-value">
                        {formatDuration(ms)} · {Math.round(pct * 100)}%
                      </span>
                    </div>
                    <div className="dist-bar">
                      <div style={{ width: `${pct * 100}%`, background: s.color }} />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </Group>
      </div>

      <Group title="Last 12 Weeks">
        <div className="panel">
          <BarChart title="Weekly study time, last 12 weeks" data={weekly} height={160} activeKey={weekStart(today)} labelEvery={3} reference={state.goals.weeklyMin * 60_000} referenceLabel="Weekly goal" />
        </div>
      </Group>
    </div>
  );
}
