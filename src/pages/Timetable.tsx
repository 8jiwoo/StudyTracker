import { useState } from 'react';
import type { ClassSlot, State } from '../types.ts';
import { useNow, useStore } from '../store.tsx';
import { uid } from '../lib/timer.ts';
import { Icon } from '../components/Icon.tsx';
import { EmptyState, Group, Modal, Segmented } from '../components/ui.tsx';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KINDS = ['Lecture', 'Tutorial', 'Lab', 'Practical', 'Seminar', 'Workshop', 'Other'];

/** 0 = Monday. */
export const weekdayIndex = (ts: number) => (new Date(ts).getDay() + 6) % 7;
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const classesOn = (timetable: ClassSlot[], day: number) => timetable.filter((c) => c.day === day).sort((a, b) => a.start.localeCompare(b.start));

/** One class row: time column, module colour bar, name, kind, room and lecturer. */
export function ClassCell({ c, state, now, onClick }: { c: ClassSlot; state: State; now?: number; onClick?: () => void }) {
  const mod = state.modules.find((m) => m.id === c.moduleId);
  const nowMin = now != null ? new Date(now).getHours() * 60 + new Date(now).getMinutes() : -1;
  const live = now != null && nowMin >= minutes(c.start) && nowMin < minutes(c.end);
  const past = now != null && nowMin >= minutes(c.end);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={'cell class-cell' + (live ? ' live' : '') + (past ? ' past' : '')} onClick={onClick}>
      <span className="class-time num">
        <strong>{c.start}</strong>
        <span>{c.end}</span>
      </span>
      <span className="class-bar" style={{ background: mod?.color ?? 'var(--label-3)' }} />
      <span className="cell-label">
        <span className="t-headline truncate">
          {mod ? `${mod.code} ${mod.name}` : c.title}
          {live && <span className="badge">Now</span>}
        </span>
        <span className="t-foot">{c.kind}</span>
        {(c.location || c.lecturer) && (
          <span className="class-meta t-foot">
            {c.location && <span>📍 {c.location}</span>}
            {c.lecturer && <span>👤 {c.lecturer}</span>}
          </span>
        )}
      </span>
    </Tag>
  );
}

export function Timetable() {
  const { state } = useStore();
  const now = useNow(60_000);
  const todayIdx = weekdayIndex(now);
  const [day, setDay] = useState(todayIdx);
  const [editing, setEditing] = useState<ClassSlot | 'new' | null>(null);
  const list = classesOn(state.timetable, day);

  return (
    <div className="page">
      <header className="nav-header">
        <div>
          <span className="eyebrow">Weekly</span>
          <h1 className="t-large">Timetable</h1>
        </div>
        <button className="btn btn-small" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> Class
        </button>
      </header>

      <Segmented full label="Day" value={String(day)} options={DAYS.map((d, i) => ({ value: String(i), label: i === todayIdx ? `${d}•` : d }))} onChange={(v) => setDay(Number(v))} />

      <Group title={DAY_NAMES[day] + (day === todayIdx ? ' · Today' : '')} footer={list.length ? 'Classes repeat every week. Tap one to edit.' : undefined}>
        {list.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No Classes"
            body={state.timetable.length ? 'Nothing scheduled this day.' : 'Add your lectures, tutorials and labs with their rooms and lecturers.'}
            action={
              <button className="btn btn-primary" onClick={() => setEditing('new')}>
                Add Class
              </button>
            }
          />
        ) : (
          list.map((c) => <ClassCell key={c.id} c={c} state={state} now={day === todayIdx ? now : undefined} onClick={() => setEditing(c)} />)
        )}
      </Group>

      {editing && <ClassEditor slot={editing === 'new' ? null : editing} day={day} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ClassEditor({ slot, day, onClose }: { slot: ClassSlot | null; day: number; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const [moduleId, setModuleId] = useState(slot ? (slot.moduleId ?? '') : (state.modules[0]?.id ?? ''));
  const [title, setTitle] = useState(slot?.title ?? '');
  const [kind, setKind] = useState(slot?.kind ?? 'Lecture');
  const [d, setD] = useState(slot?.day ?? day);
  const [start, setStart] = useState(slot?.start ?? '09:00');
  const [end, setEnd] = useState(slot?.end ?? '11:00');
  const [location, setLocation] = useState(slot?.location ?? '');
  const [lecturer, setLecturer] = useState(slot?.lecturer ?? '');
  const mod = state.modules.find((m) => m.id === moduleId);
  const err = !start || !end || end <= start ? 'End time must be after the start time.' : null;
  const valid = (mod || title.trim()) && !err;

  const save = () => {
    if (!valid) return;
    const next: ClassSlot = {
      id: slot?.id ?? uid(),
      moduleId: mod ? mod.id : null,
      title: mod ? '' : title.trim(),
      kind,
      day: d,
      start,
      end,
      location: location.trim(),
      lecturer: lecturer.trim(),
    };
    update((s) => ({ ...s, timetable: slot ? s.timetable.map((x) => (x.id === slot.id ? next : x)) : [...s.timetable, next] }));
    toast(slot ? 'Class updated' : 'Class added');
    onClose();
  };
  const remove = () => {
    if (!slot || !confirm('Delete this class from your timetable?')) return;
    update((s) => ({ ...s, timetable: s.timetable.filter((x) => x.id !== slot.id) }));
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={slot ? 'Edit Class' : 'New Class'}>
      <form
        className="stack"
        style={{ gap: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          Module
          <select className="input" value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
            {state.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
            <option value="">Other (type a name)</option>
          </select>
        </label>
        {!mod && (
          <label className="field">
            Name
            <input className="input" maxLength={60} placeholder="e.g. CCA, Consultation" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}
        <div className="form-2">
          <label className="field">
            Type
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Day
            <select className="input" value={d} onChange={(e) => setD(Number(e.target.value))}>
              {DAY_NAMES.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="form-2">
          <label className="field">
            Start
            <input className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
          </label>
          <label className="field">
            End
            <input className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>
        <label className="field">
          Location
          <input className="input" maxLength={60} placeholder="e.g. T2041, LT5" value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>
        <label className="field">
          Lecturer
          <input className="input" maxLength={60} placeholder="e.g. Mr Tan" value={lecturer} onChange={(e) => setLecturer(e.target.value)} />
        </label>
        {err && <p className="error-text">{err}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid}>
          {slot ? 'Save' : 'Add Class'}
        </button>
        {slot && (
          <button type="button" className="btn btn-block" style={{ color: 'var(--red)' }} onClick={remove}>
            Delete Class
          </button>
        )}
      </form>
    </Modal>
  );
}
