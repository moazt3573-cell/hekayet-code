import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  CheckCircle2,
  Eye,
  Flame,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
  StickyNote,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getLanguageMeta,
  getLanguages,
  getLessonById,
  getLessonsForLanguage,
} from '../../lib/curriculumLoader';
import {
  ERROR_PATTERN_GUIDES,
  fetchMistakes,
  getMiniChallengeForMistake,
  reviewMistakeItem,
} from '../../lib/mistakeEngine';
import { addXpToProfile, getLanguageProgress } from '../../lib/progressUtils';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import {
  FlashcardStatus,
  LessonNote,
  loadFlashcardProgress,
  loadLessonBookmarks,
  loadLessonNotes,
  saveLessonNote,
  setFlashcardStatus,
  toggleLessonBookmark,
} from '../../lib/studyStorage';
import { MistakeEntry } from '../../types/academic';
import { LessonData } from '../../types/curriculum';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';

interface ConceptFlashcard {
  id: string; // `${langId}:${lesson.id}`
  langId: LanguageId;
  lessonId: string;
  level: number;
  lessonTitle: string;
  concepts: string[];
  summary: string;
  sampleCode: string;
  completedByUser: boolean;
}

function extractLessonSummary(lesson: LessonData): string {
  for (const step of lesson.steps) {
    if (step.type === 'mcq' && step.explanation) {
      return step.explanation;
    }
    if (step.type === 'predict_output' && step.explanation) {
      return step.explanation;
    }
  }
  const teacherMsgs = lesson.steps.filter((s) => s.type === 'msg' && s.who === 'teacher');
  const longest = teacherMsgs.sort((a, b) => (b.type === 'msg' ? b.text.length : 0) - (a.type === 'msg' ? a.text.length : 0))[0];
  if (longest && longest.type === 'msg') {
    return longest.text;
  }
  return lesson.title;
}

function extractSampleCode(lesson: LessonData): string {
  for (const step of lesson.steps) {
    if (step.type === 'code_challenge' && step.solutionCode) {
      return step.solutionCode;
    }
  }
  for (const step of lesson.steps) {
    if (step.type === 'predict_output' && step.code) {
      return step.code;
    }
    if (step.type === 'msg' && step.codeSnippet) {
      return step.codeSnippet;
    }
  }
  return '';
}

