import { CodeTestCase, TrackFinalExam, TrackWeek } from './curriculum';
import { LanguageId } from './user';

export type UserRole = 'student' | 'teacher' | 'admin';

export interface RoleDoc {
  uid: string;
  role: UserRole;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface TeacherRequestDoc {
  uid: string;
  fullName: string;
  university: string;
  faculty: string;
  workEmail: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MistakeSourceType = 'lesson' | 'test' | 'arena' | 'playground' | 'assignment';

export type NormalizedErrorType =
  | 'SyntaxError'
  | 'NameError'
  | 'TypeError'
  | 'IndexError'
  | 'KeyError'
  | 'IndentationError'
  | 'ValueError'
  | 'ZeroDivisionError'
  | 'LogicError'
  | 'OffByOne'
  | 'TimeoutError'
  | 'SQLSyntax'
  | 'WrongJoin'
  | 'UndefinedReference'
  | 'HintNeeded'
  | 'MCQConceptGap';

export interface MistakeEntry {
  id: string;
  uid: string;
  language: LanguageId;
  sourceType: MistakeSourceType;
  lessonId?: string;
  taskId?: string;
  concepts: string[];
  errorType: NormalizedErrorType;
  errorMessage: string;
  codeSnippet: string;
  fixed: boolean;
  occurrences: number;
  reviewInterval: number;
  reviewEase: number;
  reviewReps: number;
  nextReviewAt: string;
  lastReviewedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassRoomDoc {
  id: string;
  ownerId: string;
  ownerName: string;
  coTeacherIds: string[];
  name: string;
  course: string;
  university?: string;
  semester?: string;
  language: LanguageId;
  trackId?: string;
  joinCode: string;
  archived?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassInviteDoc {
  joinCode: string;
  classId: string;
  ownerId: string;
  ownerName?: string;
  name: string;
  course: string;
  university?: string;
  semester?: string;
  language: LanguageId;
  active: boolean;
  updatedAt?: unknown;
}

export interface StudentClassSummary {
  totalXp: number;
  langXp: number;
  level: number;
  completedLessonsCount: number;
  completedLessons: string[];
  levelScores: Record<string, number>;
  solvedArenaCount: number;
  streak: number;
  lastActiveDate: string;
  todayMinutes: number;
  topErrors: Array<{ errorType: string; count: number }>;
  totalMistakesCount: number;
  fixedMistakesCount: number;
  avgScore?: number;
  stuckLessonId?: string;
}

export interface ClassMemberDoc {
  uid: string;
  classId: string;
  displayName: string;
  studentCode?: string;
  consent: boolean;
  isDemo?: boolean;
  summary: StudentClassSummary;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassAnnouncementDoc {
  id: string;
  classId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  createdAt?: unknown;
}

export type AssignmentKind = 'lesson' | 'level_test' | 'arena_task' | 'custom_task' | 'exam';
export type LatePolicy = 'allow_late' | 'no_late' | 'penalty_20';

export interface CustomTaskConfig {
  title: string;
  statement: string;
  starterCode: string;
  solutionCode?: string;
  setupSql?: string;
  tests: CodeTestCase[];
  difficulty: 'easy' | 'medium' | 'hard';
  hints: string[];
}

export interface ExamConfig {
  durationMin: number;
  shuffleQuestions: boolean;
  disableCopyPaste: boolean;
  logTabSwitches: boolean;
}

export interface AssignmentDoc {
  id: string;
  classId: string;
  authorId: string;
  title: string;
  description?: string;
  kind: AssignmentKind;
  language: LanguageId;
  refId?: string;
  customTask?: CustomTaskConfig | null;
  examConfig?: ExamConfig | null;
  targetAll: boolean;
  targetStudentIds?: string[];
  dueDate: string;
  maxAttempts: number;
  latePolicy: LatePolicy;
  showSolutionAfterDue: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubmissionHistoryEntry {
  attempt: number;
  code: string;
  score: number;
  passed: boolean;
  timestamp: string;
}

export interface SubmissionDoc {
  id: string;
  assignmentId: string;
  classId: string;
  studentUid: string;
  studentName: string;
  language: LanguageId;
  code: string;
  attemptsCount: number;
  autoScore: number;
  finalScore: number;
  overrideScore?: number | null;
  passed: boolean;
  teacherComment?: string;
  history?: SubmissionHistoryEntry[];
  tabSwitches?: number;
  status: 'in_progress' | 'submitted' | 'graded';
  submittedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentNudgeDoc {
  id: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  studentUid: string;
  title: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
}

export interface TeacherTrackDoc {
  id: string;
  ownerId: string;
  baseTrackId?: string;
  title: string;
  courseName: string;
  language: LanguageId;
  description?: string;
  releaseMode: 'all_at_once' | 'weekly';
  startDate?: string;
  unlockedWeeks?: number[];
  weeks: TrackWeek[];
  finalExam?: TrackFinalExam | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type IcpcVerdict = 'AC' | 'WA' | 'TLE' | 'RE' | 'CE';

export interface IcpcProblem {
  id: string;
  code: string; // e.g. 'A', 'B', 'C', 'D', 'E'
  title: string;
  titleEn: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitMs: number;
  statementAr: string;
  statementEn: string;
  inputFormatAr: string;
  inputFormatEn: string;
  outputFormatAr: string;
  outputFormatEn: string;
  samples: Array<{ stdin: string; expectedStdout: string; noteAr?: string; noteEn?: string }>;
  hiddenTests: Array<{ stdin: string; expectedStdout: string }>;
  starterCode: Partial<Record<LanguageId, string>>;
  tags: string[];
}

export interface IcpcTeamDoc {
  id: string;
  name: string;
  university?: string;
  joinCode: string;
  captainUid: string;
  memberUids: string[];
  memberNames: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IcpcTeamInviteDoc {
  joinCode: string;
  teamId: string;
  teamName: string;
  captainUid: string;
  updatedAt?: unknown;
}

export interface IcpcContestDoc {
  id: string;
  title: string;
  titleEn?: string;
  description?: string;
  authorId: string;
  startTime: string;
  durationMin: number;
  problemIds: string[];
  isPublic: boolean;
  createdAt?: unknown;
}

export interface IcpcSubmissionDoc {
  id: string;
  contestId: string;
  teamId: string;
  teamName: string;
  problemId: string;
  submitterUid: string;
  language: LanguageId;
  verdict: IcpcVerdict;
  submittedAtMin: number;
  penaltyMinutes: number;
  isScoreboardEntry: boolean;
  createdAt?: unknown;
}
