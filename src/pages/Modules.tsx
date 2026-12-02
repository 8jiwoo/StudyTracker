import { useState } from 'react';
import type { Assessment, AssessmentType, Module, State } from '../types.ts';
import { useStore } from '../store.tsx';
import { dayKey, DAY, parseDay } from '../lib/time.ts';
import { startTimer, uid } from '../lib/timer.ts';
import { ASSESSMENT_TYPES, fmtPct, gradeFor, moduleStats, neededFor, projectedGpa, typeInfo } from '../lib/grades.ts';
import { COLORS } from '../components/Subjects.tsx';
import { Icon } from '../components/Icon.tsx';
import { EmptyState, Group, Modal, ProgressBar, Segmented } from '../components/ui.tsx';
import { GpaView } from './Gpa.tsx';

/**
 * Makes sure a module has a study subject (linking one with the same name, or creating it)
 * and returns the state plus that subject's id. Pure: pass the new id in.
 */
export function withModuleSubject(st: State, moduleId: string, newId: string): [State, string] {
  const m = st.modules.find((x) => x.id === moduleId);
  if (!m) return [st, ''];
  if (m.subjectId && st.subjects.some((x) => x.id === m.subjectId)) return [st, m.subjectId];
  const existing = st.subjects.find((x) => x.name.toLowerCase() === m.code.toLowerCase());
  const id = existing?.id ?? newId;
  return [
    {
      ...st,
      subjects: existing ? st.subjects : [...st.subjects, { id, name: m.code, color: m.color, icon: '' }],
      modules: st.modules.map((x) => (x.id === m.id ? { ...x, subjectId: id } : x)),
    },
    id,
  ];
}

export type Deadline = { module: Module; a: Assessment };

/** All assessments with a due date, soonest first. */
export function deadlines(modules: Module[]): Deadline[] {
  return modules
    .flatMap((module) => module.assessments.filter((a) => a.due).map((a) => ({ module, a })))
    .sort((x, y) => x.a.due!.localeCompare(y.a.due!));
}

export function dueLabel(due: string, today: string) {
  const d = Math.round((parseDay(due).getTime() - parseDay(today).getTime()) / DAY);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d > 1 && d < 7) return `In ${d} days`;
  return parseDay(due).toLocaleDateString([], { day: 'numeric', month: 'short', ...(d < 0 ? {} : { weekday: 'short' }) });
}

export function ModuleCode({ m }: { m: Pick<Module, 'code' | 'color'> }) {
  return (
    <span className="module-code" style={{ background: m.color + '24', color: m.color }}>
      {m.code.slice(0, 6) || '—'}
    </span>
  );
}

const pctText = (n: number | null) => (n == null ? '—' : fmtPct(n) + '%');

