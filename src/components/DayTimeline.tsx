import { useMemo } from 'react';
import type { Segment, State } from '../types.ts';
import { activeSegments, addDays, blocksForDay, formatDuration, formatTime, parseDay } from '../lib/time.ts';

/** Every sitting plus the live one, as subject + segments. */
export function useStudyItems(state: State, now: number) {
  return useMemo(() => {
    const list: { subjectId: string; segments: Segment[] }[] = state.sessions;
    return state.active ? [...list, { subjectId: state.active.subjectId, segments: activeSegments(state.active, now) }] : list;
  }, [state.sessions, state.active, now]);
}

/** First start, last end, longest unbroken stretch and per-subject time for one day. */
export function useDaySummary(items: { subjectId: string; segments: Segment[] }[], key: string) {
  return useMemo(() => {
    const start = parseDay(key).getTime();
    const end = parseDay(addDays(key, 1)).getTime();
    let first = Infinity;
    let last = -Infinity;
    let maxFocus = 0;
    const bySubject = new Map<string, number>();
    for (const it of items)
      for (const [a, b] of it.segments) {
        const s = Math.max(a, start);
        const e = Math.min(b, end);
        if (e <= s) continue;
        first = Math.min(first, s);
        last = Math.max(last, e);
        maxFocus = Math.max(maxFocus, e - s);
        bySubject.set(it.subjectId, (bySubject.get(it.subjectId) ?? 0) + e - s);
      }
    return { studied: first !== Infinity, first, last, maxFocus, bySubject: [...bySubject].sort((x, y) => y[1] - x[1]), blocks: blocksForDay(items, key) };
  }, [items, key]);
}

/** YPT-notebook style: 24 hour rows × 6 ten-minute cells, studied cells filled in the subject's colour. */
export function DayTimeline({ state, day, nowHour, compact }: { state: State; day: ReturnType<typeof useDaySummary>; nowHour?: number; compact?: boolean }) {
  const color = (id: string) => state.subjects.find((s) => s.id === id)?.color ?? 'var(--fill-3)';
  return (
    <>
      <div className={'timetable' + (compact ? ' compact' : '')} role="img" aria-label={day.studied ? `Timeline: studied from ${formatTime(day.first)} to ${formatTime(day.last)}` : 'Timeline: nothing studied'}>
        {!compact && <span />}
        {!compact &&
          [10, 20, 30, 40, 50, 60].map((m) => (
            <span key={m} className="tt-min">
              {m}
            </span>
          ))}
        {Array.from({ length: 24 }, (_, h) => (
          <Row key={h} h={h} now={h === nowHour} blocks={day.blocks.slice(h * 6, h * 6 + 6)} color={color} />
        ))}
      </div>
      {!compact && day.bySubject.length > 0 && (
        <div className="tt-legend">
          {day.bySubject.map(([id, ms]) => (
            <span key={id}>
              <i style={{ background: color(id) }} />
              {state.subjects.find((s) => s.id === id)?.name ?? 'Deleted subject'}
              <b className="num">{formatDuration(ms)}</b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function Row({ h, now, blocks, color }: { h: number; now: boolean; blocks: (string | null)[]; color: (id: string) => string }) {
  return (
    <>
      <span className={'tt-hour num' + (now ? ' now' : '')}>{h}</span>
      {blocks.map((id, i) => (
        <span key={i} className={'tt-cell' + (id ? ' on' : '')} style={id ? { background: color(id) } : undefined} />
      ))}
    </>
  );
}
