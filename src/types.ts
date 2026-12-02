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

export type Theme = 'system' | 'light' | 'dark';

export type State = {
  version: 1;
  profile: { name: string; avatar: string; avatarColor: string; photo: string | null; defaultSubjectId: string | null };
  subjects: Subject[];
  sessions: Session[];
  active: ActiveSession | null;
  goals: { dailyMin: number; weeklyMin: number };
  settings: { theme: Theme; reminderEnabled: boolean; reminderTime: string; notifyGoal: boolean };
  groups: Group[];
  meta: { goalNotifiedDay: string | null; reminderDay: string | null; weeklyNotifiedWeek: string | null };
};
