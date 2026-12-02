import { useState } from 'react';
import type { PastSemester } from '../types.ts';
import { useStore } from '../store.tsx';
import { uid } from '../lib/timer.ts';
import { GRADE_SCALE, gpaOf, gradeFor, moduleStats, neededSemGpa } from '../lib/grades.ts';
import { Icon } from '../components/Icon.tsx';
import { EmptyState, Group, Modal } from '../components/ui.tsx';

const fmt = (g: number | null) => (g == null ? '—' : g.toFixed(2));

function GradeSelect({ value, onChange, label }: { value: string; onChange: (g: string) => void; label: string }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {GRADE_SCALE.map((g) => (
        <option key={g.grade} value={g.grade}>
          {g.grade} ({g.point.toFixed(1)})
        </option>
      ))}
    </select>
  );
}

export function GpaView() {
  const { state, update } = useStore();
  const [editing, setEditing] = useState<PastSemester | 'new' | null>(null);
  // What-if grades for this semester; defaults to each module's projected grade.
  const [whatIf, setWhatIf] = useState<Record<string, string>>({});
  const past = gpaOf(state.semesters.flatMap((s) => s.modules));
  const current = state.modules.map((m) => {
    const c = moduleStats(m).current;
    return { m, grade: whatIf[m.id] ?? (c == null ? 'A' : gradeFor(c).grade), projected: c != null };
  });
  const sem = gpaOf(current.map(({ m, grade }) => ({ credits: m.credits, grade })));
  const cumulative = past.credits + sem.credits ? (past.points + sem.points) / (past.credits + sem.credits) : null;
  const target = state.goals.gpaTarget;
  const need = target != null ? neededSemGpa(past.points, past.credits, sem.credits, target) : null;

  const setTarget = (v: string) => {
    const n = v === '' ? null : Math.min(4, Math.max(0, Number(v)));
    update((s) => ({ ...s, goals: { ...s.goals, gpaTarget: n != null && Number.isFinite(n) ? n : null } }));
  };

  return (
    <div className="stats-grid">
      <div className="stack" style={{ gap: 32 }}>
        <section className="panel gpa-panel" aria-label="Cumulative GPA">
          <span className="stat-caption">Cumulative GPA</span>
          <span className="stat-big">
            {fmt(cumulative)}
            <small>/ 4.00</small>
          </span>
          <span className="t-foot muted">
            Past semesters {fmt(past.gpa)} ({past.credits} cr) · This semester {fmt(sem.gpa)} ({sem.credits} cr, using the grades below)
          </span>
          {target != null && cumulative != null && (
            <div className="gpa-goal-bar" aria-hidden="true">
              <div style={{ width: `${(cumulative / 4) * 100}%` }} />
              <i style={{ left: `${(target / 4) * 100}%` }} />
            </div>
          )}
        </section>

        <Group
          title="GPA Goal"
          footer={
            target == null
              ? 'Set a cumulative GPA to aim for.'
              : need == null
                ? 'Add this semester’s modules to see what you need.'
                : need > 4
                  ? `Even straight As this semester won’t reach ${target.toFixed(2)} yet — it will take more semesters.`
                  : need <= 0
                    ? `You're already above ${target.toFixed(2)} whatever happens this semester.`
                    : `You need a ${need.toFixed(2)} GPA this semester (${sem.credits} credits) to reach ${target.toFixed(2)} overall.`
          }
        >
          <label className="cell">
            <span className="cell-label">Target cumulative GPA</span>
            <input className="input input-plain num" type="number" inputMode="decimal" min={0} max={4} step={0.01} placeholder="e.g. 3.50" value={target ?? ''} onChange={(e) => setTarget(e.target.value)} style={{ width: 80 }} />
          </label>
          {need != null && need > 0 && need <= 4 && (
            <div className="cell">
              <span className="cell-label">Needed this semester</span>
              <span className="cell-value">
                {need.toFixed(2)} · about {gradeForPoint(need)} average
              </span>
            </div>
          )}
        </Group>

        <Group title="Calculator — This Semester" footer="Change a grade to see what it does to your GPA. Defaults to each module's current grade (A where nothing is graded yet). Nothing here is saved.">
          {current.length === 0 ? (
            <EmptyState icon="target" title="No Modules" body="Add this semester's modules in the Modules tab." />
          ) : (
            current.map(({ m, grade, projected }) => (
              <div key={m.id} className="cell">
                <span className="dot" style={{ width: 10, height: 10, background: m.color }} />
                <span className="cell-label">
                  <span className="truncate">{m.code}</span>
                  <span className="t-foot">
                    {m.credits} credits{whatIf[m.id] ? ' · what-if' : projected ? ' · current grade' : ''}
                  </span>
                </span>
                <GradeSelect label={`Grade for ${m.code}`} value={grade} onChange={(g) => setWhatIf((w) => ({ ...w, [m.id]: g }))} />
              </div>
            ))
          )}
          {Object.keys(whatIf).length > 0 && (
            <button className="cell action" onClick={() => setWhatIf({})}>
              Reset to current grades
            </button>
          )}
        </Group>
      </div>

      <div className="stack" style={{ gap: 32 }}>
        {state.semesters.map((s) => {
          const g = gpaOf(s.modules);
          return (
            <Group key={s.id} title={s.name} action={<span className="t-foot muted num" style={{ paddingRight: 16 }}>GPA {fmt(g.gpa)} · {g.credits} cr</span>}>
              {s.modules.map((r) => (
                <div key={r.id} className="cell">
                  <span className="cell-label truncate">{r.code}</span>
                  <span className="cell-value">{r.credits} cr</span>
                  <span className="grade-letter" style={{ textAlign: 'right' }}>
                    {r.grade}
                  </span>
                </div>
              ))}
              <button className="cell action" onClick={() => setEditing(s)}>
                <Icon name="edit" size={16} /> Edit Semester
              </button>
            </Group>
          );
        })}
        <Group title={state.semesters.length ? undefined : 'Previous Semesters'} footer="Record final grades from past semesters to track your cumulative GPA.">
          <button className="cell action" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Add Past Semester
          </button>
        </Group>
      </div>

      {editing && <SemesterEditor sem={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

const gradeForPoint = (p: number) => [...GRADE_SCALE].reverse().find((g) => g.point >= p)?.grade ?? 'A';

function SemesterEditor({ sem, onClose }: { sem: PastSemester | null; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const [name, setName] = useState(sem?.name ?? `Year ${Math.floor(state.semesters.length / 2) + 1} Sem ${(state.semesters.length % 2) + 1}`);
  const [rows, setRows] = useState(sem?.modules ?? [{ id: uid(), code: '', credits: 4, grade: 'A' }]);
  const set = (id: string, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const clean = rows.filter((r) => r.code.trim()).map((r) => ({ ...r, code: r.code.trim().toUpperCase() }));
  const valid = name.trim() && clean.length > 0 && clean.every((r) => r.credits >= 0 && r.credits <= 40);

  const save = () => {
    if (!valid) return;
    const next = { id: sem?.id ?? uid(), name: name.trim(), modules: clean };
    update((s) => ({ ...s, semesters: sem ? s.semesters.map((x) => (x.id === sem.id ? next : x)) : [...s.semesters, next] }));
    toast(sem ? 'Semester saved' : `Added ${next.name}`);
    onClose();
  };
  const remove = () => {
    if (!sem || !confirm(`Delete ${sem.name}?`)) return;
    update((s) => ({ ...s, semesters: s.semesters.filter((x) => x.id !== sem.id) }));
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={sem ? 'Edit Semester' : 'Past Semester'}>
      <form
        className="stack"
        style={{ gap: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          Semester
          <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <div className="stack" style={{ gap: 8 }}>
          <div className="sem-row sem-head" aria-hidden="true">
            <span>Module</span>
            <span>Credits</span>
            <span>Grade</span>
            <span />
          </div>
          {rows.map((r, i) => (
            <div key={r.id} className="sem-row">
              <input className="input" placeholder="Code" maxLength={12} value={r.code} onChange={(e) => set(r.id, { code: e.target.value })} aria-label={`Module ${i + 1} code`} />
              <input className="input" type="number" inputMode="decimal" min={0} max={40} step={0.5} value={r.credits} onChange={(e) => set(r.id, { credits: Number(e.target.value) })} aria-label={`Module ${i + 1} credits`} />
              <GradeSelect label={`Module ${i + 1} grade`} value={r.grade} onChange={(g) => set(r.id, { grade: g })} />
              <button type="button" className="icon-btn danger" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} aria-label={`Remove module ${i + 1}`}>
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
          <button type="button" className="link" onClick={() => setRows((x) => [...x, { id: uid(), code: '', credits: 4, grade: 'A' }])}>
            <Icon name="plus" size={16} /> Add module
          </button>
        </div>
        <p className="t-foot muted">Semester GPA: {fmt(gpaOf(clean).gpa)}</p>
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid}>
          Save
        </button>
        {sem && (
          <button type="button" className="btn btn-block" style={{ color: 'var(--red)' }} onClick={remove}>
            Delete Semester
          </button>
        )}
      </form>
    </Modal>
  );
}
