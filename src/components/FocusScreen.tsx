import { useEffect, useState } from 'react';
import { useDayTotals, useNow, useStore } from '../store.tsx';
import { activeSegments, dayKey, formatClock, formatDuration, segmentsMs } from '../lib/time.ts';
import { finishTimer, MIN_SESSION_MS, pauseTimer, pomodoroRound, resetTimer, resumeTimer } from '../lib/timer.ts';
import { useSubjectToday } from '../pages/Home.tsx';
import { Icon } from './Icon.tsx';
import { Ring } from './ui.tsx';

/** Keeps the screen on while studying (where the Screen Wake Lock API exists). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request('screen');
        if (cancelled) l.release();
        else lock = l;
      } catch {
        /* denied or page hidden — not critical */
      }
    };
    // The lock is dropped whenever the page is hidden; take it again on return.
    const onVis = () => document.visibilityState === 'visible' && acquire();
    acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release();
    };
  }, [on]);
}

const haptic = (ms = 10) => navigator.vibrate?.(ms);

/** Full-screen study mode: one dial, three controls. */
export function FocusScreen({ onMinimize }: { onMinimize: () => void }) {
  const { state, update, toast } = useStore();
  const a = state.active!;
  const now = useNow(250);
  const [done, setDone] = useState<number | null>(null); // saved duration while the check animates
  const subject = state.subjects.find((s) => s.id === a.subjectId);
  const subjectToday = useSubjectToday(now).get(a.subjectId) ?? 0;
  const todayMs = useDayTotals(now).get(dayKey(now)) ?? 0;
  const sittingMs = segmentsMs(activeSegments(a, now));
  const running = a.runningSince != null;
  const breakMs = a.breakSince != null ? now - a.breakSince : 0;
  const target = a.breakTargetMin ? a.breakTargetMin * 60_000 : 0;
  const goalMs = state.goals.dailyMin * 60_000;
  const color = subject?.color ?? '#0a84ff';
  useWakeLock(true);

  const finish = () => {
    const end = Date.now();
    const ms = segmentsMs(activeSegments(a, end));
    haptic(20);
    if (ms < MIN_SESSION_MS) {
      update((s) => finishTimer(s, end));
      return toast('Too short to save');
    }
    setDone(ms);
    // Let the check mark play, then commit with the time the user tapped.
    setTimeout(() => update((s) => finishTimer(s, end)), 1300);
  };
  const discard = () => {
    if (sittingMs > 60_000 && !confirm(`Discard this ${formatDuration(sittingMs)} session? It won’t be recorded.`)) return;
    update(resetTimer);
  };
  const toggle = () => {
    haptic();
    update((s) => (running ? pauseTimer(s, Date.now()) : resumeTimer(s, Date.now())));
  };
  const setBreak = (m: number | null) => update((s) => (s.active ? { ...s, active: { ...s.active, breakTargetMin: m } } : s));

  // Pomodoro: countdown of the current focus block.
  const focusMs = state.settings.pomodoro.focusMin * 60_000;
  const pomoLeft = a.pomodoro && running ? Math.max(0, focusMs - (now - a.runningSince!)) : null;
  // Ring: focus block (pomodoro) or daily goal while studying; break countdown while resting.
  const ringValue = pomoLeft != null ? 1 - pomoLeft / focusMs : running ? (goalMs ? todayMs / goalMs : 0) : target ? breakMs / target : 0;

  return (
    <div className={'focus' + (running ? ' running' : ' resting')} style={{ '--c': color } as React.CSSProperties} role="dialog" aria-modal="true" aria-label="Study session">
      <div className="focus-top">
        <button className="focus-icon focus-glass" onClick={onMinimize} aria-label="Minimise">
          <Icon name="down" size={22} />
        </button>
        <span className="focus-subject focus-glass">
          <span className="dot" style={{ background: color, width: 8, height: 8 }} />
          {subject?.icon} {subject?.name ?? 'Study'}
        </span>
        <span style={{ width: 44 }} />
      </div>

      <div className="focus-center">
        <div className="focus-dial">
          <Ring value={ringValue} color={running ? color : '#ff9f0a'} stroke={2.2} />
          <div className="focus-dial-inner">
            <span className="focus-status">
              {running ? (
                <>
                  <span className="pulse" style={{ background: color }} /> {a.pomodoro ? `Focus · Round ${pomodoroRound(state)}` : 'Studying'}
                </>
              ) : (
                <>
                  <Icon name="cup" size={16} /> On break
                </>
              )}
            </span>
            <span className="focus-digits">{formatClock(pomoLeft ?? subjectToday)}</span>
            <span className="focus-sub">
              Session {formatClock(sittingMs)} · Today {formatDuration(todayMs)}
            </span>
          </div>
        </div>
        {!running && (
          <div className="focus-break">
            <span className="focus-break-label">{target ? (breakMs > target ? 'Over break' : 'Break left') : 'Break'}</span>
            <span className="focus-break-time">{target ? (breakMs > target ? '+' : '') + formatClock(Math.abs(target - breakMs)) : formatClock(breakMs)}</span>
            <div className="focus-chips" role="group" aria-label="Break length">
              {[5, 10, 15].map((m) => (
                <button key={m} className="focus-glass" aria-pressed={a.breakTargetMin === m} onClick={() => setBreak(a.breakTargetMin === m ? null : m)}>
                  {m} min
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="focus-controls">
        <button className="focus-side" onClick={discard} aria-label="Discard session">
          <span className="focus-icon focus-glass">
            <Icon name="x" size={20} />
          </span>
          Discard
        </button>
        <button className="focus-main" onClick={toggle} aria-label={running ? 'Take a break' : 'Resume studying'}>
          <Icon name={running ? 'pause' : 'play'} size={34} fill />
        </button>
        <button className="focus-side" onClick={finish} aria-label="Finish and save session">
          <span className="focus-icon focus-glass">
            <Icon name="stop" size={18} fill />
          </span>
          Finish
        </button>
      </div>

      {done != null && (
        <div className="focus-done" role="status">
          <span className="focus-done-check">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <strong className="num">{formatDuration(done)}</strong>
          <span style={{ color: 'rgba(255,255,255,0.6)' }}>{subject?.name} saved</span>
        </div>
      )}
    </div>
  );
}

/** Floating glass pill shown when the focus screen is minimised. */
export function FocusPill({ onOpen }: { onOpen: () => void }) {
  const { state } = useStore();
  const a = state.active!;
  const now = useNow(1000);
  const subject = state.subjects.find((s) => s.id === a.subjectId);
  const running = a.runningSince != null;
  return (
    <button className={'focus-pill glass' + (running ? '' : ' resting')} onClick={onOpen} style={{ '--c': subject?.color ?? '#0a84ff' } as React.CSSProperties} aria-label="Open study timer">
      <span className="pulse" />
      <span className="truncate">{running ? subject?.name : 'On break'}</span>
      <strong>{formatClock(segmentsMs(activeSegments(a, now)))}</strong>
    </button>
  );
}
