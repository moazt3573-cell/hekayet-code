import { AccentPresetId } from '../config/brand';
import { LocaleCode } from '../i18n';

export type ThemeMode = 'dark' | 'light';
export type AutoPlaySpeed = 1 | 1.5 | 2;
export type LanguageId = 'python' | 'javascript' | 'htmlcss' | 'sql' | 'cpp' | 'java' | 'csharp';

export interface UserSettings {
  theme: ThemeMode;
  accent: AccentPresetId;
  sound: boolean;
  autoPlaySpeed: AutoPlaySpeed;
  locale: LocaleCode;
  dailyGoal: 10 | 20 | 40;
  reduceMotion: boolean;
  editorFontSize: 13 | 14 | 16;
  editorLigatures: boolean;
  editorSoftWrap: boolean;
  lowDataMode: boolean;
}

export interface PlacementRecord {
  status: 'not_taken' | 'beginner_skipped' | 'completed';
  score: number;
  placedLevel: number;
  takenAt: string | null; // ISO timestamp for 24h retake cooldown
}

export interface LanguageProgress {
  level: number;
  completedLessons: string[];
  levelScores: Record<string, number>;
  testedOutLevels: number[];
  placement: PlacementRecord;
  xp: number;
  lastLessonId: string;
  lastStepIndex: number;
  solvedArenaIds: string[];
}

export interface UserNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface UserProgressDoc {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  avatarChoice: string;
  university: string;
  universityName: string;
  faculty: string;
  year: string;
  studentCode: string;
  showOnLeaderboard: boolean;
  onboardingCompleted: boolean;
  activeLanguage: LanguageId;
  selectedLanguages: LanguageId[];
  streak: number;
  lastActiveDate: string; // YYYY-MM-DD
  todayMinutes: number;
  activityLog: Record<string, number>; // YYYY-MM-DD -> xp/activities count
  xpHistory: Array<{ date: string; xp: number }>;
  badges: string[];
  notifications: UserNotification[];
  settings: UserSettings;
  languages: Record<string, LanguageProgress>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicProfileDoc {
  uid: string;
  displayName: string;
  photoURL: string;
  universityName: string;
  showOnLeaderboard: boolean;
  totalXp: number;
  xp_python: number;
  xp_javascript: number;
  xp_htmlcss: number;
  xp_sql: number;
  xp_cpp: number;
  xp_java: number;
  weeklyXp: number;
  monthlyXp: number;
  weekKey: string;
  monthKey: string;
  rankTitle: string;
  streak: number;
  badgesCount: number;
  updatedAt?: unknown;
}

export interface BadgeDefinition {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  icon: string;
  accent: 'cyan' | 'violet' | 'magenta' | 'success' | 'warning';
}
