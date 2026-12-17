import { User } from 'firebase/auth';
import { evaluateMilestoneBadges } from '../config/badges';
import { getRankForXp } from '../config/brand';
import {
  LanguageId,
  LanguageProgress,
  PublicProfileDoc,
  UserProgressDoc,
  UserSettings,
} from '../types/user';

export const ALL_LANGUAGE_IDS: LanguageId[] = [
  'python',
  'javascript',
  'htmlcss',
  'sql',
  'cpp',
  'java',
  'csharp',
];

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayIsoDate(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function createInitialLanguageProgress(langId: LanguageId): LanguageProgress {
  return {
    level: 1,
    completedLessons: [],
    levelScores: {},
    testedOutLevels: [],
    placement: {
      status: 'not_taken',
      score: 0,
      placedLevel: 1,
      takenAt: null,
    },
    xp: 0,
    lastLessonId: '1.1',
    lastStepIndex: 0,
    solvedArenaIds: [],
  };
}

export function getDefaultSettings(): UserSettings {
  return {
    theme: 'dark',
    accent: 'cyan-violet',
    sound: false,
    autoPlaySpeed: 1,
    locale: 'ar',
    dailyGoal: 20,
    reduceMotion: false,
    editorFontSize: 14,
    editorLigatures: false,
    editorSoftWrap: true,
    lowDataMode: false,
  };
}

export function createInitialProfile(user: User, settings: UserSettings): UserProgressDoc {
  const today = getTodayIsoDate();
  return {
    uid: user.uid,
    email: (user.email || '').slice(0, 200),
    displayName: (user.displayName?.trim() || user.email?.split('@')[0] || 'متعلم حكاية كود').slice(
      0,
      120,
    ),
    photoURL: (user.photoURL || '').slice(0, 512),
    avatarChoice: user.photoURL ? 'google' : 'koko',
    university: '',
    universityName: '',
    faculty: '',
    year: '',
    studentCode: '',
    showOnLeaderboard: false,
    onboardingCompleted: false,
    activeLanguage: 'python',
    selectedLanguages: ['python'],
    streak: 0,
    lastActiveDate: today,
    todayMinutes: 0,
    activityLog: {},
    xpHistory: [],
    badges: [],
    notifications: [
      {
        id: 'welcome_1',
        title: 'أهلاً بك في حكاية كود!',
        body: 'الأستاذ سراج وكوكو مستعدين يبدأوا معاك أول حكاية برمجية.',
        createdAt: new Date().toISOString(),
        read: false,
      },
    ],
    settings,
    languages: {
      python: createInitialLanguageProgress('python'),
    },
  };
}

export function getTotalXp(doc: UserProgressDoc | null): number {
  if (!doc) return 0;
  return Object.values(doc.languages || {}).reduce((acc, lp) => acc + (lp?.xp || 0), 0);
}

export function getLanguageProgress(
  doc: UserProgressDoc | null,
  langId: LanguageId,
): LanguageProgress {
  if (!doc || !doc.languages) return createInitialLanguageProgress(langId);
  return doc.languages[langId] ?? createInitialLanguageProgress(langId);
}

export function computePeriodXp(
  xpHistory: Array<{ date: string; xp: number }>,
  daysWindow: number,
): number {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysWindow);
  const cutoffIso = cutoff.toISOString().slice(0, 10);
  return (xpHistory || [])
    .filter((entry) => entry.date >= cutoffIso)
    .reduce((sum, entry) => sum + (entry.xp || 0), 0);
}

