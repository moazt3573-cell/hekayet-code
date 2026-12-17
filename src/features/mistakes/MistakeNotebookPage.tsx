import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Filter,
  Flame,
  Play,
  RefreshCw,
  Sparkles,
  TrendingDown,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getLanguageMeta, getLanguages } from '../../lib/curriculumLoader';
import {
  ERROR_PATTERN_GUIDES,
  fetchMistakes,
  getMiniChallengeForMistake,
  MistakeMiniChallenge,
  reviewMistakeItem,
} from '../../lib/mistakeEngine';
import { addXpToProfile } from '../../lib/progressUtils';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import { MistakeEntry, NormalizedErrorType } from '../../types/academic';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';

export function MistakeNotebookPage() {
  const { user, settings, saveProgress, awardBadge, recordActivityStreak } = useApp();
  const isEn = settings.locale === 'en';
  const uid = user?.uid ?? null;

  const availableLangs = useMemo(
    () => getLanguages().filter((l) => l.status === 'active'),
    [],
  );

  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [langFilter, setLangFilter] = useState<'all' | LanguageId>('all');
  const [errorFilter, setErrorFilter] = useState<'all' | NormalizedErrorType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'fixed'>('all');

  // Interactive "Try Again" Mini-Challenge Modal state
  const [activeEntry, setActiveEntry] = useState<MistakeEntry | null>(null);
  const [activeChallenge, setActiveChallenge] = useState<MistakeMiniChallenge | null>(null);
  const [challengeCode, setChallengeCode] = useState('');
  const [challengeRun, setChallengeRun] = useState<RunnerResult | null>(null);
  const [challengeRunning, setChallengeRunning] = useState(false);
  const [mcqChoice, setMcqChoice] = useState<number | null>(null);
  const [challengePassed, setChallengePassed] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    const list = await fetchMistakes(uid);
    setMistakes(list);
    setLoading(false);
  }, [uid]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const filtered = useMemo(() => {
    return mistakes.filter((m) => {
      if (langFilter !== 'all' && m.language !== langFilter) return false;
      if (errorFilter !== 'all' && m.errorType !== errorFilter) return false;
      if (statusFilter === 'open' && m.fixed) return false;
      if (statusFilter === 'fixed' && !m.fixed) return false;
      return true;
    });
  }, [mistakes, langFilter, errorFilter, statusFilter]);

  const top5Frequent = useMemo(() => {
    const counts = new Map<NormalizedErrorType, { count: number; fixed: number }>();
    for (const m of mistakes) {
      const prev = counts.get(m.errorType) || { count: 0, fixed: 0 };
      counts.set(m.errorType, {
        count: prev.count + (m.occurrences || 1),
        fixed: prev.fixed + (m.fixed ? 1 : 0),
      });
    }
    return Array.from(counts.entries())
      .map(([errorType, stats]) => ({ errorType, ...stats }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [mistakes]);

  // Trend over recent buckets by errorType count / mastery ratio
  const trendBars = useMemo(() => {
    const total = mistakes.length;
    const fixed = mistakes.filter((m) => m.fixed).length;
    const open = total - fixed;
    const byType = top5Frequent.map((item) => ({
      label: item.errorType,
      total: item.count,
      fixed: item.fixed,
    }));
    return { total, fixed, open, byType };
  }, [mistakes, top5Frequent]);

  const openChallenge = (entry: MistakeEntry) => {
    const ch = getMiniChallengeForMistake(entry, isEn);
    setActiveEntry(entry);
    setActiveChallenge(ch);
    setChallengeCode(ch.starterCode || '');
    setChallengeRun(null);
    setMcqChoice(null);
    setChallengePassed(false);
  };

  const handleCompleteChallenge = async (entry: MistakeEntry) => {
    setChallengePassed(true);
    await reviewMistakeItem(uid, entry.id, true);
    const updated = await fetchMistakes(uid);
    setMistakes(updated);

    const fixedTotal = updated.filter((m) => m.fixed).length;
    recordActivityStreak();
    if (user) {
      saveProgress((prev) => addXpToProfile(prev, entry.language, 20), true);
      if (fixedTotal >= 5) {
        awardBadge('mistakes_mastered');
      }
    }
  };

  const handleRunMiniCode = async () => {
    if (!activeEntry || !activeChallenge || !activeChallenge.tests || challengeRunning) return;
    setChallengeRunning(true);
    const runner = getRunnerForLanguage(activeEntry.language);
    const res = await runner.run(challengeCode, activeChallenge.tests, undefined, 5000);
    setChallengeRun(res);
    setChallengeRunning(false);
    if (res.passed) {
      await handleCompleteChallenge(activeEntry);
    }
  };

  const handleAnswerMcq = async (optIdx: number) => {
    if (!activeEntry || !activeChallenge || challengePassed) return;
    setMcqChoice(optIdx);
    if (optIdx === activeChallenge.correctIndex) {
      await handleCompleteChallenge(activeEntry);
    }
  };

  const dueCount = useMemo(() => {
    const now = new Date().toISOString();
    return mistakes.filter((m) => !m.fixed || m.nextReviewAt <= now).length;
  }, [mistakes]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <Wrench className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Smart Error Diagnostics & Retries' : 'تشخيص الأخطاء والممارسة الموجهة'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'My Mistake Notebook' : 'دفتر أخطائي'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-2xl">
            {isEn
              ? 'Every failed run, test, or hint is saved here with Siraj’s fix pattern and a targeted retry challenge.'
              : 'كل خطأ في التشغيل أو اختبار أو تلميح بتتسجل هنا مع شرح الأستاذ سراج وتحدي سريع عشان ما يتكررش تاني.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl px-4 py-2.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] text-center">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Open Mistakes' : 'أخطاء تحتاج تثبيت'}</p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-400 tabular-nums">
              {trendBars.open}
            </p>
          </div>
          <div className="rounded-xl px-4 py-2.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] text-center">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Mastered' : 'تم إتقانها'}</p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
              {trendBars.fixed}
            </p>
          </div>
          <Link
            to="/review"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm hover:brightness-105 min-h-[44px]"
          >
            <Flame className="w-4 h-4" aria-hidden="true" />
            <span>
              {isEn ? `Daily Review (${dueCount})` : `مراجعة اليوم (${dueCount})`}
            </span>
          </Link>
        </div>
      </section>

      {/* Top 5 & Error Trend Visualization */}
      {mistakes.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Top-5 most frequent mistakes */}
          <div className="lg:col-span-7 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--hc-text)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{isEn ? 'Top 5 Frequent Mistakes' : 'أكثر 5 أخطاء تكراراً عندك'}</span>
              </h2>
              <span className="text-xs text-[var(--hc-muted)]">
                {isEn ? 'Click to filter' : 'اضغط للتصفية'}
              </span>
            </div>
            <div className="space-y-2.5">
              {top5Frequent.map((item) => {
                const guide = ERROR_PATTERN_GUIDES[item.errorType];
                const maxCount = Math.max(...top5Frequent.map((t) => t.count), 1);
                const pct = Math.round((item.count / maxCount) * 100);
                return (
                  <button
                    key={item.errorType}
                    type="button"
                    onClick={() =>
                      setErrorFilter((prev) => (prev === item.errorType ? 'all' : item.errorType))
                    }
                    className={`w-full text-start p-3 rounded-xl border transition-colors ${
                      errorFilter === item.errorType
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                      <span className="text-[var(--hc-text)]">
                        {isEn ? guide.labelEn : guide.labelAr}
                      </span>
                      <span className="font-mono text-[var(--hc-cyan)] tabular-nums">
                        {item.count}x
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--hc-surface)] overflow-hidden">
                      <div
                        className="h-full hc-gradient-bg rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trend & Fix Progress */}
          <div className="lg:col-span-5 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-[var(--hc-text)] flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{isEn ? 'Mistake Reduction Trend' : 'مؤشر تقليص الأخطاء'}</span>
              </h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn
                  ? 'Ratio of resolved vs active error patterns across your practice.'
                  : 'نسبة الأخطاء اللي اتقنتها مقارنة باللي لسه محتاجة مراجعة.'}
              </p>
            </div>

            <div className="flex items-end gap-3 h-36 pt-4 px-2">
              {trendBars.byType.map((bar) => {
                const maxVal = Math.max(...trendBars.byType.map((b) => b.total), 1);
                const h = Math.max(18, Math.round((bar.total / maxVal) * 100));
                return (
                  <div key={bar.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono text-[var(--hc-muted)] tabular-nums">
                      {bar.total}
                    </span>
                    <div className="w-full max-w-[38px] h-24 rounded-lg bg-[var(--hc-surface-2)] flex items-end overflow-hidden">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          bar.fixed > 0 ? 'bg-emerald-500/80' : 'hc-gradient-bg'
                        }`}
                        style={{ height: `${h}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[var(--hc-muted)] truncate max-w-full">
                      {bar.label.replace(/Error$/, '')}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex items-center gap-3">
              <CharacterAvatar who="teacher" mood="proud" size={38} />
              <p className="text-xs text-[var(--hc-text)] leading-relaxed">
                {isEn
                  ? `You've conquered ${trendBars.fixed} of ${trendBars.total} recorded mistakes. Fixing 5 earns the Mistake Master badge!`
                  : `أصلحت ${trendBars.fixed} من أصل ${trendBars.total} أخطاء مسجلة. لما تتقن 5 بتاخد شارة "متعلّم من أخطائه"!`}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 bg-[var(--hc-surface)] border border-[var(--hc-border)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hc-muted)] px-2">
            <Filter className="w-3.5 h-3.5" />
            <span>{isEn ? 'Filters:' : 'تصفية:'}</span>
          </span>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | LanguageId)}
            aria-label={isEn ? 'Filter by language' : 'تصفية حسب اللغة'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[40px]"
          >
            <option value="all">{isEn ? 'All Languages' : 'كل اللغات'}</option>
            {availableLangs.map((l) => (
              <option key={l.id} value={l.id}>
                {isEn ? l.nameEn : l.nameAr}
              </option>
            ))}
          </select>

          <select
            value={errorFilter}
            onChange={(e) => setErrorFilter(e.target.value as 'all' | NormalizedErrorType)}
            aria-label={isEn ? 'Filter by error type' : 'تصفية حسب نوع الخطأ'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[40px]"
          >
            <option value="all">{isEn ? 'All Error Types' : 'كل أنواع الأخطاء'}</option>
            {Object.values(ERROR_PATTERN_GUIDES).map((g) => (
              <option key={g.errorType} value={g.errorType}>
                {isEn ? g.labelEn : g.labelAr}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'fixed')}
            aria-label={isEn ? 'Filter by status' : 'تصفية حسب الحالة'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[40px]"
          >
            <option value="all">{isEn ? 'All Statuses' : 'الكل'}</option>
            <option value="open">{isEn ? 'Needs Practice' : 'تحتاج تدريب'}</option>
            <option value="fixed">{isEn ? 'Mastered' : 'تم إصلاحها'}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadList()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] min-h-[40px]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isEn ? 'Refresh' : 'تحديث'}</span>
        </button>
      </div>

      {/* Mistakes List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl p-10 text-center bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <CharacterAvatar who="student" mood="happy" size={64} className="mx-auto" />
          <h2 className="text-lg font-extrabold text-[var(--hc-text)]">
            {mistakes.length === 0
              ? isEn
                ? 'Your Mistake Notebook is spotless!'
                : 'دفتر أخطائك فاضي ونضيف حتى الآن!'
              : isEn
                ? 'No mistakes match the selected filters.'
                : 'مفيش أخطاء مطابقة للتصفية الحالية.'}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-md mx-auto">
            {isEn
              ? 'Whenever you run into an error in lessons, tests, or Arena challenges, Siraj logs it here so you can turn weaknesses into strengths.'
              : 'كل ما يظهرلك خطأ في الدروس أو الاختبارات أو ساحة التحدي، سراج بيسجله هنا عشان تراجعه وتتغلب عليه.'}
          </p>
          <Link
            to="/map/python"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-bold text-xs sm:text-sm"
          >
            <BookOpen className="w-4 h-4" />
            <span>{isEn ? 'Practice in Lessons' : 'تدرّب في الدروس'}</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((entry) => {
            const langMeta = getLanguageMeta(entry.language);
            const guide = ERROR_PATTERN_GUIDES[entry.errorType] || ERROR_PATTERN_GUIDES.LogicError;
            return (
              <article
                key={entry.id}
                className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-xs font-bold">
                      <span style={{ color: langMeta.color }}>
                        <LanguageIcon iconName={langMeta.icon} className="w-4 h-4" />
                      </span>
                      <span className="text-[var(--hc-text)]">
                        {isEn ? langMeta.nameEn : langMeta.nameAr}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]">
                        {entry.errorType}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-[var(--hc-muted)] tabular-nums">
                        {entry.occurrences}x
                      </span>
                      {entry.fixed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Mastered' : 'متقَن'}</span>
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 font-bold">
                          {isEn ? 'Needs Retry' : 'تحتاج تدريب'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Concepts */}
                  {entry.concepts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {entry.concepts.map((c) => (
                        <span
                          key={c}
                          dir="ltr"
                          className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--hc-surface-2)] text-[var(--hc-muted)]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Raw snippet */}
                  {entry.codeSnippet && (
                    <pre
                      dir="ltr"
                      className="p-3 rounded-xl bg-slate-950 text-rose-300 font-mono text-xs text-left overflow-x-auto max-h-32"
                    >
                      {entry.codeSnippet}
                    </pre>
                  )}

                  {/* Siraj explanation & fix pattern */}
                  <div className="p-3.5 rounded-xl bg-[var(--hc-surface-2)]/65 border border-[var(--hc-border)] space-y-1.5">
                    <p className="text-xs font-extrabold text-[var(--hc-cyan)]">
                      {isEn ? 'Siraj’s Diagnosis' : 'تشخيص الأستاذ سراج'}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                      {isEn ? guide.sirajExplanationEn : guide.sirajExplanationAr}
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      {isEn ? `Fix pattern: ${guide.fixPatternEn}` : `الحل الذكي: ${guide.fixPatternAr}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hc-border)]">
                  {entry.lessonId ? (
                    <Link
                      to={`/lesson/${entry.language}/${entry.lessonId}`}
                      className="text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-cyan)]"
                    >
                      {isEn ? `Revisit Lesson ${entry.lessonId}` : `مراجعة الدرس ${entry.lessonId}`}
                    </Link>
                  ) : (
                    <span className="text-xs text-[var(--hc-muted)] font-mono">
                      {entry.sourceType}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => openChallenge(entry)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs hover:brightness-105 min-h-[40px]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Try Mini-Challenge' : 'جرّب تاني'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Targeted Mini-Challenge Modal */}
      <AnimatePresence>
        {activeEntry && activeChallenge && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setActiveEntry(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CharacterAvatar
                    who="teacher"
                    mood={challengePassed ? 'celebrating' : 'happy'}
                    size={42}
                  />
                  <div>
                    <p className="text-xs font-extrabold text-[var(--hc-cyan)]">
                      {activeEntry.errorType}
                    </p>
                    <h2 className="text-base sm:text-lg font-black text-[var(--hc-text)]">
                      {activeChallenge.title}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveEntry(null)}
                  aria-label={isEn ? 'Close' : 'إغلاق'}
                  className="p-2 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] min-w-[44px] min-h-[44px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm font-semibold text-[var(--hc-text)] leading-relaxed">
                {activeChallenge.prompt}
              </p>

              {activeChallenge.kind === 'code' ? (
                <CodeWorkspaceEditor
                  language={activeEntry.language}
                  editorMode={getLanguageMeta(activeEntry.language).editorMode}
                  code={challengeCode}
                  onChange={setChallengeCode}
                  onRun={() => void handleRunMiniCode()}
                  onReset={() => {
                    setChallengeCode(activeChallenge.starterCode || '');
                    setChallengeRun(null);
                  }}
                  isDark={settings.theme === 'dark'}
                  locale={settings.locale}
                  isRunning={challengeRunning}
                  runResult={challengeRun}
                  runLabel={isEn ? 'Check Fix' : 'تحقق من الحل'}
                  minHeight="170px"
                  fontSize={settings.editorFontSize}
                  softWrap={settings.editorSoftWrap}
                />
              ) : (
                <div className="space-y-2">
                  {(activeChallenge.options || []).map((opt, idx) => {
                    const isPicked = mcqChoice === idx;
                    const isCorrect = idx === activeChallenge.correctIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handleAnswerMcq(idx)}
                        className={`w-full text-start p-3 rounded-xl border font-mono text-xs transition-colors min-h-[44px] ${
                          isPicked && isCorrect
                            ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                            : isPicked && !isCorrect
                              ? 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300'
                              : 'bg-[var(--hc-surface-2)] border-[var(--hc-border)] text-[var(--hc-text)] hover:border-cyan-500/40'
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

              {challengePassed && (
                <div className="p-4 rounded-xl bg-emerald-500/12 border border-emerald-500/35 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {isEn ? 'Mastered! +20 XP added' : 'عاش! أتقنت الخطأ ده (+20 XP)'}
                      </span>
                    </p>
                    <p className="text-xs text-[var(--hc-text)]">{activeChallenge.explanation}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveEntry(null)}
                    className="px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs shrink-0"
                  >
                    {isEn ? 'Done' : 'تم'}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
