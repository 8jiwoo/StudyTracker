import type { Assessment, AssessmentType, Module } from '../types.ts';

/**
 * Singapore polytechnic grading (common scheme across SP, NP, TP, RP, NYP).
 * shortcut: one fixed scale; make it a setting if a school's bands differ.
 */
export const GRADE_SCALE = [
  { grade: 'A', min: 80, point: 4.0 },
  { grade: 'B+', min: 70, point: 3.5 },
  { grade: 'B', min: 60, point: 3.0 },
  { grade: 'C+', min: 55, point: 2.5 },
  { grade: 'C', min: 50, point: 2.0 },
  { grade: 'D+', min: 45, point: 1.5 },
  { grade: 'D', min: 40, point: 1.0 },
  { grade: 'F', min: 0, point: 0 },
] as const;

export const ASSESSMENT_TYPES: { value: AssessmentType; label: string; icon: string }[] = [
  { value: 'test', label: 'Test', icon: '📝' },
  { value: 'quiz', label: 'Quiz', icon: '❓' },
  { value: 'assignment', label: 'Assignment', icon: '📄' },
  { value: 'project', label: 'Project', icon: '🧩' },
  { value: 'presentation', label: 'Presentation', icon: '🎤' },
  { value: 'lab', label: 'Lab / Practical', icon: '🔬' },
  { value: 'exam', label: 'Exam', icon: '🏛️' },
  { value: 'participation', label: 'Participation', icon: '🙋' },
  { value: 'other', label: 'Other', icon: '📌' },
];

export const typeInfo = (t: AssessmentType) => ASSESSMENT_TYPES.find((x) => x.value === t) ?? ASSESSMENT_TYPES[ASSESSMENT_TYPES.length - 1];

export function gradeFor(percent: number) {
  return GRADE_SCALE.find((g) => percent >= g.min) ?? GRADE_SCALE[GRADE_SCALE.length - 1];
}

const graded = (a: Assessment) => a.score != null && a.outOf > 0;

export type ModuleStats = {
  /** Sum of all component weights (should be 100). */
  totalWeight: number;
  /** Weight of components that have a score. */
  gradedWeight: number;
  /** Module percent points already secured, e.g. 32.5 of 100. */
  earned: number;
  /** Average % across graded work, weighted; null when nothing is graded. */
  current: number | null;
};

export function moduleStats(m: Module): ModuleStats {
  let totalWeight = 0;
  let gradedWeight = 0;
  let earned = 0;
  for (const a of m.assessments) {
    totalWeight += a.weight;
    if (graded(a)) {
      gradedWeight += a.weight;
      earned += a.weight * Math.min(1, a.score! / a.outOf);
    }
  }
  return { totalWeight, gradedWeight, earned, current: gradedWeight > 0 ? (earned / gradedWeight) * 100 : null };
}

/**
 * Average % needed on the remaining (ungraded) work to finish the module at `target` %.
 * null: nothing left to grade. >100: out of reach. <=0: already secured.
 */
export function neededFor(m: Module, target: number): number | null {
  const s = moduleStats(m);
  const remaining = Math.max(100, s.totalWeight) - s.gradedWeight;
  if (remaining <= 0) return null;
  return ((target - s.earned) / remaining) * 100;
}

/** Credit-weighted GPA over modules that have graded work. */
export function projectedGpa(modules: Module[]): { gpa: number | null; credits: number } {
  let points = 0;
  let credits = 0;
  for (const m of modules) {
    const c = moduleStats(m).current;
    if (c == null || m.credits <= 0) continue;
    points += gradeFor(c).point * m.credits;
    credits += m.credits;
  }
  return { gpa: credits ? points / credits : null, credits };
}

export const fmtPct = (n: number) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');

export const pointFor = (grade: string) => GRADE_SCALE.find((g) => g.grade === grade)?.point ?? 0;

/** Credit-weighted GPA of letter-graded rows. */
export function gpaOf(rows: { credits: number; grade: string }[]) {
  let points = 0;
  let credits = 0;
  for (const r of rows) {
    if (!(r.credits > 0)) continue;
    points += pointFor(r.grade) * r.credits;
    credits += r.credits;
  }
  return { gpa: credits ? points / credits : null, points, credits };
}

/**
 * GPA needed this semester (over `semCredits`) for the cumulative GPA to reach `target`.
 * null when there are no credits this semester.
 */
export function neededSemGpa(pastPoints: number, pastCredits: number, semCredits: number, target: number): number | null {
  if (!(semCredits > 0)) return null;
  return (target * (pastCredits + semCredits) - pastPoints) / semCredits;
}
