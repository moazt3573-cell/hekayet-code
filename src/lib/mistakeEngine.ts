import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { CodeTestCase } from '../types/curriculum';
import { MistakeEntry, MistakeSourceType, NormalizedErrorType } from '../types/academic';
import { LanguageId } from '../types/user';

const MISTAKES_CACHE_PREFIX = 'hekayet_code_mistakes_';

export interface ErrorPatternGuide {
  errorType: NormalizedErrorType;
  labelAr: string;
  labelEn: string;
  sirajExplanationAr: string;
  sirajExplanationEn: string;
  fixPatternAr: string;
  fixPatternEn: string;
  badCode: string;
  goodCode: string;
}

export const ERROR_PATTERN_GUIDES: Record<NormalizedErrorType, ErrorPatternGuide> = {
  SyntaxError: {
    errorType: 'SyntaxError',
    labelAr: 'خطأ في بناء الجملة (SyntaxError)',
    labelEn: 'Syntax Error',
    sirajExplanationAr:
      'الكود فيه حرف ناقص أو قوس مفتوح متقفلش أو نقطتين : منسيين في آخر سطر الشرط أو الدالة.',
    sirajExplanationEn:
      'There is a grammar issue: a missing colon (:), unclosed parenthesis/quote, or invalid variable name.',
    fixPatternAr: 'افحص نهاية سطور if/for/def وتأكد إن كل (, [, ", \' ليها إغلاق مطابق.',
    fixPatternEn: 'Check colons at the end of block headers and pair every opening bracket or quote.',
    badCode: 'if score >= 50\n    print("Pass")',
    goodCode: 'if score >= 50:\n    print("Pass")',
  },
  IndentationError: {
    errorType: 'IndentationError',
    labelAr: 'مسافات بادئة غير مضبوطة (IndentationError)',
    labelEn: 'Indentation Error',
    sirajExplanationAr:
      'بايثون بتحدد حدود البلوكات بالمسافات! خلط المسافات أو نسيان الـ 4 مسافات بعد : بيوقف التنفيذ.',
    sirajExplanationEn:
      'Python defines code blocks with indentation. Mixing levels or forgetting 4 spaces after ":" breaks execution.',
    fixPatternAr: 'استخدم زر Tab أو 4 مسافات ثابتة لكل سطر جوه if/else/for/while/def.',
    fixPatternEn: 'Indent every line inside a block consistently by 4 spaces.',
    badCode: 'for i in range(3):\nprint(i)',
    goodCode: 'for i in range(3):\n    print(i)',
  },
  NameError: {
    errorType: 'NameError',
    labelAr: 'اسم غير معرّف (NameError)',
    labelEn: 'Undefined Name (NameError)',
    sirajExplanationAr:
      'استخدمت متغير أو دالة قبل تعريفها، أو كتبت اسم بحرف مختلف (Python حساسة لحالة الأحرف).',
    sirajExplanationEn:
      'A variable or function was referenced before assignment, or has a spelling/case typo.',
    fixPatternAr: 'تأكد من تعريف المتغير قبل السطر ده ومطابقة الحروف الكبيرة والصغيرة.',
    fixPatternEn: 'Define the variable before using it and double-check spelling and casing.',
    badCode: 'print(total_score)',
    goodCode: 'total_score = 0\nprint(total_score)',
  },
  TypeError: {
    errorType: 'TypeError',
    labelAr: 'تعارض في نوع البيانات (TypeError)',
    labelEn: 'Type Mismatch (TypeError)',
    sirajExplanationAr:
      'حاولت تجمع نص str مع رقم int أو تنادي قيمة مش دالة.',
    sirajExplanationEn:
      'You mixed incompatible types (e.g. adding string + int) or called a non-callable value.',
    fixPatternAr: 'استخدم int() / float() / str() أو f-strings للدمج النظيف.',
    fixPatternEn: 'Convert values explicitly with int()/str() or use template/f-strings.',
    badCode: 'age = "20"\nprint(age + 1)',
    goodCode: 'age = int("20")\nprint(age + 1)',
  },
  IndexError: {
    errorType: 'IndexError',
    labelAr: 'تجاوز حدود القائمة (IndexError)',
    labelEn: 'Index Out of Bounds',
    sirajExplanationAr:
      'حاولت توصل لعنصر بمؤشر (Index) أكبر من أو يساوي طول القائمة len(arr). تذكر الترقيم يبدأ من 0.',
    sirajExplanationEn:
      'You accessed an index >= array length. Remember indexing is 0-based (0 to len - 1).',
    fixPatternAr: 'تحقق إن 0 <= i < len(items) أو استخدم range(len(items)).',
    fixPatternEn: 'Guard loops with range(len(items)) or check 0 <= idx < len(items).',
    badCode: 'nums = [10, 20]\nprint(nums[2])',
    goodCode: 'nums = [10, 20]\nprint(nums[len(nums) - 1])',
  },
  KeyError: {
    errorType: 'KeyError',
    labelAr: 'مفتاح غير موجود في القاموس (KeyError)',
    labelEn: 'Missing Dictionary Key (KeyError)',
    sirajExplanationAr:
      'طلبت مفتاح مش موجود جوه الـ dict بالوصول المباشر [key].',
    sirajExplanationEn:
      'You accessed a dictionary key directly with [key] when that key may not exist.',
    fixPatternAr: 'استخدم dict.get(key, default) أو افحص "if key in my_dict:".',
    fixPatternEn: 'Use my_dict.get(key, fallback) or check "if key in my_dict".',
    badCode: 'grades = {"Ali": 90}\nprint(grades["Omar"])',
    goodCode: 'grades = {"Ali": 90}\nprint(grades.get("Omar", 0))',
  },
  ValueError: {
    errorType: 'ValueError',
    labelAr: 'قيمة غير مناسبة للتحويل (ValueError)',
    labelEn: 'Invalid Value (ValueError)',
    sirajExplanationAr:
      'مررت قيمة نوعها صح بس محتواها مينفعش يتحول (زي int("abc")).',
    sirajExplanationEn:
      'The type was right, but the value content cannot be parsed or processed.',
    fixPatternAr: 'نظّف المدخلات بـ .strip() وتأكد من صيغة الأرقام قبل التحويل.',
    fixPatternEn: 'Trim whitespace with .strip() and validate numeric formats before parsing.',
    badCode: 'x = int("12a")',
    goodCode: 'x = int("12")',
  },
  ZeroDivisionError: {
    errorType: 'ZeroDivisionError',
    labelAr: 'قسمة على صفر (ZeroDivisionError)',
    labelEn: 'Division by Zero',
    sirajExplanationAr:
      'المقام طلع 0 في عملية / أو // أو % وده بيوقف البرنامج فوراً.',
    sirajExplanationEn:
      'The denominator evaluated to 0 in division or modulo.',
    fixPatternAr: 'افحص "if divisor != 0:" قبل أي عملية قسمة.',
    fixPatternEn: 'Check "if divisor != 0" before dividing.',
    badCode: 'avg = total / count',
    goodCode: 'avg = total / count if count > 0 else 0',
  },
  OffByOne: {
    errorType: 'OffByOne',
    labelAr: 'خطأ بواحد (Off-By-One)',
    labelEn: 'Off-By-One Boundary',
    sirajExplanationAr:
      'الفرق غالباً في < بدل <= أو range(n) اللي بتقف قبل n بواحد.',
    sirajExplanationEn:
      'Loop boundary or comparison operator (< vs <=, range(n) vs range(1, n + 1)) is off by 1.',
    fixPatternAr: 'اختبر الحد الأدنى والحد الأقصى يدوياً على مثال من 2 عناصر.',
    fixPatternEn: 'Trace your loop bounds on a tiny 2-element example.',
    badCode: 'for i in range(1, 5): # 1..4\n    print(i)',
    goodCode: 'for i in range(1, 6): # 1..5\n    print(i)',
  },
  TimeoutError: {
    errorType: 'TimeoutError',
    labelAr: 'انتهاء المهلة / حلقة لا نهائية (TimeoutError)',
    labelEn: 'Infinite Loop / Timeout',
    sirajExplanationAr:
      'البرنامج كرر نفسه كتير أو دخل في while True بدون تحديث شرط التوقف.',
    sirajExplanationEn:
      'Execution exceeded the time limit, usually due to an infinite while loop or O(n^2) bottleneck.',
    fixPatternAr: 'اتأكد إن متغير العداد بيتحدث جوه كل لفة في while وإن فيه break واضح.',
    fixPatternEn: 'Ensure your while-loop condition moves toward termination every iteration.',
    badCode: 'i = 0\nwhile i < 5:\n    print(i)',
    goodCode: 'i = 0\nwhile i < 5:\n    print(i)\n    i += 1',
  },
  SQLSyntax: {
    errorType: 'SQLSyntax',
    labelAr: 'خطأ في صياغة SQL',
    labelEn: 'SQL Syntax Issue',
    sirajExplanationAr:
      'ترتيب أوامر SQL أو أسماء الأعمدة/الفواصل مش مضبوط (SELECT .. FROM .. WHERE .. ORDER BY).',
    sirajExplanationEn:
      'SQL clause order, missing commas, or unquoted string literals broke the query.',
    fixPatternAr: 'افتكر الترتيب: SELECT → FROM → JOIN → WHERE → GROUP BY → ORDER BY.',
    fixPatternEn: 'Keep SQL clause order: SELECT -> FROM -> JOIN -> WHERE -> GROUP BY -> ORDER BY.',
    badCode: 'SELECT * WHERE age > 20 FROM students;',
    goodCode: 'SELECT * FROM students WHERE age > 20;',
  },
  WrongJoin: {
    errorType: 'WrongJoin',
    labelAr: 'شرط ربط الجداول (JOIN)',
    labelEn: 'JOIN Condition Mismatch',
    sirajExplanationAr:
      'نتائج الـ JOIN مش مطابقة: إما نسيت شرط ON فنتج ضرب ديكارتي أو نوع الـ JOIN محتاج LEFT JOIN.',
    sirajExplanationEn:
      'JOIN results do not match: missing ON condition or INNER vs LEFT JOIN mismatch.',
    fixPatternAr: 'اربط المفتاح الأجنبي بالأساسي صراحةً: ON a.dept_id = b.id.',
    fixPatternEn: 'Explicitly match foreign and primary keys in ON a.dept_id = b.id.',
    badCode: 'SELECT * FROM students JOIN departments;',
    goodCode: 'SELECT * FROM students s JOIN departments d ON s.dept_id = d.id;',
  },
  UndefinedReference: {
    errorType: 'UndefinedReference',
    labelAr: 'مرجع غير معرّف (ReferenceError)',
    labelEn: 'Undefined Reference',
    sirajExplanationAr:
      'في JavaScript أو الكود المشار إليه، استخدمت متغير أو خاصية من كائن غير موجود (undefined).',
    sirajExplanationEn:
      'Referenced an undeclared identifier or read a property from undefined/null.',
    fixPatternAr: 'عرّف المتغير بـ let/const وتأكد من وجود القيمة قبل قراءة خصائصها.',
    fixPatternEn: 'Declare variables with let/const and guard nullable objects.',
    badCode: 'console.log(userName.toUpperCase());',
    goodCode: 'const userName = "Koko";\nconsole.log(userName.toUpperCase());',
  },
  LogicError: {
    errorType: 'LogicError',
    labelAr: 'خطأ منطقي في المخرجات (LogicError)',
    labelEn: 'Logic / Output Mismatch',
    sirajExplanationAr:
      'الكود اشتغل من غير أعطال برمجية، لكن النتيجة النهائية أو التنسيق مختلف عن المطلوب في الاختبار.',
    sirajExplanationEn:
      'Your code executed cleanly without crashing, but produced a different result or format than expected.',
    fixPatternAr: 'قارن مخرجاتك حرفاً بحرف مع المطلوب، واطبع القيم الوسيطة للتحقق.',
    fixPatternEn: 'Compare your actual output line-by-line with expected output and inspect edge cases.',
    badCode: 'print(a - b) # wrong formula',
    goodCode: 'print(a + b)',
  },
  HintNeeded: {
    errorType: 'HintNeeded',
    labelAr: 'احتجت مساعدة في تطبيق المفهوم',
    labelEn: 'Needed Extra Guidance',
    sirajExplanationAr:
      'الاستعانة بالتلميح أو الحل مش عيب — المهم ترجع تحل مسألة مشابهة لوحدك عشان الفكرة تثبت.',
    sirajExplanationEn:
      'Using hints helps while learning — follow up with an independent retry to lock in mastery.',
    fixPatternAr: 'اقرأ المطلوب واكتب الخوارزمية بالعربي في تعليق قبل كتابة الكود.',
    fixPatternEn: 'Write the plan in 2 plain comments first, then translate each line to code.',
    badCode: '# jumped straight to guessing',
    goodCode: '# 1. Read input\n# 2. Compute and print',
  },
  MCQConceptGap: {
    errorType: 'MCQConceptGap',
    labelAr: 'نقطة تحتاج تثبيت في المفاهيم',
    labelEn: 'Concept Understanding Gap',
    sirajExplanationAr:
      'اختيار متسرع في سؤال الفهم أو التوقع — خلينا نثبت القاعدة بمثال قصير.',
    sirajExplanationEn:
      'A quick slip on a concept or output prediction question — let us reinforce it with a short check.',
    fixPatternAr: 'امشِ مع الكود سطر سطر واحسب قيمة كل متغير في دماغك قبل الإجابة.',
    fixPatternEn: 'Trace each line sequentially and track variable values before answering.',
    badCode: 'x = 5\nx = x + 2\n# guessed 5',
    goodCode: 'x = 5\nx = x + 2\nprint(x) # 7',
  },
};