export function ReviewPage() {
  const { user, progress, settings, saveProgress, awardBadge, recordActivityStreak } = useApp();
  const isEn = settings.locale === 'en';
  const uid = user?.uid ?? null;

  const availableLangs = useMemo(
    () => getLanguages().filter((l) => l.status === 'active'),
    [],
  );

  const [activeTab, setActiveTab] = useState<'daily' | 'flashcards' | 'bookmarks'>('daily');
  const [langFilter, setLangFilter] = useState<'all' | LanguageId>('all');
  const [cardProgress, setCardProgress] = useState<Record<string, FlashcardStatus>>(() =>
    loadFlashcardProgress(uid),
  );
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadLessonBookmarks(uid));
  const [notesMap, setNotesMap] = useState<Record<string, LessonNote>>(() => loadLessonNotes(uid));
  const [flipped, setFlipped] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  // SM-2 Daily Mistake Review state
  const [dueMistakes, setDueMistakes] = useState<MistakeEntry[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewDoneCount, setReviewDoneCount] = useState(0);
  const [reviewCode, setReviewCode] = useState('');
  const [reviewRun, setReviewRun] = useState<RunnerResult | null>(null);
  const [reviewRunning, setReviewRunning] = useState(false);
  const [reviewMcqChoice, setReviewMcqChoice] = useState<number | null>(null);
  const [reviewItemPassed, setReviewItemPassed] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);

  useEffect(() => {
    setCardProgress(loadFlashcardProgress(uid));
    setBookmarks(loadLessonBookmarks(uid));
    setNotesMap(loadLessonNotes(uid));
    fetchMistakes(uid).then((list) => {
      const now = new Date().toISOString();
      const due = list
        .filter((m) => !m.fixed || m.nextReviewAt <= now)
        .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt))
        .slice(0, 8);
      setDueMistakes(due);
      setReviewIdx(0);
      setReviewDoneCount(0);
      setSessionComplete(false);
    });
  }, [uid]);

  const currentMistake = dueMistakes[reviewIdx] ?? null;
  const currentChallenge = useMemo(
    () => (currentMistake ? getMiniChallengeForMistake(currentMistake, isEn) : null),
    [currentMistake, isEn],
  );

  useEffect(() => {
    setReviewCode(currentChallenge?.starterCode || '');
    setReviewRun(null);
    setReviewMcqChoice(null);
    setReviewItemPassed(false);
  }, [currentChallenge, reviewIdx]);

  const finishReviewItem = async (passed: boolean) => {
    if (!currentMistake) return;
    await reviewMistakeItem(uid, currentMistake.id, passed);
    if (passed) {
      setReviewItemPassed(true);
      setReviewDoneCount((c) => c + 1);
      recordActivityStreak();
      if (user) {
        saveProgress((prev) => addXpToProfile(prev, currentMistake.language, 15), true);
        const latest = await fetchMistakes(uid);
        if (latest.filter((m) => m.fixed).length >= 5) {
          awardBadge('mistakes_mastered');
        }
      }
    }
  };

  const handleNextReview = () => {
    if (reviewIdx + 1 >= dueMistakes.length) {
      setSessionComplete(true);
    } else {
      setReviewIdx((i) => i + 1);
    }
  };

  const allCards = useMemo<ConceptFlashcard[]>(() => {
    const out: ConceptFlashcard[] = [];
    for (const lang of availableLangs) {
      const lp = progress ? getLanguageProgress(progress, lang.id) : null;
      const completedSet = new Set(lp?.completedLessons || []);
      const lessons = getLessonsForLanguage(lang.id);
      for (const lesson of lessons) {
        if (!lesson.concepts || lesson.concepts.length === 0) continue;
        out.push({
          id: `${lang.id}:${lesson.id}`,
          langId: lang.id,
          lessonId: lesson.id,
          level: lesson.level,
          lessonTitle: lesson.title,
          concepts: lesson.concepts,
          summary: extractLessonSummary(lesson),
          sampleCode: extractSampleCode(lesson),
          completedByUser: completedSet.has(lesson.id),
        });
      }
    }
    return out;
  }, [availableLangs, progress]);

  const deck = useMemo(() => {
    const filtered = allCards.filter((c) => langFilter === 'all' || c.langId === langFilter);
    const weight = (c: ConceptFlashcard) => {
      const st = cardProgress[c.id] ?? 'new';
      const statusRank = st === 'review' ? 0 : st === 'new' ? 1 : 2;
      const doneBoost = c.completedByUser ? 0 : 1;
      return statusRank * 10 + doneBoost;
    };
    const sorted = [...filtered].sort((a, b) => {
      const diff = weight(a) - weight(b);
      if (diff !== 0) return diff;
      if (shuffleSeed > 0) {
        const ha = (a.id.charCodeAt(0) * 31 + shuffleSeed * 17 + a.lessonId.charCodeAt(0)) % 97;
        const hb = (b.id.charCodeAt(0) * 31 + shuffleSeed * 17 + b.lessonId.charCodeAt(0)) % 97;
        return ha - hb;
      }
      return a.level - b.level;
    });
    return sorted;
  }, [allCards, langFilter, cardProgress, shuffleSeed]);

  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
  }, [langFilter, shuffleSeed]);

  const currentCard = deck[cardIndex] ?? null;

  const masteredCount = useMemo(
    () => allCards.filter((c) => cardProgress[c.id] === 'mastered').length,
    [allCards, cardProgress],
  );
  const reviewCount = useMemo(
    () => allCards.filter((c) => cardProgress[c.id] === 'review').length,
    [allCards, cardProgress],
  );

  const handleRateCard = (status: FlashcardStatus) => {
    if (!currentCard) return;
    const next = setFlashcardStatus(currentCard.id, status, uid);
    setCardProgress(next);
    setFlipped(false);
    setCardIndex((prev) => (deck.length > 0 ? (prev + 1) % deck.length : 0));
  };

  const handleResetDeck = () => {
    for (const c of deck) {
      setFlashcardStatus(c.id, 'new', uid);
    }
    setCardProgress(loadFlashcardProgress(uid));
    setCardIndex(0);
    setFlipped(false);
  };

  const bookmarkedItems = useMemo(() => {
    return bookmarks
      .map((key) => {
        const [langRaw, ...rest] = key.split(':');
        const langId = langRaw as LanguageId;
        const lessonId = rest.join(':');
        const lesson = getLessonById(lessonId, langId);
        if (!lesson) return null;
        return {
          key,
          langId,
          lessonId,
          lesson,
          meta: getLanguageMeta(langId),
          note: notesMap[key]?.note ?? '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [bookmarks, notesMap]);

  const savedNotesList = useMemo(() => {
    return Object.values(notesMap).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [notesMap]);

  const masteryPct = allCards.length > 0 ? Math.round((masteredCount / allCards.length) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Spaced Concept Mastery' : 'مركز المراجعة والبطاقات الذكية'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'Concepts, Bookmarks & Notes' : 'المراجعة السريعة والملاحظات'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
            {isEn
              ? 'Test your recall of key concepts across lessons and revisit your bookmarked stories.'
              : 'اختبر تذكّرك للمفاهيم البرمجية في الدروس وراجع الدروس المحفوظة وملاحظاتك الشخصية.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center">
          <div className="rounded-xl px-3.5 py-2.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Mastered' : 'متقَن'}</p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
              {masteredCount}/{allCards.length}
            </p>
          </div>
          <div className="rounded-xl px-3.5 py-2.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'To Review' : 'للمراجعة'}</p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-400 tabular-nums">{reviewCount}</p>
          </div>
          <div className="rounded-xl px-3.5 py-2.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Saved' : 'المحفوظة'}</p>
            <p className="text-lg font-black text-[var(--hc-cyan)] tabular-nums">
              {bookmarks.length + savedNotesList.length}
            </p>
          </div>
        </div>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors min-h-[40px] ${
              activeTab === 'daily'
                ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isEn ? 'Daily Mistake Review' : 'مراجعة اليوم'} ({dueMistakes.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('flashcards')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors min-h-[40px] ${
              activeTab === 'flashcards'
                ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEn ? 'Concept Flashcards' : 'بطاقات المفاهيم'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookmarks')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors min-h-[40px] ${
              activeTab === 'bookmarks'
                ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isEn ? 'Bookmarks & Notes' : 'الإشارات والملاحظات'} ({bookmarks.length + savedNotesList.length})
            </span>
          </button>
        </div>

        {activeTab === 'flashcards' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value as 'all' | LanguageId)}
              aria-label={isEn ? 'Filter flashcards by language' : 'تصفية البطاقات حسب اللغة'}
              className="px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] focus:outline-none"
            >
              <option value="all">{isEn ? 'All Tracks' : 'كل المسارات'}</option>
              {availableLangs.map((l) => (
                <option key={l.id} value={l.id}>
                  {isEn ? l.nameEn : l.nameAr}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShuffleSeed((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Shuffle' : 'خلط'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetDeck}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Reset Deck' : 'تصفير'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Mastery progress bar */}
      {activeTab === 'flashcards' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hc-muted)]">
            <span>{isEn ? 'Overall Concept Mastery' : 'نسبة إتقان المفاهيم'}</span>
            <span className="font-mono font-bold text-[var(--hc-cyan)] tabular-nums">
              {masteryPct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--hc-surface-2)] overflow-hidden">
            <div
              className="h-full hc-gradient-bg transition-all duration-300"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
        </div>
      )}

      {/* TAB 0: SM-2 Daily Mistake Review */}
      {activeTab === 'daily' && (
        <section className="space-y-4">
          {dueMistakes.length === 0 ? (
            <div className="rounded-2xl p-8 text-center bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <CharacterAvatar who="teacher" mood="proud" size={64} className="mx-auto" />
              <h2 className="text-lg font-black text-[var(--hc-text)]">
                {isEn
                  ? 'No overdue mistakes to review today!'
                  : 'مفيش أخطاء مستحقة للمراجعة النهارده!'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-md mx-auto">
                {isEn
                  ? 'Great job keeping up! Practice Concept Flashcards or inspect your full Mistake Notebook.'
                  : 'ممتاز! تقدر تكمل بطاقات المفاهيم أو تراجع سجل أخطائك بالكامل.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('flashcards')}
                  className="px-4 py-2.5 rounded-xl hc-gradient-bg font-bold text-xs"
                >
                  {isEn ? 'Open Flashcards' : 'افتح بطاقات المفاهيم'}
                </button>
                <Link
                  to="/mistakes"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-bold text-xs text-[var(--hc-text)]"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Mistake Notebook' : 'دفتر أخطائي'}</span>
                </Link>
              </div>
            </div>
          ) : sessionComplete ? (
            <div className="rounded-2xl p-8 text-center bg-[var(--hc-surface)] border border-emerald-500/35 space-y-4">
              <CharacterAvatar who="student" mood="celebrating" size={68} className="mx-auto" />
              <h2 className="text-xl font-black text-[var(--hc-text)]">
                {isEn
                  ? `Daily Review Complete! (${reviewDoneCount} mastered)`
                  : `أتممت جلسة مراجعة اليوم! (${reviewDoneCount} أخطاء مُتقَنة)`}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
                {isEn
                  ? 'Your spaced repetition schedule (SM-2) has been updated and your daily goal progressed.'
                  : 'تم تحديث جدول المراجعة المتباعدة (SM-2) وإضافة نقاط الخبرة إلى هدفك اليومي.'}
              </p>
              <Link
                to="/mistakes"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-xs sm:text-sm"
              >
                <Wrench className="w-4 h-4" />
                <span>{isEn ? 'View Mistake Notebook' : 'عرض دفتر أخطائي'}</span>
              </Link>
            </div>
          ) : (
            currentMistake &&
            currentChallenge && (
              <div className="rounded-2xl p-5 sm:p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-gradient-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[var(--hc-cyan)]">
                    <Wrench className="w-4 h-4" />
                    <span>
                      {isEn
                        ? ERROR_PATTERN_GUIDES[currentMistake.errorType].labelEn
                        : ERROR_PATTERN_GUIDES[currentMistake.errorType].labelAr}
                    </span>
                  </div>
                  <span className="font-mono text-[var(--hc-muted)] tabular-nums">
                    {reviewIdx + 1} / {dueMistakes.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-lg font-black text-[var(--hc-text)]">
                    {currentChallenge.title}
                  </h2>
                  <p className="text-sm text-[var(--hc-text)] leading-relaxed">
                    {currentChallenge.prompt}
                  </p>
                </div>

                {currentChallenge.kind === 'code' ? (
                  <CodeWorkspaceEditor
                    language={currentMistake.language}
                    editorMode={getLanguageMeta(currentMistake.language).editorMode}
                    code={reviewCode}
                    onChange={setReviewCode}
                    onRun={async () => {
                      if (!currentChallenge.tests || reviewRunning) return;
                      setReviewRunning(true);
                      const runner = getRunnerForLanguage(currentMistake.language);
                      const res = await runner.run(reviewCode, currentChallenge.tests, undefined, 5000);
                      setReviewRun(res);
                      setReviewRunning(false);
                      await finishReviewItem(res.passed);
                    }}
                    onReset={() => {
                      setReviewCode(currentChallenge.starterCode || '');
                      setReviewRun(null);
                    }}
                    isDark={settings.theme === 'dark'}
                    locale={settings.locale}
                    isRunning={reviewRunning}
                    runResult={reviewRun}
                    runLabel={isEn ? 'Verify Fix' : 'تحقق من الحل'}
                    minHeight="160px"
                    fontSize={settings.editorFontSize}
                    softWrap={settings.editorSoftWrap}
                  />
                ) : (
                  <div className="space-y-2">
                    {(currentChallenge.options || []).map((opt, oIdx) => {
                      const picked = reviewMcqChoice === oIdx;
                      const correct = oIdx === currentChallenge.correctIndex;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={async () => {
                            if (reviewItemPassed) return;
                            setReviewMcqChoice(oIdx);
                            await finishReviewItem(correct);
                          }}
                          className={`w-full text-start p-3 rounded-xl border font-mono text-xs min-h-[44px] ${
                            picked && correct
                              ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                              : picked && !correct
                                ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300'
                                : 'bg-[var(--hc-surface-2)] border-[var(--hc-border)] text-[var(--hc-text)]'
                          }`}
                        >
                          <span dir="ltr" className="whitespace-pre-wrap block text-left">
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--hc-border)]">
                  {reviewItemPassed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      <Sparkles className="w-4 h-4" />
                      <span>{isEn ? 'Nice! +15 XP & scheduled ahead' : 'ممتاز! +15 XP وتمت جدولة المراجعة'}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--hc-muted)]">
                      {isEn ? 'Solve to earn +15 XP' : 'حلّها واكسب +15 XP'}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleNextReview}
                    className="px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs min-h-[40px]"
                  >
                    {reviewIdx + 1 >= dueMistakes.length
                      ? isEn
                        ? 'Finish Session'
                        : 'إنهاء الجلسة'
                      : isEn
                        ? 'Next Item'
                        : 'العنصر التالي'}
                  </button>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* TAB 1: Concept Flashcards */}
      {activeTab === 'flashcards' && (
        <div>
          {!currentCard ? (
            <div className="rounded-2xl p-10 text-center bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <p className="text-sm font-bold text-[var(--hc-text)]">
                {isEn ? 'No flashcards match this filter.' : 'لا توجد بطاقات متاحة لهذا التصفية.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${currentCard.id}-${flipped ? 'back' : 'front'}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-2xl p-6 sm:p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-gradient-border space-y-5 min-h-[300px] flex flex-col justify-between"
                >
                  {/* Card Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="inline-flex items-center gap-2 font-bold text-[var(--hc-muted)]">
                      <span style={{ color: getLanguageMeta(currentCard.langId).color }}>
                        <LanguageIcon
                          iconName={getLanguageMeta(currentCard.langId).icon}
                          className="w-4 h-4"
                        />
                      </span>
                      <span>
                        {isEn
                          ? getLanguageMeta(currentCard.langId).nameEn
                          : getLanguageMeta(currentCard.langId).nameAr}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {isEn ? `Lesson ${currentCard.lessonId}` : `الدرس ${currentCard.lessonId}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {cardProgress[currentCard.id] === 'mastered' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Mastered' : 'متقَن'}</span>
                        </span>
                      )}
                      {cardProgress[currentCard.id] === 'review' && (
                        <span className="text-amber-700 dark:text-amber-400 font-bold">
                          {isEn ? 'Needs Review' : 'تحتاج مراجعة'}
                        </span>
                      )}
                      <span className="font-mono text-[var(--hc-muted)] tabular-nums">
                        {cardIndex + 1} / {deck.length}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  {!flipped ? (
                    <div className="space-y-4 py-4">
                      <h2 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
                        {currentCard.lessonTitle}
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {currentCard.concepts.map((concept) => (
                          <span
                            key={concept}
                            dir="ltr"
                            className="px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs sm:text-sm font-bold text-[var(--hc-cyan)]"
                          >
                            {concept}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--hc-muted)] pt-2">
                        {isEn
                          ? 'Try recalling how these concepts work in code before flipping the card.'
                          : 'حاول استرجاع فكرة هذه المفاهيم وكيف تُكتب بالكود قبل كشف الإجابة.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] space-y-1.5">
                        <p className="text-xs font-extrabold text-[var(--hc-cyan)]">
                          {currentCard.lessonTitle}
                        </p>
                        <p className="text-sm text-[var(--hc-text)] leading-relaxed">
                          {currentCard.summary}
                        </p>
                      </div>

                      {currentCard.sampleCode && (
                        <pre
                          dir="ltr"
                          className="p-4 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs sm:text-sm text-left overflow-x-auto max-h-56"
                        >
                          {currentCard.sampleCode}
                        </pre>
                      )}
                    </div>
                  )}

                  {/* Card Controls */}
                  <div className="pt-4 border-t border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3">
                    {!flipped ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setFlipped(true)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm hover:brightness-105"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                          <span>{isEn ? 'Reveal Explanation & Code' : 'اكشف الشرح والكود'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFlipped(false);
                            setCardIndex((prev) => (prev + 1) % deck.length);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
                        >
                          <span>{isEn ? 'Skip' : 'تخطي'}</span>
                          {isEn ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleRateCard('review')}
                            className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-extrabold text-xs hover:bg-amber-500/25"
                          >
                            {isEn ? 'Needs Practice' : 'أحتاج مراجعتها'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRateCard('mastered')}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 font-extrabold text-xs hover:bg-emerald-500/25"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isEn ? 'Got It!' : 'أتقنتها!'}</span>
                          </button>
                        </div>

                        <Link
                          to={`/lesson/${currentCard.langId}/${currentCard.lessonId}`}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hc-cyan)] hover:underline"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Open Full Lesson' : 'فتح الدرس كاملاً'}</span>
                        </Link>
                      </>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Bookmarks & Personal Notes */}
      {activeTab === 'bookmarks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bookmarked Lessons */}
          <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--hc-text)] flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[var(--hc-cyan)]" aria-hidden="true" />
                <span>{isEn ? 'Bookmarked Lessons' : 'الدروس المفضلة'}</span>
              </h2>
              <span className="text-xs font-mono text-[var(--hc-muted)] tabular-nums">
                {bookmarkedItems.length}
              </span>
            </div>

            {bookmarkedItems.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
                {isEn
                  ? 'No bookmarked lessons yet. Tap the bookmark button inside any lesson to save it here.'
                  : 'لا توجد دروس محفوظة بعد. اضغط أيقونة الحفظ داخل أي درس لتصل إليه بسرعة من هنا.'}
              </p>
            ) : (
              <div className="space-y-3">
                {bookmarkedItems.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl p-3.5 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex items-center justify-between gap-3"
                  >
                    <Link
                      to={`/lesson/${item.langId}/${item.lessonId}`}
                      className="min-w-0 flex-1 space-y-1 hover:text-[var(--hc-cyan)] transition-colors"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--hc-muted)]">
                        <span style={{ color: item.meta.color }}>
                          <LanguageIcon iconName={item.meta.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span>{isEn ? item.meta.nameEn : item.meta.nameAr}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{item.lessonId}</span>
                      </div>
                      <p className="text-sm font-extrabold text-[var(--hc-text)] truncate">
                        {item.lesson.title}
                      </p>
                    </Link>

                    <button
                      type="button"
                      onClick={() =>
                        setBookmarks(toggleLessonBookmark(item.langId, item.lessonId, uid))
                      }
                      aria-label={isEn ? 'Remove bookmark' : 'إزالة الإشارة'}
                      className="p-2 rounded-lg text-[var(--hc-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Personal Study Notes */}
          <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--hc-text)] flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <span>{isEn ? 'Personal Study Notes' : 'ملاحظاتي الدراسية'}</span>
              </h2>
              <span className="text-xs font-mono text-[var(--hc-muted)] tabular-nums">
                {savedNotesList.length}
              </span>
            </div>

            {savedNotesList.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)] py-6 text-center">
                {isEn
                  ? 'No study notes yet. Open the Notes drawer inside any lesson to jot down key takeaways.'
                  : 'لا توجد ملاحظات بعد. افتح زر الملاحظات داخل أي درس لتسجيل ملخصاتك الشخصية.'}
              </p>
            ) : (
              <div className="space-y-3">
                {savedNotesList.map((noteItem) => {
                  const meta = getLanguageMeta(noteItem.langId);
                  return (
                    <div
                      key={noteItem.key}
                      className="rounded-xl p-4 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={`/lesson/${noteItem.langId}/${noteItem.lessonId}`}
                          className="text-xs font-extrabold text-[var(--hc-cyan)] hover:underline truncate"
                        >
                          {isEn ? meta.nameEn : meta.nameAr} · {noteItem.lessonId} — {noteItem.lessonTitle}
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setNotesMap(
                              saveLessonNote(
                                noteItem.langId,
                                noteItem.lessonId,
                                noteItem.lessonTitle,
                                '',
                                uid,
                              ),
                            )
                          }
                          aria-label={isEn ? 'Delete note' : 'حذف الملاحظة'}
                          className="p-1 rounded-lg text-[var(--hc-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--hc-text)] whitespace-pre-wrap leading-relaxed">
                        {noteItem.note}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
