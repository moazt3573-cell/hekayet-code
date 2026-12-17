import { BotMood, SpeakerRole } from './curriculum';

export type IcpcLang = 'cpp' | 'java' | 'python';

export type IcpcTrackId =
  | 'foundations'
  | 'core_algorithms'
  | 'contest_skills'
  | 'team_ready';

export type IcpcPathwayStage =
  | 'university'
  | 'national'
  | 'regional'
  | 'finals';

export type IcpcTag =
  | 'io'
  | 'overflow'
  | 'complexity'
  | 'arrays'
  | 'strings'
  | 'sorting'
  | 'simulation'
  | 'math'
  | 'number-theory'
  | 'brute-force'
  | 'binary-search'
  | 'two-pointers'
  | 'prefix-sum'
  | 'greedy'
  | 'stack-queue'
  | 'hashing'
  | 'backtracking'
  | 'bitmasks'
  | 'graphs'
  | 'shortest-paths'
  | 'dsu'
  | 'trees'
  | 'dp'
  | 'seg-tree'
  | 'geometry'
  | 'stress-testing'
  | 'contest-strategy'
  | 'teamwork';

export interface IcpcStoryMessage {
  type: 'msg';
  who: SpeakerRole;
  mood: BotMood;
  textAr: string;
  textEn: string;
  codeSnippet?: string;
}

export interface IcpcStoryDebugQuiz {
  type: 'debug_mcq';
  questionAr: string;
  questionEn: string;
  code?: string;
  optionsAr: string[];
  optionsEn: string[];
  correctIndex: number;
  explanationAr: string;
  explanationEn: string;
}

export type IcpcStoryStep = IcpcStoryMessage | IcpcStoryDebugQuiz;

export interface IcpcUnitQuizQuestion {
  id: string;
  questionAr: string;
  questionEn: string;
  code?: string;
  optionsAr: string[];
  optionsEn: string[];
  correctIndex: number;
  explanationAr: string;
  explanationEn: string;
}

export interface IcpcUnit {
  id: string;
  trackId: IcpcTrackId;
  order: number;
  titleAr: string;
  titleEn: string;
  storyHookAr: string;
  storyHookEn: string;
  concepts: string[];
  problemIdeasAr: string[];
  problemIdeasEn: string[];
  tags: IcpcTag[];
  estMinutes: number;
  storySteps: IcpcStoryStep[];
  problemIds: string[];
  quiz: IcpcUnitQuizQuestion[];
  editorialAr: string;
  editorialEn: string;
}

export interface IcpcTrackMeta {
  id: IcpcTrackId;
  order: number;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  pathwayStage: IcpcPathwayStage;
  targetRatingMin: number;
  targetRatingMax: number;
}

export interface IcpcStudyWeek {
  week: number;
  titleAr: string;
  titleEn: string;
  unitIds: string[];
  targetProblems: number;
  mockMode?: string;
}

export interface IcpcStudyPlan {
  id: 'plan_8w' | 'plan_16w';
  weeksCount: number;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  weeks: IcpcStudyWeek[];
}

export interface IcpcCurriculumData {
  version: string;
  tracks: IcpcTrackMeta[];
  units: IcpcUnit[];
  studyPlans: IcpcStudyPlan[];
}

export interface IcpcSampleCase {
  stdin: string;
  expectedStdout: string;
  noteAr?: string;
  noteEn?: string;
}

export interface IcpcBankProblem {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  trackId: IcpcTrackId;
  unitId?: string;
  contestSetId?: string;
  rating: number;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitMs: number;
  memoryLimitMb: number;
  tags: IcpcTag[];
  statementAr: string;
  statementEn: string;
  inputFormatAr: string;
  inputFormatEn: string;
  outputFormatAr: string;
  outputFormatEn: string;
  constraintsAr: string;
  constraintsEn: string;
  samples: IcpcSampleCase[];
  starterCode: Record<IcpcLang, string>;
  editorialAr: string;
  editorialEn: string;
  solutionCodeCpp: string;
  solutionCodePython: string;
  recommendedLangNoteAr?: string;
  recommendedLangNoteEn?: string;
  requiresCppOrJava?: boolean;
}

export interface IcpcMockContestSet {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  durationMin: number;
  freezeLastMin: number;
  difficultyLabelAr: string;
  difficultyLabelEn: string;
  problemIds: string[];
  ghostTeams: Array<{
    teamName: string;
    university: string;
    events: Array<{ problemId: string; minute: number; verdict: 'AC' | 'WA' | 'TLE' }>;
  }>;
}

export interface IcpcPlacementQuestion {
  id: string;
  category: 'fluency' | 'complexity' | 'ds' | 'io_problem';
  difficulty: 1 | 2 | 3 | 4;
  promptAr: string;
  promptEn: string;
  code?: string;
  optionsAr?: string[];
  optionsEn?: string[];
  correctIndex?: number;
  ioProblem?: {
    samples: IcpcSampleCase[];
    expectedRegex?: string;
    starterPython: string;
    expectedOutputs: string[];
  };
  explanationAr: string;
  explanationEn: string;
}

export interface IcpcPlacementResult {
  score: number;
  maxScore: number;
  placedTrack: IcpcTrackId;
  takenAt: string;
  skippedToFoundations?: boolean;
}

export interface IcpcRatingPoint {
  date: string;
  rating: number;
  delta: number;
  label: string;
}

