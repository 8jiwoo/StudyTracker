import type { State } from '../types.ts';
import { segmentsMs } from './time.ts';

/** Sittings shorter than this are discarded on finish (accidental taps). */
export const MIN_SESSION_MS = 1000;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function startTimer(s: State, subjectId: string, now: number, pomodoro = false): State {
  // One active sitting at a time: a second start is a no-op, never a duplicate.
  if (s.active || !s.subjects.some((x) => x.id === subjectId)) return s;
  return { ...s, active: { subjectId, segments: [], runningSince: now, breakSince: null, breakTargetMin: null, pomodoro } };
}

/** Pomodoro round number (1-based) of the running or just-finished focus block. */
export const pomodoroRound = (s: State) => (s.active ? s.active.segments.length + (s.active.runningSince != null ? 1 : 0) : 0);

/**
 * Ends a pomodoro focus block once it reaches its length: pauses exactly at the block's end
 * and sets the break (long every Nth round). Returns the same state when nothing is due.
 */
export function pomodoroTick(s: State, now: number): State {
  const a = s.active;
  const p = s.settings.pomodoro;
  if (!a?.pomodoro || a.runningSince == null) return s;
  const end = a.runningSince + p.focusMin * 60_000;
  if (now < end) return s;
  const round = a.segments.length + 1;
  const paused = pauseTimer(s, end);
  return { ...paused, active: { ...paused.active!, breakTargetMin: round % p.longEvery === 0 ? p.longBreakMin : p.breakMin } };
}

export function pauseTimer(s: State, now: number): State {
  const a = s.active;
  if (a?.runningSince == null) return s;
  return { ...s, active: { ...a, segments: [...a.segments, [a.runningSince, now]], runningSince: null, breakSince: now } };
}

export function resumeTimer(s: State, now: number): State {
  const a = s.active;
  if (!a || a.runningSince != null) return s;
  return { ...s, active: { ...a, runningSince: now, breakSince: null, breakTargetMin: null } };
}

export function finishTimer(s: State, now: number): State {
  const a = s.active;
  if (!a) return s;
  const segments = a.runningSince != null ? [...a.segments, [a.runningSince, now] as [number, number]] : a.segments;
  if (segmentsMs(segments) < MIN_SESSION_MS) return { ...s, active: null };
  return { ...s, active: null, sessions: [...s.sessions, { id: uid(), subjectId: a.subjectId, segments }] };
}

export function resetTimer(s: State): State {
  return { ...s, active: null };
}
