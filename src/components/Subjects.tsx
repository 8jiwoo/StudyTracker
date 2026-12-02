import { useMemo, useState } from 'react';
import type { Subject } from '../types.ts';
import { useDayTotals, useNow, useStore } from '../store.tsx';
import { dayKey, formatDuration, formatTime, sessionMs } from '../lib/time.ts';
import { uid } from '../lib/timer.ts';
import { Icon } from './Icon.tsx';
import { EmptyState, Modal } from './ui.tsx';

export const COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#30b0c7', '#007aff', '#5856d6', '#af52de', '#ff2d55', '#a2845e', '#8e8e93'];
export const ICONS = ['', '📐', '📖', '🧪', '🌍', '💻', '🎨', '🎵', '✍️', '🧠', '📊', '🗣️', '⚖️', '🧬'];

export function SubjectDot({ s, size = 10 }: { s: Pick<Subject, 'color'>; size?: number }) {
  return <span className="dot" style={{ width: size, height: size, background: s.color }} />;
}

export function SubjectBadge({ s }: { s: Pick<Subject, 'color' | 'icon'> }) {
  return (
    <span className="subject-badge" style={{ background: s.color + '24', color: s.color }}>
      {s.icon || <SubjectDot s={s} />}
    </span>
  );
}

export function SubjectEditor({ open, subject, onClose }: { open: boolean; subject: Subject | null; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const [name, setName] = useState(subject?.name ?? '');
  const [color, setColor] = useState(subject?.color ?? COLORS[state.subjects.length % COLORS.length]);
  const [icon, setIcon] = useState(subject?.icon ?? '');
  const trimmed = name.trim();
  const dup = state.subjects.some((s) => s.id !== subject?.id && s.name.toLowerCase() === trimmed.toLowerCase());
  const save = () => {
    if (!trimmed || dup) return;
    if (subject) update((s) => ({ ...s, subjects: s.subjects.map((x) => (x.id === subject.id ? { ...x, name: trimmed, color, icon } : x)) }));
    else update((s) => ({ ...s, subjects: [...s.subjects, { id: uid(), name: trimmed, color, icon }] }));
    toast(subject ? 'Subject updated' : `Added ${trimmed}`);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={subject ? 'Edit Subject' : 'New Subject'}>
      <form
        className="stack"
        style={{ gap: 24 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="subject-preview">
          <SubjectBadge s={{ color, icon }} />
          <input className="input input-lg" maxLength={32} placeholder="Subject name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Subject name" aria-invalid={dup} />
        </div>
        {dup && <p className="error-text">You already have a subject with that name.</p>}
        <fieldset>
          <legend>Colour</legend>
          <div className="swatches">
            {COLORS.map((c) => (
              <button type="button" key={c} className="swatch" style={{ background: c }} aria-label={c} aria-pressed={c === color} onClick={() => setColor(c)}>
                {c === color && <Icon name="check" size={14} />}
              </button>
            ))}
            <label className="swatch swatch-custom" title="Custom colour">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Custom colour" />
            </label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Icon</legend>
          <div className="icon-grid">
            {ICONS.map((i) => (
              <button type="button" key={i || 'none'} className="icon-choice" aria-pressed={i === icon} onClick={() => setIcon(i)} aria-label={i || 'No icon'}>
                {i || <Icon name="x" size={14} />}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary btn-block" disabled={!trimmed || dup}>
          {subject ? 'Save' : 'Add Subject'}
        </button>
      </form>
    </Modal>
  );
}

function SubjectSheet({ subject, onClose, onEdit }: { subject: Subject | null; onClose: () => void; onEdit: () => void }) {
  const { state, update, toast } = useStore();
  const sessions = useMemo(
    () => (subject ? state.sessions.filter((s) => s.subjectId === subject.id).sort((a, b) => b.segments[0][0] - a.segments[0][0]) : []),
    [state.sessions, subject],
  );
  const index = subject ? state.subjects.findIndex((s) => s.id === subject.id) : -1;
  const move = (dir: -1 | 1) =>
    update((st) => {
      const arr = [...st.subjects];
      const j = index + dir;
      if (index < 0 || j < 0 || j >= arr.length) return st;
      [arr[index], arr[j]] = [arr[j], arr[index]];
      return { ...st, subjects: arr };
    });
  const remove = () => {
    if (!subject) return;
    if (state.active?.subjectId === subject.id) return toast('Finish the running session first.');
    const n = sessions.length;
    if (!confirm(`Delete “${subject.name}”${n ? ` and its ${n} recorded session${n > 1 ? 's' : ''}` : ''}? This can’t be undone.`)) return;
    update((st) => ({
      ...st,
      subjects: st.subjects.filter((x) => x.id !== subject.id),
      sessions: st.sessions.filter((x) => x.subjectId !== subject.id),
      profile: st.profile.defaultSubjectId === subject.id ? { ...st.profile, defaultSubjectId: null } : st.profile,
    }));
    toast(`Deleted ${subject.name}`);
    onClose();
  };
  return (
    <Modal open={!!subject} onClose={onClose} title={subject?.name ?? ''}>
      <div className="group-body">
        <button className="cell action" onClick={onEdit}>
          <Icon name="edit" size={18} /> Edit Name, Colour & Icon
        </button>
        <div className="cell">
          <span className="grow">Order</span>
          <div className="reorder">
            <button className="icon-btn" onClick={() => move(-1)} disabled={index <= 0} aria-label="Move up">
              <Icon name="up" size={18} />
            </button>
            <button className="icon-btn" onClick={() => move(1)} disabled={index < 0 || index >= state.subjects.length - 1} aria-label="Move down">
              <Icon name="down" size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="group">
        <h3 className="group-title">History</h3>
        <div className="group-body" style={{ maxHeight: 280, overflowY: 'auto' }}>
          {sessions.length === 0 ? (
            <EmptyState icon="clock" title="No Sessions Yet" body="Sessions you finish for this subject appear here." />
          ) : (
            sessions.slice(0, 100).map((s) => (
              <div key={s.id} className="cell">
                <div className="cell-label">
                  <span>{new Date(s.segments[0][0]).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                  <span className="t-foot">
                    {formatTime(s.segments[0][0])} – {formatTime(s.segments[s.segments.length - 1][1])}
                    {s.segments.length > 1 && ` · ${s.segments.length - 1} break${s.segments.length > 2 ? 's' : ''}`}
                  </span>
                </div>
                <span className="cell-value">{formatDuration(sessionMs(s))}</span>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="group-body">
        <button className="cell destructive" onClick={remove}>
          <Icon name="trash" size={18} /> Delete Subject
        </button>
      </div>
    </Modal>
  );
}

function SubjectRow({ s, onOpen }: { s: Subject; onOpen: () => void }) {
  const { state } = useStore();
  const now = useNow(1000, state.active?.subjectId === s.id);
  const totals = useDayTotals(now, s.id);
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  const today = totals.get(dayKey(now)) ?? 0;
  return (
    <button className="cell inset-icon" style={{ '--inset': '58px' } as React.CSSProperties} onClick={onOpen}>
      <SubjectBadge s={s} />
      <span className="cell-label">
        <span>{s.name}</span>
        <span className="t-foot">
          Today {formatDuration(today)} · Total {formatDuration(total)}
        </span>
      </span>
      <span className="cell-chevron">
        <Icon name="right" size={16} />
      </span>
    </button>
  );
}

/** Subjects as grouped-list rows; tapping one opens its sheet (edit, reorder, history, delete). */
export function SubjectManager() {
  const { state } = useStore();
  const [editing, setEditing] = useState<Subject | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = state.subjects.find((s) => s.id === openId) ?? null;
  return (
    <>
      {state.subjects.map((s) => (
        <SubjectRow key={s.id} s={s} onOpen={() => setOpenId(s.id)} />
      ))}
      <button className="cell action" onClick={() => setEditing('new')}>
        <Icon name="plus" size={18} /> Add Subject
      </button>
      {editing && <SubjectEditor key={editing === 'new' ? 'new' : editing.id} open subject={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <SubjectSheet
        subject={editing ? null : open}
        onClose={() => setOpenId(null)}
        onEdit={() => open && setEditing(open)}
      />
    </>
  );
}
