import { LanguageId } from './user';

export type BotMood =
  | 'happy'
  | 'confused'
  | 'shocked'
  | 'proud'
  | 'thinking'
  | 'celebrating';

export type SpeakerRole = 'teacher' | 'student';

export type RunnerType = 'pyodide' | 'js_worker' | 'html_iframe' | 'sql_wasm' | 'remote';
export type EditorMode =
  | 'python'
  | 'javascript'
  | 'html'
  | 'css'
  | 'sql'
  | 'cpp'
  | 'java'
  | 'csharp';

export interface LanguageRegistryEntry {
  id: LanguageId;
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  icon: string;
  color: string;
  runnerType: RunnerType;
  editorMode: EditorMode;
  fileExtension: string;
  totalLevels: number;
  status: 'active' | 'coming_soon';
}

export interface DomAssertion {
  selector: string;
  exists?: boolean;
  count?: number;
  textIncludes?: string;
  styleProp?: string;
  styleEquals?: string;
  description?: string;
}

export interface SqlAssertion {
  expectedColumns?: string[];
  expectedRows: Array<Array<string | number | null>>;
  orderSensitive?: boolean;
  description?: string;
}

export interface CodeTestCase {
  stdin?: string;
  expectedStdout?: string;
  assertion?: string;
  domAssertions?: DomAssertion[];
  sqlAssertion?: SqlAssertion;
  description?: string;
}

export interface MsgStep {
  type: 'msg';
  who: SpeakerRole;
  text: string;
  mood: BotMood;
  codeSnippet?: string;
}

export interface CodeChallengeStep {
  type: 'code_challenge';
  title?: string;
  prompt: string;
  starterCode: string;
  solutionCode: string;
  setupSql?: string;
  tests: CodeTestCase[];
  hints: [string, string, string];
  successMsgs: string[];
  failMsgs: string[];
}

export interface McqStep {
  type: 'mcq';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PredictOutputStep {
  type: 'predict_output';
  code: string;
  expected: string;
  explanation: string;
}

export interface KokoRepeatsMistakeStep {
  type: 'koko_repeats_mistake';
  concept: string;
  sirajIntro?: string;
  fallbackStep: MsgStep | McqStep | PredictOutputStep | CodeChallengeStep;
}

export type LessonStep =
  | MsgStep
  | CodeChallengeStep
  | McqStep
  | PredictOutputStep
  | KokoRepeatsMistakeStep;

export interface LessonData {
  id: string;
  language?: LanguageId;
  level: number;
  order: number;
  title: string;
  estMinutes: number;
  concepts: string[];
  steps: LessonStep[];
}

export interface TrackWeek {
  week: number;
  title: string;
  titleEn?: string;
  topics: string[];
  lessonIds: string[];
  arenaTaskIds: string[];
  quizId?: string;
  lectureNotes?: string;
}

export interface TrackFinalExam {
  title: string;
  titleEn?: string;
  durationMin: number;
  passPercent: number;
  questionCount: number;
  lessonRefs: string[];
}

export interface CourseTrack {
  id: string;
  title: string;
  titleEn?: string;
  courseName: string;
  courseNameEn?: string;
  language: LanguageId;
  description: string;
  descriptionEn?: string;
  weeks: TrackWeek[];
  finalExam: TrackFinalExam;
}

export interface CurriculumLessonMeta {
  id: string;
  order: number;
  title: string;
  storyHook: string;
  concepts: string[];
  challengeIdea: string;
  status: 'available' | 'coming_soon';
}

export interface CurriculumLevel {
  level: number;
  titleAr: string;
  titleEn: string;
  description: string;
  badgeId: string;
  badgeTitle: string;
  status: 'available' | 'coming_soon';
  lessons: CurriculumLessonMeta[];
}

export interface CurriculumIndex {
  version: string;
  levels: CurriculumLevel[];
}

export interface TestMcqQuestion {
  id: string;
  type: 'mcq';
  question: string;
  code?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TestPredictQuestion {
  id: string;
  type: 'predict_output';
  prompt: string;
  code: string;
  expected: string;
  explanation: string;
}

export interface TestCodeQuestion {
  id: string;
  type: 'code_challenge';
  prompt: string;
  starterCode: string;
  solutionCode: string;
  setupSql?: string;
  tests: CodeTestCase[];
  explanation: string;
}

export type LevelTestQuestion =
  | TestMcqQuestion
  | TestPredictQuestion
  | TestCodeQuestion;

export interface LevelTestData {
  level: number;
  title: string;
  passPercent: number;
  questions: LevelTestQuestion[];
}

export interface PlacementQuestion {
  id: string;
  level: number;
  type: 'mcq' | 'predict_output' | 'code_challenge';
  timeLimitSec: number;
  prompt: string;
  code?: string;
  options?: string[];
  correctIndex?: number;
  expected?: string;
  starterCode?: string;
  setupSql?: string;
  tests?: CodeTestCase[];
  explanation: string;
}

export interface PlacementBankData {
  language: LanguageId;
  maxLevel: number;
  questions: PlacementQuestion[];
}

export type ArenaDifficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type ArenaCategory =
  | 'algorithms'
  | 'data_wrangling'
  | 'bug_hunt'
  | 'error_lab'
  | 'edge_cases'
  | 'production_incident'
  | 'refactor'
  | 'performance'
  | 'real_world';

export interface ArenaTask {
  id: string;
  language: LanguageId;
  title: string;
  difficulty: ArenaDifficulty;
  minLevel: number;
  category: ArenaCategory;
  tags: string[];
  scenario: string;
  sirajIntro: string;
  kokoComment: string;
  examples: Array<{ input: string; output: string; note?: string }>;
  constraints: string[];
  starterCode: string;
  solutionCode: string;
  setupSql?: string;
  visibleTests: CodeTestCase[];
  hiddenTests: CodeTestCase[];
  hints: [string, string, string];
  explanation: string;
  timeLimitMs?: number;
}