export function normalizeErrorToTaxonomy(params: {
  language: LanguageId;
  rawError?: string;
  errorTypeHint?: string;
  failedDescription?: string;
  timedOut?: boolean;
  isMcq?: boolean;
  isHint?: boolean;
}): NormalizedErrorType {
  if (params.isHint) return 'HintNeeded';
  if (params.isMcq) return 'MCQConceptGap';
  if (params.timedOut) return 'TimeoutError';

  const combined = `${params.errorTypeHint || ''} ${params.rawError || ''} ${params.failedDescription || ''}`;
  const lower = combined.toLowerCase();

  if (params.language === 'sql') {
    if (lower.includes('join') || lower.includes('ambiguous column')) return 'WrongJoin';
    if (lower.includes('syntax') || lower.includes('no such table') || lower.includes('no such column')) {
      return 'SQLSyntax';
    }
  }

  if (lower.includes('indentationerror')) return 'IndentationError';
  if (lower.includes('syntaxerror')) return 'SyntaxError';
  if (lower.includes('nameerror')) return 'NameError';
  if (lower.includes('referenceerror') || lower.includes('is not defined')) {
    return params.language === 'python' ? 'NameError' : 'UndefinedReference';
  }
  if (lower.includes('typeerror')) return 'TypeError';
  if (lower.includes('indexerror') || lower.includes('out of bounds')) return 'IndexError';
  if (lower.includes('keyerror')) return 'KeyError';
  if (lower.includes('valueerror')) return 'ValueError';
  if (lower.includes('zerodivision') || lower.includes('division by zero')) return 'ZeroDivisionError';
  if (lower.includes('timeout') || lower.includes('infinite') || lower.includes('مهلة')) {
    return 'TimeoutError';
  }
  if (lower.includes('off') || lower.includes('range(') || lower.includes('boundary')) {
    return 'OffByOne';
  }

  return 'LogicError';
}

