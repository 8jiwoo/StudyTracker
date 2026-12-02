import { addDays, parseDay } from './time.ts';

/**
 * Simulated study partners. There is no server yet, so other people's numbers are
 * generated deterministically from (member, day) — stable across refreshes, and
 * today's figure grows with the clock like a live friend would.
 * shortcut: demo data only, replace with an API client when a backend exists.
 */
export type Member = { id: string; name: string; avatar: string; color: string; avgMin: number };

export const MEMBERS: Member[] = [
  { id: 'u1', name: 'Minji', avatar: '🐰', color: '#ff2d55', avgMin: 410 },
  { id: 'u2', name: 'Daniel', avatar: '🦊', color: '#ff9500', avgMin: 260 },
  { id: 'u3', name: 'Seo-yeon', avatar: '🐼', color: '#5856d6', avgMin: 360 },
  { id: 'u4', name: 'Arjun', avatar: '🐯', color: '#ffcc00', avgMin: 300 },
  { id: 'u5', name: 'Hana', avatar: '🐱', color: '#af52de', avgMin: 220 },
  { id: 'u6', name: 'Lucas', avatar: '🐻', color: '#a2845e', avgMin: 180 },
  { id: 'u7', name: 'Wei Ling', avatar: '🐨', color: '#34c759', avgMin: 330 },
  { id: 'u8', name: 'Jae-won', avatar: '🐧', color: '#007aff', avgMin: 450 },
  { id: 'u9', name: 'Priya', avatar: '🦄', color: '#ff375f', avgMin: 240 },
  { id: 'u10', name: 'Tom', avatar: '🐸', color: '#30d158', avgMin: 150 },
  { id: 'u11', name: 'Yuna', avatar: '🦋', color: '#64d2ff', avgMin: 380 },
  { id: 'u12', name: 'Ethan', avatar: '🐺', color: '#8e8e93', avgMin: 200 },
];

export const DEMO_GROUPS: { code: string; name: string; goalMin: number; members: string[] }[] = [
  { code: 'SAT2027', name: 'SAT Prep 2027', goalMin: 300, members: ['u1', 'u2', 'u4', 'u8', 'u11'] },
  { code: 'MEDSCH', name: 'Med School Grind', goalMin: 420, members: ['u3', 'u7', 'u8', 'u9', 'u1', 'u12'] },
  { code: 'NIGHTOWL', name: 'Night Owls', goalMin: 180, members: ['u5', 'u6', 'u10', 'u12', 'u2'] },
];

/** Members for a group: demo groups have bundled members; groups you create start with just you. */
export function groupMembers(code: string): Member[] {
  const g = DEMO_GROUPS.find((x) => x.code === code);
  return g ? g.members.map((id) => MEMBERS.find((m) => m.id === id)!) : [];
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Minutes a member studied on a day (today: scaled by how much of the day has passed). */
export function memberDayMs(m: Member, key: string, now: number, subject?: string): number {
  const dayStart = parseDay(key).getTime();
  if (dayStart > now) return 0;
  const r = hash(m.id + key);
  if (r < 0.08) return 0; // occasional day off
  let min = m.avgMin * (0.45 + r * 1.1);
  // Most studying happens 8:00–23:00; today only the elapsed share counts.
  const progress = Math.min(1, Math.max(0, (now - dayStart - 8 * 3_600_000) / (15 * 3_600_000)));
  min *= progress;
  if (subject) min *= 0.1 + hash(m.id + subject.toLowerCase()) * 0.5;
  return Math.round(min) * 60_000;
}

export function memberRangeMs(m: Member, fromKey: string, days: number, now: number, subject?: string): number {
  let t = 0;
  for (let i = 0; i < days; i++) t += memberDayMs(m, addDays(fromKey, i), now, subject);
  return t;
}

export type Status = 'studying' | 'resting' | 'offline';

/** Status changes every 15 minutes; members are mostly offline overnight. */
export function memberStatus(m: Member, now: number): Status {
  const hour = new Date(now).getHours();
  const r = hash(m.id + Math.floor(now / 900_000));
  if (hour < 7) return r < 0.1 ? 'studying' : 'offline';
  if (r < 0.45) return 'studying';
  if (r < 0.6) return 'resting';
  return 'offline';
}

export function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
