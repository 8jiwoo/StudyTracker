import { useState } from 'react';
import { useDayTotals, useNow, useStore } from '../store.tsx';
import { dayKey, daysInMonth, formatDuration, monthStart, sumRange, weekStart } from '../lib/time.ts';
import { DEMO_GROUPS, MEMBERS, groupMembers, makeInviteCode, memberRangeMs, memberStatus, type Status } from '../lib/social.ts';
import { uid } from '../lib/timer.ts';
import type { Group as StudyGroup } from '../types.ts';
import { Icon } from '../components/Icon.tsx';
import { Avatar, DurationInput, EmptyState, Group, Modal, ProgressBar, Segmented } from '../components/ui.tsx';

type Row = { id: string; name: string; avatar: string; color: string; photo?: string | null; ms: number; status: Status; me: boolean };

const STATUS_LABEL: Record<Status, string> = { studying: 'Studying', resting: 'On break', offline: 'Offline' };

function useMe(now: number, from: string, days: number, subjectId?: string): Row {
  const { state } = useStore();
  const totals = useDayTotals(now, subjectId);
  const a = state.active;
  return {
    id: 'me',
    name: state.profile.name.trim() || 'You',
    avatar: state.profile.avatar,
    color: state.profile.avatarColor,
    photo: state.profile.photo,
    ms: sumRange(totals, from, days),
    status: a ? (a.runningSince != null ? 'studying' : 'resting') : 'offline',
    me: true,
  };
}

function RankingCells({ rows, goalMs }: { rows: Row[]; goalMs?: number }) {
  const sorted = [...rows].sort((a, b) => b.ms - a.ms);
  const top = Math.max(1, sorted[0]?.ms ?? 1);
  return (
    <>
      {sorted.map((r, i) => (
        <div key={r.id} className={'cell rank-cell' + (r.me ? ' me' : '')}>
          <span className={`rank${i < 3 && r.ms > 0 ? ' m' + i : ''}`}>{i + 1}</span>
          <span className="avatar-wrap">
            <Avatar emoji={r.avatar} color={r.color} photo={r.photo} size={40} label={r.name} />
            <span className={`status status-${r.status}`} title={STATUS_LABEL[r.status]} />
          </span>
          <div className="grow">
            <div className="row between">
              <span className="truncate">
                {r.name}
                {r.me && <span className="badge">You</span>}
              </span>
              <span className="num strong">{formatDuration(r.ms)}</span>
            </div>
            <div className="row between t-foot muted">
              <span>{STATUS_LABEL[r.status]}</span>
              {goalMs ? <span>{r.ms >= goalMs ? 'Goal met' : `${Math.round((r.ms / goalMs) * 100)}%`}</span> : null}
            </div>
            <ProgressBar value={goalMs ? r.ms / goalMs : r.ms / top} color={goalMs && r.ms >= goalMs ? 'var(--green)' : r.me ? undefined : 'var(--fill-3)'} />
          </div>
        </div>
      ))}
    </>
  );
}