export function Modules({ openFocus }: { openFocus: () => void }) {
  const { state } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<'sem' | 'gpa'>('sem');
  const today = dayKey(Date.now());
  const open = state.modules.find((m) => m.id === openId);
  if (open) return <ModuleDetail m={open} onBack={() => setOpenId(null)} openFocus={openFocus} />;

  const { gpa, credits } = projectedGpa(state.modules);
  const upcoming = deadlines(state.modules)
    .filter(({ a }) => a.score == null && a.due! >= today)
    .slice(0, 5);

  return (
    <div className="page">
      <header className="nav-header">
        <div>
          <span className="eyebrow">This Semester</span>
          <h1 className="t-large">Modules</h1>
        </div>
        {tab === 'sem' && state.modules.length > 0 && (
          <button className="btn btn-small" onClick={() => setEditing(true)}>
            <Icon name="plus" size={16} /> Module
          </button>
        )}
      </header>

      <Segmented full label="View" value={tab} onChange={setTab} options={[{ value: 'sem', label: 'This Semester' }, { value: 'gpa', label: 'GPA & Past Sems' }]} />

      {tab === 'gpa' ? (
        <GpaView />
      ) : state.modules.length === 0 ? (
        <div className="group-body">
          <EmptyState
            icon="target"
            title="Add Your Modules"
            body="Enter each module and how its tests, assignments and exams are weighted. You'll see your running grade, what you need on the rest, and a projected GPA."
            action={
              <button className="btn btn-primary" onClick={() => setEditing(true)}>
                Add Module
              </button>
            }
          />
        </div>
      ) : (
        <div className="stats-grid">
          <div className="stack" style={{ gap: 32 }}>
            <section className="panel gpa-panel" aria-label="Projected GPA">
              <span className="stat-caption">Projected GPA</span>
              <span className="stat-big">
                {gpa == null ? '—' : gpa.toFixed(2)}
                <small>/ 4.00</small>
              </span>
              <span className="t-foot muted">{credits ? `From graded work in ${credits} credit${credits === 1 ? '' : 's'}. Ungraded modules aren't counted yet.` : 'Enter a score to see your projected GPA.'}</span>
            </section>

            <Group title="Modules" big>
              {state.modules.map((m) => {
                const s = moduleStats(m);
                return (
                  <button key={m.id} className="cell" style={{ '--inset': '84px' } as React.CSSProperties} onClick={() => setOpenId(m.id)}>
                    <ModuleCode m={m} />
                    <span className="cell-label">
                      <span className="t-headline truncate">{m.name}</span>
                      <span className="t-foot">
                        {fmtPct(s.gradedWeight)}% graded · {m.credits} credit{m.credits === 1 ? '' : 's'}
                      </span>
                      <ProgressBar value={s.gradedWeight / 100} color={m.color} />
                    </span>
                    <span className="module-grade">
                      <strong>{s.current == null ? '—' : gradeFor(s.current).grade}</strong>
                      <span className="t-foot muted num">{pctText(s.current)}</span>
                    </span>
                    <span className="cell-chevron"><Icon name="right" size={16} /></span>
                  </button>
                );
              })}
            </Group>
          </div>

          <Group title="Upcoming" footer={upcoming.length ? 'Ungraded work with a due date. Deadlines also show on the calendar.' : undefined}>
            {upcoming.length === 0 ? (
              <EmptyState icon="calendar" title="Nothing Due" body="Add due dates to assessments to see them here." />
            ) : (
              upcoming.map(({ module, a }) => (
                <button key={a.id} className="cell" onClick={() => setOpenId(module.id)}>
                  <span className="dot" style={{ width: 10, height: 10, background: module.color }} />
                  <span className="cell-label">
                    <span className="truncate">{a.name}</span>
                    <span className="t-foot">
                      {module.code} · {typeInfo(a.type).label} · {a.weight}%
                    </span>
                  </span>
                  <span className={'cell-value' + (a.due === today ? ' due-today' : '')}>{dueLabel(a.due!, today)}</span>
                </button>
              ))
            )}
          </Group>
        </div>
      )}
      {editing && <ModuleEditor module={null} onClose={() => setEditing(false)} />}
    </div>
  );
}

const TARGETS = ['A', 'B+', 'B', 'C'] as const;
const TARGET_MIN: Record<(typeof TARGETS)[number], number> = { A: 80, 'B+': 70, B: 60, C: 50 };

