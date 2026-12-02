import { useMemo } from 'react';
import type { Segment, State } from '../types.ts';
import { activeSegments, addDays, formatDuration, hourSpans, formatTime, parseDay } from '../lib/time.ts';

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
    return { studied: first !== Infinity, first, last, maxFocus, bySubject: [...bySubject].sort((x, y) => y[1] - x[1]), hours: hourSpans(items, key) };
  }, [items, key]);
}

/**
 * YPT-style study log: one row per hour, six 10-minute cells, and the exact minutes studied
 * painted across them in each subject's colour.
 */
export function DayTimeline({ state, day, nowHour }: { state: State; day: ReturnType<typeof useDaySummary>; nowHour?: number }) {
  const color = (id: string) => state.subjects.find((s) => s.id === id)?.color ?? 'var(--label-3)';
  return (
    <div className="studylog" role="img" aria-label={day.studied ? `Study log: from ${formatTime(day.first)} to ${formatTime(day.last)}` : 'Study log: nothing studied'}>
      {day.hours.map((spans, h) => (
        <div key={h} className={'sl-row' + (h === nowHour ? ' now' : '')}>
          <span className="sl-hour num">{h}</span>
          <span className="sl-track">
            {spans.map((s, i) => (
              <i key={i} style={{ left: `${(s.from / 60) * 100}%`, width: `${((s.to - s.from) / 60) * 100}%`, background: color(s.subjectId) }} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