export function computeSm2Next(
  prevInterval: number,
  prevEase: number,
  prevReps: number,
  quality: number, // 0..5 (3+ means pass)
): { interval: number; ease: number; reps: number; nextReviewAt: string } {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let reps = prevReps;
  let interval = prevInterval;

  if (q < 3) {
    reps = 0;
    interval = 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 3;
    else interval = Math.min(180, Math.round(interval * prevEase));
    reps += 1;
  }

  const nextEase = Math.max(
    1.3,
    Math.min(3.0, Number((prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))),
  );

  const due = new Date();
  due.setDate(due.getDate() + interval);

  return {
    interval,
    ease: nextEase,
    reps,
    nextReviewAt: due.toISOString(),
  };
}

function getCacheKey(uid?: string | null): string {
  return `${MISTAKES_CACHE_PREFIX}${uid || 'guest'}`;
}

export function getCachedMistakes(uid?: string | null): MistakeEntry[] {
  try {
    const raw = localStorage.getItem(getCacheKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MistakeEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedMistakes(uid: string | null | undefined, items: MistakeEntry[]): void {
  try {
    localStorage.setItem(getCacheKey(uid), JSON.stringify(items.slice(0, 150)));
  } catch {
    // ignore storage quota errors
  }
}

function makeMistakeDocId(language: string, errorType: string, refId: string): string {
  const cleanRef = (refId || 'general').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const cleanErr = errorType.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const cleanLang = language.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 20);
  return `${cleanLang}_${cleanErr}_${cleanRef}`.slice(0, 120);
}

export async function fetchMistakes(uid?: string | null): Promise<MistakeEntry[]> {
  const local = getCachedMistakes(uid);
  if (!uid || !auth.currentUser?.emailVerified) {
    return local;
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'mistakes'),
        orderBy('updatedAt', 'desc'),
        limit(120),
      ),
    );
    if (snap.empty) return local;
    const remote = snap.docs.map((d) => d.data() as MistakeEntry);
    saveCachedMistakes(uid, remote);
    return remote;
  } catch {
    return local;
  }
}