function ModuleDetail({ m, onBack, openFocus }: { m: Module; onBack: () => void; openFocus: () => void }) {
  const { state, update, toast } = useStore();
  const [editing, setEditing] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | 'new' | null>(null);
  const s = moduleStats(m);
  const subject = state.subjects.find((x) => x.id === m.subjectId);
  const today = dayKey(Date.now());

  const study = () => {
    if (state.active) return openFocus();
    const newId = uid(); // generated outside the updater so it stays pure
    const now = Date.now();
    update((st) => {
      const [next, id] = withModuleSubject(st, m.id, newId);
      return startTimer(next, id, now);
    });
  };

  const remove = () => {
    if (!confirm(`Delete ${m.code} and its ${m.assessments.length} assessment${m.assessments.length === 1 ? '' : 's'}? Study time stays.`)) return;
    update((st) => ({ ...st, modules: st.modules.filter((x) => x.id !== m.id) }));
    toast(`Deleted ${m.code}`);
    onBack();
  };

  return (
    <div className="page">
      <button className="link back" onClick={onBack}>
        <Icon name="left" size={20} /> Modules
      </button>
      <header className="nav-header">
        <div style={{ minWidth: 0 }}>
          <span className="eyebrow" style={{ color: m.color }}>
            {m.code} · {m.credits} credit{m.credits === 1 ? '' : 's'}
          </span>
          <h1 className="t-large">{m.name}</h1>
        </div>
        <button className="btn btn-small" onClick={() => setEditing(true)}>
          <Icon name="edit" size={16} /> Edit
        </button>
      </header>

      <div className="stats-grid">
        <div className="stack" style={{ gap: 32 }}>
          <section className="panel stat-hero" aria-label="Current grade">
            <div className="stat-head">
              <div className="stack" style={{ gap: 4 }}>
                <span className="stat-caption">Current</span>
                <span className="stat-big">
                  {s.current == null ? '—' : fmtPct(s.current)}
                  {s.current != null && <small>%</small>}
                </span>
              </div>
              <span className="grade-pill" style={{ background: m.color + '24', color: m.color }}>
                {s.current == null ? 'No marks yet' : gradeFor(s.current).grade}
              </span>
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <ProgressBar value={s.gradedWeight / 100} color={m.color} />
              <span className="t-foot muted num">
                Secured {fmtPct(s.earned)} of {fmtPct(s.gradedWeight)} marks graded so far · {fmtPct(Math.max(0, 100 - s.gradedWeight))}% to go
              </span>
            </div>
            {s.totalWeight !== 100 && (
              <p className="notice">
                <Icon name="info" size={16} />
                Weightages add up to {fmtPct(s.totalWeight)}%, not 100%. Check your module guide.
              </p>
            )}
          </section>

          <Group title="Assessments" footer={`Weightage total ${fmtPct(s.totalWeight)}%. Scores are entered as marks, e.g. 34 / 50.`}>
            {m.assessments.map((a) => {
              const info = typeInfo(a.type);
              const pct = a.score != null && a.outOf > 0 ? (a.score / a.outOf) * 100 : null;
              return (
                <button key={a.id} className="cell inset-icon" onClick={() => setAssessment(a)}>
                  <span className="cell-icon" style={{ background: 'var(--fill)' }} aria-hidden="true">
                    {info.icon}
                  </span>
                  <span className="cell-label">
                    <span className="truncate">{a.name}</span>
                    <span className="t-foot">
                      {info.label}
                      {a.due && ` · ${a.score == null && a.due >= today ? 'Due ' + dueLabel(a.due, today) : parseDay(a.due).toLocaleDateString([], { day: 'numeric', month: 'short' })}`}
                    </span>
                  </span>
                  <span className="cell-value assess-score">
                    <span className="weight-pill">{fmtPct(a.weight)}%</span>
                    <span className="num">{a.score == null ? '—' : `${a.score}/${a.outOf}`}</span>
                    {pct != null && <span className="t-foot">{fmtPct(pct)}%</span>}
                  </span>
                </button>
              );
            })}
            <button className="cell action" onClick={() => setAssessment('new')}>
              <Icon name="plus" size={18} /> Add Assessment
            </button>
          </Group>
        </div>

        <div className="stack" style={{ gap: 32 }}>
          <Group title="What You Need" footer="Average needed across the remaining (ungraded) weightage.">
            {TARGETS.map((g) => {
              const n = neededFor(m, TARGET_MIN[g]);
              const done = s.earned >= TARGET_MIN[g];
              const text = done ? 'Secured' : n == null ? 'Final' : n > 100 ? 'Out of reach' : fmtPct(Math.max(0, n)) + '%';
              return (
                <div key={g} className="cell">
                  <span className="grade-letter">{g}</span>
                  <span className="cell-label">
                    <span>{TARGET_MIN[g]}% or more</span>
                  </span>
                  <span className={'cell-value' + (done ? ' good' : n != null && n > 100 ? ' bad' : '')}>{text}</span>
                </div>
              );
            })}
          </Group>

          <Group title="Study" footer={subject ? `Timer time is logged to the “${subject.name}” subject.` : 'Creates a study subject for this module so its time shows in your stats.'}>
            <button className="cell action" onClick={study}>
              <Icon name="play" size={18} fill /> {state.active ? 'Open Timer' : `Study ${m.code}`}
            </button>
          </Group>

          <Group>
            <button className="cell destructive" onClick={remove}>
              Delete Module
            </button>
          </Group>
        </div>
      </div>

      {editing && <ModuleEditor module={m} onClose={() => setEditing(false)} />}
      {assessment && <AssessmentEditor module={m} a={assessment === 'new' ? null : assessment} onClose={() => setAssessment(null)} />}
    </div>
  );
}

