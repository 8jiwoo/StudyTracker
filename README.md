# StudyTracker

A study app for polytechnic students: Pomodoro timer, YPT-style study log and calendar, weekly timetable, modules with assessment weightages, GPA tracking and goals, to-dos, statistics and study groups. React + TypeScript + Vite, no backend yet: all data lives in the browser.

```
npm install
npm run dev      # http://localhost:5173
npm test         # logic tests (node --test, no extra deps)
npm run build
```

## Install on phone or laptop

StudyTracker is an installable web app (PWA): it gets its own icon and window and works offline. Deploy `dist/` to any HTTPS host, open it, then:

- **Android / Chrome / Edge (Windows, Mac, Linux):** Profile → *Install StudyTracker*, or the install icon in the address bar.
- **iPhone / iPad:** Safari → Share → *Add to Home Screen*.
- **Mac Safari:** File → *Add to Dock*.

`npm run build && npm run preview` serves the production build locally (the service worker only runs there). Regenerate icons with `node scripts/icons.mjs`.

## Structure

| Path | What |
|---|---|
| `src/lib/timer.ts` | Pure timer transitions: start / pause (break) / resume / finish / reset |
| `src/lib/grades.ts` | Poly grade bands (A=4.0 … F=0), module % from weightages, marks needed, GPA and GPA-goal maths |
| `src/lib/time.ts` | Day keys, midnight-splitting, streaks, formatting |
| `src/lib/storage.ts` | Persistence seam (localStorage). Swap for an API here. |
| `src/lib/social.ts` | **Demo** group members & leaderboard users (deterministic, simulated) |
| `src/store.tsx` | State context, autosave, cross-tab sync, derived totals hooks |
| `src/pages/*` | Today, Timetable, Modules (+ GPA), Calendar, Summary, Groups, Profile |

## How timing works

A sitting is a list of `[start, end]` segments; a pause closes a segment and starts a break, so breaks never count as study time. In Pomodoro mode the focus block is closed exactly at its length (even if the app was closed) and the break length is set automatically (long break every Nth round). The running segment stores only its start timestamp, so elapsed time is always `now - start` — accurate after refreshes, sleeps and tab switches. Only one sitting can be active, and tabs stay in sync through the `storage` event.

## Not yet real

- Other group members and leaderboard users are simulated. Groups you create work locally, but nobody else can join until a sync server exists.
- Reminders and Pomodoro alerts fire only while the app is open (no push service).
- Grade bands are the common Singapore poly scale; schools with different bands would need a setting.
