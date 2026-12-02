import type { ActiveSession, Segment, Session } from '../types.ts';

const DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local-time day key, e.g. "2026-12-02". */
export function dayKey(ts: number | Date): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const dow = (parseDay(key).getDay() + 6) % 7;
  return addDays(key, -dow);
}

export function monthStart(key: string): string {
  return key.slice(0, 8) + '01';
}

export function daysInMonth(key: string): number {
  const d = parseDay(key);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function addMonths(key: string, n: number): string {
  const d = parseDay(monthStart(key));
  d.setMonth(d.getMonth() + n);
  return dayKey(d);
}

export const segmentsMs = (segs: Segment[]) => segs.reduce((t, [a, b]) => t + Math.max(0, b - a), 0);

export const sessionMs = (s: Session) => segmentsMs(s.segments);

/** Segments of the active session including the currently running one, closed at `now`. */
export function activeSegments(a: ActiveSession | null, now: number): Segment[] {
  if (!a) return [];
  return a.runningSince != null ? [...a.segments, [a.runningSince, now]] : a.segments;
}

/** Adds each segment's time to its local day(s), splitting at midnight. */
export function addToDays(totals: Map<string, number>, segs: Segment[]) {
  for (const [start, end] of segs) {
    let t = start;
    while (t < end) {
      const d = new Date(t);
      const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const stop = Math.min(end, nextMidnight);
      const k = dayKey(t);
      totals.set(k, (totals.get(k) ?? 0) + (stop - t));
      t = stop;
    }
  }
  return totals;
}

/** Same as addToDays but bucketed by local hour (0–23) for a single day. */
export function hourlyForDay(segs: Segment[], key: string): number[] {
  const hours = new Array(24).fill(0);
  const dayStart = parseDay(key).getTime();
  const dayEnd = parseDay(addDays(key, 1)).getTime();
  for (const [s, e] of segs) {
    let t = Math.max(s, dayStart);
    const end = Math.min(e, dayEnd);
    while (t < end) {
      const d = new Date(t);
      const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const stop = Math.min(end, nextHour);
      hours[d.getHours()] += stop - t;
      t = stop;
    }
  }
  return hours;
}

export function sumRange(totals: Map<string, number>, fromKey: string, days: number): number {
  let sum = 0;
  for (let i = 0; i < days; i++) sum += totals.get(addDays(fromKey, i)) ?? 0;
  return sum;
}

/** A day counts toward a streak once at least one minute was studied. */
const STREAK_MIN_MS = 60_000;

export function streaks(totals: Map<string, number>, today: string): { current: number; longest: number } {
  const studied = (k: string) => (totals.get(k) ?? 0) >= STREAK_MIN_MS;
  // Today not studied yet doesn't break the streak; it starts counting from yesterday.
  let k = studied(today) ? today : addDays(today, -1);
  let current = 0;
  while (studied(k)) {
    current++;
    k = addDays(k, -1);
  }
  const keys = [...totals.keys()].filter(studied).sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const key of keys) {
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = key;
  }
  return { current, longest: Math.max(longest, current) };
}

export function formatClock(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function formatDuration(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60_000);
  const h = Math.floor(m / 60);
  if (h && m % 60) return `${h}h ${m % 60}m`;
  if (h) return `${h}h`;
  if (m) return `${m}m`;
  return ms >= 1000 ? `${Math.floor(ms / 1000)}s` : '0m';
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export { DAY };


/** Study inside one clock hour, in minutes from the top of the hour (from < to <= 60). */
export type HourSpan = { subjectId: string; from: number; to: number };

/**
 * YPT-style day log: for each of the 24 local hours, the exact minutes studied and by which subject.
 * Uses wall-clock hours, so DST days still render 24 rows.
 */
export function hourSpans(items: { subjectId: string; segments: Segment[] }[], key: string): HourSpan[][] {
  const day = parseDay(key);
  const dayStart = day.getTime();
  const dayEnd = parseDay(addDays(key, 1)).getTime();
  const rows: HourSpan[][] = Array.from({ length: 24 }, () => []);
  for (const { subjectId, segments } of items) {
    for (const [s, e] of segments) {
      let t = Math.max(s, dayStart);
      const end = Math.min(e, dayEnd);
      while (t < end) {
        const d = new Date(t);
        const h = d.getHours();
        const nextHour = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h + 1).getTime();
        const stop = Math.min(end, nextHour);
        const from = d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60_000;
        rows[h].push({ subjectId, from, to: Math.min(60, from + (stop - t) / 60_000) });
        t = Math.max(stop, t + 1);
      }
    }
  }
  return rows;
}