export function addXpToProfile(
  prev: UserProgressDoc,
  langId: LanguageId,
  deltaXp: number,
  updater?: (lp: LanguageProgress) => Partial<LanguageProgress>,
): UserProgressDoc {
  const safeDelta = Math.max(0, Math.floor(deltaXp));
  const today = getTodayIsoDate();
  const prevLang = getLanguageProgress(prev, langId);
  const patch = updater ? updater(prevLang) : {};
  const nextLang: LanguageProgress = {
    ...prevLang,
    ...patch,
    xp: Math.max(prevLang.xp, prevLang.xp + safeDelta),
  };

  const nextActivity = { ...(prev.activityLog || {}) };
  if (safeDelta > 0) {
    nextActivity[today] = (nextActivity[today] || 0) + safeDelta;
  }

  const history = [...(prev.xpHistory || [])];
  if (safeDelta > 0) {
    const existingIdx = history.findIndex((h) => h.date === today);
    if (existingIdx >= 0) {
      history[existingIdx] = { date: today, xp: history[existingIdx].xp + safeDelta };
    } else {
      history.push({ date: today, xp: safeDelta });
    }
  }

  // Keep rolling 60 days
  const trimmedHistory = history.slice(-60);

  const updatedDoc: UserProgressDoc = {
    ...prev,
    activityLog: nextActivity,
    xpHistory: trimmedHistory,
    todayMinutes:
      prev.lastActiveDate === today
        ? Math.min(1440, (prev.todayMinutes || 0) + (safeDelta > 0 ? 3 : 0))
        : safeDelta > 0
        ? 3
        : 0,
    lastActiveDate: today,
    languages: {
      ...prev.languages,
      [langId]: nextLang,
    },
  };

  return {
    ...updatedDoc,
    badges: evaluateMilestoneBadges(updatedDoc),
  };
}

export function sanitizeUserProgressForSave(
  docToSave: UserProgressDoc,
  user: User,
): Omit<UserProgressDoc, 'createdAt' | 'updatedAt'> {
  const sanitizedLanguages: Record<string, LanguageProgress> = {};
  for (const [k, v] of Object.entries(docToSave.languages || {})) {
    if (!v) continue;
    sanitizedLanguages[k] = {
      level: Math.max(1, Math.min(12, Math.floor(v.level || 1))),
      completedLessons: Array.from(new Set(v.completedLessons || [])).slice(0, 150),
      levelScores: v.levelScores || {},
      testedOutLevels: Array.from(new Set(v.testedOutLevels || [])).slice(0, 12),
      placement: {
        status: v.placement?.status || 'not_taken',
        score: Math.max(0, Math.min(100, Math.floor(v.placement?.score || 0))),
        placedLevel: Math.max(1, Math.min(12, Math.floor(v.placement?.placedLevel || 1))),
        takenAt: v.placement?.takenAt ?? null,
      },
      xp: Math.max(0, Math.min(1000000, Math.floor(v.xp || 0))),
      lastLessonId: (v.lastLessonId || '1.1').slice(0, 32),
      lastStepIndex: Math.max(0, Math.min(200, Math.floor(v.lastStepIndex || 0))),
      solvedArenaIds: Array.from(new Set(v.solvedArenaIds || [])).slice(0, 200),
    };
  }
  if (!sanitizedLanguages.python) {
    sanitizedLanguages.python = createInitialLanguageProgress('python');
  }

  // Keep activityLog bounded to 365 entries
  const logEntries = Object.entries(docToSave.activityLog || {}).slice(-365);
  const boundedActivityLog = Object.fromEntries(logEntries);

  return {
    uid: user.uid,
    email: (docToSave.email || user.email || '').slice(0, 200),
    displayName: (docToSave.displayName || user.displayName || 'متعلم حكاية كود').slice(0, 120),
    photoURL: (docToSave.photoURL || user.photoURL || '').slice(0, 512),
    avatarChoice: (docToSave.avatarChoice || 'koko').slice(0, 64),
    university: (docToSave.university || '').slice(0, 64),
    universityName: (docToSave.universityName || '').slice(0, 160),
    faculty: (docToSave.faculty || '').slice(0, 120),
    year: (docToSave.year || '').slice(0, 32),
    studentCode: (docToSave.studentCode || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 32),
    showOnLeaderboard: Boolean(docToSave.showOnLeaderboard),
    onboardingCompleted: Boolean(docToSave.onboardingCompleted),
    activeLanguage: docToSave.activeLanguage || 'python',
    selectedLanguages: Array.from(new Set(docToSave.selectedLanguages || ['python'])).slice(0, 10),
    streak: Math.max(0, Math.min(36500, Math.floor(docToSave.streak || 0))),
    lastActiveDate: docToSave.lastActiveDate || getTodayIsoDate(),
    todayMinutes: Math.max(0, Math.min(1440, Math.floor(docToSave.todayMinutes || 0))),
    activityLog: boundedActivityLog,
    xpHistory: (docToSave.xpHistory || []).slice(-60),
    badges: Array.from(new Set(docToSave.badges || [])).slice(0, 80),
    notifications: (docToSave.notifications || []).slice(-30),
    settings: {
      theme: docToSave.settings?.theme === 'light' ? 'light' : 'dark',
      accent: docToSave.settings?.accent || 'cyan-violet',
      sound: Boolean(docToSave.settings?.sound),
      autoPlaySpeed:
        docToSave.settings?.autoPlaySpeed === 1.5 || docToSave.settings?.autoPlaySpeed === 2
          ? docToSave.settings.autoPlaySpeed
          : 1,
      locale: docToSave.settings?.locale === 'en' ? 'en' : 'ar',
      dailyGoal:
        docToSave.settings?.dailyGoal === 10 || docToSave.settings?.dailyGoal === 40
          ? docToSave.settings.dailyGoal
          : 20,
      reduceMotion: Boolean(docToSave.settings?.reduceMotion),
      editorFontSize:
        docToSave.settings?.editorFontSize === 13 || docToSave.settings?.editorFontSize === 16
          ? docToSave.settings.editorFontSize
          : 14,
      editorLigatures: Boolean(docToSave.settings?.editorLigatures),
      editorSoftWrap:
        typeof docToSave.settings?.editorSoftWrap === 'boolean'
          ? docToSave.settings.editorSoftWrap
          : true,
      lowDataMode: Boolean(docToSave.settings?.lowDataMode),
    },
    languages: sanitizedLanguages,
  };
}