function GroupDetail({ g, onBack }: { g: StudyGroup; onBack: () => void }) {
  const { update, toast } = useStore();
  const now = useNow(5000);
  const today = dayKey(now);
  const [range, setRange] = useState<'day' | 'week'>('day');
  const from = range === 'day' ? today : weekStart(today);
  const days = range === 'day' ? 1 : 7;
  const me = useMe(now, from, days);
  const members = groupMembers(g.code);
  const rows: Row[] = [me, ...members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, ms: memberRangeMs(m, from, days, now), status: memberStatus(m, now), me: false }))];
  const goalMs = g.goalMin * 60_000 * days;
  const met = rows.filter((r) => r.ms >= goalMs).length;
  const studying = rows.filter((r) => r.status === 'studying').length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(g.code);
      toast('Invite code copied');
    } catch {
      toast(`Invite code: ${g.code}`);
    }
  };
  const leave = () => {
    if (!confirm(`Leave “${g.name}”?`)) return;
    update((s) => ({ ...s, groups: s.groups.filter((x) => x.id !== g.id) }));
    toast(`Left ${g.name}`);
    onBack();
  };

  return (
    <div className="page">
      <button className="link back" onClick={onBack}>
        <Icon name="left" size={20} /> Groups
      </button>
      <header className="nav-header">
        <div>
          <span className="eyebrow">
            {rows.length} member{rows.length === 1 ? '' : 's'} · {studying} studying now
          </span>
          <h1 className="t-large">{g.name}</h1>
        </div>
      </header>

      {g.demo ? (
        <p className="notice">
          <Icon name="info" size={16} /> Members of this group are simulated demo data. Live sync needs a server, which isn’t connected yet.
        </p>
      ) : members.length === 0 ? (
        <p className="notice">
          <Icon name="info" size={16} /> Share code {g.code} to invite friends. They’ll appear here once a sync server is connected.
        </p>
      ) : null}

      <div className="stats-grid">
        <div className="stack" style={{ gap: 16 }}>
          <Segmented full label="Range" value={range} onChange={setRange} options={[{ value: 'day', label: 'Today' }, { value: 'week', label: 'This Week' }]} />
          <Group title="Ranking">
            <RankingCells rows={rows} goalMs={goalMs} />
          </Group>
        </div>
        <div className="stack" style={{ gap: 32 }}>
          <section className="panel hero-block">
            <span className="stat-caption">Goal met</span>
            <span className="hero-num">
              {met} of {rows.length}
            </span>
            <span className="t-foot muted">
              {range === 'day' ? 'Daily' : 'Weekly'} goal of {formatDuration(goalMs)} each
            </span>
          </section>
          <Group title="Group" footer="Everyone aims for this much study per day.">
            <div className="cell">
              <span className="grow">Daily Goal</span>
              <DurationInput label="Daily group goal" minutes={g.goalMin} onChange={(m) => update((s) => ({ ...s, groups: s.groups.map((x) => (x.id === g.id ? { ...x, goalMin: m } : x)) }))} />
            </div>
            <button className="cell" onClick={copy}>
              <span className="grow">Invite Code</span>
              <span className="cell-value" style={{ fontFamily: 'var(--font-rounded)', letterSpacing: '0.12em' }}>
                {g.code}
              </span>
              <span className="cell-chevron">
                <Icon name="copy" size={16} />
              </span>
            </button>
          </Group>
          <div className="group-body">
            <button className="cell destructive" onClick={leave}>
              Leave Group
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Leaderboard() {
  const { state } = useStore();
  const now = useNow(5000);
  const today = dayKey(now);
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('week');
  const [subjectId, setSubjectId] = useState('');
  const from = period === 'day' ? today : period === 'week' ? weekStart(today) : monthStart(today);
  const days = period === 'day' ? 1 : period === 'week' ? 7 : daysInMonth(today);
  const subject = state.subjects.find((s) => s.id === subjectId);
  const me = useMe(now, from, days, subjectId || undefined);
  const rows: Row[] = [me, ...MEMBERS.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, color: m.color, ms: memberRangeMs(m, from, days, now, subject?.name), status: memberStatus(m, now), me: false }))];
  const rank = [...rows].sort((a, b) => b.ms - a.ms).findIndex((r) => r.me) + 1;

  return (
    <>
      <div className="row gap wrap">
        <div className="grow">
          <Segmented full label="Leaderboard period" value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
        </div>
        <select className="select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Subject">
          <option value="">All Subjects</option>
          {state.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="stats-grid">
        <section className="panel hero-block">
          <Avatar emoji={me.avatar} color={me.color} photo={me.photo} size={64} />
          <span className="stat-caption">Your rank</span>
          <span className="hero-num">
            #{rank} <span className="muted t-title">of {rows.length}</span>
          </span>
          <span className="t-sub muted num">
            {formatDuration(me.ms)} {subject ? `of ${subject.name}` : 'studied'}
          </span>
        </section>
        <Group title="Rankings" footer="Other people are simulated demo data until a sync server is connected.">
          <RankingCells rows={rows} />
        </Group>
      </div>
    </>
  );
}

function CreateGroup({ onClose, onCreated }: { onClose: () => void; onCreated: (g: StudyGroup) => void }) {
  const { update, toast } = useStore();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(240);
  return (
    <Modal open onClose={onClose} title="New Group">
      <form
        className="stack"
        style={{ gap: 24 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const g: StudyGroup = { id: uid(), name: name.trim(), code: makeInviteCode(), goalMin: goal, demo: false, createdAt: Date.now() };
          update((s) => ({ ...s, groups: [...s.groups, g] }));
          toast(`Created ${g.name}`);
          onCreated(g);
        }}
      >
        <input className="input input-lg" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Group name" aria-label="Group name" />
        <div className="group">
          <div className="group-body" style={{ background: 'var(--fill)' }}>
            <div className="cell">
              <span className="grow">Daily goal per member</span>
              <DurationInput label="Daily goal" minutes={goal} onChange={setGoal} />
            </div>
          </div>
          <p className="group-footer">Private: only people with the invite code can join.</p>
        </div>
        <button className="btn btn-primary btn-block" disabled={!name.trim()}>
          Create Group
        </button>
      </form>
    </Modal>
  );
}

