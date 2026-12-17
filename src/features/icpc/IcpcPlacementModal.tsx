import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Compass,
  Play,
  SkipForward,
  X,
  XCircle,
} from 'lucide-react';
import { ICPC_PLACEMENT_QUESTIONS } from '../../data/icpc/templates';
import {
  canRetakePlacement,
  evaluatePlacement,
  trackToPathwayStage,
} from '../../lib/icpcEngine';
import { pyodideRunner } from '../../lib/pyodideRunner';
import { IcpcPlacementResult, IcpcTrackId } from '../../types/icpcAcademy';

interface IcpcPlacementModalProps {
  open: boolean;
  lastTakenAt?: string;
  isEn: boolean;
  onClose: () => void;
  onComplete: (result: IcpcPlacementResult) => void;
}

const TRACK_LABELS: Record<IcpcTrackId, { ar: string; en: string }> = {
  foundations: { ar: 'المسار 1: الأساسيات التنافسية', en: 'Track 1: Foundations' },
  core_algorithms: { ar: 'المسار 2: الخوارزميات الأساسية', en: 'Track 2: Core Algorithms' },
  contest_skills: { ar: 'المسار 3: مهارات المسابقة والضغط', en: 'Track 3: Contest Skills' },
  team_ready: { ar: 'المسار 4: جاهزية الفريق (5 ساعات)', en: 'Track 4: Team Ready' },
};

