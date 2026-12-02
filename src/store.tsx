import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { State } from './types.ts';
import { defaultState, loadState, saveState, STORAGE_KEY } from './lib/storage.ts';
import { activeSegments, addToDays, dayKey, streaks } from './lib/time.ts';

type Ctx = {
  state: State;
  update: (fn: (s: State) => State) => void;
  toast: (msg: string) => void;
};

const StoreCtx = createContext<Ctx | null>(null);

type Boot = { ok: true; state: State } | { ok: false; error: string };

function boot(): Boot {
  try {
    return { ok: true, state: loadState() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [bootResult] = useState(boot);
  const [state, setState] = useState<State>(bootResult.ok ? bootResult.state : defaultState());
  const [failed, setFailed] = useState(bootResult.ok ? null : bootResult.error);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const fromOtherTab = useRef(false);

  const update = useCallback((fn: (s: State) => State) => setState((s) => fn(s)), []);

  useEffect(() => {
    if (failed) return; // never overwrite data we couldn't read
    if (fromOtherTab.current) {
      fromOtherTab.current = false;
      return;
    }
    try {
      saveState(state);
    } catch {
      setToasts((t) => [...t, { id: Date.now(), msg: 'Couldn’t save — browser storage may be full.' }]);
    }
  }, [state, failed]);

  // Keep tabs in sync so two tabs can't run two timers.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        fromOtherTab.current = true;
        setState(loadState());
      } catch {
        fromOtherTab.current = false;
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const value = useMemo(() => ({ state, update, toast }), [state, update, toast]);

  if (failed) {
    return (
      <div className="fatal">
        <div className="fatal-card">
          <h1>We couldn’t open your study data</h1>
          <p className="muted">{failed}</p>
          <p className="muted">You can download the raw data first, then start fresh.</p>
          <div className="row gap">
            <a
              className="btn"
              download="studytracker-backup.json"
              href={'data:application/json;charset=utf-8,' + encodeURIComponent(localStorage.getItem(STORAGE_KEY) ?? '')}
            >
              Download raw data
            </a>
            <button
              className="btn btn-primary"
              onClick={() => {
                if (!confirm('Start fresh? Your unreadable data will be replaced.')) return;
                saveState(defaultState());
                setState(defaultState());
                setFailed(null);
              }}
            >
              Start fresh
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <StoreCtx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast glass">
            {t.msg}
          </div>
        ))}
      </div>
    </StoreCtx.Provider>
  );
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** Re-renders every `ms` while `enabled`. */
export function useNow(ms = 1000, enabled = true) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, enabled]);
  return now;
}

/** Per-day totals (committed sessions + the live active sitting), optionally for one subject. */
export function useDayTotals(now: number, subjectId?: string) {
  const { state } = useStore();
  const committed = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of state.sessions) if (!subjectId || s.subjectId === subjectId) addToDays(m, s.segments);
    return m;
  }, [state.sessions, subjectId]);
  const a = state.active;
  const live = a && (!subjectId || a.subjectId === subjectId) ? activeSegments(a, now) : [];
  return useMemo(() => (live.length ? addToDays(new Map(committed), live) : committed), [committed, a, now]); // eslint-disable-line
}

export function useStreak(now: number) {
  const totals = useDayTotals(now);
  return useMemo(() => streaks(totals, dayKey(now)), [totals, now]);
}