function JoinGroup({ onClose, onJoined }: { onClose: () => void; onJoined: (g: StudyGroup) => void }) {
  const { state, update, toast } = useStore();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    const c = code.trim().toUpperCase();
    if (state.groups.some((g) => g.code === c)) return setError('You’re already in this group.');
    const d = DEMO_GROUPS.find((g) => g.code === c);
    if (!d) return setError('No group found with that code.');
    const g: StudyGroup = { id: uid(), name: d.name, code: d.code, goalMin: d.goalMin, demo: true, createdAt: Date.now() };
    update((s) => ({ ...s, groups: [...s.groups, g] }));
    toast(`Joined ${g.name}`);
    onJoined(g);
  };
  return (
    <Modal open onClose={onClose} title="Join Group">
      <form
        className="stack"
        style={{ gap: 24 }}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="stack" style={{ gap: 8 }}>
          <input
            className="input input-code"
            maxLength={10}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError('');
            }}
            placeholder="CODE"
            aria-label="Invite code"
            aria-invalid={!!error}
          />
          {error && <p className="error-text center">{error}</p>}
          <p className="t-foot muted center">Without a server, only the demo codes work: {DEMO_GROUPS.map((g) => g.code).join(', ')}.</p>
        </div>
        <button className="btn btn-primary btn-block" disabled={!code.trim()}>
          Join
        </button>
      </form>
    </Modal>
  );
}

export function Groups() {
  const { state } = useStore();
  const [tab, setTab] = useState<'groups' | 'leaderboard'>('groups');
  const [openId, setOpenId] = useState<string | null>(null);
  const [modal, setModal] = useState<'create' | 'join' | null>(null);
  const now = useNow(15_000);
  const today = dayKey(now);
  const myToday = useDayTotals(now).get(today) ?? 0;

  const open = state.groups.find((g) => g.id === openId);
  if (open) return <GroupDetail g={open} onBack={() => setOpenId(null)} />;

  return (
    <div className="page">
      <header className="nav-header">
        <h1 className="t-large">Groups</h1>
        {tab === 'groups' && (
          <div className="row gap-s">
            <button className="btn btn-small" onClick={() => setModal('join')}>
              Join
            </button>
            <button className="btn btn-small btn-primary" onClick={() => setModal('create')}>
              <Icon name="plus" size={16} /> New
            </button>
          </div>
        )}
      </header>
      <Segmented full label="Section" value={tab} onChange={setTab} options={[{ value: 'groups', label: 'My Groups' }, { value: 'leaderboard', label: 'Leaderboard' }]} />

      {tab === 'leaderboard' ? (
        <Leaderboard />
      ) : state.groups.length === 0 ? (
        <div className="group-body">
          <EmptyState
            icon="users"
            title="Study Together"
            body="Create a private group or join one with an invite code to compare hours and keep each other on track."
            action={
              <button className="btn btn-primary" onClick={() => setModal('create')}>
                Create a Group
              </button>
            }
          />
        </div>
      ) : (
        <Group>
          {state.groups.map((g) => {
            const members = groupMembers(g.code);
            const live = members.filter((m) => memberStatus(m, now) === 'studying').length + (state.active?.runningSince != null ? 1 : 0);
            return (
              <button key={g.id} className="cell" style={{ '--inset': '16px', padding: '14px 16px' } as React.CSSProperties} onClick={() => setOpenId(g.id)}>
                <div className="grow stack" style={{ gap: 10 }}>
                  <div className="row between">
                    <span className="t-headline">{g.name}</span>
                    <span className="t-foot muted">
                      {members.length + 1} members · <span className={live ? 'up' : ''}>{live} studying</span>
                    </span>
                  </div>
                  <div className="row gap">
                    <div className="avatars">
                      <Avatar emoji={state.profile.avatar} color={state.profile.avatarColor} photo={state.profile.photo} size={28} />
                      {members.slice(0, 5).map((m) => (
                        <Avatar key={m.id} emoji={m.avatar} color={m.color} size={28} />
                      ))}
                    </div>
                    <div className="grow">
                      <ProgressBar value={myToday / (g.goalMin * 60_000 || 1)} />
                    </div>
                    <span className="t-foot muted num">
                      {formatDuration(myToday)} / {formatDuration(g.goalMin * 60_000)}
                    </span>
                  </div>
                </div>
                <span className="cell-chevron">
                  <Icon name="right" size={16} />
                </span>
              </button>
            );
          })}
        </Group>
      )}

      {modal === 'create' && (
        <CreateGroup
          onClose={() => setModal(null)}
          onCreated={(g) => {
            setModal(null);
            setOpenId(g.id);
          }}
        />
      )}
      {modal === 'join' && (
        <JoinGroup
          onClose={() => setModal(null)}
          onJoined={(g) => {
            setModal(null);
            setOpenId(g.id);
          }}
        />
      )}
    </div>
  );
}