export interface IcpcProblemAttemptState {
  solved: boolean;
  attempts: number;
  wrongTriesBeforeAc: number;
  solvedAt?: string;
  bestVerdict?: 'AC' | 'WA' | 'TLE' | 'RE' | 'CE';
}

export interface IcpcTagStat {
  solved: number;
  attempts: number;
  wrongCount: number;
}

export interface IcpcAcademyProgress {
  uid: string;
  preferredLang: IcpcLang;
  currentTrack: IcpcTrackId;
  pathwayStage: IcpcPathwayStage;
  rating: number;
  trainingXp: number;
  streakDays: number;
  lastTrainedDate: string;
  firstTryStreak: number;
  bestFirstTryStreak: number;
  placement?: IcpcPlacementResult;
  completedUnitIds: string[];
  passedQuizUnitIds: string[];
  problemStates: Record<string, IcpcProblemAttemptState>;
  tagStats: Partial<Record<IcpcTag, IcpcTagStat>>;
  ratingHistory: IcpcRatingPoint[];
  icpcBadges: string[];
  activeStudyPlanId: 'plan_8w' | 'plan_16w';
  completedPlanWeeks: number[];
  upsolveQueue: string[];
  updatedAt?: string;
}

export type IcpcContestMode =
  | 'solo'
  | 'team_one_pc'
  | 'full_5h'
  | 'sprint_2h'
  | 'virtual_replay';

export interface IcpcClarification {
  id: string;
  contestId: string;
  problemId: string;
  authorUid: string;
  authorName: string;
  question: string;
  answer?: string;
  answeredBy?: string;
  createdAt: string;
}

export interface IcpcContestSession {
  id: string;
  contestSetId: string;
  titleAr: string;
  titleEn: string;
  mode: IcpcContestMode;
  teamId?: string;
  teamName?: string;
  startTimeMs: number;
  durationMin: number;
  freezeLastMin: number;
  revealedFreeze?: boolean;
  tabSwitches: number;
  finished?: boolean;
  finishedAtMs?: number;
}

export interface IcpcScoreboardProblemCell {
  solved: boolean;
  frozenPending?: boolean;
  wrongTries: number;
  solveMin?: number;
  isFirstSolve?: boolean;
}

export interface IcpcScoreboardRow {
  teamId: string;
  teamName: string;
  university?: string;
  isGhost?: boolean;
  solved: number;
  penalty: number;
  lastAcMin: number;
  problems: Record<string, IcpcScoreboardProblemCell>;
}

export interface IcpcPostMortem {
  contestId: string;
  titleAr: string;
  titleEn: string;
  mode: IcpcContestMode;
  solvedIds: string[];
  missedIds: string[];
  totalWrongAttempts: number;
  penaltyMinutes: number;
  timePerProblem: Array<{ problemId: string; code: string; minutes: number; wrongTries: number; solved: boolean }>;
  weakTagsToStudy: IcpcTag[];
  upsolveIds: string[];
  generatedAt: string;
}

export type IcpcTeamSeatRole = 'reader' | 'typist' | 'debugger';

export interface IcpcTeamChatMsg {
  id: string;
  uid: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface IcpcTeamWorkspaceDoc {
  teamId: string;
  keyboardHolderUid: string;
  keyboardHolderName: string;
  rolesByUid: Record<string, IcpcTeamSeatRole>;
  activeProblemId: string;
  activeLanguage: IcpcLang;
  sharedCode: string;
  whiteboardNotes: string;
  chatMessages: IcpcTeamChatMsg[];
  updatedAt?: unknown;
}

export type IcpcEventKind =
  | 'weekly_sprint'
  | 'monthly_mock'
  | 'bootcamp_week'
  | 'uni_qualifier'
  | 'external_official';

export interface IcpcAcademyEventDoc {
  id: string;
  kind: IcpcEventKind;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  date: string;
  durationMin: number;
  contestSetId?: string;
  locationOrLink?: string;
  sourceLabel?: string;
  isExternalOfficial?: boolean;
  registeredUids: string[];
  registeredTeamIds: string[];
  authorId: string;
  createdAt?: unknown;
}

export interface IcpcTrdSnippet {
  id: string;
  category: string;
  title: string;
  language: IcpcLang;
  complexity: string;
  notes: string;
  code: string;
}

export interface IcpcCoachGroupDoc {
  id: string;
  coachUid: string;
  coachName: string;
  name: string;
  university: string;
  joinCode: string;
  assignedContestSetIds: string[];
  assignedProblemIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IcpcCoachMemberDoc {
  uid: string;
  groupId: string;
  displayName: string;
  consent: boolean;
  rating: number;
  trainingXp: number;
  solvedCount: number;
  streakDays: number;
  currentTrack: IcpcTrackId;
  pathwayStage: IcpcPathwayStage;
  strongTags: IcpcTag[];
  weakTags: IcpcTag[];
  tagScores: Partial<Record<IcpcTag, number>>;
  contestCount: number;
  avgSolveRate: number;
  updatedAt?: unknown;
}

export interface IcpcBalancedTeamSuggestion {
  teamLabel: string;
  members: IcpcCoachMemberDoc[];
  complementarityReasonAr: string;
  complementarityReasonEn: string;
  coverageScore: number;
}

export interface IcpcProblemPostDoc {
  id: string;
  problemId: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  approachTag: string;
  createdAt?: unknown;
}
