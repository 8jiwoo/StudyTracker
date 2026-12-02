import { useRef, useState } from 'react';
import { useDayTotals, useNow, useStore, useStreak } from '../store.tsx';
import { defaultState, parseState } from '../lib/storage.ts';
import { requestNotifications } from '../lib/notify.ts';
import { isIOS, useInstall } from '../lib/install.ts';
import type { Theme } from '../types.ts';
import { Icon } from '../components/Icon.tsx';
import { Avatar, DurationInput, Group, Modal, Segmented } from '../components/ui.tsx';
import { SubjectManager, COLORS } from '../components/Subjects.tsx';

const AVATARS = ['🦉', '🐰', '🦊', '🐼', '🐯', '🐱', '🐻', '🐨', '🐧', '🦄', '🐸', '🦋', '🐳', '🌱', '⭐', '🔥'];

function InstallGroup() {
  const { installed, canPrompt, install } = useInstall();
  const { toast } = useStore();
  const footer = installed
    ? 'You’re using the installed app. It works offline.'
    : canPrompt
      ? 'Opens from your home screen or dock, full screen and offline.'
      : isIOS()
        ? 'In Safari, tap Share, then Add to Home Screen.'
        : 'Use Install in your browser’s address bar or menu (Chrome, Edge), or File › Add to Dock in Safari on Mac.';
  return (
    <Group title="App" footer={footer}>
      {canPrompt && !installed ? (
        <button className="cell action" onClick={async () => (await install()) && toast('Installed')}>
          <Icon name="download" size={18} /> Install StudyTracker
        </button>
      ) : (
        <div className="cell">
          <span className="grow">Installed</span>
          <span className="cell-value">{installed ? 'Yes' : 'Not yet'}</span>
        </div>
      )}
    </Group>
  );
}

function AvatarSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const p = state.profile;
  const [busy, setBusy] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const setProfile = (patch: Partial<typeof p>) => update((s) => ({ ...s, profile: { ...s.profile, ...patch } }));

  const onPhoto = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Please choose an image file.');
    setBusy(true);
    // Downscale to 160px so the avatar fits comfortably in local storage.
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const side = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
      setProfile({ photo: c.toDataURL('image/jpeg', 0.85) });
      URL.revokeObjectURL(img.src);
      setBusy(false);
    };
    img.onerror = () => {
      toast('Couldn’t read that image.');
      setBusy(false);
    };
    img.src = URL.createObjectURL(f);
  };

  return (
    <Modal open={open} onClose={onClose} title="Profile Picture">
      <div className="center">
        {busy ? <span className="avatar skeleton" style={{ width: 96, height: 96 }} /> : <Avatar emoji={p.avatar} color={p.avatarColor} photo={p.photo} size={96} />}
      </div>
      <div className="group-body" style={{ background: 'var(--fill)' }}>
        <button className="cell action" onClick={() => photoRef.current?.click()}>
          <Icon name="camera" size={18} /> Choose Photo
        </button>
        {p.photo && (
          <button className="cell destructive" onClick={() => setProfile({ photo: null })}>
            Remove Photo
          </button>
        )}
      </div>
      <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => (onPhoto(e.target.files?.[0]), (e.target.value = ''))} />
      <fieldset>
        <legend>Or pick an emoji</legend>
        <div className="icon-grid">
          {AVATARS.map((a) => (
            <button key={a} className="icon-choice" aria-pressed={!p.photo && a === p.avatar} onClick={() => setProfile({ avatar: a, photo: null })}>
              {a}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Background</legend>
        <div className="swatches">
          {COLORS.map((c) => (
            <button key={c} className="swatch" style={{ background: c }} aria-label={c} aria-pressed={c === p.avatarColor} onClick={() => setProfile({ avatarColor: c })} />
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}

export function Profile() {
  const { state, update, toast } = useStore();
  const now = useNow(state.active ? 1000 : 60_000);
  const totals = useDayTotals(now);
  const streak = useStreak(now);
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  const [perm, setPerm] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  const [avatarOpen, setAvatarOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const p = state.profile;
  const setProfile = (patch: Partial<typeof p>) => update((s) => ({ ...s, profile: { ...s.profile, ...patch } }));
  const setSettings = (patch: Partial<typeof state.settings>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `studytracker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (f: File | undefined) => {
    if (!f) return;
    try {
      const next = parseState(await f.text());
      if (!confirm(`Replace your current data with this backup (${next.sessions.length} sessions, ${next.subjects.length} subjects)?`)) return;
      update(() => next);
      toast('Backup restored');
    } catch (e) {
      toast(`Import failed: ${e instanceof Error ? e.message : 'invalid file'}`);
    }
  };

  const ensurePermission = async () => {
    if (perm !== 'default') return perm;
    const r = await requestNotifications();
    setPerm(r);
    return r;
  };

  const permText =
    perm === 'granted' ? 'System notifications are on.' : perm === 'denied' ? 'Notifications are blocked in browser settings, so alerts show inside the app only.' : perm === 'unsupported' ? 'This browser can’t show system notifications; alerts show inside the app.' : 'Alerts show inside the app until you allow notifications.';

  return (
    <div className="page">
      <header className="nav-header">
        <h1 className="t-large">Profile</h1>
      </header>

      <section className="profile-head">
        <button className="avatar-edit" onClick={() => setAvatarOpen(true)} aria-label="Change profile picture">
          <Avatar emoji={p.avatar} color={p.avatarColor} photo={p.photo} size={96} />
          <span className="avatar-edit-badge">
            <Icon name="camera" size={15} />
          </span>
        </button>
        <input className="input name-input" value={p.name} maxLength={24} placeholder="Your Name" aria-label="Username" onChange={(e) => setProfile({ name: e.target.value })} />
        <div className="profile-stats">
          <div>
            <strong>{(total / 3_600_000).toFixed(1)}</strong>
            <span>hours</span>
          </div>
          <div>
            <strong>{streak.current}</strong>
            <span>day streak</span>
          </div>
          <div>
            <strong>{state.sessions.length}</strong>
            <span>sessions</span>
          </div>
        </div>
      </section>

      <div className="profile-grid">
        <div>
          <Group title="Goals" footer="Your daily goal fills the ring on the Today screen. Weeks run Monday to Sunday.">
            <div className="cell">
              <span className="grow">Daily</span>
              <DurationInput label="Daily goal" minutes={state.goals.dailyMin} onChange={(m) => update((s) => ({ ...s, goals: { ...s.goals, dailyMin: m } }))} />
            </div>
            <div className="cell">
              <span className="grow">Weekly</span>
              <DurationInput label="Weekly goal" minutes={state.goals.weeklyMin} onChange={(m) => update((s) => ({ ...s, goals: { ...s.goals, weeklyMin: m } }))} />
            </div>
          </Group>

          <Group title="Subjects">
            <SubjectManager />
          </Group>
          {state.subjects.length > 0 && (
            <Group footer="Pre-selected when you open the app.">
              <label className="cell">
                <span className="grow">Default Subject</span>
                <select className="select plain" value={p.defaultSubjectId ?? ''} onChange={(e) => setProfile({ defaultSubjectId: e.target.value || null })}>
                  <option value="">First in list</option>
                  {state.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </Group>
          )}
        </div>

        <div>
          <Group title="Notifications" footer={`${permText} Reminders fire while the app is open.`}>
            <label className="cell">
              <span className="grow">Daily Reminder</span>
              <input
                type="checkbox"
                className="switch"
                checked={state.settings.reminderEnabled}
                onChange={async (e) => {
                  const on = e.target.checked;
                  if (on && (await ensurePermission()) === 'denied') toast('Notifications are blocked — reminders will show inside the app.');
                  setSettings({ reminderEnabled: on });
                }}
              />
            </label>
            {state.settings.reminderEnabled && (
              <label className="cell">
                <span className="grow">Remind Me At</span>
                <input type="time" className="input input-plain" value={state.settings.reminderTime} onChange={(e) => setSettings({ reminderTime: e.target.value || '19:00' })} />
              </label>
            )}
            <label className="cell">
              <span className="grow">Goal Achieved</span>
              <input
                type="checkbox"
                className="switch"
                checked={state.settings.notifyGoal}
                onChange={async (e) => {
                  const on = e.target.checked;
                  if (on) await ensurePermission();
                  setSettings({ notifyGoal: on });
                }}
              />
            </label>
          </Group>

          <Group title="Appearance">
            <div className="cell">
              <Segmented<Theme>
                full
                label="Theme"
                value={state.settings.theme}
                onChange={(t) => setSettings({ theme: t })}
                options={[
                  { value: 'system', label: 'Automatic' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
            </div>
          </Group>

          <InstallGroup />

          <Group title="Data" footer="Your data stays on this device. Export a backup to move it to another browser.">
            <button className="cell action" onClick={exportData}>
              <Icon name="download" size={18} /> Export Backup
            </button>
            <button className="cell action" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={18} /> Import Backup
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => (importData(e.target.files?.[0]), (e.target.value = ''))} />
          </Group>
          <div className="group-body">
            <button
              className="cell destructive"
              onClick={() => {
                if (!confirm('Erase all subjects, sessions, groups and settings? This can’t be undone.')) return;
                update(() => defaultState());
                toast('All data erased');
              }}
            >
              Erase All Data
            </button>
          </div>
        </div>
      </div>

      <AvatarSheet open={avatarOpen} onClose={() => setAvatarOpen(false)} />
    </div>
  );
}
