import type { State } from '../types.ts';

/**
 * Persistence seam. Everything goes through load/save, so swapping localStorage
 * for a backend API later only touches this file.
 */
export const STORAGE_KEY = 'studytracker:v1';

export const defaultState = (): State => ({
  version: 1,
  profile: { name: '', avatar: '🦉', avatarColor: '#007aff', photo: null, defaultSubjectId: null },
  subjects: [],
  sessions: [],
  active: null,
  goals: { dailyMin: 180, weeklyMin: 1260, gpaTarget: null },
  settings: {
    theme: 'system',
    reminderEnabled: false,
    reminderTime: '19:00',
    notifyGoal: true,
    pomodoro: { focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4 },
  },
  groups: [],
  modules: [],
  todos: [],
  timetable: [],
  semesters: [],
  meta: { goalNotifiedDay: null, reminderDay: null, weeklyNotifiedWeek: null },
});

/** Parses stored JSON, filling any missing fields from defaults. Throws on corrupt data. */
export function parseState(raw: string | null): State {
  const d = defaultState();
  if (!raw) return d;
  const p = JSON.parse(raw);
  if (!p || typeof p !== 'object' || p.version !== 1 || !Array.isArray(p.sessions) || !Array.isArray(p.subjects)) {
    throw new Error('Saved data is not in a format this version understands.');
  }
  return {
    ...d,
    ...p,
    profile: { ...d.profile, ...p.profile },
    goals: { ...d.goals, ...p.goals },
    settings: { ...d.settings, ...p.settings, pomodoro: { ...d.settings.pomodoro, ...p.settings?.pomodoro } },
    meta: { ...d.meta, ...p.meta },
    groups: Array.isArray(p.groups) ? p.groups : [],
    modules: Array.isArray(p.modules) ? p.modules : [],
    todos: Array.isArray(p.todos) ? p.todos : [],
    timetable: Array.isArray(p.timetable) ? p.timetable : [],
    semesters: Array.isArray(p.semesters) ? p.semesters : [],
  };
}

export function loadState(): State {
  return parseState(localStorage.getItem(STORAGE_KEY));
}

export function saveState(s: State): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}
