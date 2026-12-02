import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToDays, dayKey, formatClock, formatDuration, blocksForDay, hourlyForDay, streaks, weekStart } from './time.ts';
import { finishTimer, pauseTimer, resumeTimer, startTimer } from './timer.ts';
import { defaultState, parseState } from './storage.ts';

const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();

test('splits a session across midnight into both days', () => {
  const t = addToDays(new Map(), [[at('2026-12-01', 23, 30), at('2026-12-02', 0, 45)]]);
  assert.equal(t.get('2026-12-01'), 30 * 60_000);
  assert.equal(t.get('2026-12-02'), 45 * 60_000);
});

test('hourly buckets', () => {
  const h = hourlyForDay([[at('2026-12-02', 9, 30), at('2026-12-02', 10, 15)]], '2026-12-02');
  assert.equal(h[9], 30 * 60_000);
  assert.equal(h[10], 15 * 60_000);
});

test('streaks: today unstudied keeps yesterday streak alive; longest tracked', () => {
  const m = new Map<string, number>([
    ['2026-11-20', 3_600_000], ['2026-11-21', 3_600_000], ['2026-11-22', 3_600_000], ['2026-11-23', 3_600_000],
    ['2026-11-30', 3_600_000], ['2026-12-01', 3_600_000], ['2026-12-02', 30_000],
  ]);
  assert.deepEqual(streaks(m, '2026-12-02'), { current: 2, longest: 4 });
});

test('week starts Monday', () => {
  assert.equal(weekStart('2026-12-06'), '2026-11-30'); // Sunday
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
});

test('formatting', () => {
  assert.equal(formatClock(3_725_000), '01:02:05');
  assert.equal(formatDuration(95 * 60_000), '1h 35m');
  assert.equal(formatDuration(0), '0m');
});

test('timer: pause excludes break time, duplicate start ignored, finish records', () => {
  let s = { ...defaultState(), subjects: [{ id: 'm', name: 'Math', color: '#000', icon: '' }] };
  s = startTimer(s, 'm', 0);
  const again = startTimer(s, 'm', 5);
  assert.equal(again, s);
  s = pauseTimer(s, 10_000);
  s = resumeTimer(s, 70_000); // 60s break
  s = finishTimer(s, 80_000);
  assert.equal(s.active, null);
  assert.equal(s.sessions.length, 1);
  assert.deepEqual(s.sessions[0].segments, [[0, 10_000], [70_000, 80_000]]);
});

test('timer: sub-second sitting is discarded', () => {
  let s = { ...defaultState(), subjects: [{ id: 'm', name: 'Math', color: '#000', icon: '' }] };
  s = finishTimer(startTimer(s, 'm', 0), 500);
  assert.equal(s.sessions.length, 0);
});

test('storage: fills defaults, rejects garbage', () => {
  const s = parseState(JSON.stringify({ version: 1, sessions: [], subjects: [], goals: { dailyMin: 60 } }));
  assert.equal(s.goals.dailyMin, 60);
  assert.equal(s.goals.weeklyMin, defaultState().goals.weeklyMin);
  assert.throws(() => parseState('{"foo":1}'));
  assert.equal(dayKey(at('2026-01-05', 12)), '2026-01-05');
});

test("blocksForDay picks the main subject per 10-minute block", () => {
  const base = new Date(2026, 11, 2, 9, 0).getTime();
  const min = 60_000;
  const blocks = blocksForDay(
    [
      { subjectId: 'math', segments: [[base, base + 14 * min]] },
      { subjectId: 'eng', segments: [[base + 14 * min, base + 20 * min]] },
    ],
    '2026-12-02',
  );
  assert.equal(blocks.length, 144);
  assert.equal(blocks[54], 'math'); // 09:00–09:10
  assert.equal(blocks[55], 'eng'); // 09:10–09:20: eng 6 min beats math 4 min
  assert.equal(blocks[56], null);
});

test('pomodoro ends the focus block on time and picks short/long breaks', async () => {
  const { pomodoroTick } = await import('./timer.ts');
  let s = startTimer({ ...defaultState(), subjects: [{ id: 'm', name: 'M', color: '#000', icon: '' }] }, 'm', 0, true);
  assert.equal(pomodoroTick(s, 24 * 60_000), s); // not due yet
  s = pomodoroTick(s, 30 * 60_000); // checked late: still paused at 25:00
  assert.deepEqual(s.active!.segments, [[0, 25 * 60_000]]);
  assert.equal(s.active!.breakTargetMin, 5);
  for (let r = 2; r <= 4; r++) {
    s = resumeTimer(s, r * 3_600_000);
    s = pomodoroTick(s, r * 3_600_000 + 25 * 60_000);
  }
  assert.equal(s.active!.breakTargetMin, 15); // 4th round → long break
});