export function buildPublicProfile(doc: UserProgressDoc): Omit<PublicProfileDoc, 'updatedAt'> {
  const langs = doc.languages || {};
  const xp_python = Math.floor(langs.python?.xp || 0);
  const xp_javascript = Math.floor(langs.javascript?.xp || 0);
  const xp_htmlcss = Math.floor(langs.htmlcss?.xp || 0);
  const xp_sql = Math.floor(langs.sql?.xp || 0);
  const xp_cpp = Math.floor(langs.cpp?.xp || 0);
  const xp_java = Math.floor(langs.java?.xp || 0);
  const totalXp = xp_python + xp_javascript + xp_htmlcss + xp_sql + xp_cpp + xp_java;
  const rank = getRankForXp(totalXp);

  return {
    uid: doc.uid,
    displayName: (doc.displayName || 'متعلم').slice(0, 120),
    photoURL: (doc.photoURL || '').slice(0, 512),
    universityName: doc.showOnLeaderboard ? (doc.universityName || '').slice(0, 160) : '',
    showOnLeaderboard: Boolean(doc.showOnLeaderboard),
    totalXp,
    xp_python,
    xp_javascript,
    xp_htmlcss,
    xp_sql,
    xp_cpp,
    xp_java,
    weeklyXp: computePeriodXp(doc.xpHistory || [], 7),
    monthlyXp: computePeriodXp(doc.xpHistory || [], 30),
    weekKey: getWeekKey(),
    monthKey: getMonthKey(),
    rankTitle: rank.titleEn,
    streak: Math.max(0, Math.floor(doc.streak || 0)),
    badgesCount: (doc.badges || []).length,
  };
}

/**
 * Automatically migrates legacy single-language (Python-only) documents
 * into the multi-language schema on first load.
 */