export async function logMistake(
  uid: string | null | undefined,
  params: {
    language: LanguageId;
    sourceType: MistakeSourceType;
    lessonId?: string;
    taskId?: string;
    concepts: string[];
    errorType: NormalizedErrorType;
    errorMessage: string;
    codeSnippet: string;
  },
): Promise<MistakeEntry> {
  const refKey = params.lessonId || params.taskId || 'general';
  const id = makeMistakeDocId(params.language, params.errorType, refKey);
  const existing = getCachedMistakes(uid);
  const prev = existing.find((m) => m.id === id);
  const nowIso = new Date().toISOString();

  const nextEntry: MistakeEntry = {
    id,
    uid: uid || 'guest',
    language: params.language,
    sourceType: params.sourceType,
    lessonId: params.lessonId?.slice(0, 120),
    taskId: params.taskId?.slice(0, 120),
    concepts: Array.from(new Set([...(prev?.concepts || []), ...(params.concepts || [])])).slice(0, 10),
    errorType: params.errorType,
    errorMessage: (params.errorMessage || params.errorType).slice(0, 950),
    codeSnippet: (params.codeSnippet || '').slice(0, 3800),
    fixed: false,
    occurrences: Math.min(9999, (prev?.occurrences || 0) + 1),
    reviewInterval: 0,
    reviewEase: prev?.reviewEase || 2.5,
    reviewReps: 0,
    nextReviewAt: nowIso,
    lastReviewedAt: prev?.lastReviewedAt,
  };

  const merged = [nextEntry, ...existing.filter((m) => m.id !== id)].slice(0, 150);
  saveCachedMistakes(uid, merged);

  if (uid && auth.currentUser?.uid === uid && auth.currentUser.emailVerified) {
    try {
      const ref = doc(db, 'users', uid, 'mistakes', id);
      const payload: Record<string, unknown> = {
        id: nextEntry.id,
        uid,
        language: nextEntry.language,
        sourceType: nextEntry.sourceType,
        concepts: nextEntry.concepts,
        errorType: nextEntry.errorType,
        errorMessage: nextEntry.errorMessage,
        codeSnippet: nextEntry.codeSnippet,
        fixed: false,
        occurrences: nextEntry.occurrences,
        reviewInterval: nextEntry.reviewInterval,
        reviewEase: nextEntry.reviewEase,
        reviewReps: nextEntry.reviewReps,
        nextReviewAt: nextEntry.nextReviewAt,
        updatedAt: serverTimestamp(),
      };
      if (nextEntry.lessonId) payload.lessonId = nextEntry.lessonId;
      if (nextEntry.taskId) payload.taskId = nextEntry.taskId;
      if (nextEntry.lastReviewedAt) payload.lastReviewedAt = nextEntry.lastReviewedAt;

      if (prev) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
    } catch {
      // Offline cache retains the entry cleanly
    }
  }

  return nextEntry;
}

