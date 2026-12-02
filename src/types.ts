/** A [start, end] pair of epoch milliseconds. */
export type Segment = [number, number];

export type Subject = { id: string; name: string; color: string; icon: string };

/** One sitting: start → finish, excluding breaks (each run between pauses is a segment). */
export type Session = { id: string; subjectId: string; segments: Segment[] };

export type ActiveSession = {
  subjectId: string;
  segments: Segment[];
  runningSince: number | null;
  breakSince: number | null;
  breakTargetMin: number | null;
  /** Pomodoro mode: focus runs auto-pause into a break (lengths from settings.pomodoro). */
  pomodoro?: boolean;
};

export type Group = {
  id: string;
  name: string;
  code: string;
  goalMin: number;
  /** Demo groups are bundled locally and their members are simulated. */
  demo: boolean;
  createdAt: number;
};

export type AssessmentType = 'test' | 'quiz' | 'assignment' | 'project' | 'presentation' | 'lab' | 'exam' | 'participation' | 'other';

export type Assessment = {
  id: string;
  name: string;
  type: AssessmentType;
  /** Share of the module grade, in percent. */
  weight: number;
  /** Marks obtained and maximum; null until graded. */
  score: number | null;
  outOf: number;
  /** Day key (YYYY-MM-DD) or null. */
  due: string | null;
};

export type Module = {
  id: string;
  code: string;
  name: string;
  credits: number;
  color: string;
  /** Study subject that tracks timer time for this module. */
  subjectId: string | null;
  assessments: Assessment[];
};

export type Todo = { id: string; text: string; done: boolean; moduleId: string | null; due: string | null; createdAt: number };

/** A weekly class. day: 0 = Monday … 6 = Sunday; times are "HH:MM". */
export type ClassSlot = {
  id: string;
  moduleId: string | null;
  title: string;
  kind: string;
  day: number;
  start: string;
  end: string;
  location: string;
  lecturer: string;
};

/** A finished semester, recorded by final letter grade. */
export type PastSemester = { id: string; name: string; modules: { id: string; code: string; credits: number; grade: string }[] };

export type Theme = 'system' | 'light' | 'dark';

export type State = {
  version: 1;
  profile: { name: string; avatar: string; avatarColor: string; photo: string | null; defaultSubjectId: string | null };
  subjects: Subject[];
  sessions: Session[];
  active: ActiveSession | null;
  goals: { dailyMin: number; weeklyMin: number; gpaTarget: number | null };
  settings: {
    theme: Theme;
    reminderEnabled: boolean;
    reminderTime: string;
    notifyGoal: boolean;
    pomodoro: { focusMin: number; breakMin: number; longBreakMin: number; longEvery: number };
  };
  groups: Group[];
  modules: Module[];
  todos: Todo[];
  timetable: ClassSlot[];
  semesters: PastSemester[];
  meta: { goalNotifiedDay: string | null; reminderDay: string | null; weeklyNotifiedWeek: string | null };
};