export function normalizeOrMigrateUserDoc(
  raw: Record<string, unknown>,
  user: User,
  fallbackSettings: UserSettings,
): { doc: UserProgressDoc; wasLegacy: boolean } {
  const hasLanguages =
    typeof raw.languages === 'object' &&
    raw.languages !== null &&
    !Array.isArray(raw.languages) &&
    Object.keys(raw.languages as object).length > 0;

  if (hasLanguages) {
    const typed = raw as unknown as Partial<UserProgressDoc>;
    const mergedSettings: UserSettings = {
      ...fallbackSettings,
      ...(typed.settings || {}),
    };
    const base = createInitialProfile(user, mergedSettings);
    const merged: UserProgressDoc = {
      ...base,
      ...typed,
      uid: user.uid,
      email: typed.email || user.email || '',
      onboardingCompleted:
        typeof typed.onboardingCompleted === 'boolean' ? typed.onboardingCompleted : true,
      settings: mergedSettings,
      languages: {
        python: createInitialLanguageProgress('python'),
        ...(typed.languages || {}),
      },
    };
    return { doc: merged, wasLegacy: false };
  }

  // Legacy doc shape -> migrate cleanly into languages.python
  const legacyXp = typeof raw.xp === 'number' ? Math.max(0, Math.floor(raw.xp)) : 0;
  const legacyLevel =
    typeof raw.currentLevel === 'number' ? Math.max(1, Math.floor(raw.currentLevel)) : 1;
  const legacyLesson = typeof raw.currentLesson === 'string' ? raw.currentLesson : '1.1';
  const legacyStep =
    typeof raw.currentStep === 'number' ? Math.max(0, Math.floor(raw.currentStep)) : 0;
  const legacyCompleted = Array.isArray(raw.completedLessons)
    ? (raw.completedLessons as string[])
    : [];
  const legacyScores =
    typeof raw.levelScores === 'object' && raw.levelScores !== null
      ? (raw.levelScores as Record<string, number>)
      : {};
  const legacySettings =
    typeof raw.settings === 'object' && raw.settings !== null
      ? (raw.settings as Partial<UserSettings>)
      : {};

  const mergedSettings: UserSettings = {
    ...fallbackSettings,
    theme: legacySettings.theme === 'light' ? 'light' : 'dark',
    autoPlaySpeed:
      legacySettings.autoPlaySpeed === 1.5 || legacySettings.autoPlaySpeed === 2
        ? legacySettings.autoPlaySpeed
        : 1,
    reduceMotion: Boolean(legacySettings.reduceMotion),
  };

  const today = getTodayIsoDate();
  const migrated: UserProgressDoc = {
    ...createInitialProfile(user, mergedSettings),
    displayName:
      typeof raw.displayName === 'string' && raw.displayName.trim()
        ? raw.displayName
        : user.displayName || 'متعلم حكاية كود',
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : user.photoURL || '',
    streak: typeof raw.streak === 'number' ? Math.max(0, Math.floor(raw.streak)) : 0,
    lastActiveDate: typeof raw.lastActiveDate === 'string' ? raw.lastActiveDate : today,
    badges: Array.isArray(raw.badges) ? (raw.badges as string[]) : [],
    onboardingCompleted: false, // let existing users fill university/language choices if desired (skippable)
    activeLanguage: 'python',
    selectedLanguages: ['python'],
    activityLog: legacyXp > 0 ? { [today]: legacyXp } : {},
    xpHistory: legacyXp > 0 ? [{ date: today, xp: legacyXp }] : [],
    languages: {
      python: {
        level: legacyLevel,
        completedLessons: legacyCompleted,
        levelScores: legacyScores,
        testedOutLevels: [],
        placement: {
          status: legacyCompleted.length > 0 || legacyXp > 0 ? 'beginner_skipped' : 'not_taken',
          score: 0,
          placedLevel: legacyLevel,
          takenAt: null,
        },
        xp: legacyXp,
        lastLessonId: legacyLesson,
        lastStepIndex: legacyStep,
        solvedArenaIds: [],
      },
    },
  };

  return { doc: migrated, wasLegacy: true };
}