export async function markMistakeConceptFixed(
  uid: string | null | undefined,
  language: LanguageId,
  refId: string,
): Promise<void> {
  const existing = getCachedMistakes(uid);
  const matching = existing.filter(
    (m) =>
      m.language === language &&
      !m.fixed &&
      (m.lessonId === refId || m.taskId === refId),
  );
  if (matching.length === 0) return;

  const dueSoon = new Date();
  dueSoon.setDate(dueSoon.getDate() + 1);
  const nextIso = dueSoon.toISOString();

  const updatedList = existing.map((m) =>
    matching.some((match) => match.id === m.id)
      ? { ...m, fixed: true, nextReviewAt: nextIso }
      : m,
  );
  saveCachedMistakes(uid, updatedList);

  if (uid && auth.currentUser?.uid === uid && auth.currentUser.emailVerified) {
    for (const item of matching.slice(0, 4)) {
      try {
        await updateDoc(doc(db, 'users', uid, 'mistakes', item.id), {
          fixed: true,
          nextReviewAt: nextIso,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore offline errors
      }
    }
  }
}

export async function reviewMistakeItem(
  uid: string | null | undefined,
  mistakeId: string,
  passed: boolean,
): Promise<MistakeEntry | null> {
  const existing = getCachedMistakes(uid);
  const target = existing.find((m) => m.id === mistakeId);
  if (!target) return null;

  const sm2 = computeSm2Next(
    target.reviewInterval,
    target.reviewEase,
    target.reviewReps,
    passed ? 4 : 1,
  );
  const nowIso = new Date().toISOString();

  const updated: MistakeEntry = {
    ...target,
    fixed: passed ? true : target.fixed,
    reviewInterval: sm2.interval,
    reviewEase: sm2.ease,
    reviewReps: sm2.reps,
    nextReviewAt: sm2.nextReviewAt,
    lastReviewedAt: nowIso,
  };

  saveCachedMistakes(
    uid,
    existing.map((m) => (m.id === mistakeId ? updated : m)),
  );

  if (uid && auth.currentUser?.uid === uid && auth.currentUser.emailVerified) {
    try {
      await updateDoc(doc(db, 'users', uid, 'mistakes', mistakeId), {
        fixed: updated.fixed,
        reviewInterval: updated.reviewInterval,
        reviewEase: updated.reviewEase,
        reviewReps: updated.reviewReps,
        nextReviewAt: updated.nextReviewAt,
        lastReviewedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore offline
    }
  }

  return updated;
}

export function findMatchingMistakeForConcept(
  uid: string | null | undefined,
  language: LanguageId,
  concept: string,
): MistakeEntry | null {
  const list = getCachedMistakes(uid);
  const needle = concept.toLowerCase();
  const match = list.find(
    (m) =>
      m.language === language &&
      (m.errorType.toLowerCase().includes(needle) ||
        m.concepts.some((c) => c.toLowerCase().includes(needle) || needle.includes(c.toLowerCase()))),
  );
  return match ?? null;
}

export interface MistakeMiniChallenge {
  kind: 'code' | 'mcq';
  title: string;
  prompt: string;
  starterCode?: string;
  tests?: CodeTestCase[];
  options?: string[];
  correctIndex?: number;
  explanation: string;
}

export function getMiniChallengeForMistake(
  entry: MistakeEntry,
  isEn: boolean,
): MistakeMiniChallenge {
  const err = entry.errorType;
  if (entry.language === 'python') {
    if (err === 'SyntaxError' || err === 'IndentationError') {
      return {
        kind: 'code',
        title: isEn ? 'Fix the Syntax & Indentation' : 'صلّح الصياغة والمسافات',
        prompt: isEn
          ? 'Fix the missing colon and indentation so this prints "Pass".'
          : 'صلّح النقطتين والمسافات البادئة عشان الكود يطبع "Pass".',
        starterCode: 'score = 80\nif score >= 50\nprint("Pass")',
        tests: [{ expectedStdout: 'Pass' }],
        explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
      };
    }
    if (err === 'TypeError' || err === 'ValueError') {
      return {
        kind: 'code',
        title: isEn ? 'Fix Type Conversion' : 'صلّح تحويل الأنواع',
        prompt: isEn
          ? 'Convert the string price to int and print price + 10.'
          : 'حوّل النص إلى رقم صحيح واطبع السعر بعد إضافة 10.',
        starterCode: 'price = "40"\nprint(price + 10)',
        tests: [{ expectedStdout: '50' }],
        explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
      };
    }
    if (err === 'ZeroDivisionError') {
      return {
        kind: 'code',
        title: isEn ? 'Guard Division by Zero' : 'احمِ القسمة من الصفر',
        prompt: isEn
          ? 'Print total / count if count > 0, otherwise print 0.'
          : 'اطبع ناتج القسمة لو count > 0 وإلا اطبع 0.',
        starterCode: 'total = 100\ncount = 0\nprint(total / count)',
        tests: [{ expectedStdout: '0' }],
        explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
      };
    }
    if (err === 'IndexError' || err === 'OffByOne') {
      return {
        kind: 'code',
        title: isEn ? 'Fix Loop Boundary' : 'اضبط حدود القائمة والتكرار',
        prompt: isEn
          ? 'Print the last element of nums = [10, 20, 30] without IndexError.'
          : 'اطبع آخر عنصر في القائمة [10, 20, 30] بدون تجاوز الحدود.',
        starterCode: 'nums = [10, 20, 30]\nprint(nums[3])',
        tests: [{ expectedStdout: '30' }],
        explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
      };
    }
    if (err === 'NameError') {
      return {
        kind: 'code',
        title: isEn ? 'Fix Undefined Variable' : 'عرّف المتغير المفقود',
        prompt: isEn
          ? 'Fix the typo so the code prints 25.'
          : 'صلّح اسم المتغير عشان الكود يطبع 25.',
        starterCode: 'points = 25\nprint(point)',
        tests: [{ expectedStdout: '25' }],
        explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
      };
    }
  }

  if (entry.language === 'javascript') {
    return {
      kind: 'code',
      title: isEn ? 'Fix the JS Snippet' : 'صلّح كود JavaScript',
      prompt: isEn
        ? 'Fix this function so console.log prints 15.'
        : 'صلّح الكود عشان يطبع 15.',
      starterCode: 'const a = "10";\nconst b = 5;\nconsole.log(Number(a) + b);',
      tests: [{ expectedStdout: '15' }],
      explanation: ERROR_PATTERN_GUIDES[err][isEn ? 'fixPatternEn' : 'fixPatternAr'],
    };
  }

  const guide = ERROR_PATTERN_GUIDES[err] || ERROR_PATTERN_GUIDES.LogicError;
  return {
    kind: 'mcq',
    title: isEn ? guide.labelEn : guide.labelAr,
    prompt: isEn
      ? `Which fix resolves "${guide.labelEn}" cleanly?`
      : `أنهي تعديل يحل مشكلة "${guide.labelAr}" بشكل صحيح؟`,
    options: [
      guide.goodCode,
      guide.badCode,
      isEn ? 'Ignore the error and re-run without changes' : 'تجاهل الخطأ وأعد التشغيل كما هو',
    ],
    correctIndex: 0,
    explanation: isEn ? guide.sirajExplanationEn : guide.sirajExplanationAr,
  };
}
