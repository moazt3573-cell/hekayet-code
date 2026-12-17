import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  Flame,
  Info,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { ICPC_LANGUAGE_GUIDES } from '../../data/icpc/templates';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import { isLanguageActive, SIRAJ_LOCKED_EXECUTION_MSG } from '../../lib/curriculumLoader';
import {
  canRetakePlacement,
  computeRankFromRating,
  getTrackProgressSummary,
} from '../../lib/icpcEngine';
import {
  IcpcAcademyProgress,
  IcpcCurriculumData,
  IcpcLang,
  IcpcPathwayStage,
} from '../../types/icpcAcademy';

interface IcpcRoadmapHeaderProps {
  curriculum: IcpcCurriculumData;
  progress: IcpcAcademyProgress;
  isEn: boolean;
  reduceMotion: boolean;
  onSelectLang: (lang: IcpcLang) => void;
  onOpenPlacement: () => void;
}

const PATHWAY_STAGES: Array<{
  id: IcpcPathwayStage;
  titleAr: string;
  titleEn: string;
  subAr: string;
  subEn: string;
}> = [
  {
    id: 'university',
    titleAr: 'مسابقات الجامعة والمحلية',
    titleEn: 'University & Local Contests',
    subAr: 'التصفيات التمهيدية بالجامعات التكنولوجية',
    subEn: 'Campus qualifiers & Track 1 mastery',
  },
  {
    id: 'national',
    titleAr: 'التأهيل الوطني (على نمط ECPC)',
    titleEn: 'National Finals (ECPC-Style)',
    subAr: 'مسائل الخوارزميات الأساسية والجراف وDP',
    subEn: 'Core algorithms, graphs & DP ladder',
  },
  {
    id: 'regional',
    titleAr: 'البطولة الإقليمية (أفريقيا والعرب)',
    titleEn: 'Regional (Africa & Arab Style)',
    subAr: 'مهارات السرعة والعقوبة وStress Testing',
    subEn: 'Triage, penalty strategy & stress testing',
  },
  {
    id: 'finals',
    titleAr: 'جاهزية النهائيات العالمية',
    titleEn: 'World Finals Readiness',
    subAr: 'أداء الفريق الثلاثي على جهاز واحد (5 ساعات)',
    subEn: '3-member 1-PC synergy & 5-hour stamina',
  },
];

