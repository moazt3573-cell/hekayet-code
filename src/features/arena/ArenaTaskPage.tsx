import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Flame,
  Lightbulb,
  Lock,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import {
  getArenaTaskById,
  getDailyChallengeTask,
  getLanguageMeta,
  isLanguageComingSoon,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { addXpToProfile, getLanguageProgress } from '../../lib/progressUtils';
import { logMistake, markMistakeConceptFixed, normalizeErrorToTaxonomy } from '../../lib/mistakeEngine';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';

export function ArenaTaskPage() {
  const { lang = 'python', taskId = '' } = useParams();
  const langId = lang as LanguageId;
  const { user, progress, settings, dict, saveProgress, recordActivityStreak, setAuthModalOpen } =
    useApp();

  const isEn = settings.locale === 'en';
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const task = useMemo(() => getArenaTaskById(langId, taskId), [langId, taskId]);
  const langMeta = getLanguageMeta(langId);
  const dailyTask = useMemo(() => getDailyChallengeTask(), []);
  const isDailyChallenge = Boolean(task && dailyTask && task.id === dailyTask.id);

  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());
  useEffect(() => {
    if (langId !== 'python') return;
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    if (!settings.lowDataMode) {
      pyodideRunner.preload();
    }
    return unsub;
  }, [langId, settings.lowDataMode]);

  const [code, setCode] = useState(task?.starterCode || '');
  const [attempts, setAttempts] = useState(0);
  const [hintsRevealed, setHintsRevealed] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunnerResult | null>(null);
  const [solvedNow, setSolvedNow] = useState(false);
  const [awardedXp, setAwardedXp] = useState(0);
  const [startTimeMs] = useState(() => Date.now());

  useEffect(() => {
    if (task) {
      setCode(task.starterCode);
      setAttempts(0);
      setHintsRevealed(0);
      setRunResult(null);
      setSolvedNow(false);
      setAwardedXp(0);
      recordActivityStreak();
    }
  }, [task, recordActivityStreak]);

  const langProgress = progress ? getLanguageProgress(progress, langId) : null;
  const alreadySolvedBefore = Boolean(task && langProgress?.solvedArenaIds?.includes(task.id));
  const highestTested =
    langProgress?.testedOutLevels && langProgress.testedOutLevels.length > 0
      ? Math.max(...langProgress.testedOutLevels) + 1
      : 1;
  const userLevel = langProgress ? Math.max(langProgress.level, highestTested) : 1;
  const isLangLocked = isLanguageComingSoon(langId);
  const unlocked = !isLangLocked && (!task || userLevel >= task.minLevel);

  const explanationUnlocked = solvedNow || alreadySolvedBefore || attempts >= 5;

  const handleRunTests = async () => {
    if (!task || isRunning || !unlocked || isLangLocked) return;
    setIsRunning(true);

    const allTests = [...task.visibleTests, ...task.hiddenTests];
    const runner = getRunnerForLanguage(langId);
    const res = await runner.run(code, allTests, undefined, task.timeLimitMs || 5000, {
      setupSql: task.setupSql,
    });

    setRunResult(res);
    setIsRunning(false);

    if (res.passed) {
      void markMistakeConceptFixed(user?.uid, langId, task.id);
      if (!settings.reduceMotion) {
        confetti({ particleCount: 75, spread: 70, origin: { y: 0.7 } });
      }
      setSolvedNow(true);

      if (user && progress) {
        const baseXp = BRAND.xp.arena[task.difficulty];
        const firstTry = attempts === 0 ? BRAND.xp.arena.firstTryBonus : 0;
        const speedBonus = Date.now() - startTimeMs < 90_000 ? BRAND.xp.arena.speedBonus : 0;
        const dailyBonus = isDailyChallenge ? BRAND.xp.arena.dailyChallengeBonus : 0;
        const penalty = hintsRevealed * BRAND.xp.hintPenalty;
        const totalEarn = alreadySolvedBefore
          ? 0
          : Math.max(10, baseXp + firstTry + speedBonus + dailyBonus - penalty);

        setAwardedXp(totalEarn);

        saveProgress(
          (prev) => {
            const lp = getLanguageProgress(prev, langId);
            const nextSolved = lp.solvedArenaIds.includes(task.id)
              ? lp.solvedArenaIds
              : [...lp.solvedArenaIds, task.id];

            const totalSolvedAfter = Object.values(prev.languages).reduce(
              (acc, item) => acc + (item.solvedArenaIds?.length || 0),
              0,
            ) + (lp.solvedArenaIds.includes(task.id) ? 0 : 1);

            const nextBadges = [...prev.badges];
            if (!nextBadges.includes('arena_first_solve')) nextBadges.push('arena_first_solve');
            if (totalSolvedAfter >= 5 && !nextBadges.includes('arena_5_solved')) {
              nextBadges.push('arena_5_solved');
            }
            if (totalSolvedAfter >= 15 && !nextBadges.includes('arena_15_solved')) {
              nextBadges.push('arena_15_solved');
            }
            if (isDailyChallenge && !nextBadges.includes('daily_challenger')) {
              nextBadges.push('daily_challenger');
            }

            const updated = addXpToProfile(prev, langId, totalEarn, () => ({
              solvedArenaIds: nextSolved,
            }));
            return {
              ...updated,
              badges: nextBadges,
            };
          },
          true,
        );
      }
    } else {
      setAttempts((a) => a + 1);
      void logMistake(user?.uid, {
        language: langId,
        sourceType: 'arena',
        taskId: task.id,
        concepts: task.tags || [task.category],
        errorType: normalizeErrorToTaxonomy({
          language: langId,
          rawError: res.stderr,
          errorTypeHint: res.friendlyError?.errorType,
          failedDescription: res.failedDescription,
          timedOut: res.timedOut,
        }),
        errorMessage: res.stderr || res.failedDescription || task.title,
        codeSnippet: code,
      });
    }
  };

  if (!task) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <CharacterAvatar who="student" mood="confused" size={68} className="mx-auto" />
        <h1 className="text-2xl font-extrabold text-[var(--hc-text)]">
          {isEn ? 'Arena ticket not found' : 'التذكرة غير موجودة'}
        </h1>
        <Link
          to="/arena"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm"
        >
          {isEn ? 'Back to Arena' : 'العودة لساحة التحدي'}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="rounded-2xl p-4 sm:px-6 hc-glass flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/arena"
            aria-label={isEn ? 'Back to Arena' : 'العودة لساحة التحدي'}
            className="w-9 h-9 rounded-xl bg-[var(--hc-surface-2)] flex items-center justify-center text-[var(--hc-text)] hover:brightness-110 shrink-0"
          >
            <BackArrow className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--hc-muted)]">
              <span className="font-bold text-[var(--hc-cyan)]">
                {isEn ? langMeta.nameEn : langMeta.nameAr}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono uppercase">{task.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>+{BRAND.xp.arena[task.difficulty]} XP</span>
              {isDailyChallenge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    {dict.arena.dailyBanner}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-black text-[var(--hc-text)] truncate">
              {task.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold">
          {(solvedNow || alreadySolvedBefore) && (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {solvedNow && awardedXp > 0
                  ? isEn
                    ? `Solved! +${awardedXp} XP`
                    : `تم الحل! +${awardedXp} XP`
                  : isEn
                  ? 'Solved'
                  : 'تم الحل'}
              </span>
            </span>
          )}
        </div>
      </div>

      {isLangLocked ? (
        <section className="rounded-2xl p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-5">
          <CharacterAvatar who="teacher" mood="happy" size={68} className="mx-auto" />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-extrabold text-amber-800 dark:text-amber-300">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEn ? 'Coming Soon' : 'قريباً'}</span>
          </div>
          <h2 className="text-xl font-extrabold text-[var(--hc-text)]">
            {isEn ? `${langMeta.nameEn} Arena Tasks — Coming Soon` : `مهام الساحة (${langMeta.nameAr}) — قريباً`}
          </h2>
          <p className="text-sm text-[var(--hc-muted)] max-w-md mx-auto">
            {isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <NotifyTrackButton langId={langId} size="md" />
            <Link
              to="/arena"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm"
            >
              {isEn ? 'Back to Arena' : 'العودة لساحة التحدي'}
            </Link>
          </div>
        </section>
      ) : !unlocked ? (
        <section className="rounded-2xl p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-4">
          <Lock className="w-10 h-10 text-amber-700 dark:text-amber-400 mx-auto" />
          <h2 className="text-xl font-extrabold text-[var(--hc-text)]">
            {isEn
              ? `Requires Level ${task.minLevel} in ${langMeta.nameEn}`
              : `هذا التحدي يتطلب الوصول للمستوى ${task.minLevel} في ${langMeta.nameAr}`}
          </h2>
          <Link
            to={`/map/${langId}`}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm"
          >
            {isEn ? `Go to ${langMeta.nameEn} Map` : `افتح خريطة ${langMeta.nameAr}`}
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Ticket Brief, Examples, Hints, Explanation */}
          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
              <div className="flex items-start gap-3">
                <CharacterAvatar who="teacher" mood="happy" size={40} />
                <div className="p-3 rounded-2xl bg-[var(--hc-surface-2)]/80 text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed flex-1">
                  <p className="font-bold text-[var(--hc-cyan)] mb-0.5">
                    {isEn ? BRAND.characters.teacher.nameEn : BRAND.characters.teacher.name}
                  </p>
                  <p>{task.sirajIntro}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 flex-row-reverse">
                <CharacterAvatar who="student" mood="thinking" size={38} />
                <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/20 text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed flex-1">
                  <p className="font-bold text-[var(--hc-muted)] mb-0.5">
                    {isEn ? BRAND.characters.student.nameEn : BRAND.characters.student.name}
                  </p>
                  <p>{task.kokoComment}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--hc-border)] space-y-2">
                <h2 className="text-sm font-extrabold text-[var(--hc-text)]">
                  {isEn ? 'Ticket Requirements' : 'تفاصيل المهمة'}
                </h2>
                <p className="text-sm text-[var(--hc-text)] leading-relaxed">{task.scenario}</p>
              </div>

              {task.examples.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-[var(--hc-muted)]">{dict.arena.examples}</h3>
                  {task.examples.map((ex, i) => (
                    <div
                      key={i}
                      dir="ltr"
                      className="rounded-xl p-3 bg-slate-950/90 font-mono text-xs text-left space-y-1"
                    >
                      {ex.input && (
                        <p className="text-slate-300">
                          <span className="text-cyan-400">Input: </span>
                          {ex.input.replace(/\n/g, ' | ')}
                        </p>
                      )}
                      <p className="text-emerald-300">
                        <span className="text-violet-400">Output: </span>
                        {ex.output}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {task.constraints.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-[var(--hc-muted)]">{dict.arena.constraints}</h3>
                  <ul className="list-disc list-inside text-xs text-[var(--hc-muted)] space-y-1">
                    {task.constraints.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Hints */}
            <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setHintsRevealed((h) => Math.min(3, h + 1))}
                  disabled={hintsRevealed >= 3}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 disabled:opacity-50"
                >
                  <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isEn ? `Hint (${hintsRevealed}/3)` : `تلميح (${hintsRevealed}/3) · -5 XP`}</span>
                </button>
                <span className="text-xs text-[var(--hc-muted)] tabular-nums">
                  {isEn ? `Attempts: ${attempts}` : `المحاولات: ${attempts}`}
                </span>
              </div>

              {hintsRevealed > 0 && (
                <ul className="space-y-2">
                  {task.hints.slice(0, hintsRevealed).map((h, idx) => (
                    <li
                      key={idx}
                      className="p-2.5 rounded-xl bg-[var(--hc-surface-2)]/70 text-xs text-[var(--hc-text)] leading-relaxed"
                    >
                      <span className="font-bold text-amber-700 dark:text-amber-400">#{idx + 1}: </span>
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Engineering Explanation */}
            <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--hc-cyan)]">
                <BookOpenCheck className="w-4 h-4" aria-hidden="true" />
                <span>{dict.arena.explanation}</span>
              </div>
              {explanationUnlocked ? (
                <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                  {task.explanation}
                </p>
              ) : (
                <p className="text-xs text-[var(--hc-muted)]">
                  {dict.arena.unlockExplanation} ({attempts}/5)
                </p>
              )}
            </section>
          </div>

          {/* Code Workspace & Test Results */}
          <div className="lg:col-span-7 space-y-4">
            <CodeWorkspaceEditor
              language={langId}
              editorMode={langMeta.editorMode}
              code={code}
              onChange={setCode}
              onRun={() => void handleRunTests()}
              onReset={() => {
                setCode(task.starterCode);
                setRunResult(null);
              }}
              isDark={settings.theme === 'dark'}
              locale={settings.locale}
              isRunning={isRunning}
              pyodideStatus={pyodideStatus}
              runResult={runResult}
              runLabel={dict.arena.runTests}
              minHeight="270px"
              fontSize={settings.editorFontSize}
              ligatures={settings.editorLigatures}
              problemTitle={task.title}
              onRequestSignIn={() => setAuthModalOpen(true)}
            />

            {!user && solvedNow && (
              <div className="rounded-xl p-4 bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-[var(--hc-text)]">
                  {isEn
                    ? 'Sign in to save your solved arena challenge and XP!'
                    : 'سجّل دخولك لحفظ حل التحدي وإضافة نقاط الخبرة إلى حسابك!'}
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs shrink-0"
                >
                  {dict.nav.signIn}
                </button>
              </div>
            )}

            {runResult && (
              <div
                className={`rounded-2xl p-4 border space-y-2 ${
                  runResult.passed
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1.5">
                    {runResult.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    )}
                    <span className={runResult.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                      {runResult.passed
                        ? isEn
                          ? 'All visible & hidden tests passed!'
                          : 'اجتزت جميع الاختبارات الظاهرة والمخفية بنجاح!'
                        : isEn
                        ? `Passed ${runResult.passedTests} of ${runResult.totalTests} tests`
                        : `الاختبارات الناجحة: ${runResult.passedTests} من ${runResult.totalTests}`}
                    </span>
                  </span>

                  {solvedNow && awardedXp > 0 && (
                    <span className="inline-flex items-center gap-1 text-[var(--hc-cyan)]">
                      <Sparkles className="w-3.5 h-3.5" />
                      +{awardedXp} XP
                    </span>
                  )}
                </div>

                {!runResult.passed && runResult.failedDescription && (
                  <p className="text-xs text-[var(--hc-text)]">{runResult.failedDescription}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
