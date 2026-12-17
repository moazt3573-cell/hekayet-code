import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatMsg } from '../../i18n';
import {
  getCurriculum,
  getLanguageMeta,
  getPlacementBank,
  isLanguageComingSoon,
  SIRAJ_LOCKED_EXECUTION_MSG,
} from '../../lib/curriculumLoader';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { getRunnerForLanguage } from '../../lib/runners';
import { createInitialLanguageProgress } from '../../lib/progressUtils';
import { PlacementQuestion } from '../../types/curriculum';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { ProgressRing } from '../../components/common/ProgressRing';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';

const TOTAL_PLACEMENT_QUESTIONS = 12;
const COOLDOWN_MS = 24 * 60 * 60 * 1000;

interface AnsweredItem {
  question: PlacementQuestion;
  correct: boolean;
}

function pickAdaptiveQuestion(
  pool: PlacementQuestion[],
  usedIds: Set<string>,
  targetLevel: number,
  maxLevel: number,
): PlacementQuestion | null {
  const unused = pool.filter((q) => !usedIds.has(q.id));
  if (unused.length === 0) return null;

  let bestDist = Infinity;
  let candidates: PlacementQuestion[] = [];
  for (const q of unused) {
    const dist = Math.abs(q.level - Math.max(1, Math.min(maxLevel, targetLevel)));
    if (dist < bestDist) {
      bestDist = dist;
      candidates = [q];
    } else if (dist === bestDist) {
      candidates.push(q);
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? unused[0];
}

export function PlacementTestPage() {
  const { lang = 'python' } = useParams();
  const langId = lang as LanguageId;
  const navigate = useNavigate();

  const { user, progress, settings, dict, saveProgress, setActiveLanguage, setAuthModalOpen } =
    useApp();
  const isEn = settings.locale === 'en';
  const BackArrow = isEn ? ArrowLeft : ArrowRight;
  const bank = useMemo(() => getPlacementBank(langId), [langId]);
  const curriculum = useMemo(() => getCurriculum(langId), [langId]);
  const langMeta = getLanguageMeta(langId);

  const existingLangProgress = progress?.languages?.[langId];
  const lastTakenAt = existingLangProgress?.placement?.takenAt;

  const cooldownRemainingHours = useMemo(() => {
    if (!lastTakenAt) return 0;
    const elapsed = Date.now() - new Date(lastTakenAt).getTime();
    if (elapsed < COOLDOWN_MS) {
      return Math.ceil((COOLDOWN_MS - elapsed) / (60 * 60 * 1000));
    }
    return 0;
  }, [lastTakenAt]);

  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());
  useEffect(() => {
    if (langId !== 'python') return;
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    pyodideRunner.preload();
    return unsub;
  }, [langId]);

  const [started, setStarted] = useState(false);
  const [targetLevel, setTargetLevel] = useState<number>(() =>
    bank ? Math.max(2, Math.ceil(bank.maxLevel / 2)) : 3,
  );
  const [usedIds, setUsedIds] = useState<Set<string>>(() => new Set());
  const [currentQuestion, setCurrentQuestion] = useState<PlacementQuestion | null>(null);
  const [history, setHistory] = useState<AnsweredItem[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(35);
  const [mcqChoice, setMcqChoice] = useState<number | null>(null);
  const [predictText, setPredictText] = useState('');
  const [codeValue, setCodeValue] = useState('');
  const [codeRunning, setCodeRunning] = useState(false);
  const [finished, setFinished] = useState(false);

  const totalTargetQuestions = bank
    ? Math.min(TOTAL_PLACEMENT_QUESTIONS, bank.questions.length)
    : TOTAL_PLACEMENT_QUESTIONS;

  const startPlacement = () => {
    if (!bank) return;
    const mid = Math.max(2, Math.ceil(bank.maxLevel / 2));
    const freshUsed = new Set<string>();
    const first = pickAdaptiveQuestion(bank.questions, freshUsed, mid, bank.maxLevel);
    if (!first) return;
    freshUsed.add(first.id);
    setTargetLevel(mid);
    setUsedIds(freshUsed);
    setHistory([]);
    setCurrentQuestion(first);
    setTimeLeft(first.timeLimitSec || 35);
    setMcqChoice(null);
    setPredictText('');
    setCodeValue(first.starterCode || '');
    setFinished(false);
    setStarted(true);
  };

  const recordAnswerAndAdvance = useCallback(
    (isCorrect: boolean) => {
      if (!currentQuestion || !bank || finished) return;
      const nextHistory = [...history, { question: currentQuestion, correct: isCorrect }];
      const nextTarget = isCorrect
        ? Math.min(bank.maxLevel, currentQuestion.level + 1)
        : Math.max(1, currentQuestion.level - 1);

      const nextUsed = new Set(usedIds);
      nextUsed.add(currentQuestion.id);

      setHistory(nextHistory);
      setTargetLevel(nextTarget);
      setUsedIds(nextUsed);

      if (nextHistory.length >= totalTargetQuestions) {
        setFinished(true);
      } else {
        const picked = pickAdaptiveQuestion(bank.questions, nextUsed, nextTarget, bank.maxLevel);
        if (!picked) {
          setFinished(true);
          return;
        }
        nextUsed.add(picked.id);
        setUsedIds(new Set(nextUsed));
        setCurrentQuestion(picked);
        setTimeLeft(picked.timeLimitSec || 35);
        setMcqChoice(null);
        setPredictText('');
        setCodeValue(picked.starterCode || '');
      }
    },
    [bank, currentQuestion, finished, history, totalTargetQuestions, usedIds],
  );

  useEffect(() => {
    if (!started || finished || !currentQuestion) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          recordAnswerAndAdvance(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [started, finished, currentQuestion, recordAnswerAndAdvance]);

  const handleSubmitCurrent = async () => {
    if (!currentQuestion || codeRunning) return;
    if (currentQuestion.type === 'mcq') {
      recordAnswerAndAdvance(mcqChoice === currentQuestion.correctIndex);
    } else if (currentQuestion.type === 'predict_output') {
      const actual = predictText.replace(/\r\n/g, '\n').trim();
      const exp = (currentQuestion.expected || '').replace(/\r\n/g, '\n').trim();
      recordAnswerAndAdvance(actual === exp);
    } else if (currentQuestion.type === 'code_challenge') {
      if (currentQuestion.tests) {
        setCodeRunning(true);
        const runner = getRunnerForLanguage(langId);
        const evalRes = await runner.run(codeValue, currentQuestion.tests, undefined, 5000, {
          setupSql: currentQuestion.setupSql,
        });
        setCodeRunning(false);
        recordAnswerAndAdvance(evalRes.passed);
      } else {
        recordAnswerAndAdvance(false);
      }
    }
  };

  const placementResult = useMemo(() => {
    if (!finished || history.length === 0 || !bank) {
      return { scorePercent: 0, placedLevel: 1 };
    }
    const correctItems = history.filter((h) => h.correct);
    const scorePercent = Math.round((correctItems.length / history.length) * 100);
    const weightedLevel =
      correctItems.length === 0
        ? 1
        : Math.min(
            bank.maxLevel,
            Math.max(1, Math.round(targetLevel * 0.65 + (scorePercent / 100) * bank.maxLevel * 0.35)),
          );
    return { scorePercent, placedLevel: weightedLevel };
  }, [finished, history, bank, targetLevel]);

  const applyPlacementLevel = (chosenLevel: number) => {
    const safeLevel = Math.max(1, chosenLevel);
    const testedOut: number[] = [];
    for (let l = 1; l < safeLevel; l++) {
      testedOut.push(l);
    }

    let startLessonId = '1.1';
    const targetLvlMeta = curriculum.levels.find((l) => l.level === safeLevel);
    if (targetLvlMeta?.status === 'available' && targetLvlMeta.lessons[0]) {
      startLessonId = targetLvlMeta.lessons[0].id;
    } else {
      const lastAvail = [...curriculum.levels].reverse().find((l) => l.status === 'available');
      if (lastAvail && lastAvail.lessons[0]) {
        startLessonId = lastAvail.lessons[0].id;
      }
    }

    if (user && progress) {
      saveProgress(
        (prev) => {
          const existing = prev.languages[langId] ?? createInitialLanguageProgress(langId);
          const nextBadges = prev.badges.includes('placement_taker')
            ? prev.badges
            : [...prev.badges, 'placement_taker'];
          return {
            ...prev,
            activeLanguage: langId,
            badges: nextBadges,
            languages: {
              ...prev.languages,
              [langId]: {
                ...existing,
                level: Math.max(existing.level, safeLevel),
                testedOutLevels: Array.from(
                  new Set([...(existing.testedOutLevels || []), ...testedOut]),
                ),
                lastLessonId: startLessonId,
                lastStepIndex: 0,
                placement: {
                  status: 'completed',
                  score: placementResult.scorePercent,
                  placedLevel: safeLevel,
                  takenAt: new Date().toISOString(),
                },
              },
            },
          };
        },
        true,
      );
    } else {
      setActiveLanguage(langId);
    }

    navigate(`/map/${langId}`);
  };

  if (isLanguageComingSoon(langId) || !bank) {
    const locked = isLanguageComingSoon(langId);
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-5">
        <CharacterAvatar who="teacher" mood={locked ? 'happy' : 'thinking'} size={72} className="mx-auto" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-extrabold text-amber-800 dark:text-amber-300">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? 'Coming Soon' : 'قريباً'}</span>
        </div>
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {locked
            ? isEn
              ? `${langMeta.nameEn} Placement Test — Coming Soon`
              : `اختبار تحديد المستوى (${langMeta.nameAr}) — قريباً`
            : isEn
              ? 'Placement test is not available for this track yet.'
              : 'اختبار تحديد المستوى لهذه اللغة غير متاح حالياً'}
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
            {dict.common.backToMap}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/map"
          className="inline-flex items-center gap-2 text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
        >
          <BackArrow className="w-4 h-4" />
          <span>{dict.common.backToMap}</span>
        </Link>
        <span className="text-xs font-mono uppercase font-bold text-[var(--hc-cyan)]">
          {langId}
        </span>
      </div>

      {/* Intro / Cooldown Gate */}
      {!started && (
        <section className="rounded-2xl p-6 sm:p-8 hc-glass hc-gradient-border space-y-6 text-center">
          <div className="flex justify-center gap-3">
            <CharacterAvatar who="teacher" mood="happy" size={64} />
            <CharacterAvatar who="student" mood="thinking" size={64} />
          </div>
          <div className="space-y-2 max-w-xl mx-auto">
            <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
              {dict.placement.title}
            </h1>
            <p className="text-sm text-[var(--hc-muted)] leading-relaxed">
              {dict.placement.subtitle}
            </p>
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">{dict.placement.noXpNote}</p>
          </div>

          {cooldownRemainingHours > 0 ? (
            <div className="rounded-xl p-4 bg-amber-500/10 border border-amber-500/30 space-y-2 max-w-md mx-auto">
              <div className="flex items-center justify-center gap-2 text-amber-700 dark:text-amber-400 font-bold text-sm">
                <Lock className="w-4 h-4" />
                <span>{dict.placement.cooldownMsg}</span>
              </div>
              <p className="text-xs text-[var(--hc-muted)] tabular-nums">
                {isEn
                  ? `Available again in ~${cooldownRemainingHours} hours`
                  : `متاح مجدداً بعد حوالي ${cooldownRemainingHours} ساعة`}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!user && (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-5 py-3 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)]"
                >
                  {dict.nav.signIn}
                </button>
              )}
              <button
                type="button"
                onClick={startPlacement}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl hc-gradient-bg font-extrabold text-sm sm:text-base shadow-lg hover:brightness-105"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isEn ? 'Start Adaptive Test' : 'ابدأ اختبار تحديد المستوى'}
                </span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Active Timed Question */}
      {started && !finished && currentQuestion && (
        <motion.section
          key={currentQuestion.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--hc-border)]">
            <div className="flex items-center gap-3 text-xs font-bold text-[var(--hc-muted)]">
              <span>
                {formatMsg(dict.placement.questionProgress, {
                  current: history.length + 1,
                  total: totalTargetQuestions,
                })}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--hc-cyan)]">
                {formatMsg(dict.placement.levelTag, { level: currentQuestion.level })}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold tabular-nums ${
                timeLeft <= 8 ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatMsg(dict.placement.timeRemaining, { sec: timeLeft })}</span>
            </div>
          </div>

          <h2 className="text-base sm:text-lg font-extrabold text-[var(--hc-text)] leading-relaxed">
            {currentQuestion.prompt}
          </h2>

          {currentQuestion.code && (
            <pre
              dir="ltr"
              className="p-4 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs sm:text-sm text-left overflow-x-auto"
            >
              {currentQuestion.code}
            </pre>
          )}

          {currentQuestion.type === 'mcq' && currentQuestion.options && (
            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setMcqChoice(idx)}
                  className={`w-full text-start px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                    mcqChoice === idx
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/15 font-bold text-[var(--hc-text)]'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 text-[var(--hc-text)] hover:border-[var(--hc-cyan)]/40'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {currentQuestion.type === 'predict_output' && (
            <textarea
              dir="ltr"
              rows={2}
              value={predictText}
              onChange={(e) => setPredictText(e.target.value)}
              placeholder="Output..."
              className="w-full rounded-xl p-3 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-sm text-left text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
            />
          )}

          {currentQuestion.type === 'code_challenge' && (
            <CodeWorkspaceEditor
              language={langId}
              editorMode={langMeta.editorMode}
              code={codeValue}
              onChange={setCodeValue}
              onRun={() => void handleSubmitCurrent()}
              onReset={() => setCodeValue(currentQuestion.starterCode || '')}
              isDark={settings.theme === 'dark'}
              locale={settings.locale}
              isRunning={codeRunning}
              pyodideStatus={pyodideStatus}
              runResult={null}
              runLabel={dict.placement.runAndSubmit}
              minHeight="160px"
              fontSize={settings.editorFontSize}
              ligatures={settings.editorLigatures}
            />
          )}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={
                codeRunning ||
                (currentQuestion.type === 'mcq' && mcqChoice === null) ||
                (currentQuestion.type === 'predict_output' && !predictText.trim())
              }
              onClick={() => void handleSubmitCurrent()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm hover:brightness-105 disabled:opacity-45"
            >
              <span>
                {currentQuestion.type === 'code_challenge'
                  ? dict.placement.runAndSubmit
                  : dict.placement.submitAnswer}
              </span>
              {isEn ? (
                <ArrowRight className="w-4 h-4" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
            </button>
          </div>
        </motion.section>
      )}

      {/* Results Screen */}
      {finished && (
        <motion.section
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-2xl p-6 sm:p-8 hc-glass hc-gradient-border space-y-6"
        >
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <ProgressRing
              percent={placementResult.scorePercent}
              size={108}
              strokeWidth={8}
              label={`${placementResult.scorePercent}%`}
            />
            <div className="space-y-2 text-center sm:text-start">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <CharacterAvatar who="teacher" mood="proud" size={38} />
                <p className="text-xs font-bold text-[var(--hc-cyan)]">
                  {dict.placement.resultTitle}
                </p>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
                {formatMsg(dict.placement.placedLabel, { level: placementResult.placedLevel })}
              </h2>
              {placementResult.placedLevel > 1 && (
                <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
                  {formatMsg(dict.placement.testedOutNote, { level: placementResult.placedLevel })}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => applyPlacementLevel(placementResult.placedLevel)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm hover:brightness-105"
            >
              <Award className="w-4 h-4" />
              <span>
                {formatMsg(dict.placement.acceptBtn, { level: placementResult.placedLevel })}
              </span>
            </button>
          </div>

          {placementResult.placedLevel > 1 && (
            <div className="space-y-2 pt-3 border-t border-[var(--hc-border)]">
              <p className="text-xs font-bold text-[var(--hc-muted)]">
                {dict.placement.chooseLower}
              </p>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: placementResult.placedLevel - 1 }, (_, i) => i + 1).map(
                  (lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => applyPlacementLevel(lvl)}
                      className="px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] hover:border-[var(--hc-cyan)]"
                    >
                      {isEn ? `Level ${lvl}` : `المستوى ${lvl}`}
                    </button>
                  ),
                )}
              </div>
            </div>
          )}

          {/* Answer summary */}
          <div className="space-y-2 pt-3 border-t border-[var(--hc-border)]">
            {history.map((item, idx) => (
              <div
                key={item.question.id}
                className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)]/40 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-[var(--hc-text)]">
                    {idx + 1}. {item.question.prompt}
                  </p>
                  <p className="text-[var(--hc-muted)]">{item.question.explanation}</p>
                </div>
                {item.correct ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
              </div>
            ))}
          </div>
        </motion.section>
      )}
    </div>
  );
}