export function IcpcPlacementModal({
  open,
  lastTakenAt,
  isEn,
  onClose,
  onComplete,
}: IcpcPlacementModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(40 * 60);
  const [answers, setAnswers] = useState<Record<string, { correct: boolean; choice?: number }>>({});
  const [ioCodeById, setIoCodeById] = useState<Record<string, string>>({});
  const [ioTesting, setIoTesting] = useState(false);
  const [ioFeedback, setIoFeedback] = useState<string | null>(null);
  const [result, setResult] = useState<IcpcPlacementResult | null>(null);

  const cooldown = canRetakePlacement(lastTakenAt);

  useEffect(() => {
    if (!open || result || !cooldown.allowed) return;
    const timer = window.setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, result, cooldown.allowed]);

  if (!open) return null;

  const q = ICPC_PLACEMENT_QUESTIONS[stepIdx];
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  const handleSelectMcq = (idx: number) => {
    const isCorrect = idx === q.correctIndex;
    setAnswers((prev) => ({ ...prev, [q.id]: { correct: isCorrect, choice: idx } }));
  };

  const handleTestIoProblem = async () => {
    if (!q.ioProblem || ioTesting) return;
    setIoTesting(true);
    setIoFeedback(null);
    const code = ioCodeById[q.id] ?? q.ioProblem.starterPython;
    const tests = q.ioProblem.samples.map((s, i) => ({
      stdin: s.stdin,
      expectedStdout: s.expectedStdout,
      description: `Sample ${i + 1}`,
    }));
    const res = await pyodideRunner.evaluateTests(code, tests);
    const errText = res.friendlyError
      ? isEn
        ? res.friendlyError.titleEn
        : res.friendlyError.titleAr
      : '';
    setAnswers((prev) => ({ ...prev, [q.id]: { correct: res.passed } }));
    setIoFeedback(
      res.passed
        ? isEn
          ? `All ${res.totalTests} I/O tests passed!`
          : `نجحت جميع اختبارات I/O (${res.totalTests}/${res.totalTests})!`
        : isEn
        ? `Passed ${res.passedTests}/${res.totalTests}. ${errText}`.trim()
        : `اجتاز ${res.passedTests}/${res.totalTests}. ${errText}`.trim(),
    );
    setIoTesting(false);
  };

  const handleFinish = (skipToFoundations = false) => {
    const res = evaluatePlacement(answers, skipToFoundations);
    setResult(res);
    onComplete(res);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-5 sm:p-6 space-y-5 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--hc-cyan)]" />
              <h2 className="text-base sm:text-lg font-black text-[var(--hc-text)]">
                {isEn ? 'ICPC Academy Entry Assessment (30–45 min)' : 'اختبار تحديد المسار — أكاديمية ICPC (30-45 دقيقة)'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-[var(--hc-surface-2)] text-[var(--hc-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!cooldown.allowed && !result ? (
            <div className="rounded-xl p-5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-3 text-center">
              <p className="text-sm font-black text-[var(--hc-text)]">
                {isEn
                  ? `You can retake the entry assessment in ${cooldown.daysLeft} day(s).`
                  : `يمكنك إعادة اختبار تحديد المسار بعد ${cooldown.daysLeft} يوم (فترة تهدئة 7 أيام).`}
              </p>
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn
                  ? 'Continue training in your current track or skip to Foundations anytime from curriculum.'
                  : 'استمر في التدريب على مسارك الحالي أو تصفح أي وحدة من الخريطة.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
              >
                {isEn ? 'Back to Academy' : 'العودة للأكاديمية'}
              </button>
            </div>
          ) : result ? (
            <div className="rounded-2xl p-5 bg-[var(--hc-surface-2)] border border-[var(--hc-cyan)]/40 space-y-4 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <div>
                <p className="text-xs font-bold text-[var(--hc-muted)]">
                  {isEn ? 'Recommended Starting Track' : 'المسار الموصى به لك'}
                </p>
                <h3 className="text-xl font-black text-[var(--hc-cyan)] mt-1">
                  {isEn ? TRACK_LABELS[result.placedTrack].en : TRACK_LABELS[result.placedTrack].ar}
                </h3>
                <p className="text-xs text-[var(--hc-muted)] mt-1 tabular-nums">
                  {result.skippedToFoundations
                    ? isEn
                      ? 'Started directly at Track 1 Foundations.'
                      : 'بدأت مباشرة من مسار الأساسيات التنافسية.'
                    : isEn
                    ? `Score: ${result.score}/${result.maxScore} · Stage: ${trackToPathwayStage(result.placedTrack)}`
                    : `النتيجة: ${result.score} من ${result.maxScore} · المرحلة: ${trackToPathwayStage(result.placedTrack)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
              >
                {isEn ? 'Enter My Track' : 'ابدأ التدريب الآن'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--hc-muted)] border-b border-[var(--hc-border)] pb-3">
                <span className="tabular-nums">
                  {isEn
                    ? `Question ${stepIdx + 1} / ${ICPC_PLACEMENT_QUESTIONS.length} (${q.category.toUpperCase()})`
                    : `السؤال ${stepIdx + 1} من ${ICPC_PLACEMENT_QUESTIONS.length}`}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--hc-cyan)]">
                    <Clock className="w-3.5 h-3.5" />
                    {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFinish(true)}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-500 hover:underline"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Skip & Start Foundations' : 'تخطَّ وابدأ من الأساسيات'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-sm font-black text-[var(--hc-text)] leading-relaxed">
                  {isEn ? q.promptEn : q.promptAr}
                </p>

                {q.code && (
                  <pre dir="ltr" className="p-3.5 rounded-xl bg-slate-950 text-cyan-200 font-mono text-xs overflow-x-auto text-left">
                    {q.code}
                  </pre>
                )}

                {q.ioProblem ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" dir="ltr">
                      {q.ioProblem.samples.map((smp, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-950 font-mono text-[11px] text-left">
                          <div className="text-slate-400">Sample Input</div>
                          <pre className="text-cyan-300">{smp.stdin}</pre>
                          <div className="text-slate-400 mt-1">Expected Output</div>
                          <pre className="text-emerald-300">{smp.expectedStdout}</pre>
                        </div>
                      ))}
                    </div>

                    <textarea
                      dir="ltr"
                      rows={6}
                      value={ioCodeById[q.id] ?? q.ioProblem.starterPython}
                      onChange={(e) => setIoCodeById((p) => ({ ...p, [q.id]: e.target.value }))}
                      className="w-full p-3 rounded-xl bg-slate-950 text-slate-100 border border-[var(--hc-border)] font-mono text-xs text-left"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTestIoProblem()}
                        disabled={ioTesting}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-cyan)] text-xs font-extrabold text-[var(--hc-cyan)]"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{ioTesting ? (isEn ? 'Running...' : 'جاري التشغيل...') : isEn ? 'Run Python I/O Check' : 'اختبر الحل بـ Python'}</span>
                      </button>

                      {ioFeedback && (
                        <span
                          className={`text-xs font-bold inline-flex items-center gap-1 ${
                            answers[q.id]?.correct ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {answers[q.id]?.correct ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                          {ioFeedback}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(isEn ? q.optionsEn : q.optionsAr)?.map((opt, idx) => {
                      const selected = answers[q.id]?.choice === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectMcq(idx)}
                          className={`w-full text-start px-4 py-3 rounded-xl border text-xs font-bold transition-all ${
                            selected
                              ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                              : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--hc-border)]">
                <button
                  type="button"
                  disabled={stepIdx === 0}
                  onClick={() => {
                    setIoFeedback(null);
                    setStepIdx((i) => Math.max(0, i - 1));
                  }}
                  className="px-4 py-2 rounded-xl border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-muted)] disabled:opacity-40"
                >
                  {isEn ? 'Previous' : 'السابق'}
                </button>

                {stepIdx + 1 < ICPC_PLACEMENT_QUESTIONS.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIoFeedback(null);
                      setStepIdx((i) => i + 1);
                    }}
                    className="px-5 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                  >
                    {isEn ? 'Next Question' : 'السؤال التالي'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFinish(false)}
                    className="px-5 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                  >
                    {isEn ? 'Finish & Compute Track' : 'إنهاء وتحديد مساري'}
                  </button>
                )}
              </div>
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
