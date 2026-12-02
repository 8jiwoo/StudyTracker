# StudyTracker

A focused study timer with statistics, a streak calendar, study groups and leaderboards. React + TypeScript + Vite, no backend yet: all data lives in the browser.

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
| `src/lib/time.ts` | Day keys, midnight-splitting, streaks, formatting |
| `src/lib/storage.ts` | Persistence seam (localStorage). Swap for an API here. |
| `src/lib/social.ts` | **Demo** group members & leaderboard users (deterministic, simulated) |
| `src/store.tsx` | State context, autosave, cross-tab sync, derived totals hooks |
| `src/pages/*` | Home, Statistics, Calendar, Groups, Profile |

## How timing works

A sitting is a list of `[start, end]` segments; a pause closes a segment and starts a break, so breaks never count as study time. The running segment stores only its start timestamp, so elapsed time is always `now - start` — accurate after refreshes, sleeps and tab switches. Only one sitting can be active, and tabs stay in sync through the `storage` event.

## Not yet real

- Other group members and leaderboard users are simulated. Groups you create work locally, but nobody else can join until a sync server exists.
- Reminders fire only while the app is open (no push service).
