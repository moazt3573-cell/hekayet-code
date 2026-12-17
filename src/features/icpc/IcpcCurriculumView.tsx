import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  HelpCircle,
  Lock,
  MessageSquare,
  Sparkles,
  Unlock,
  Youtube,
} from 'lucide-react';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { getBankProblemById } from '../../data/icpc/problemsBank';
import {
  IcpcAcademyProgress,
  IcpcCurriculumData,
  IcpcTrackId,
  IcpcUnit,
} from '../../types/icpcAcademy';

interface IcpcCurriculumViewProps {
  curriculum: IcpcCurriculumData;
  progress: IcpcAcademyProgress;
  isEn: boolean;
  onSelectTrack: (trackId: IcpcTrackId) => void;
  onCompleteUnit: (unitId: string) => void;
  onPassQuiz: (unitId: string) => void;
  onSwitchStudyPlan: (planId: 'plan_8w' | 'plan_16w') => void;
  onTogglePlanWeek: (weekNum: number) => void;
  onOpenProblem: (problemId: string) => void;
}

export function IcpcCurriculumView({
  curriculum,
  progress,
  isEn,
  onSelectTrack,
  onCompleteUnit,
  onPassQuiz,
  onSwitchStudyPlan,
  onTogglePlanWeek,
  onOpenProblem,
}: IcpcCurriculumViewProps) {
  const [subMode, setSubMode] = useState<'tracks' | 'plans'>('tracks');
  const [activeTrackId, setActiveTrackId] = useState<IcpcTrackId>(progress.currentTrack || 'foundations');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(curriculum.units[0]?.id || 'f1');
  const [unitTab, setUnitTab] = useState<'story' | 'problems' | 'quiz' | 'editorial'>('story');
  const [revealedStoryCount, setRevealedStoryCount] = useState<number>(2);
  const [storyQuizPicks, setStoryQuizPicks] = useState<Record<string, number>>({});
  const [unitQuizPicks, setUnitQuizPicks] = useState<Record<string, number>>({});

  const trackUnits = useMemo(
    () =>
      curriculum.units
        .filter((u) => u.trackId === activeTrackId)
        .sort((a, b) => a.order - b.order),
    [curriculum.units, activeTrackId],
  );

  const activeUnit: IcpcUnit = useMemo(() => {
    const found = curriculum.units.find((u) => u.id === selectedUnitId);
    if (found && found.trackId === activeTrackId) return found;
    return trackUnits[0] ?? curriculum.units[0];
  }, [curriculum.units, selectedUnitId, activeTrackId, trackUnits]);

  const activePlan = useMemo(
    () =>
      curriculum.studyPlans.find((p) => p.id === progress.activeStudyPlanId) ??
      curriculum.studyPlans[0],
    [curriculum.studyPlans, progress.activeStudyPlanId],
  );

  const unitProblemStats = useMemo(() => {
    let anySolved = false;
    let totalFails = 0;
    for (const pid of activeUnit.problemIds) {
      const st = progress.problemStates[pid];
      if (st?.solved) anySolved = true;
      if (st) totalFails += st.wrongTriesBeforeAc + (st.solved ? 0 : st.attempts);
    }
    return {
      anySolved,
      totalFails,
      editorialUnlocked: anySolved || totalFails >= 5,
    };
  }, [activeUnit, progress.problemStates]);

  const selectUnit = (unit: IcpcUnit) => {
    setSelectedUnitId(unit.id);
    setActiveTrackId(unit.trackId);
    setUnitTab('story');
    setRevealedStoryCount(Math.min(2, unit.storySteps.length));
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation: 4 Tracks vs Weekly Plans */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setSubMode('tracks')}
            className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-lg transition-all ${
              subMode === 'tracks'
                ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            {isEn ? '4-Track Story Curriculum (41 Units)' : 'المنهج القصصي — 4 مسارات (41 وحدة)'}
          </button>
          <button
            type="button"
            onClick={() => setSubMode('plans')}
            className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-lg transition-all ${
              subMode === 'plans'
                ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]'
                : 'text-[var(--hc-muted)]'
            }`}
          >
            {isEn ? '8-Week & 16-Week Plans' : 'خطط 8 و 16 أسبوع'}
          </button>
        </div>
      </div>

      {subMode === 'plans' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {curriculum.studyPlans.map((plan) => {
              const selected = plan.id === activePlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => onSwitchStudyPlan(plan.id)}
                  className={`rounded-2xl p-4 border text-start transition-all ${
                    selected
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[var(--hc-cyan)]">
                      {plan.weeksCount} {isEn ? 'Weeks' : 'أسبوع'}
                    </span>
                    {selected && <CheckCircle2 className="w-4 h-4 text-[var(--hc-cyan)]" />}
                  </div>
                  <h3 className="text-sm font-black text-[var(--hc-text)] mt-1">
                    {isEn ? plan.titleEn : plan.titleAr}
                  </h3>
                  <p className="text-xs text-[var(--hc-muted)] mt-1">
                    {isEn ? plan.subtitleEn : plan.subtitleAr}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activePlan.weeks.map((wk) => {
              const done = progress.completedPlanWeeks.includes(wk.week);
              return (
                <div
                  key={wk.week}
                  className={`rounded-2xl p-4 border space-y-3 ${
                    done
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-[var(--hc-cyan)]" />
                      <h4 className="text-xs sm:text-sm font-black text-[var(--hc-text)]">
                        {isEn ? `Week ${wk.week}: ${wk.titleEn}` : `الأسبوع ${wk.week}: ${wk.titleAr}`}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTogglePlanWeek(wk.week)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                        done
                          ? 'border-emerald-500 text-emerald-500 bg-emerald-500/10'
                          : 'border-[var(--hc-border)] text-[var(--hc-muted)]'
                      }`}
                    >
                      {done ? (isEn ? 'Completed' : 'مكتمل') : isEn ? 'Mark Done' : 'تم الإنجاز'}
                    </button>
                  </div>

                  <p className="text-[11px] text-[var(--hc-muted)] tabular-nums">
                    {isEn ? `Target: ${wk.targetProblems} problems` : `الهدف: ${wk.targetProblems} مسائل`}
                    {wk.mockMode ? ` · ${wk.mockMode}` : ''}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {wk.unitIds.map((uid) => {
                      const u = curriculum.units.find((x) => x.id === uid);
                      if (!u) return null;
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => {
                            selectUnit(u);
                            setSubMode('tracks');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[11px] font-bold text-[var(--hc-text)] hover:border-[var(--hc-cyan)]"
                        >
                          {isEn ? u.titleEn : u.titleAr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Track Selector */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {curriculum.tracks.map((tr) => {
              const selected = tr.id === activeTrackId;
              const isUserTrack = tr.id === progress.currentTrack;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    setActiveTrackId(tr.id);
                    const first = curriculum.units.find((u) => u.trackId === tr.id);
                    if (first) selectUnit(first);
                  }}
                  className={`rounded-2xl p-3.5 border text-start transition-all ${
                    selected
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface)] hover:border-[var(--hc-cyan)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--hc-muted)]">
                    <span>
                      {tr.targetRatingMin}–{tr.targetRatingMax} Elo
                    </span>
                    {isUserTrack && (
                      <span className="text-[var(--hc-cyan)] font-black">
                        {isEn ? 'Active' : 'مسارك'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-black text-[var(--hc-text)] mt-1">
                    {isEn ? tr.titleEn : tr.titleAr}
                  </p>
                  <p className="text-[11px] text-[var(--hc-muted)] mt-0.5 line-clamp-2">
                    {isEn ? tr.subtitleEn : tr.subtitleAr}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Units Sidebar + Unit Interactive Studio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 space-y-2 max-h-[680px] overflow-y-auto pe-1">
              {trackUnits.map((unit) => {
                const isSelected = unit.id === activeUnit.id;
                const isDone = progress.completedUnitIds.includes(unit.id);
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => selectUnit(unit)}
                    className={`w-full rounded-xl p-3 border text-start transition-all flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/12'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface)] hover:border-[var(--hc-cyan)]/40'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--hc-muted)]">
                        <span>#{unit.order}</span>
                        <span>·</span>
                        <span>{unit.estMinutes}m</span>
                        <span>·</span>
                        <span>{unit.problemIds.length}p</span>
                      </div>
                      <p className="text-xs font-black text-[var(--hc-text)]">
                        {isEn ? unit.titleEn : unit.titleAr}
                      </p>
                      <p className="text-[11px] text-[var(--hc-muted)] line-clamp-1">
                        {isEn ? unit.storyHookEn : unit.storyHookAr}
                      </p>
                    </div>
                    {isDone && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-1" />}
                  </button>
                );
              })}
            </div>

            <section className="lg:col-span-8 rounded-2xl p-4 sm:p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hc-border)] pb-4">
                <div>
                  <span className="text-[11px] font-mono font-bold text-[var(--hc-cyan)]">
                    {activeUnit.concepts.join(' · ')}
                  </span>
                  <h2 className="text-base sm:text-xl font-black text-[var(--hc-text)] mt-1">
                    {isEn ? activeUnit.titleEn : activeUnit.titleAr}
                  </h2>
                  <p className="text-xs text-[var(--hc-muted)] mt-1">
                    {isEn ? activeUnit.storyHookEn : activeUnit.storyHookAr}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/resources?tab=youtube&q=${encodeURIComponent(`${activeUnit.concepts[0] || activeUnit.titleEn} competitive programming`)}&lang=${isEn ? 'en' : 'ar'}`}
                    className="px-3 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[11px] font-extrabold text-[var(--hc-text)] hover:border-[var(--hc-cyan)] inline-flex items-center gap-1.5"
                  >
                    <Youtube className="w-3.5 h-3.5 text-rose-500" />
                    <span>{isEn ? 'YouTube CP' : 'فيديوهات شرح'}</span>
                  </Link>
                  {activeTrackId !== progress.currentTrack && (
                    <button
                      type="button"
                      onClick={() => onSelectTrack(activeTrackId)}
                      className="px-3 py-1.5 rounded-xl border border-[var(--hc-cyan)] text-[11px] font-extrabold text-[var(--hc-cyan)]"
                    >
                      {isEn ? 'Set Active Track' : 'تعيين كمساري'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCompleteUnit(activeUnit.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border ${
                      progress.completedUnitIds.includes(activeUnit.id)
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : 'hc-gradient-bg border-transparent'
                    }`}
                  >
                    {progress.completedUnitIds.includes(activeUnit.id)
                      ? isEn
                        ? 'Unit Completed ✓'
                        : 'الوحدة مكتملة ✓'
                      : isEn
                      ? 'Complete Unit'
                      : 'إتمام الوحدة'}
                  </button>
                </div>
              </div>

              {/* Unit inner tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['story', MessageSquare, isEn ? 'Coach Siraj & Koko Story' : 'قصة سراج وكوكو'],
                    ['problems', Code2, isEn ? `Problems (${activeUnit.problemIds.length})` : `المسائل (${activeUnit.problemIds.length})`],
                    ['quiz', HelpCircle, isEn ? `Unit Quiz (${activeUnit.quiz.length})` : `اختبار الوحدة (${activeUnit.quiz.length})`],
                    ['editorial', unitProblemStats.editorialUnlocked ? Unlock : Lock, isEn ? 'Editorial' : 'الحل التوضيحي'],
                  ] as const
                ).map(([key, Icon, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setUnitTab(key)}
                    className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                      unitTab === key
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-cyan)]'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {unitTab === 'story' && (
                <div className="space-y-3">
                  {activeUnit.storySteps.slice(0, revealedStoryCount).map((step, idx) => {
                    if (step.type === 'msg') {
                      const isCoach = step.who === 'teacher';
                      return (
                        <div
                          key={idx}
                          className={`flex items-start gap-3 p-4 rounded-2xl border ${
                            isCoach
                              ? 'bg-cyan-500/8 border-cyan-500/25'
                              : 'bg-[var(--hc-surface-2)] border-[var(--hc-border)]'
                          }`}
                        >
                          <CharacterAvatar who={step.who} mood={step.mood} size={42} />
                          <div className="flex-1 space-y-2">
                            <p className="text-[11px] font-black text-[var(--hc-cyan)]">
                              {isCoach ? (isEn ? 'Coach Siraj' : 'الكوتش سراج') : isEn ? 'Koko' : 'كوكو'}
                            </p>
                            <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                              {isEn ? step.textEn : step.textAr}
                            </p>
                            {step.codeSnippet && (
                              <pre
                                dir="ltr"
                                className="p-3 rounded-xl bg-slate-950 text-cyan-200 font-mono text-xs overflow-x-auto text-left"
                              >
                                {step.codeSnippet}
                              </pre>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const key = `${activeUnit.id}_s_${idx}`;
                    const picked = storyQuizPicks[key];
                    return (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl border border-violet-500/35 bg-violet-500/8 space-y-3"
                      >
                        <p className="text-xs font-black text-violet-400 inline-flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          <span>{isEn ? 'Debug With Koko!' : 'اكتشف الخطأ مع كوكو!'}</span>
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-[var(--hc-text)]">
                          {isEn ? step.questionEn : step.questionAr}
                        </p>
                        {step.code && (
                          <pre dir="ltr" className="p-3 rounded-xl bg-slate-950 text-amber-200 font-mono text-xs overflow-x-auto text-left">
                            {step.code}
                          </pre>
                        )}
                        <div className="space-y-2">
                          {(isEn ? step.optionsEn : step.optionsAr).map((opt, oi) => {
                            const isCorrect = oi === step.correctIndex;
                            const chosen = picked === oi;
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() => setStoryQuizPicks((p) => ({ ...p, [key]: oi }))}
                                className={`w-full text-start px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
                                  picked === undefined
                                    ? 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-text)]'
                                    : isCorrect
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                                    : chosen
                                    ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && (
                          <p className="text-xs font-bold text-[var(--hc-muted)] pt-1">
                            {isEn ? step.explanationEn : step.explanationAr}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex items-center justify-between pt-2">
                    {revealedStoryCount < activeUnit.storySteps.length ? (
                      <button
                        type="button"
                        onClick={() => setRevealedStoryCount((c) => Math.min(activeUnit.storySteps.length, c + 1))}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                      >
                        <span>{isEn ? 'Next Dialogue Step' : 'متابعة الحوار'}</span>
                        {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setUnitTab('problems')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                      >
                        <span>{isEn ? 'Proceed to Graded Problems' : 'انتقل لمسائل الوحدة'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {unitTab === 'problems' && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--hc-muted)]">
                    {isEn
                      ? 'Solve these progressive problems (easy → hard) to master the unit and unlock the editorial.'
                      : 'حل هذه المسائل المتدرجة من السهل إلى الصعب لإتقان الوحدة وفتح الحل التوضيحي.'}
                  </p>
                  {activeUnit.problemIds.map((pid) => {
                    const prob = getBankProblemById(pid);
                    if (!prob) return null;
                    const st = progress.problemStates[pid];
                    return (
                      <div
                        key={pid}
                        className="rounded-xl p-4 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--hc-muted)]">
                            <span className="font-black text-[var(--hc-cyan)]">{prob.code}</span>
                            <span>·</span>
                            <span>{prob.rating} Elo</span>
                            <span>·</span>
                            <span>{prob.difficulty.toUpperCase()}</span>
                            {st?.solved && <span className="text-emerald-500 font-black">· AC</span>}
                          </div>
                          <h4 className="text-sm font-black text-[var(--hc-text)]">
                            {isEn ? prob.titleEn : prob.titleAr}
                          </h4>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenProblem(prob.id)}
                          className="whitespace-nowrap shrink-0 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                        >
                          {isEn ? 'Open Problem Workbench' : 'حل المسألة الآن'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {unitTab === 'quiz' && (
                <div className="space-y-4">
                  {activeUnit.quiz.map((qq) => {
                    const picked = unitQuizPicks[qq.id];
                    return (
                      <div
                        key={qq.id}
                        className="p-4 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2.5"
                      >
                        <p className="text-xs sm:text-sm font-black text-[var(--hc-text)]">
                          {isEn ? qq.questionEn : qq.questionAr}
                        </p>
                        <div className="space-y-1.5">
                          {(isEn ? qq.optionsEn : qq.optionsAr).map((opt, oi) => {
                            const isCorrect = oi === qq.correctIndex;
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() => setUnitQuizPicks((p) => ({ ...p, [qq.id]: oi }))}
                                className={`w-full text-start px-3 py-2 rounded-xl border text-xs font-bold ${
                                  picked === undefined
                                    ? 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-text)]'
                                    : isCorrect
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                                    : picked === oi
                                    ? 'border-rose-500 bg-rose-500/15 text-rose-500'
                                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && (
                          <p className="text-[11px] font-bold text-[var(--hc-muted)]">
                            {isEn ? qq.explanationEn : qq.explanationAr}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => onPassQuiz(activeUnit.id)}
                    className="px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
                  >
                    {progress.passedQuizUnitIds.includes(activeUnit.id)
                      ? isEn
                        ? 'Unit Quiz Passed ✓'
                        : 'تم اجتياز اختبار الوحدة ✓'
                      : isEn
                      ? 'Confirm Unit Quiz Mastery'
                      : 'تأكيد اجتياز اختبار الوحدة'}
                  </button>
                </div>
              )}

              {unitTab === 'editorial' && (
                <div className="rounded-2xl p-5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-3">
                  {unitProblemStats.editorialUnlocked ? (
                    <>
                      <div className="flex items-center gap-2 text-emerald-500 text-xs font-black">
                        <BookOpen className="w-4 h-4" />
                        <span>{isEn ? 'Unit Editorial Unlocked' : 'الحل التوضيحي مفتوح'}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                        {isEn ? activeUnit.editorialEn : activeUnit.editorialAr}
                      </p>
                    </>
                  ) : (
                    <div className="text-center py-6 space-y-2">
                      <Lock className="w-8 h-8 text-amber-500 mx-auto" />
                      <h4 className="text-sm font-black text-[var(--hc-text)]">
                        {isEn ? 'Editorial Locked Until Earned' : 'الحل التوضيحي مقفول حالياً'}
                      </h4>
                      <p className="text-xs text-[var(--hc-muted)] max-w-md mx-auto">
                        {isEn
                          ? `Solve at least 1 problem in this unit OR make 5 failed attempts (${unitProblemStats.totalFails}/5 attempts logged) to unlock the editorial.`
                          : `حل مسألة واحدة على الأقل في هذه الوحدة أو أكمل 5 محاولات جادة (${unitProblemStats.totalFails}/5 محاولات) لفتح الشرح التفصيلي.`}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