function ModuleEditor({ module, onClose }: { module: Module | null; onClose: () => void }) {
  const { state, update, toast } = useStore();
  const [code, setCode] = useState(module?.code ?? '');
  const [name, setName] = useState(module?.name ?? '');
  const [credits, setCredits] = useState(String(module?.credits ?? 4));
  const [color, setColor] = useState(module?.color ?? COLORS[(state.modules.length * 5 + 6) % COLORS.length]);
  const c = Number(credits);
  const valid = code.trim() && name.trim() && Number.isFinite(c) && c >= 0 && c <= 40;
  const save = () => {
    if (!valid) return;
    const fields = { code: code.trim().toUpperCase(), name: name.trim(), credits: c, color };
    if (module) update((s) => ({ ...s, modules: s.modules.map((x) => (x.id === module.id ? { ...x, ...fields } : x)) }));
    else update((s) => ({ ...s, modules: [...s.modules, { id: uid(), subjectId: null, assessments: [], ...fields }] }));
    toast(module ? 'Module updated' : `Added ${fields.code}`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={module ? 'Edit Module' : 'New Module'}>
      <form
        className="stack"
        style={{ gap: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="form-2">
          <label className="field">
            Code
            <input className="input" maxLength={12} placeholder="e.g. CS1101" value={code} onChange={(e) => setCode(e.target.value)} required />
          </label>
          <label className="field">
            Credits
            <input className="input" type="number" inputMode="decimal" min={0} max={40} step={0.5} value={credits} onChange={(e) => setCredits(e.target.value)} required />
          </label>
        </div>
        <label className="field">
          Name
          <input className="input" maxLength={60} placeholder="e.g. Programming Fundamentals" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <fieldset>
          <legend>Colour</legend>
          <div className="swatches">
            {COLORS.map((x) => (
              <button type="button" key={x} className="swatch" style={{ background: x }} aria-label={x} aria-pressed={x === color} onClick={() => setColor(x)}>
                {x === color && <Icon name="check" size={14} />}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid}>
          {module ? 'Save' : 'Add Module'}
        </button>
      </form>
    </Modal>
  );
}

function AssessmentEditor({ module, a, onClose }: { module: Module; a: Assessment | null; onClose: () => void }) {
  const { update, toast } = useStore();
  const [name, setName] = useState(a?.name ?? '');
  const [type, setType] = useState<AssessmentType>(a?.type ?? 'test');
  const [weight, setWeight] = useState(a ? String(a.weight) : '');
  const [score, setScore] = useState(a?.score != null ? String(a.score) : '');
  const [outOf, setOutOf] = useState(String(a?.outOf ?? 100));
  const [due, setDue] = useState(a?.due ?? '');
  const w = Number(weight);
  const o = Number(outOf);
  const sc = score.trim() === '' ? null : Number(score);
  const otherWeight = module.assessments.filter((x) => x.id !== a?.id).reduce((t, x) => t + x.weight, 0);
  const err =
    !(w > 0 && w <= 100) ? 'Weightage must be between 0 and 100%.'
    : !(o > 0) ? 'Total marks must be more than 0.'
    : sc != null && !(sc >= 0 && sc <= o) ? `Score must be between 0 and ${o}.`
    : null;
  const valid = name.trim() && weight !== '' && !err;

  const setAssessments = (fn: (list: Assessment[]) => Assessment[]) =>
    update((s) => ({ ...s, modules: s.modules.map((x) => (x.id === module.id ? { ...x, assessments: fn(x.assessments) } : x)) }));

  const save = () => {
    if (!valid) return;
    const next: Assessment = { id: a?.id ?? uid(), name: name.trim(), type, weight: w, score: sc, outOf: o, due: due || null };
    setAssessments((list) => (a ? list.map((x) => (x.id === a.id ? next : x)) : [...list, next]));
    toast(a ? 'Saved' : `Added ${next.name}`);
    onClose();
  };
  const remove = () => {
    if (!a || !confirm(`Delete ${a.name}?`)) return;
    setAssessments((list) => list.filter((x) => x.id !== a.id));
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={a ? 'Edit Assessment' : 'New Assessment'}>
      <form
        className="stack"
        style={{ gap: 20 }}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="field">
          Name
          <input className="input" maxLength={60} placeholder="e.g. Mid-Semester Test" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <div className="form-2">
          <label className="field">
            Type
            <select className="input" value={type} onChange={(e) => setType(e.target.value as AssessmentType)}>
              {ASSESSMENT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.icon} {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Weightage %
            <input className="input" type="number" inputMode="decimal" min={0} max={100} step="any" placeholder={String(Math.max(0, 100 - otherWeight))} value={weight} onChange={(e) => setWeight(e.target.value)} required />
          </label>
        </div>
        <div className="form-2">
          <label className="field">
            Score (optional)
            <input className="input" type="number" inputMode="decimal" min={0} step="any" value={score} onChange={(e) => setScore(e.target.value)} />
          </label>
          <label className="field">
            Out of
            <input className="input" type="number" inputMode="decimal" min={0} step="any" value={outOf} onChange={(e) => setOutOf(e.target.value)} required />
          </label>
        </div>
        <label className="field">
          Due date
          <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        {weight !== '' && err ? (
          <p className="error-text">{err}</p>
        ) : (
          w > 0 && otherWeight + w > 100 && <p className="error-text">This brings the module to {fmtPct(otherWeight + w)}% total.</p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid}>
          {a ? 'Save' : 'Add Assessment'}
        </button>
        {a && (
          <button type="button" className="btn btn-block" style={{ color: 'var(--red)' }} onClick={remove}>
            Delete Assessment
          </button>
        )}
      </form>
    </Modal>
  );
}
