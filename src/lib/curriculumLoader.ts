import languagesRaw from '../../data/languages.json';
import pythonCurriculumRaw from '../../data/curriculum.json';
import icpcCurriculumRaw from '../../data/icpc/curriculum.json';
import {
  ArenaTask,
  CourseTrack,
  CurriculumIndex,
  CurriculumLevel,
  LanguageRegistryEntry,
  LessonData,
  LessonStep,
  LevelTestData,
  LevelTestQuestion,
  PlacementBankData,
  PlacementQuestion,
} from '../types/curriculum';
import { IcpcCurriculumData } from '../types/icpcAcademy';
import { LanguageId } from '../types/user';

// Curricula modules (Python at root /data/curriculum.json + per-language /data/{lang}/curriculum.json)
const perLangCurriculaModules = import.meta.glob('/data/*/curriculum.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

// Lesson modules (Python root + per-language)
const pythonLessonModules = import.meta.glob('/data/lessons/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;
const perLangLessonModules = import.meta.glob('/data/*/lessons/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

// Level test modules (Python root + per-language)
const pythonTestModules = import.meta.glob('/data/tests/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;
const perLangTestModules = import.meta.glob('/data/*/tests/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

// Placement modules
const placementModules = import.meta.glob('/data/placement/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

// Arena modules (individual or array JSON files under /data/{lang}/arena/*.json)
const arenaModules = import.meta.glob('/data/*/arena/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

// University course track templates (/data/tracks/*.json)
const trackModules = import.meta.glob('/data/tracks/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

export class CurriculumValidationError extends Error {
  constructor(
    public readonly filePath: string,
    public readonly details: string[],
  ) {
    super(`خطأ في بنية ملف المنهج (${filePath}):\n${details.join('\n')}`);
    this.name = 'CurriculumValidationError';
  }
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateStep(step: unknown, index: number): string[] {
  const errs: string[] = [];
  if (!isObject(step)) {
    return [`الخطوة ${index + 1}: يجب أن تكون كائناً.`];
  }
  const type = step.type;
  if (type === 'msg') {
    if (step.who !== 'teacher' && step.who !== 'student') {
      errs.push(`الخطوة ${index + 1} (msg): الحقل who يجب أن يكون teacher أو student.`);
    }
    if (typeof step.text !== 'string' || step.text.trim().length === 0) {
      errs.push(`الخطوة ${index + 1} (msg): الحقل text مطلوب.`);
    }
    const validMoods = ['happy', 'confused', 'shocked', 'proud', 'thinking', 'celebrating'];
    if (!validMoods.includes(String(step.mood))) {
      errs.push(`الخطوة ${index + 1} (msg): قيمة mood غير صالحة.`);
    }
  } else if (type === 'code_challenge') {
    if (typeof step.prompt !== 'string' || !step.prompt.trim()) {
      errs.push(`الخطوة ${index + 1} (code_challenge): الحقل prompt مطلوب.`);
    }
    if (typeof step.starterCode !== 'string') {
      errs.push(`الخطوة ${index + 1} (code_challenge): الحقل starterCode مطلوب.`);
    }
    if (typeof step.solutionCode !== 'string') {
      errs.push(`الخطوة ${index + 1} (code_challenge): الحقل solutionCode مطلوب.`);
    }
    if (!Array.isArray(step.tests) || step.tests.length === 0) {
      errs.push(`الخطوة ${index + 1} (code_challenge): يجب وجود اختبار واحد على الأقل.`);
    }
    if (!Array.isArray(step.hints) || step.hints.length !== 3) {
      errs.push(`الخطوة ${index + 1} (code_challenge): يجب وجود 3 تلميحات بالضبط.`);
    }
    if (!Array.isArray(step.successMsgs) || step.successMsgs.length === 0) {
      errs.push(`الخطوة ${index + 1} (code_challenge): الحقل successMsgs مطلوب.`);
    }
    if (!Array.isArray(step.failMsgs) || step.failMsgs.length === 0) {
      errs.push(`الخطوة ${index + 1} (code_challenge): الحقل failMsgs مطلوب.`);
    }
  } else if (type === 'mcq') {
    if (typeof step.question !== 'string' || !step.question.trim()) {
      errs.push(`الخطوة ${index + 1} (mcq): الحقل question مطلوب.`);
    }
    if (!Array.isArray(step.options) || step.options.length < 2) {
      errs.push(`الخطوة ${index + 1} (mcq): يجب وجود خيارين على الأقل.`);
    }
    if (
      typeof step.correctIndex !== 'number' ||
      step.correctIndex < 0 ||
      (Array.isArray(step.options) && step.correctIndex >= step.options.length)
    ) {
      errs.push(`الخطوة ${index + 1} (mcq): قيمة correctIndex غير صالحة.`);
    }
    if (typeof step.explanation !== 'string') {
      errs.push(`الخطوة ${index + 1} (mcq): الحقل explanation مطلوب.`);
    }
  } else if (type === 'predict_output') {
    if (typeof step.code !== 'string') {
      errs.push(`الخطوة ${index + 1} (predict_output): الحقل code مطلوب.`);
    }
    if (typeof step.expected !== 'string') {
      errs.push(`الخطوة ${index + 1} (predict_output): الحقل expected مطلوب.`);
    }
    if (typeof step.explanation !== 'string') {
      errs.push(`الخطوة ${index + 1} (predict_output): الحقل explanation مطلوب.`);
    }
  } else if (type === 'koko_repeats_mistake') {
    if (typeof step.concept !== 'string' || !step.concept.trim()) {
      errs.push(`الخطوة ${index + 1} (koko_repeats_mistake): الحقل concept مطلوب.`);
    }
    if (!isObject(step.fallbackStep)) {
      errs.push(`الخطوة ${index + 1} (koko_repeats_mistake): الحقل fallbackStep مطلوب.`);
    } else {
      errs.push(...validateStep(step.fallbackStep, index));
    }
  } else {
    errs.push(`الخطوة ${index + 1}: نوع غير معروف "${String(type)}".`);
  }
  return errs;
}

export function validateLessonData(raw: unknown, filePath: string): LessonData {
  const errs: string[] = [];
  if (!isObject(raw)) {
    throw new CurriculumValidationError(filePath, ['الملف يجب أن يحتوي على كائن JSON صالح.']);
  }
  if (typeof raw.id !== 'string' || !raw.id) errs.push('الحقل id مطلوب.');
  if (typeof raw.level !== 'number' || raw.level < 1) errs.push('الحقل level مطلوب.');
  if (typeof raw.order !== 'number' || raw.order < 1) errs.push('الحقل order مطلوب.');
  if (typeof raw.title !== 'string' || !raw.title) errs.push('الحقل title مطلوب.');
  if (typeof raw.estMinutes !== 'number' || raw.estMinutes < 1) errs.push('الحقل estMinutes مطلوب.');
  if (!Array.isArray(raw.concepts)) errs.push('الحقل concepts يجب أن يكون مصفوفة.');
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    errs.push('الحقل steps يجب أن يحتوي على خطوة واحدة على الأقل.');
  } else {
    raw.steps.forEach((s: unknown, idx: number) => {
      errs.push(...validateStep(s, idx));
    });
  }

  if (errs.length > 0) {
    throw new CurriculumValidationError(filePath, errs);
  }

  return raw as unknown as LessonData;
}

export function validateLevelTestData(raw: unknown, filePath: string): LevelTestData {
  const errs: string[] = [];
  if (!isObject(raw)) {
    throw new CurriculumValidationError(filePath, ['ملف الاختبار يجب أن يكون كائن JSON صالح.']);
  }
  if (typeof raw.level !== 'number' || raw.level < 1) errs.push('الحقل level مطلوب.');
  if (typeof raw.title !== 'string' || !raw.title) errs.push('الحقل title مطلوب.');
  if (typeof raw.passPercent !== 'number') errs.push('الحقل passPercent مطلوب.');
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    errs.push('الحقل questions يجب أن يحتوي على أسئلة.');
  } else {
    (raw.questions as LevelTestQuestion[]).forEach((q, idx) => {
      if (!isObject(q) || typeof q.id !== 'string') {
        errs.push(`السؤال ${idx + 1}: المعرّف id مطلوب.`);
        return;
      }
      if (q.type !== 'mcq' && q.type !== 'predict_output' && q.type !== 'code_challenge') {
        errs.push(`السؤال ${idx + 1}: نوع غير صالح.`);
      }
    });
  }

  if (errs.length > 0) {
    throw new CurriculumValidationError(filePath, errs);
  }
  return raw as unknown as LevelTestData;
}

export function validatePlacementBank(raw: unknown, filePath: string): PlacementBankData {
  const errs: string[] = [];
  if (!isObject(raw)) {
    throw new CurriculumValidationError(filePath, ['ملف تحديد المستوى يجب أن يكون كائن JSON.']);
  }
  if (typeof raw.language !== 'string' || !raw.language) errs.push('الحقل language مطلوب.');
  if (typeof raw.maxLevel !== 'number' || raw.maxLevel < 1) errs.push('الحقل maxLevel مطلوب.');
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    errs.push('الحقل questions مطلوب.');
  } else {
    (raw.questions as PlacementQuestion[]).forEach((q, idx) => {
      if (!isObject(q) || typeof q.id !== 'string') {
        errs.push(`سؤال تحديد المستوى ${idx + 1}: المعرّف id مطلوب.`);
      }
      if (typeof q.level !== 'number' || q.level < 1) {
        errs.push(`سؤال تحديد المستوى ${idx + 1}: level غير صالح.`);
      }
    });
  }

  if (errs.length > 0) {
    throw new CurriculumValidationError(filePath, errs);
  }
  return raw as unknown as PlacementBankData;
}

function validateArenaTask(raw: unknown, langFallback: LanguageId, filePath: string): ArenaTask {
  const errs: string[] = [];
  if (!isObject(raw)) {
    throw new CurriculumValidationError(filePath, ['تحدي الساحة يجب أن يكون كائن JSON.']);
  }
  if (typeof raw.id !== 'string' || !raw.id) errs.push('id مطلوب.');
  if (typeof raw.title !== 'string' || !raw.title) errs.push('title مطلوب.');
  if (typeof raw.starterCode !== 'string') errs.push('starterCode مطلوب.');
  if (typeof raw.solutionCode !== 'string') errs.push('solutionCode مطلوب.');
  if (!Array.isArray(raw.visibleTests) || raw.visibleTests.length === 0) errs.push('visibleTests مطلوبة.');
  if (!Array.isArray(raw.hiddenTests)) errs.push('hiddenTests مطلوبة.');
  if (!Array.isArray(raw.hints) || raw.hints.length !== 3) errs.push('hints يجب أن تكون 3.');

  if (errs.length > 0) {
    throw new CurriculumValidationError(filePath, errs);
  }

  return {
    ...(raw as unknown as ArenaTask),
    language: (raw.language as LanguageId) || langFallback,
  };
}

function extractLangFromPath(path: string): LanguageId {
  const match = /^\/data\/([^/]+)\//.exec(path);
  if (match && match[1] !== 'lessons' && match[1] !== 'tests' && match[1] !== 'placement') {
    return match[1] as LanguageId;
  }
  return 'python';
}

const curriculumIndexes = new Map<LanguageId, CurriculumIndex>();
curriculumIndexes.set('python', pythonCurriculumRaw as CurriculumIndex);

for (const [path, mod] of Object.entries(perLangCurriculaModules)) {
  const langId = extractLangFromPath(path);
  curriculumIndexes.set(langId, (mod.default ?? mod) as CurriculumIndex);
}

const parsedLessonsByLang = new Map<LanguageId, Map<string, LessonData>>();
const lessonValidationErrors: CurriculumValidationError[] = [];

function registerLesson(langId: LanguageId, lesson: LessonData) {
  let map = parsedLessonsByLang.get(langId);
  if (!map) {
    map = new Map<string, LessonData>();
    parsedLessonsByLang.set(langId, map);
  }
  map.set(lesson.id, { ...lesson, language: lesson.language ?? langId });
}

for (const [path, mod] of Object.entries(pythonLessonModules)) {
  try {
    const lesson = validateLessonData(mod.default ?? mod, path);
    registerLesson(lesson.language || 'python', lesson);
  } catch (err) {
    if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
  }
}

for (const [path, mod] of Object.entries(perLangLessonModules)) {
  try {
    const pathLang = extractLangFromPath(path);
    const lesson = validateLessonData(mod.default ?? mod, path);
    registerLesson(lesson.language || pathLang, lesson);
  } catch (err) {
    if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
  }
}

const parsedTestsByLang = new Map<LanguageId, Map<number, LevelTestData>>();

function registerTest(langId: LanguageId, test: LevelTestData) {
  let map = parsedTestsByLang.get(langId);
  if (!map) {
    map = new Map<number, LevelTestData>();
    parsedTestsByLang.set(langId, map);
  }
  map.set(test.level, test);
}

for (const [path, mod] of Object.entries(pythonTestModules)) {
  try {
    const test = validateLevelTestData(mod.default ?? mod, path);
    registerTest('python', test);
  } catch (err) {
    if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
  }
}

for (const [path, mod] of Object.entries(perLangTestModules)) {
  try {
    const pathLang = extractLangFromPath(path);
    const test = validateLevelTestData(mod.default ?? mod, path);
    registerTest(pathLang, test);
  } catch (err) {
    if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
  }
}

const parsedPlacements = new Map<string, PlacementBankData>();
for (const [path, mod] of Object.entries(placementModules)) {
  try {
    const bank = validatePlacementBank(mod.default ?? mod, path);
    parsedPlacements.set(bank.language, bank);
  } catch (err) {
    if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
  }
}

const parsedArenaTasks: ArenaTask[] = [];
for (const [path, mod] of Object.entries(arenaModules)) {
  const pathLang = extractLangFromPath(path);
  const data = mod.default ?? mod;
  const items = Array.isArray(data) ? data : [data];
  for (const item of items) {
    try {
      parsedArenaTasks.push(validateArenaTask(item, pathLang, path));
    } catch (err) {
      if (err instanceof CurriculumValidationError) lessonValidationErrors.push(err);
    }
  }
}

const parsedTracks: CourseTrack[] = [];
for (const [path, mod] of Object.entries(trackModules)) {
  const raw = (mod.default ?? mod) as CourseTrack;
  if (raw && typeof raw.id === 'string' && Array.isArray(raw.weeks) && raw.weeks.length > 0) {
    parsedTracks.push(raw);
  } else {
    lessonValidationErrors.push(
      new CurriculumValidationError(path, ['مسار الجامعة يجب أن يحتوي على id ومصفوفة weeks.']),
    );
  }
}

export function validateIcpcAcademyCurriculum(
  raw: unknown,
  filePath = '/data/icpc/curriculum.json',
): IcpcCurriculumData {
  const errs: string[] = [];
  if (!isObject(raw)) {
    throw new CurriculumValidationError(filePath, ['ملف منهج أكاديمية ICPC يجب أن يكون كائن JSON صالح.']);
  }
  if (typeof raw.version !== 'string' || !raw.version) {
    errs.push('الحقل version مطلوب.');
  }
  const validTrackIds = new Set(['foundations', 'core_algorithms', 'contest_skills', 'team_ready']);
  if (!Array.isArray(raw.tracks) || raw.tracks.length < 4) {
    errs.push('الحقل tracks يجب أن يحتوي على المسارات الأربعة.');
  } else {
    raw.tracks.forEach((tr, idx) => {
      if (!isObject(tr) || !validTrackIds.has(String(tr.id))) {
        errs.push(`المسار ${idx + 1}: id غير صالح.`);
      }
    });
  }
  if (!Array.isArray(raw.units) || raw.units.length === 0) {
    errs.push('الحقل units يجب أن يحتوي على وحدات تدريبية.');
  } else {
    raw.units.forEach((u, idx) => {
      if (!isObject(u) || typeof u.id !== 'string' || !u.id) {
        errs.push(`الوحدة ${idx + 1}: الحقل id مطلوب.`);
        return;
      }
      if (!validTrackIds.has(String(u.trackId))) {
        errs.push(`الوحدة ${u.id}: الحقل trackId غير صالح.`);
      }
      if (typeof u.titleAr !== 'string' || typeof u.titleEn !== 'string') {
        errs.push(`الوحدة ${u.id}: العنوان بالعربية والإنجليزية مطلوب.`);
      }
      if (typeof u.storyHookAr !== 'string' || typeof u.storyHookEn !== 'string') {
        errs.push(`الوحدة ${u.id}: الحقل storyHook مطلوب.`);
      }
      if (!Array.isArray(u.concepts) || u.concepts.length === 0) {
        errs.push(`الوحدة ${u.id}: الحقل concepts مطلوب.`);
      }
      if (!Array.isArray(u.storySteps) || u.storySteps.length === 0) {
        errs.push(`الوحدة ${u.id}: الحقل storySteps مطلوب.`);
      }
      if (!Array.isArray(u.problemIds)) {
        errs.push(`الوحدة ${u.id}: الحقل problemIds يجب أن يكون مصفوفة.`);
      }
      if (!Array.isArray(u.quiz) || u.quiz.length === 0) {
        errs.push(`الوحدة ${u.id}: الحقل quiz يجب أن يحتوي على سؤال واحد على الأقل.`);
      }
    });
  }
  if (!Array.isArray(raw.studyPlans) || raw.studyPlans.length < 2) {
    errs.push('الحقل studyPlans يجب أن يحتوي على خطتي 8 و 16 أسبوع.');
  }

  if (errs.length > 0) {
    throw new CurriculumValidationError(filePath, errs);
  }
  return raw as unknown as IcpcCurriculumData;
}

let validatedIcpcCurriculum: IcpcCurriculumData;
try {
  validatedIcpcCurriculum = validateIcpcAcademyCurriculum(icpcCurriculumRaw);
} catch (err) {
  if (err instanceof CurriculumValidationError) {
    lessonValidationErrors.push(err);
  }
  validatedIcpcCurriculum = icpcCurriculumRaw as unknown as IcpcCurriculumData;
}

export function getIcpcCurriculum(): IcpcCurriculumData {
  return validatedIcpcCurriculum;
}

export function getValidationErrors(): CurriculumValidationError[] {
  return lessonValidationErrors;
}

export const SIRAJ_LOCKED_EXECUTION_MSG = {
  ar: 'التنفيذ لـ C++ و Java و C# هيتفعل قريباً في الخطة المدفوعة',
  en: 'Execution for C++, Java, and C# will be activated soon in the paid plan.',
} as const;

export function getLanguages(): LanguageRegistryEntry[] {
  const rawList = (languagesRaw as { languages: LanguageRegistryEntry[] }).languages || [];
  const judge0Enabled = import.meta.env.VITE_JUDGE0_ENABLED === 'true';

  return rawList.map((entry) => {
    const hasLessons = (parsedLessonsByLang.get(entry.id)?.size ?? 0) > 0;
    const rawStatus = entry.status as string;
    const flagActive = rawStatus === 'active' || rawStatus === 'available';
    const remoteReady = entry.runnerType !== 'remote' || judge0Enabled;
    const isActive = flagActive && hasLessons && remoteReady;
    return {
      ...entry,
      status: isActive ? 'active' : 'coming_soon',
    };
  });
}

export function getLanguageMeta(langId: LanguageId): LanguageRegistryEntry {
  const all = getLanguages();
  return all.find((l) => l.id === langId) ?? all[0];
}

export function isLanguageActive(langId: LanguageId): boolean {
  return getLanguageMeta(langId).status === 'active';
}

export function isLanguageComingSoon(langId: LanguageId): boolean {
  return getLanguageMeta(langId).status === 'coming_soon';
}

export function getCurriculum(langId: LanguageId = 'python'): CurriculumIndex {
  const base = curriculumIndexes.get(langId) ?? (pythonCurriculumRaw as CurriculumIndex);
  const langLessons = parsedLessonsByLang.get(langId);

  const levels: CurriculumLevel[] = base.levels.map((lvl) => {
    const lessons = lvl.lessons.map((lessonMeta) => {
      const hasFile = Boolean(langLessons?.has(lessonMeta.id));
      return {
        ...lessonMeta,
        status: hasFile ? ('available' as const) : ('coming_soon' as const),
      };
    });
    const anyLessonAvailable = lessons.some((l) => l.status === 'available');
    return {
      ...lvl,
      status: anyLessonAvailable ? ('available' as const) : ('coming_soon' as const),
      lessons,
    };
  });

  return {
    version: base.version,
    levels,
  };
}

export function getLessonById(lessonId: string, langId: LanguageId = 'python'): LessonData | null {
  return parsedLessonsByLang.get(langId)?.get(lessonId) ?? null;
}

export function getNextLessonId(currentLessonId: string, langId: LanguageId = 'python'): string | null {
  const curriculum = getCurriculum(langId);
  const allLessons = curriculum.levels.flatMap((l) => l.lessons);
  const idx = allLessons.findIndex((l) => l.id === currentLessonId);
  if (idx === -1 || idx + 1 >= allLessons.length) return null;
  const next = allLessons[idx + 1];
  return next.status === 'available' ? next.id : null;
}

export function getLevelTest(level: number, langId: LanguageId = 'python'): LevelTestData | null {
  return parsedTestsByLang.get(langId)?.get(level) ?? null;
}

export function getPlacementBank(langId: LanguageId): PlacementBankData | null {
  return parsedPlacements.get(langId) ?? null;
}

export function getAllAvailableLessonIds(langId: LanguageId = 'python'): string[] {
  return Array.from(parsedLessonsByLang.get(langId)?.keys() ?? []);
}

export function getLessonsForLanguage(langId: LanguageId = 'python'): LessonData[] {
  return Array.from(parsedLessonsByLang.get(langId)?.values() ?? []).sort(
    (a, b) => a.level - b.level || a.order - b.order,
  );
}

export function getArenaTasks(langId?: LanguageId): ArenaTask[] {
  if (!langId) return parsedArenaTasks;
  return parsedArenaTasks.filter((t) => t.language === langId);
}

export function getArenaTaskById(langId: LanguageId, taskId: string): ArenaTask | null {
  return parsedArenaTasks.find((t) => t.language === langId && t.id === taskId) ?? null;
}

export function getDailyChallengeTask(dateKey?: string): ArenaTask | null {
  if (parsedArenaTasks.length === 0) return null;
  const key = dateKey || new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return parsedArenaTasks[hash % parsedArenaTasks.length] ?? parsedArenaTasks[0];
}

export function getCourseTracks(langId?: LanguageId): CourseTrack[] {
  if (!langId) return parsedTracks;
  return parsedTracks.filter((t) => t.language === langId);
}

export function getCourseTrackById(trackId: string): CourseTrack | null {
  return parsedTracks.find((t) => t.id === trackId) ?? null;
}

export type { LessonStep };
