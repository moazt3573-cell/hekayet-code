import { LanguageId } from '../types/user';

const GUEST_PROGRESS_STORAGE_KEY = 'hekayet_code_guest_progress_v1';

export interface GuestLastLesson {
  lessonId: string;
  stepIndex: number;
}

export interface GuestProgressState {
  xpByLang: Partial<Record<LanguageId, number>>;
  completedLessonsByLang: Partial<Record<LanguageId, string[]>>;
  lastLessonByLang: Partial<Record<LanguageId, GuestLastLesson>>;
  completedStepsByLesson: Record<string, number[]>;
  updatedAt: number;
}

function createEmptyGuestProgress(): GuestProgressState {
  return {
    xpByLang: {},
    completedLessonsByLang: {},
    lastLessonByLang: {},
    completedStepsByLesson: {},
    updatedAt: Date.now(),
  };
}

function readStorage(): GuestProgressState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyGuestProgress();
  }
  try {
    const raw = window.localStorage.getItem(GUEST_PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyGuestProgress();
    const parsed = JSON.parse(raw) as Partial<GuestProgressState>;
    return {
      xpByLang: parsed.xpByLang && typeof parsed.xpByLang === 'object' ? parsed.xpByLang : {},
      completedLessonsByLang:
        parsed.completedLessonsByLang && typeof parsed.completedLessonsByLang === 'object'
          ? parsed.completedLessonsByLang
          : {},
      lastLessonByLang:
        parsed.lastLessonByLang && typeof parsed.lastLessonByLang === 'object'
          ? parsed.lastLessonByLang
          : {},
      completedStepsByLesson:
        parsed.completedStepsByLesson && typeof parsed.completedStepsByLesson === 'object'
          ? parsed.completedStepsByLesson
          : {},
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createEmptyGuestProgress();
  }
}

function writeStorage(state: GuestProgressState): GuestProgressState {
  const next: GuestProgressState = {
    ...state,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GUEST_PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors cleanly
    }
  }
  return next;
}

export function loadGuestProgress(): GuestProgressState {
  return readStorage();
}

export function saveGuestLessonPosition(
  langId: LanguageId,
  lessonId: string,
  stepIndex: number,
): GuestProgressState {
  const state = readStorage();
  const safeStep = Math.max(0, Math.floor(stepIndex));
  const prev = state.lastLessonByLang[langId];
  if (prev && prev.lessonId === lessonId && prev.stepIndex === safeStep) {
    return state;
  }
  return writeStorage({
    ...state,
    lastLessonByLang: {
      ...state.lastLessonByLang,
      [langId]: { lessonId, stepIndex: safeStep },
    },
  });
}

export function markGuestStepCompleted(
  langId: LanguageId,
  lessonId: string,
  stepIndex: number,
  xpDelta = 0,
): GuestProgressState {
  const state = readStorage();
  const key = `${langId}:${lessonId}`;
  const prevSteps = state.completedStepsByLesson[key] ?? [];
  const alreadyCompleted = prevSteps.includes(stepIndex);
  const nextSteps = alreadyCompleted ? prevSteps : [...prevSteps, stepIndex];
  const currentXp = state.xpByLang[langId] ?? 0;
  const nextXp = alreadyCompleted ? currentXp : currentXp + Math.max(0, xpDelta);

  return writeStorage({
    ...state,
    xpByLang: {
      ...state.xpByLang,
      [langId]: nextXp,
    },
    completedStepsByLesson: {
      ...state.completedStepsByLesson,
      [key]: nextSteps,
    },
  });
}

export function markGuestLessonCompleted(
  langId: LanguageId,
  lessonId: string,
  xpDelta: number,
  nextLessonId?: string | null,
): GuestProgressState {
  const state = readStorage();
  const prevLessons = state.completedLessonsByLang[langId] ?? [];
  const alreadyDone = prevLessons.includes(lessonId);
  const nextLessons = alreadyDone ? prevLessons : [...prevLessons, lessonId];
  const currentXp = state.xpByLang[langId] ?? 0;
  const targetLesson = nextLessonId || lessonId;

  return writeStorage({
    ...state,
    xpByLang: {
      ...state.xpByLang,
      [langId]: currentXp + Math.max(0, xpDelta),
    },
    completedLessonsByLang: {
      ...state.completedLessonsByLang,
      [langId]: nextLessons,
    },
    lastLessonByLang: {
      ...state.lastLessonByLang,
      [langId]: { lessonId: targetLesson, stepIndex: 0 },
    },
  });
}

export function getGuestCompletedSteps(langId: LanguageId, lessonId: string): number[] {
  const state = readStorage();
  return state.completedStepsByLesson[`${langId}:${lessonId}`] ?? [];
}

export function getGuestLastLesson(langId: LanguageId): GuestLastLesson | null {
  const state = readStorage();
  return state.lastLessonByLang[langId] ?? null;
}

export function getGuestTotalXp(): number {
  const state = readStorage();
  return Object.values(state.xpByLang).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

export function clearGuestProgress(): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(GUEST_PROGRESS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
