import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Lock,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import {
  getCurriculum,
  getLanguageMeta,
  getLevelTest,
  isLanguageComingSoon,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { addXpToProfile, getLanguageProgress } from '../../lib/progressUtils';
import { logMistake, normalizeErrorToTaxonomy } from '../../lib/mistakeEngine';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import { LevelTestQuestion } from '../../types/curriculum';
import { LanguageId } from '../../types/user';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { ProgressRing } from '../../components/common/ProgressRing';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';

const VALID_LANGS: LanguageId[] = ['python', 'javascript', 'htmlcss', 'sql', 'cpp', 'java', 'csharp'];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface QuestionFeedback {
  question: LevelTestQuestion;
  passed: boolean;
  userAnswerSummary: string;
}

export function LevelTestPage() {
  const { lang: langParam, level: levelParam = '1' } = useParams();
  const { user, progress, activeLanguage, settings, saveProgress } = useApp();
  const isEn = settings.locale === 'en';
  const BackArrow = isEn ? ArrowLeft : ArrowRight;

  const langId: LanguageId =
    langParam && VALID_LANGS.includes(langParam as LanguageId)
      ? (langParam as LanguageId)
      : activeLanguage;

  const levelNum = Number(levelParam);
  const langMeta = getLanguageMeta(langId);
  const testData = useMemo(() => getLevelTest(levelNum, langId), [levelNum, langId]);
  const curriculum = useMemo(() => getCurriculum(langId), [langId]);
  const levelMeta = curriculum.levels.find((l) => l.level === levelNum);
  const langProgress = progress ? getLanguageProgress(progress, langId) : null;

  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());
  useEffect(() => {
    if (langId !== 'python') return;
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    pyodideRunner.preload();
    return unsub;
  }, [langId]);

  const [questions, setQuestions] = useState<LevelTestQuestion[]>(() =>
    testData ? shuffleArray(testData.questions) : [],
  );
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [predictAnswers, setPredictAnswers] = useState<Record<string, string>>({});
  const [codeAnswers, setCodeAnswers] = useState<Record<string, string>>({});
  const [codeRunResults, setCodeRunResults] = useState<Record<string, RunnerResult | null>>({});
  const [codePassMap, setCodePassMap] = useState<Record<string, boolean>>({});
  const [runningQId, setRunningQId] = useState<string | null>(null);
  const [submittedResults, setSubmittedResults] = useState<QuestionFeedback[] | null>(null);
  const [finalScore, setFinalScore] = useState<number>(0);

  const initAnswers = useCallback((qs: LevelTestQuestion[]) => {
    const initialCodes: Record<string, string> = {};
    qs.forEach((q) => {
      if (q.type === 'code_challenge') {
        initialCodes[q.id] = q.starterCode;
      }
    });
    setCodeAnswers(initialCodes);
    setMcqAnswers({});
    setPredictAnswers({});
    setCodeRunResults({});
    setCodePassMap({});
    setSubmittedResults(null);
    setFinalScore(0);
  }, []);

  useEffect(() => {
    if (!testData) return;
    const shuffled = shuffleArray(testData.questions);
    setQuestions(shuffled);
    initAnswers(shuffled);
  }, [testData, initAnswers]);

  const handleTestCodeRun = async (q: Extract<LevelTestQuestion, { type: 'code_challenge' }>) => {
    if (runningQId) return;
    setRunningQId(q.id);
    const code = codeAnswers[q.id] ?? q.starterCode;
    const runner = getRunnerForLanguage(langId);
    const res = await runner.run(code, q.tests, undefined, 5000, { setupSql: q.setupSql });
    setCodeRunResults((prev) => ({
      ...prev,
      [q.id]: res,
    }));
    setCodePassMap((prev) => ({ ...prev, [q.id]: res.passed }));
    setRunningQId(null);
  };

  const handleSubmitTest = async () => {
    if (!testData || runningQId) return;
    setRunningQId('__grading_all__');

    const runner = getRunnerForLanguage(langId);
    const feedbacks: QuestionFeedback[] = [];
    for (const q of questions) {
      if (q.type === 'mcq') {
        const chosen = mcqAnswers[q.id];
        const passed = chosen === q.correctIndex;
        if (!passed) {
          void logMistake(user?.uid, {
            language: langId,
            sourceType: 'test',
            lessonId: `level_${levelNum}`,
            concepts: [`level_${levelNum}`],
            errorType: 'MCQConceptGap',
            errorMessage: q.question,
            codeSnippet: q.code || '',
          });
        }
        feedbacks.push({
          question: q,
          passed,
          userAnswerSummary:
            chosen !== undefined
              ? q.options[chosen]
              : isEn
                ? 'No option selected'
                : 'لم يتم اختيار إجابة',
        });
      } else if (q.type === 'predict_output') {
        const raw = (predictAnswers[q.id] ?? '').replace(/\r\n/g, '\n').trim();
        const exp = q.expected.replace(/\r\n/g, '\n').trim();
        if (raw !== exp) {
          void logMistake(user?.uid, {
            language: langId,
            sourceType: 'test',
            lessonId: `level_${levelNum}`,
            concepts: [`level_${levelNum}`],
            errorType: 'LogicError',
            errorMessage: `Expected ${exp}, got ${raw || '(empty)'}`,
            codeSnippet: q.code,
          });
        }
        feedbacks.push({
          question: q,
          passed: raw === exp,
          userAnswerSummary: raw || (isEn ? '(empty)' : '(فارغ)'),
        });
      } else {
        const code = codeAnswers[q.id] ?? q.starterCode;
        const evalRes = await runner.run(code, q.tests, undefined, 5000, { setupSql: q.setupSql });
        if (!evalRes.passed) {
          void logMistake(user?.uid, {
            language: langId,
            sourceType: 'test',
            lessonId: `level_${levelNum}`,
            concepts: [`level_${levelNum}`],
            errorType: normalizeErrorToTaxonomy({
              language: langId,
              rawError: evalRes.stderr,
              errorTypeHint: evalRes.friendlyError?.errorType,
              failedDescription: evalRes.failedDescription,
              timedOut: evalRes.timedOut,
            }),
            errorMessage: evalRes.stderr || evalRes.failedDescription || q.prompt,
            codeSnippet: code,
          });
        }
        feedbacks.push({
          question: q,
          passed: evalRes.passed,
          userAnswerSummary: evalRes.passed
            ? isEn
              ? 'Passed all tests'
              : 'اجتاز الاختبارات'
            : isEn
              ? 'Did not pass all tests'
              : 'لم يجتز جميع الاختبارات',
        });
      }
    }

    const correctCount = feedbacks.filter((f) => f.passed).length;
    const score = Math.round((correctCount / feedbacks.length) * 100);
    setFinalScore(score);
    setSubmittedResults(feedbacks);
    setRunningQId(null);

    const passedLevel = score >= testData.passPercent;
    if (passedLevel && !settings.reduceMotion) {
      confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.6 },
      });
    }

    if (user && progress && langProgress) {
      const prevBest = langProgress.levelScores[String(levelNum)] ?? 0;
      const alreadyPassed = prevBest >= testData.passPercent;
      const nextBest = Math.max(prevBest, score);

      const nextLevelCandidate = passedLevel
        ? Math.min(langMeta.totalLevels, levelNum + 1)
        : langProgress.level;
      const nextCurrentLevel = Math.max(langProgress.level, nextLevelCandidate);

      const badgeId = levelMeta?.badgeId || `${langId}_level_${levelNum}`;
      const nextBadges =
        passedLevel && !progress.badges.includes(badgeId)
          ? [...progress.badges, badgeId]
          : progress.badges;

      const xpGain = passedLevel && !alreadyPassed ? BRAND.xp.levelTestPass : 0;

      const nextLevelObj = curriculum.levels.find((l) => l.level === levelNum + 1);
      const nextLessonOnPass =
        passedLevel && !alreadyPassed && nextLevelObj?.status === 'available'
          ? nextLevelObj.lessons[0]?.id || langProgress.lastLessonId
          : langProgress.lastLessonId;

      saveProgress(
        (prev) => {
          const lp = getLanguageProgress(prev, langId);
          const updated = addXpToProfile(prev, langId, xpGain, () => ({
            level: Math.max(lp.level, nextCurrentLevel),
            lastLessonId: nextLessonOnPass,
            lastStepIndex: passedLevel && !alreadyPassed ? 0 : lp.lastStepIndex,
            levelScores: {
              ...lp.levelScores,
              [String(levelNum)]: nextBest,
            },
          }));
          return {
            ...updated,
            badges: nextBadges,
          };
        },
        true,
      );
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRetryShuffled = () => {
    if (!testData) return;
    const shuffled = shuffleArray(testData.questions);
    setQuestions(shuffled);
    initAnswers(shuffled);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isLanguageComingSoon(langId) || !testData) {
    const locked = isLanguageComingSoon(langId);
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-5">
        <CharacterAvatar who="teacher" mood={locked ? 'happy' : 'thinking'} size={68} className="mx-auto" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-extrabold text-amber-800 dark:text-amber-300">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? 'Coming Soon' : 'قريباً'}</span>
        </div>
        <h1 className="text-2xl font-extrabold text-[var(--hc-text)]">
          {locked
            ? isEn
              ? `${langMeta.nameEn} Level Tests — Coming Soon`
              : `اختبارات ${langMeta.nameAr} — قريباً`
            : isEn
              ? `Level ${levelNum} test (${langMeta.nameEn}) is not available yet`
              : `اختبار المستوى ${levelNum} (${langMeta.nameAr}) غير متوفر بعد`}
        </h1>
        {locked && (
          <p className="text-sm text-[var(--hc-muted)] max-w-md mx-auto">
            {isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {locked && <NotifyTrackButton langId={langId} size="md" />}
          <Link
            to={`/map/${langId}`}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-sm"
          >
            {isEn ? 'Back to Learning Map' : 'العودة لخريطة التعلم'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to={`/map/${langId}`}
            aria-label={isEn ? 'Back to map' : 'العودة للخريطة'}
            className="w-10 h-10 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-center text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]"
          >
            <BackArrow className="w-4 h-4" aria-hidden="true" />
          </Link>
          <div>
            <p className="text-xs font-bold text-[var(--hc-violet)]">
              {isEn
                ? `${langMeta.nameEn} · Pass score: ${testData.passPercent}% · +200 XP`
                : `${langMeta.nameAr} · نسبة النجاح المطلوبة: ${testData.passPercent}% · +200 XP`}
            </p>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
              {testData.title}
            </h1>
          </div>
        </div>
      </div>

      {/* Results View */}
      {submittedResults && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <div className="rounded-2xl p-6 sm:p-8 hc-glass hc-gradient-border flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <ProgressRing
                percent={finalScore}
                size={90}
                strokeWidth={7}
                label={isEn ? `Your score ${finalScore}%` : `نتيجتك ${finalScore}%`}
              />
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <CharacterAvatar
                    who={finalScore >= testData.passPercent ? 'teacher' : 'student'}
                    mood={finalScore >= testData.passPercent ? 'celebrating' : 'confused'}
                    size={40}
                  />
                  <h2 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
                    {finalScore >= testData.passPercent
                      ? isEn
                        ? 'Congratulations! You passed! 🎉'
                        : 'مبروك النجاح! 🎉'
                      : isEn
                        ? 'Strong effort! You can retry anytime'
                        : 'محاولة قوية! تقدر تعيدها وتجيبها'}
                  </h2>
                </div>
                <p className="text-sm text-[var(--hc-muted)]">
                  {finalScore >= testData.passPercent
                    ? isEn
                      ? `You scored ${finalScore}% and unlocked the next level + Level ${levelNum} badge!`
                      : `حصلت على ${finalScore}% وفتحت المستوى التالي وشارة المستوى ${levelNum}!`
                    : isEn
                      ? `You scored ${finalScore}% (required ${testData.passPercent}%). Review the answers below or revisit a lesson, then try again!`
                      : `حصلت على ${finalScore}% (المطلوب ${testData.passPercent}%). راجع الإجابات تحت أو أعد أي درس، وجرب تاني!`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleRetryShuffled}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-text)] text-xs font-bold hover:brightness-110"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? 'Retry Shuffled' : 'أعد الاختبار عشوائياً'}</span>
              </button>
              <Link
                to={`/map/${langId}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg text-xs font-extrabold"
              >
                <Award className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? 'Level Map' : 'خريطة المستويات'}</span>
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-extrabold text-[var(--hc-text)]">
              {isEn ? 'Question Review' : 'مراجعة الأسئلة'}
            </h3>
            {submittedResults.map((item, idx) => (
              <div
                key={item.question.id}
                className={`rounded-2xl p-4 border space-y-2 ${
                  item.passed
                    ? 'bg-emerald-500/8 border-emerald-500/30'
                    : 'bg-rose-500/8 border-rose-500/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--hc-muted)]">
                    {isEn ? `Question ${idx + 1}` : `سؤال ${idx + 1}`}
                  </span>
                  {item.passed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isEn ? 'Correct' : 'صحيح'}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400">
                      <XCircle className="w-4 h-4" />
                      <span>{isEn ? 'Needs review' : 'يحتاج مراجعة'}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-[var(--hc-text)]">
                  {'question' in item.question ? item.question.question : item.question.prompt}
                </p>
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'Your answer: ' : 'إجابتك: '}
                  <span className="font-semibold text-[var(--hc-text)]">{item.userAnswerSummary}</span>
                </p>
                <p className="text-xs text-[var(--hc-text)] bg-[var(--hc-surface)]/80 p-2.5 rounded-xl">
                  {item.question.explanation}
                </p>
              </div>
            ))}
          </div>
        </motion.section>
      )}

      {/* Test Questions Form */}
      {!submittedResults && (
        <div className="space-y-6">
          {questions.map((q, idx) => (
            <motion.section
              key={q.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl p-5 sm:p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between text-xs text-[var(--hc-muted)]">
                <span className="font-bold">
                  {isEn
                    ? `Question ${idx + 1} of ${questions.length}`
                    : `السؤال ${idx + 1} من ${questions.length}`}
                </span>
                <span>
                  {q.type === 'mcq'
                    ? isEn
                      ? 'Multiple Choice'
                      : 'اختيار من متعدد'
                    : q.type === 'predict_output'
                      ? isEn
                        ? 'Predict Output'
                        : 'توقّع المخرجات'
                      : isEn
                        ? 'Code Challenge'
                        : 'تحدي برمجي'}
                </span>
              </div>

              {q.type === 'mcq' && (
                <>
                  <h2 className="text-base font-bold text-[var(--hc-text)]">{q.question}</h2>
                  {q.code && (
                    <pre
                      dir="ltr"
                      className="p-3 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs text-left overflow-x-auto"
                    >
                      {q.code}
                    </pre>
                  )}
                  <div className="space-y-2">
                    {q.options.map((opt, oIdx) => {
                      const selected = mcqAnswers[q.id] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className={`w-full text-start px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                            selected
                              ? 'border-[var(--hc-cyan)] bg-cyan-500/15 text-[var(--hc-text)] font-bold'
                              : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 text-[var(--hc-text)] hover:border-cyan-500/40'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {q.type === 'predict_output' && (
                <>
                  <h2 className="text-base font-bold text-[var(--hc-text)]">{q.prompt}</h2>
                  <pre
                    dir="ltr"
                    className="p-3.5 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs sm:text-sm text-left overflow-x-auto"
                  >
                    {q.code}
                  </pre>
                  <textarea
                    dir="ltr"
                    rows={2}
                    value={predictAnswers[q.id] ?? ''}
                    onChange={(e) =>
                      setPredictAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder={isEn ? 'Type expected output here...' : 'اكتب المخرجات المتوقعة هنا...'}
                    aria-label={isEn ? `Answer for question ${idx + 1}` : `إجابة السؤال ${idx + 1}`}
                    className="w-full rounded-xl p-3 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs sm:text-sm text-left text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
                  />
                </>
              )}

              {q.type === 'code_challenge' && (
                <>
                  <h2 className="text-base font-bold text-[var(--hc-text)]">{q.prompt}</h2>
                  <CodeWorkspaceEditor
                    language={langId}
                    editorMode={langMeta.editorMode}
                    code={codeAnswers[q.id] ?? q.starterCode}
                    onChange={(val) => setCodeAnswers((prev) => ({ ...prev, [q.id]: val }))}
                    onRun={() => void handleTestCodeRun(q)}
                    onReset={() => {
                      setCodeAnswers((prev) => ({ ...prev, [q.id]: q.starterCode }));
                      setCodeRunResults((prev) => ({ ...prev, [q.id]: null }));
                      setCodePassMap((prev) => ({ ...prev, [q.id]: false }));
                    }}
                    isDark={settings.theme === 'dark'}
                    locale={settings.locale}
                    isRunning={runningQId === q.id}
                    pyodideStatus={pyodideStatus}
                    runResult={codeRunResults[q.id] ?? null}
                    runLabel={isEn ? 'Test Code' : 'اختبر الكود'}
                    minHeight="160px"
                    fontSize={settings.editorFontSize}
                    ligatures={settings.editorLigatures}
                  />
                  {codePassMap[q.id] !== undefined && (
                    <p
                      className={`text-xs font-bold ${
                        codePassMap[q.id]
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {codePassMap[q.id]
                        ? isEn
                          ? 'Awesome! Code passed the tests.'
                          : 'ممتاز! الكود اجتاز الاختبارات.'
                        : isEn
                          ? 'Code did not pass all tests yet — feel free to edit and retry.'
                          : 'الكود لم يجتز جميع الاختبارات بعد — تقدر تعدله وتجرب تاني.'}
                    </p>
                  )}
                </>
              )}
            </motion.section>
          ))}

          <div className="flex items-center justify-end pt-2">
            <button
              type="button"
              onClick={() => void handleSubmitTest()}
              disabled={runningQId !== null}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl hc-gradient-bg font-extrabold text-sm sm:text-base shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>
                {runningQId === '__grading_all__'
                  ? isEn
                    ? 'Grading...'
                    : 'جاري التصحيح...'
                  : isEn
                    ? 'Submit Test & View Score'
                    : 'تسليم الاختبار وعرض النتيجة'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