export function IcpcRoadmapHeader({
  curriculum,
  progress,
  isEn,
  reduceMotion,
  onSelectLang,
  onOpenPlacement,
}: IcpcRoadmapHeaderProps) {
  const [showLangNotes, setShowLangNotes] = useState(false);

  const rank = computeRankFromRating(progress.rating);
  const trackSummary = getTrackProgressSummary(curriculum, progress);
  const activeGuide = ICPC_LANGUAGE_GUIDES[progress.preferredLang] ?? ICPC_LANGUAGE_GUIDES.cpp;
  const retakeInfo = canRetakePlacement(progress.placement?.takenAt);
  const activeStageIndex = PATHWAY_STAGES.findIndex((s) => s.id === progress.pathwayStage);
  const solvedCount = Object.values(progress.problemStates).filter((s) => s.solved).length;

  return (
    <div className="space-y-4">
      {/* Honest Non-Affiliation Notice */}
      <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h1 className="text-lg sm:text-2xl font-black text-[var(--hc-text)] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <span>
                {isEn
                  ? 'ICPC Academy — Competitive Programming Pathway'
                  : 'أكاديمية ICPC — التأهيل التنافسي للجامعات'}
              </span>
            </h1>
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
              {isEn
                ? 'Disclaimer: Original university training curriculum & ICPC/ECPC-style mocks. Hekayet Code is NOT officially affiliated with or endorsed by the ICPC organization.'
                : 'تنويه: منهج تدريب ومسابقات أصلية على نمط ICPC وECPC لطلاب الجامعات التكنولوجية — منصة حكاية كود غير تابعة رسمياً لمنظمة ICPC.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenPlacement}
          className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs hover:brightness-110"
        >
          <Compass className="w-4 h-4" />
          <span>
            {progress.placement
              ? retakeInfo.allowed
                ? isEn
                  ? 'Retake Placement Test'
                  : 'إعادة تحديد المستوى'
                : isEn
                ? `Placement (${retakeInfo.daysLeft}d cooldown)`
                : `التقييم (متاح بعد ${retakeInfo.daysLeft} يوم)`
              : isEn
              ? 'Take Entry Placement (30–45m)'
              : 'ابدأ اختبار تحديد المستوى (30-45 د)'}
          </span>
        </button>
      </div>

      {/* Metrics Strip + Language Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-[var(--hc-muted)]">
                {isEn ? 'Current Academy Rank & Stage' : 'الرتبة والمسار الحالي'}
              </span>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className={`text-xl font-black ${rank.colorClass}`}>
                  {isEn ? rank.titleEn : rank.titleAr}
                </span>
                <span className="text-xs font-mono font-bold text-[var(--hc-muted)] tabular-nums">
                  · {progress.rating} Elo
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-extrabold tabular-nums">
              <div className="text-center">
                <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Solved' : 'مسائل محلولة'}</p>
                <p className="text-base font-black text-emerald-500">{solvedCount}</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Training XP' : 'نقاط التدريب'}</p>
                <p className="text-base font-black text-[var(--hc-cyan)]">{progress.trainingXp}</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Streak' : 'التواصل'}</p>
                <p className="text-base font-black text-amber-500 inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {progress.streakDays}d
                </p>
              </div>
            </div>
          </div>

          {/* Animated 4-Stage Egyptian Pathway Roadmap */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[var(--hc-border)]">
            {PATHWAY_STAGES.map((stage, idx) => {
              const isCurrent = stage.id === progress.pathwayStage;
              const isDone = idx < activeStageIndex;
              const trackId =
                stage.id === 'university'
                  ? 'foundations'
                  : stage.id === 'national'
                  ? 'core_algorithms'
                  : stage.id === 'regional'
                  ? 'contest_skills'
                  : 'team_ready';
              const summary = trackSummary[trackId];

              return (
                <motion.div
                  key={stage.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.05 }}
                  className={`rounded-xl p-3 border transition-colors ${
                    isCurrent
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                      : isDone
                      ? 'border-emerald-500/35 bg-emerald-500/5'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                    <span className="font-mono text-[var(--hc-muted)]">0{idx + 1}</span>
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    ) : isCurrent ? (
                      <Sparkles className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                    ) : (
                      <Award className="w-3.5 h-3.5 text-[var(--hc-muted)]" />
                    )}
                  </div>
                  <p className="text-xs font-black text-[var(--hc-text)] mt-1 leading-snug">
                    {isEn ? stage.titleEn : stage.titleAr}
                  </p>
                  <p className="text-[10px] text-[var(--hc-muted)] mt-0.5 line-clamp-2">
                    {isEn ? stage.subEn : stage.subAr}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--hc-border)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--hc-cyan)] rounded-full transition-all"
                        style={{ width: `${summary.percent}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[var(--hc-muted)] tabular-nums">
                      {summary.completed}/{summary.total}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Contest Language Selector + Honest Python Note & Fast-IO Guide */}
        <div className="lg:col-span-5 rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-[var(--hc-cyan)]" />
              <h2 className="text-xs sm:text-sm font-black text-[var(--hc-text)]">
                {isEn ? 'Contest Training Language' : 'لغة التدريب والمسابقات'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowLangNotes((v) => !v)}
              className="text-[11px] font-bold text-[var(--hc-cyan)] hover:underline inline-flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{showLangNotes ? (isEn ? 'Hide Template' : 'إخفاء القالب') : isEn ? 'Fast I/O & Template' : 'القالب وFast I/O'}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['cpp', 'java', 'python'] as IcpcLang[]).map((langId) => {
              const g = ICPC_LANGUAGE_GUIDES[langId];
              const active = progress.preferredLang === langId;
              const locked = langId !== 'python' && !isLanguageActive(langId);
              return (
                <button
                  key={langId}
                  type="button"
                  onClick={() => onSelectLang(langId)}
                  className={`px-2.5 py-2.5 rounded-xl border text-start transition-all ${
                    active
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-black font-mono uppercase">{langId === 'cpp' ? 'C++' : langId}</p>
                    {locked && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-[9px] font-extrabold text-amber-700 dark:text-amber-300">
                        <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                        {isEn ? 'Soon' : 'قريباً'}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-bold opacity-85 truncate mt-0.5">
                    {isEn ? g.badgeEn : g.badgeAr}
                  </p>
                </button>
              );
            })}
          </div>

          {progress.preferredLang !== 'python' && !isLanguageActive(progress.preferredLang) && (
            <div className="rounded-xl p-3 border border-amber-500/30 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex-1 min-w-[180px]">
                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}</span>
              </div>
              <NotifyTrackButton langId={progress.preferredLang} size="sm" />
            </div>
          )}

          <div
            className={`rounded-xl p-3 border text-[11px] leading-relaxed flex items-start gap-2 ${
              progress.preferredLang === 'python'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                : 'bg-[var(--hc-surface-2)] border-[var(--hc-border)] text-[var(--hc-muted)]'
            }`}
          >
            {progress.preferredLang === 'python' && (
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            )}
            <span>{isEn ? activeGuide.speedNoteEn : activeGuide.speedNoteAr}</span>
          </div>

          {showLangNotes && (
            <div className="space-y-2 pt-1">
              <ul className="space-y-1 text-[11px] text-[var(--hc-muted)] list-disc list-inside">
                {(isEn ? activeGuide.fastIoNotesEn : activeGuide.fastIoNotesAr).map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
              <pre
                dir="ltr"
                className="p-3 rounded-xl bg-slate-950 text-cyan-200 font-mono text-[11px] overflow-x-auto max-h-40 text-left"
              >
                {activeGuide.templateCode}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
