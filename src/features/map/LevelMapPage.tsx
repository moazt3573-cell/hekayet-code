import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, Flame, Lock, Play, Award, Sparkles, ArrowLeft, ArrowRight, Compass } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getCurriculum,
  getLanguageMeta,
  getLanguages,
  getLevelTest,
  getPlacementBank,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { getLanguageProgress } from '../../lib/progressUtils';
import { LanguageId } from '../../types/user';
import { ProgressRing } from '../../components/common/ProgressRing';
import { AnimatedNumber } from '../../components/common/AnimatedNumber';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';

const VALID_LANGS: LanguageId[] = [
  'python',
  'javascript',
  'htmlcss',
  'sql',
  'cpp',
  'java',
  'csharp',
];

export function LevelMapPage() {
  const { lang: langParam } = useParams();
  const navigate = useNavigate();
  const {
    user,
    progress,
    activeLanguage,
    setActiveLanguage,
    totalXp,
    settings,
    setAuthModalOpen,
    authBusy,
  } = useApp();

  const langId: LanguageId =
    langParam && VALID_LANGS.includes(langParam as LanguageId)
      ? (langParam as LanguageId)
      : activeLanguage;

  useEffect(() => {
    if (langParam && VALID_LANGS.includes(langParam as LanguageId) && langParam !== activeLanguage) {
      setActiveLanguage(langParam as LanguageId);
    }
  }, [langParam, activeLanguage, setActiveLanguage]);

  const isEn = settings.locale === 'en';
  const NextArrow = isEn ? ArrowRight : ArrowLeft;
  const allLanguages = getLanguages();
  const langMeta = getLanguageMeta(langId);
  const curriculum = getCurriculum(langId);
  const hasPlacement = Boolean(getPlacementBank(langId));

  const langProgress = progress
    ? getLanguageProgress(progress, langId)
    : {
        level: 1,
        completedLessons: [],
        levelScores: {},
        testedOutLevels: [],
        placement: { status: 'not_taken', score: 0, placedLevel: 1, takenAt: null },
        xp: 0,
        lastLessonId: '1.1',
        lastStepIndex: 0,
        solvedArenaIds: [],
      };

  const completedSet = new Set(langProgress.completedLessons ?? []);
  const testedOutSet = new Set(langProgress.testedOutLevels ?? []);
  const levelScores: Record<string, number> = langProgress.levelScores ?? {};
  const unlockedMaxLevel = langProgress.level ?? 1;

  const availableLessons = curriculum.levels.flatMap((l) =>
    l.lessons.filter((ls) => ls.status === 'available'),
  );
  const completedAvailableCount = availableLessons.filter((ls) => completedSet.has(ls.id)).length;
  const overallPercent =
    availableLessons.length > 0 ? (completedAvailableCount / availableLessons.length) * 100 : 0;

  const resumeLessonId =
    availableLessons.some((l) => l.id === langProgress.lastLessonId)
      ? langProgress.lastLessonId
      : availableLessons[0]?.id || '1.1';
  const resumeStep = langProgress.lastStepIndex || 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Compact Track Switcher Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label={isEn ? 'Select Track' : 'اختر المسار'}>
        {allLanguages.map((item) => {
          const selected = item.id === langId;
          const isSoon = item.status === 'coming_soon';
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setActiveLanguage(item.id);
                navigate(`/map/${item.id}`);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shrink-0 whitespace-nowrap ${
                selected
                  ? 'hc-gradient-border bg-[var(--hc-surface)] text-[var(--hc-text)] shadow-sm'
                  : 'bg-[var(--hc-surface)]/60 border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
              }`}
            >
              <span style={{ color: item.color }}>
                <LanguageIcon iconName={item.icon} className="w-4 h-4" />
              </span>
              <span>{isEn ? item.nameEn : item.nameAr}</span>
              {isSoon && (
                <span className="text-[10px] text-amber-700 dark:text-amber-400">
                  ({isEn ? 'Soon' : 'قريباً'})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Top Hero Resume Card */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <ProgressRing
            percent={overallPercent}
            size={74}
            strokeWidth={6}
            label={isEn ? 'Progress' : 'إجمالي الإنجاز'}
          />
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
              {isEn
                ? `${langMeta.nameEn} Journey`
                : `مسار ${langMeta.nameAr}${user ? ` — أهلاً يا ${progress?.displayName?.split(' ')[0] || 'بطل'}!` : ''}`}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-[var(--hc-muted)]">
              <span className="inline-flex items-center gap-1 font-bold text-[var(--hc-cyan)] tabular-nums">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {langProgress.xp} XP ({isEn ? 'Total' : 'الإجمالي'}: <AnimatedNumber value={totalXp} />)
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                {progress?.streak ?? 0} {isEn ? 'day streak' : 'يوم متتالي'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {completedAvailableCount} / {availableLessons.length} {isEn ? 'available lessons' : 'درس متاح'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {!user && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              disabled={authBusy}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:brightness-110 transition-all whitespace-nowrap"
            >
              {isEn ? 'Sign in to save' : 'سجّل لحفظ التقدم'}
            </button>
          )}
          {hasPlacement && langMeta.status === 'active' && (
            <Link
              to={`/placement/${langId}`}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-xs font-bold bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:brightness-110 transition-all whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-[var(--hc-cyan)]" aria-hidden="true" />
              <span>{isEn ? 'Placement Test' : 'تحديد المستوى'}</span>
            </Link>
          )}
          {availableLessons.length > 0 && langMeta.status === 'active' ? (
            <Link
              to={`/lesson/${langId}/${resumeLessonId}`}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-extrabold hc-gradient-bg hover:brightness-105 shadow-lg shadow-cyan-500/20 transition-all whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>
                {resumeStep > 0
                  ? isEn
                    ? `Resume (${resumeLessonId})`
                    : `أكمل من حيث توقفت (${resumeLessonId})`
                  : isEn
                  ? `Start Lesson ${resumeLessonId}`
                  : `ابدأ الدرس ${resumeLessonId}`}
              </span>
            </Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {availableLessons.length > 0 && (
                <Link
                  to={`/lesson/${langId}/${availableLessons[0].id}`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-extrabold hc-gradient-bg hover:brightness-105 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>{isEn ? 'Preview Lesson 1.1' : 'معاينة الدرس 1.1'}</span>
                </Link>
              )}
              <NotifyTrackButton langId={langId} size="md" />
            </div>
          )}
        </div>
      </section>

      {/* Track coming soon notice (for C++/Java/C# when locked) */}
      {langMeta.status === 'coming_soon' && (
        <div className="rounded-2xl p-5 bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <CharacterAvatar who="teacher" mood="happy" size={46} className="shrink-0" />
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-extrabold text-amber-800 dark:text-amber-300">
                {isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}
              </h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn
                  ? `Browse all ${curriculum.levels.length} levels below and preview available story lessons while cloud execution is unlocked in the paid plan.`
                  : `تقدر تستعرض خطة المستويات الـ ${curriculum.levels.length} كاملة بالأسفل وتعاين قصة الدرس الأول الآن.`}
              </p>
            </div>
          </div>
          <NotifyTrackButton langId={langId} size="md" />
        </div>
      )}

      {/* Winding Path of Levels */}
      <div className="space-y-8">
        {curriculum.levels.map((lvl) => {
          const isComingSoon = lvl.status === 'coming_soon' || langMeta.status === 'coming_soon';
          const isTestedOut = testedOutSet.has(lvl.level);
          const isLevelUnlocked = !isComingSoon && (lvl.level <= unlockedMaxLevel || isTestedOut);
          const levelCompletedLessons = lvl.lessons.filter((l) => completedSet.has(l.id)).length;
          const levelPercent =
            lvl.lessons.length > 0 ? (levelCompletedLessons / lvl.lessons.length) * 100 : 0;
          const hasTest = Boolean(getLevelTest(lvl.level, langId));
          const testScore = levelScores[String(lvl.level)];
          const allLessonsDone = lvl.lessons.every((l) => completedSet.has(l.id));

          return (
            <motion.section
              key={`${langId}_${lvl.level}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className={`rounded-2xl p-6 border ${
                isLevelUnlocked
                  ? 'bg-[var(--hc-surface)] border-[var(--hc-border)]'
                  : 'bg-[var(--hc-surface)]/55 border-[var(--hc-border)] opacity-80'
              }`}
            >
              {/* Level Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--hc-border)]">
                <div className="flex items-center gap-4">
                  <ProgressRing
                    percent={isComingSoon ? 0 : levelPercent}
                    size={56}
                    strokeWidth={5}
                    label={isEn ? `Level ${lvl.level} progress` : `تقدم المستوى ${lvl.level}`}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--hc-muted)]">
                      <span className="font-mono font-bold tabular-nums">
                        {isEn
                          ? `Level ${String(lvl.level).padStart(2, '0')}`
                          : `المستوى ${String(lvl.level).padStart(2, '0')}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr" className="font-mono">
                        {lvl.titleEn}
                      </span>
                      {isTestedOut && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {isEn
                              ? 'Tested-out (0 XP review)'
                              : 'تم اجتيازه بتحديد المستوى (مراجعة 0 XP)'}
                          </span>
                        </>
                      )}
                      {isComingSoon && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {isEn ? 'Coming Soon' : 'قريباً'}
                          </span>
                        </>
                      )}
                      {!isComingSoon && !isLevelUnlocked && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--hc-muted)]">
                            {isEn
                              ? `Pass Level ${lvl.level - 1} test to unlock`
                              : `اجتز اختبار المستوى ${lvl.level - 1} للفتح`}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[var(--hc-text)] mt-0.5">
                      {isEn ? lvl.titleEn : lvl.titleAr}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--hc-muted)] mt-0.5">
                      {lvl.description}
                    </p>
                  </div>
                </div>

                {typeof testScore === 'number' && (
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0 tabular-nums">
                    {isEn ? `Test score: ${testScore}%` : `درجة الاختبار: ${testScore}%`}
                  </div>
                )}
              </div>

              {/* Winding Lesson Path Nodes */}
              {!isComingSoon ? (
                <div className="pt-6 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {lvl.lessons.map((lesson, idx) => {
                      const isDone = completedSet.has(lesson.id);
                      const prevLesson = idx > 0 ? lvl.lessons[idx - 1] : null;
                      const isPrevDone = prevLesson ? completedSet.has(prevLesson.id) : true;
                      const canOpen =
                        isLevelUnlocked &&
                        (isTestedOut ||
                          idx === 0 ||
                          isPrevDone ||
                          isDone ||
                          lesson.id === resumeLessonId);

                      const isCurrent = lesson.id === resumeLessonId && !isDone;
                      const offsetClass = idx % 2 === 1 ? 'md:translate-y-1' : '';

                      return (
                        <div key={lesson.id} className={offsetClass}>
                          {canOpen ? (
                            <Link
                              to={`/lesson/${langId}/${lesson.id}`}
                              className={`group hc-card-hover flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                                isCurrent
                                  ? 'hc-gradient-border bg-[var(--hc-surface-2)]/70 shadow-md'
                                  : isDone
                                  ? 'bg-emerald-500/8 border-emerald-500/25 hover:border-emerald-500/50'
                                  : 'bg-[var(--hc-surface-2)]/40 border-[var(--hc-border)] hover:border-cyan-500/45'
                              }`}
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                                    isDone
                                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                                      : isCurrent
                                      ? 'hc-gradient-bg'
                                      : 'bg-[var(--hc-surface)] text-[var(--hc-text)] border border-[var(--hc-border)]'
                                  }`}
                                >
                                  {isDone ? <Check className="w-5 h-5" /> : lesson.id}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-[var(--hc-text)] truncate">
                                    {lesson.title}
                                  </p>
                                  <p className="text-xs text-[var(--hc-muted)] truncate mt-0.5">
                                    {lesson.storyHook}
                                  </p>
                                </div>
                              </div>

                              <NextArrow
                                className={`w-4 h-4 text-[var(--hc-muted)] group-hover:text-[var(--hc-cyan)] ${
                                  isEn ? 'group-hover:translate-x-0.5' : 'group-hover:-translate-x-0.5'
                                } transition-all shrink-0`}
                                aria-hidden="true"
                              />
                            </Link>
                          ) : (
                            <div
                              className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-bg)]/40 opacity-60 cursor-not-allowed"
                              aria-disabled="true"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--hc-surface-2)] text-[var(--hc-muted)] shrink-0">
                                  <Lock className="w-4 h-4" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-[var(--hc-text)] truncate">
                                    {lesson.id} · {lesson.title}
                                  </p>
                                  <p className="text-xs text-[var(--hc-muted)] truncate mt-0.5">
                                    {isEn ? 'Complete the previous lesson first' : 'أكمل الدرس السابق لفتحه'}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Level Test Gate Node */}
                  {hasTest && (
                    <div className="pt-3">
                      {isLevelUnlocked && (allLessonsDone || isTestedOut || typeof testScore === 'number') ? (
                        <Link
                          to={`/test/${langId}/${lvl.level}`}
                          className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-violet-500/35 bg-gradient-to-l from-violet-500/15 via-cyan-500/10 to-transparent hover:brightness-110 transition-all"
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0">
                              <Award className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div>
                              <p className="text-sm font-extrabold text-[var(--hc-text)]">
                                {isEn ? `Level ${lvl.level} Test` : `اختبار المستوى ${lvl.level}: ${lvl.titleAr}`}
                              </p>
                              <p className="text-xs text-[var(--hc-muted)] mt-0.5">
                                {isEn
                                  ? 'Score 70%+ to unlock the next level and earn +200 XP'
                                  : 'اجتز بنسبة 70% فأكثر لفتح المستوى التالي وحصد +200 XP'}
                              </p>
                            </div>
                          </div>
                          <span className="px-4 py-2 rounded-xl text-xs font-bold bg-violet-500 text-white whitespace-nowrap shrink-0">
                            {typeof testScore === 'number' && testScore >= 70
                              ? isEn
                                ? 'Retake Test'
                                : 'إعادة الاختبار'
                              : isEn
                              ? 'Start Test'
                              : 'ابدأ الاختبار'}
                          </span>
                        </Link>
                      ) : (
                        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-bg)]/40 opacity-65">
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] flex items-center justify-center shrink-0">
                              <Lock className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-[var(--hc-text)]">
                                {isEn ? `Level ${lvl.level} Test` : `اختبار المستوى ${lvl.level}`}
                              </p>
                              <p className="text-xs text-[var(--hc-muted)] mt-0.5">
                                {isEn
                                  ? 'Finish all lessons in this level to unlock'
                                  : 'أنهِ دروس المستوى لفتح الاختبار النهائي'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[var(--hc-muted)]">
                            {isEn ? 'Locked' : 'مغلق'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="pt-5 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {lvl.lessons.map((lesson) => {
                      const canPreview = lesson.status === 'available';
                      return canPreview ? (
                        <Link
                          key={lesson.id}
                          to={`/lesson/${langId}/${lesson.id}`}
                          className="group hc-card-hover flex items-center justify-between gap-3 p-4 rounded-2xl border border-amber-500/35 bg-amber-500/8 hover:border-[var(--hc-cyan)] transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-bold bg-[var(--hc-surface)] text-[var(--hc-cyan)] border border-[var(--hc-border)] shrink-0">
                              {lesson.id}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-bold text-[var(--hc-text)] truncate">
                                  {lesson.title}
                                </p>
                                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-cyan-500/15 text-[var(--hc-cyan)] whitespace-nowrap">
                                  {isEn ? 'Story Preview' : 'معاينة القصة'}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--hc-muted)] truncate mt-0.5">
                                {lesson.storyHook}
                              </p>
                            </div>
                          </div>
                          <NextArrow className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" aria-hidden="true" />
                        </Link>
                      ) : (
                        <div
                          key={lesson.id}
                          className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[var(--hc-border)] bg-[var(--hc-bg)]/40 opacity-80"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[var(--hc-surface-2)] text-[var(--hc-muted)] shrink-0">
                              <Lock className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[var(--hc-text)] truncate">
                                {lesson.id} · {lesson.title}
                              </p>
                              <p className="text-xs text-[var(--hc-muted)] truncate mt-0.5">
                                {lesson.storyHook}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
                            {isEn ? 'Coming Soon' : 'قريباً'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.section>
          );
        })}
      </div>
    </div>
  );
}
