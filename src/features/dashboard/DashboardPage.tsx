import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Code2,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  NotebookPen,
  Play,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { BADGES } from '../../config/badges';
import { RANK_TIERS, getRankForXp } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import {
  getArenaTasks,
  getCurriculum,
  getDailyChallengeTask,
  getLanguageMeta,
  getLanguages,
} from '../../lib/curriculumLoader';
import { db } from '../../lib/firebase';
import { getLanguageProgress } from '../../lib/progressUtils';
import {
  fetchStudentClassesAndAssignments,
  syncStudentSummaryToEnrolledClasses,
} from '../../lib/teacherService';
import { ProgressRing } from '../../components/common/ProgressRing';
import { AnimatedNumber } from '../../components/common/AnimatedNumber';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { UserAvatar } from '../../components/brand/UserAvatar';
import {
  loadFlashcardProgress,
  loadLessonBookmarks,
  loadLessonNotes,
  loadSavedSnippets,
} from '../../lib/studyStorage';
import { AssignmentDoc, SubmissionDoc } from '../../types/academic';
import { LanguageId, PublicProfileDoc } from '../../types/user';

let syncedClassesSessionUid: string | null = null;
let top3SnippetCache: { items: PublicProfileDoc[]; ts: number } | null = null;

function buildPastDates(days: number): string[] {
  const out: string[] = [];
  const base = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(base);
    dt.setDate(base.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
  }
  return out;
}

export function DashboardPage() {
  const {
    user,
    progress,
    activeLanguage,
    activeLangProgress,
    totalXp,
    settings,
    dict,
    isTeacherOrAdmin,
    setActiveLanguage,
    setAuthModalOpen,
  } = useApp();

  const isEn = settings.locale === 'en';
  const [chartRange, setChartRange] = useState<7 | 30>(7);
  const [topLearners, setTopLearners] = useState<PublicProfileDoc[]>(
    () => top3SnippetCache?.items ?? [],
  );
  const [upcomingAsgs, setUpcomingAsgs] = useState<AssignmentDoc[]>([]);
  const [mySubs, setMySubs] = useState<SubmissionDoc[]>([]);

  const allLanguages = useMemo(() => getLanguages(), []);
  const activeMeta = getLanguageMeta(activeLanguage);
  const curriculum = getCurriculum(activeLanguage);
  const dailyChallenge = useMemo(() => getDailyChallengeTask(), []);

  useEffect(() => {
    if (!user) return;
    fetchStudentClassesAndAssignments(user.uid)
      .then((res) => {
        setUpcomingAsgs(res.assignments.slice(0, 4));
        setMySubs(res.submissions);
      })
      .catch(() => undefined);

    if (progress && syncedClassesSessionUid !== user.uid) {
      syncedClassesSessionUid = user.uid;
      void syncStudentSummaryToEnrolledClasses(user.uid, progress);
    }

    if (top3SnippetCache && Date.now() - top3SnippetCache.ts < 90_000) {
      setTopLearners(top3SnippetCache.items);
      return;
    }
    const q = query(
      collection(db, 'publicProfiles'),
      where('showOnLeaderboard', '==', true),
      orderBy('totalXp', 'desc'),
      limit(3),
    );
    getDocs(q)
      .then((snap) => {
        const items = snap.docs.map((d) => d.data() as PublicProfileDoc);
        top3SnippetCache = { items, ts: Date.now() };
        setTopLearners(items);
      })
      .catch(() => {
        // fail quietly on quota/offline
      });
  }, [user, progress]);

  const nextLesson = useMemo(() => {
    const completed = new Set(activeLangProgress.completedLessons || []);
    for (const lvl of curriculum.levels) {
      if (lvl.status !== 'available') continue;
      for (const l of lvl.lessons) {
        if (l.status === 'available' && !completed.has(l.id)) {
          return l;
        }
      }
    }
    return curriculum.levels[0]?.lessons[0] ?? null;
  }, [curriculum, activeLangProgress.completedLessons]);

  const resumeLessonId = activeLangProgress.lastLessonId || nextLesson?.id || '1.1';
  const rank = getRankForXp(totalXp);
  const nextRank = RANK_TIERS.find((r) => r.minXp > totalXp);
  const rankProgressPct = nextRank
    ? Math.min(100, Math.round(((totalXp - rank.minXp) / (nextRank.minXp - rank.minXp)) * 100))
    : 100;

  const dailyGoalPct = Math.min(
    100,
    Math.round(((progress?.todayMinutes || 0) / (settings.dailyGoal || 20)) * 100),
  );

  // 12-week (84 days) activity heatmap
  const heatmapDays = useMemo(() => {
    const dates = buildPastDates(84);
    const log = progress?.activityLog || {};
    return dates.map((date) => ({
      date,
      val: log[date] || 0,
    }));
  }, [progress?.activityLog]);

  // 7 or 30 days XP chart
  const chartBars = useMemo(() => {
    const dates = buildPastDates(chartRange);
    const map = new Map<string, number>();
    for (const entry of progress?.xpHistory || []) {
      map.set(entry.date, (map.get(entry.date) || 0) + (entry.xp || 0));
    }
    const items = dates.map((d) => ({ date: d, xp: map.get(d) || 0 }));
    const max = Math.max(50, ...items.map((i) => i.xp));
    return { items, max };
  }, [chartRange, progress?.xpHistory]);

  // 6-language Skill Radar polygon points
  const radarData = useMemo(() => {
    const center = 110;
    const radius = 78;
    const items = allLanguages.map((lang, idx) => {
      const lp = getLanguageProgress(progress, lang.id);
      const curr = getCurriculum(lang.id);
      const totalAvail = curr.levels.flatMap((l) => l.lessons).filter((l) => l.status === 'available').length;
      const ratioFromLessons = totalAvail > 0 ? lp.completedLessons.length / totalAvail : 0;
      const ratioFromXp = Math.min(1, lp.xp / 400);
      const score = Math.max(0.12, Math.min(1, Math.max(ratioFromLessons, ratioFromXp)));
      const angle = (Math.PI * 2 * idx) / allLanguages.length - Math.PI / 2;
      const x = center + Math.cos(angle) * radius * score;
      const y = center + Math.sin(angle) * radius * score;
      const lx = center + Math.cos(angle) * (radius + 20);
      const ly = center + Math.sin(angle) * (radius + 20);
      return { lang, score, x, y, lx, ly };
    });
    const polygonPoints = items.map((i) => `${i.x.toFixed(1)},${i.y.toFixed(1)}`).join(' ');
    return { center, radius, items, polygonPoints };
  }, [allLanguages, progress]);

  // Recommended next item (arena task or next lesson)
  const recommendedArena = useMemo(() => {
    const solved = new Set(activeLangProgress.solvedArenaIds || []);
    const tasks = getArenaTasks(activeLanguage).filter(
      (t) => t.minLevel <= activeLangProgress.level && !solved.has(t.id),
    );
    return tasks[0] ?? null;
  }, [activeLanguage, activeLangProgress.level, activeLangProgress.solvedArenaIds]);

  const recentEarnedBadges = useMemo(() => {
    const earned = [...(progress?.badges || [])].reverse().slice(0, 4);
    return earned
      .map((id) => BADGES.find((b) => b.id === id))
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
  }, [progress?.badges]);

  const localStudyStats = useMemo(() => {
    const uid = user?.uid ?? null;
    const snippetsCount = loadSavedSnippets().length;
    const bookmarksCount = loadLessonBookmarks(uid).length;
    const notesCount = Object.keys(loadLessonNotes(uid)).length;
    const masteredCards = Object.values(loadFlashcardProgress(uid)).filter(
      (s) => s === 'mastered',
    ).length;
    return { snippetsCount, bookmarksCount, notesCount, masteredCards };
  }, [user?.uid]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <CharacterAvatar who="teacher" mood="happy" size={76} className="mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">{dict.nav.dashboard}</h1>
        <p className="text-sm text-[var(--hc-muted)]">{dict.auth.subtitle}</p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 rounded-2xl hc-gradient-bg font-extrabold text-sm"
        >
          {dict.nav.signIn}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header + Quick Track Pills */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {dict.dashboard.welcome.replace(
              '{name}',
              progress?.displayName || user.displayName || (isEn ? 'Coder' : 'مبرمج'),
            )}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] mt-1">
            {isEn
              ? 'Your personalized university coding command center.'
              : 'مركز متابعتك الشخصي عبر كل المسارات والتحديات.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {allLanguages
            .filter((l) => l.status === 'active')
            .map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setActiveLanguage(lang.id as LanguageId)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  lang.id === activeLanguage
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                <LanguageIcon iconName={lang.icon} className="w-4 h-4" />
                <span>{isEn ? lang.nameEn : lang.nameAr}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Bento Row 1: Hero Continue + Daily Goal & Streak + Rank Tier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Hero Continue Card */}
        <section className="lg:col-span-6 rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
                <LanguageIcon iconName={activeMeta.icon} className="w-5 h-5" />
                <span>{isEn ? activeMeta.nameEn : activeMeta.nameAr}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isEn ? `Level ${activeLangProgress.level}` : `المستوى ${activeLangProgress.level}`}
                </span>
              </div>
              <h2 className="text-xl font-black text-[var(--hc-text)]">{dict.dashboard.continueCard}</h2>
              <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
                {nextLesson
                  ? isEn
                    ? `Up next: Lesson ${nextLesson.id} — ${nextLesson.title}`
                    : `الدرس التالي: ${nextLesson.id} — ${nextLesson.title}`
                  : isEn
                  ? `Lesson ${resumeLessonId}`
                  : `الدرس ${resumeLessonId}`}
              </p>
            </div>
            <CharacterAvatar who="student" mood="happy" size={56} className="shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={`/lesson/${activeLanguage}/${resumeLessonId}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm hover:brightness-105"
            >
              <Play className="w-4 h-4" />
              <span>{dict.nav.continueLearning}</span>
            </Link>
            <Link
              to={`/map/${activeLanguage}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)]"
            >
              <Compass className="w-4 h-4" />
              <span>{isEn ? 'Track Map' : 'خريطة المسار'}</span>
            </Link>
            <Link
              to={`/placement/${activeLanguage}`}
              className="text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-cyan)] px-2"
            >
              {isEn ? 'Placement test' : 'تحديد المستوى'}
            </Link>
          </div>
        </section>

        {/* Daily Goal & Streak */}
        <section className="lg:col-span-3 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4 hc-card-hover">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--hc-muted)]">{dict.dashboard.dailyGoal}</span>
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              {dict.dashboard.streakDays.replace('{count}', String(progress?.streak ?? 0))}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <ProgressRing percent={dailyGoalPct} size={66} strokeWidth={6} label={dict.dashboard.dailyGoal} />
            <div className="tabular-nums">
              <p className="text-xl font-black text-[var(--hc-text)]">
                {progress?.todayMinutes ?? 0} / {settings.dailyGoal}
              </p>
              <p className="text-xs text-[var(--hc-muted)]">{dict.onboarding.minutesPerDay}</p>
            </div>
          </div>

          <Link to="/settings" className="text-[11px] font-bold text-[var(--hc-cyan)] hover:underline">
            {isEn ? 'Adjust daily goal →' : 'تعديل الهدف اليومي ←'}
          </Link>
        </section>

        {/* Rank & Total XP */}
        <section className="lg:col-span-3 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--hc-muted)]">{dict.dashboard.totalXp}</span>
            <Sparkles className="w-4 h-4 text-[var(--hc-cyan)]" />
          </div>

          <div>
            <p className="text-2xl font-black text-[var(--hc-cyan)] tabular-nums">
              <AnimatedNumber value={totalXp} /> XP
            </p>
            <p className="text-xs font-extrabold mt-1" style={{ color: rank.color }}>
              {isEn ? rank.titleEn : rank.titleAr}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--hc-muted)] tabular-nums">
              <span>{nextRank ? (isEn ? `Next: ${nextRank.titleEn}` : `التالي: ${nextRank.titleAr}`) : isEn ? 'Max Tier!' : 'أعلى رتبة!'}</span>
              <span>{rankProgressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--hc-surface-2)] overflow-hidden">
              <div
                className="h-full hc-gradient-bg transition-all duration-500"
                style={{ width: `${rankProgressPct}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Bento Row 2: Activity Heatmap + XP Chart + Skill Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 12-Week Activity Heatmap */}
        <section className="lg:col-span-5 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[var(--hc-text)]">
              {dict.dashboard.activityHeatmap}
            </h2>
            <span className="text-[11px] text-[var(--hc-muted)]">
              {isEn ? 'Last 12 weeks' : 'آخر 12 أسبوعاً'}
            </span>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            {heatmapDays.map((cell) => {
              const intensity =
                cell.val >= 150
                  ? 'bg-cyan-500 dark:bg-cyan-400'
                  : cell.val >= 60
                  ? 'bg-cyan-600/75 dark:bg-cyan-500/70'
                  : cell.val > 0
                  ? 'bg-cyan-600/35 dark:bg-cyan-500/35'
                  : 'bg-[var(--hc-surface-2)]';
              return (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.val} XP`}
                  className={`aspect-square rounded-[4px] ${intensity} transition-colors`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-1.5 text-[10px] text-[var(--hc-muted)]">
            <span>{isEn ? 'Less' : 'أقل'}</span>
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--hc-surface-2)]" />
            <span className="w-2.5 h-2.5 rounded-[2px] bg-cyan-600/35 dark:bg-cyan-500/35" />
            <span className="w-2.5 h-2.5 rounded-[2px] bg-cyan-600/75 dark:bg-cyan-500/70" />
            <span className="w-2.5 h-2.5 rounded-[2px] bg-cyan-500 dark:bg-cyan-400" />
            <span>{isEn ? 'More' : 'أكثر'}</span>
          </div>
        </section>

        {/* XP Progress Chart (7d / 30d) */}
        <section className="lg:col-span-4 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[var(--hc-text)]">{dict.dashboard.xpChart}</h2>
            <div className="inline-flex rounded-lg bg-[var(--hc-surface-2)] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setChartRange(7)}
                className={`px-2 py-1 rounded-md ${
                  chartRange === 7 ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
                }`}
              >
                {dict.dashboard.days7}
              </button>
              <button
                type="button"
                onClick={() => setChartRange(30)}
                className={`px-2 py-1 rounded-md ${
                  chartRange === 30 ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
                }`}
              >
                {dict.dashboard.days30}
              </button>
            </div>
          </div>

          <div className="h-36 flex items-end gap-1 pt-2">
            {chartBars.items.map((bar, barIdx) => {
              const heightPct = bar.xp > 0 ? Math.max(10, Math.round((bar.xp / chartBars.max) * 100)) : 4;
              return (
                <div key={bar.date} className="flex-1 h-full flex flex-col justify-end group" title={`${bar.date}: ${bar.xp} XP`}>
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.35, delay: Math.min(barIdx * 0.015, 0.25) }}
                    className={`w-full origin-bottom rounded-t-sm ${
                      bar.xp > 0 ? 'hc-gradient-bg' : 'bg-[var(--hc-surface-2)]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* 6-Track Skill Radar */}
        <section className="lg:col-span-3 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2">
          <h2 className="text-sm font-extrabold text-[var(--hc-text)]">{dict.dashboard.skillRadar}</h2>
          <svg viewBox="0 0 220 220" className="w-full max-w-[210px] mx-auto" role="img" aria-label={dict.dashboard.skillRadar}>
            {[0.33, 0.66, 1].map((ring) => {
              const pts = radarData.items
                .map((_, idx) => {
                  const angle = (Math.PI * 2 * idx) / radarData.items.length - Math.PI / 2;
                  const x = radarData.center + Math.cos(angle) * radarData.radius * ring;
                  const y = radarData.center + Math.sin(angle) * radarData.radius * ring;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <polygon
                  key={ring}
                  points={pts}
                  fill="none"
                  stroke="rgba(148,163,184,0.3)"
                  strokeWidth="1"
                />
              );
            })}
            <polygon
              points={radarData.polygonPoints}
              fill="rgba(34,211,238,0.22)"
              stroke="var(--hc-cyan)"
              strokeWidth="2"
            />
            {radarData.items.map((pt) => (
              <text
                key={pt.lang.id}
                x={pt.lx}
                y={pt.ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="currentColor"
                className="text-[9px] font-bold fill-[var(--hc-muted)]"
              >
                {pt.lang.id === 'htmlcss' ? 'HTML' : pt.lang.nameEn.slice(0, 6)}
              </text>
            ))}
          </svg>
        </section>
      </div>

      {/* Bento Row 3: Daily Challenge + Recommended Next + Leaderboard Snippet + Recent Badges */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Daily Challenge */}
        {dailyChallenge && (
          <section className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-amber-500/35 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-400">
                <Flame className="w-3.5 h-3.5" />
                {dict.dashboard.dailyChallenge}
              </span>
              <h3 className="text-sm font-black text-[var(--hc-text)]">{dailyChallenge.title}</h3>
              <p className="text-xs text-[var(--hc-muted)]">
                {dailyChallenge.language.toUpperCase()} · +100 XP Bonus
              </p>
            </div>
            <Link
              to={`/arena/${dailyChallenge.language}/${dailyChallenge.id}`}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-bold hover:bg-amber-500/25"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{isEn ? 'Open Ticket' : 'افتح التذكرة'}</span>
            </Link>
          </section>
        )}

        {/* Recommended Next */}
        <section className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-extrabold text-[var(--hc-violet)]">
              {dict.dashboard.recommendedNext}
            </span>
            {recommendedArena ? (
              <>
                <h3 className="text-sm font-black text-[var(--hc-text)]">{recommendedArena.title}</h3>
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'Unlocked Arena Challenge' : 'تحدي متاح في ساحة التحدي'}
                </p>
              </>
            ) : (
              <>
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {nextLesson ? nextLesson.title : isEn ? 'Explore All Tracks' : 'استكشف كل المسارات'}
                </h3>
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? activeMeta.nameEn : activeMeta.nameAr}
                </p>
              </>
            )}
          </div>
          <Link
            to={
              recommendedArena
                ? `/arena/${recommendedArena.language}/${recommendedArena.id}`
                : `/lesson/${activeLanguage}/${resumeLessonId}`
            }
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--hc-cyan)] hover:underline"
          >
            <span>{isEn ? 'Jump in' : 'ابدأ الآن'}</span>
            {isEn ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
          </Link>
        </section>

        {/* Top 3 Leaderboard Snippet */}
        <section className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-[var(--hc-text)] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>{dict.dashboard.leaderboardSnippet}</span>
            </h2>
            <Link to="/leaderboard" className="text-[11px] font-bold text-[var(--hc-cyan)] hover:underline">
              {dict.dashboard.viewAll}
            </Link>
          </div>
          <div className="space-y-2">
            {topLearners.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn ? 'Join the leaderboard from Settings.' : 'فعّل الظهور من الإعدادات للمنافسة.'}
              </p>
            ) : (
              topLearners.map((entry, idx) => (
                <Link
                  key={entry.uid}
                  to={`/u/${entry.uid}`}
                  className="flex items-center justify-between gap-2 text-xs hover:text-[var(--hc-cyan)]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[var(--hc-muted)]">#{idx + 1}</span>
                    <UserAvatar displayName={entry.displayName} photoURL={entry.photoURL} size={22} />
                    <span className="font-bold truncate">{entry.displayName}</span>
                  </span>
                  <span className="font-mono font-bold text-[var(--hc-cyan)] shrink-0">
                    {entry.totalXp}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Recent Badges */}
        <section className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-[var(--hc-text)] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
              <span>{dict.dashboard.recentBadges}</span>
            </h2>
            <Link to="/profile" className="text-[11px] font-bold text-[var(--hc-cyan)] hover:underline">
              {dict.dashboard.viewAll}
            </Link>
          </div>
          {recentEarnedBadges.length === 0 ? (
            <p className="text-xs text-[var(--hc-muted)]">
              {isEn ? 'Run your first code to unlock your first badge!' : 'شغّل أول كود لفتح أول شارة لك!'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {recentEarnedBadges.map((b) => (
                <div key={b.id} className="text-xs flex items-center justify-between">
                  <span className="font-bold text-[var(--hc-text)] truncate">
                    {isEn ? b.titleEn : b.titleAr}
                  </span>
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold shrink-0">✓</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bento Row 4: Code Playground & Concept Review Quick Access */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Link
          to="/playground"
          className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-cyan)]/50 transition-all flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 text-[var(--hc-cyan)] flex items-center justify-center shrink-0">
              <Code2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-[var(--hc-text)]">
                {isEn ? 'Free Code Playground' : 'ملعب الكود الحر'}
              </h2>
              <p className="text-xs text-[var(--hc-muted)] truncate">
                {isEn
                  ? `Run Python, JS, HTML/CSS & SQL · ${localStudyStats.snippetsCount} saved snippets`
                  : `جرّب Python وJS وHTML/CSS وSQL بحرية · ${localStudyStats.snippetsCount} مقاطع محفوظة`}
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[var(--hc-cyan)] shrink-0">
            {isEn ? 'Open →' : 'افتح ←'}
          </span>
        </Link>

        <Link
          to="/review"
          className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-violet)]/50 transition-all flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-violet-500/15 text-[var(--hc-violet)] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-[var(--hc-text)]">
                {isEn ? 'Concept Flashcards & Notes' : 'بطاقات المفاهيم والملاحظات'}
              </h2>
              <p className="text-xs text-[var(--hc-muted)] truncate">
                {isEn
                  ? `${localStudyStats.masteredCards} mastered · ${localStudyStats.bookmarksCount} bookmarks · ${localStudyStats.notesCount} notes`
                  : `${localStudyStats.masteredCards} مفهوماً متقناً · ${localStudyStats.bookmarksCount} درس محفوظ · ${localStudyStats.notesCount} ملاحظة`}
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[var(--hc-violet)] shrink-0">
            {isEn ? 'Review →' : 'راجع ←'}
          </span>
        </Link>
      </div>

      {/* Bento Row 5: Upcoming Assignments & Academic Quick Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--hc-cyan)]" />
              <span>{isEn ? 'Upcoming Class Assignments' : 'الواجبات الجامعية القادمة'}</span>
            </h2>
            <Link to="/assignments" className="text-xs font-bold text-[var(--hc-cyan)] hover:underline">
              {isEn ? 'Open All' : 'عرض الكل'}
            </Link>
          </div>

          {upcomingAsgs.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5 bg-[var(--hc-surface-2)] text-xs">
              <span className="text-[var(--hc-muted)]">
                {isEn
                  ? 'No active assignments. Join a university section to get coursework.'
                  : 'لا توجد واجبات حالياً. انضم لشعبة جامعية أو استكشف مقررك.'}
              </span>
              <Link to="/join" className="font-extrabold text-[var(--hc-cyan)] hover:underline">
                {isEn ? 'Join Class →' : 'انضم لفصل ←'}
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingAsgs.map((a) => {
                const sub = mySubs.find((s) => s.assignmentId === a.id);
                const msLeft = new Date(a.dueDate).getTime() - Date.now();
                const daysLeft = Math.ceil(msLeft / 86400000);
                return (
                  <Link
                    key={a.id}
                    to="/assignments"
                    className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-[var(--hc-surface-2)] hover:border-[var(--hc-cyan)]/40 border border-transparent text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--hc-text)] truncate">{a.title}</p>
                      <p className="text-[11px] text-[var(--hc-muted)]">
                        {sub
                          ? isEn
                            ? `Submitted · ${sub.finalScore}%`
                            : `تم التسليم · ${sub.finalScore}%`
                          : daysLeft >= 0
                          ? isEn
                            ? `Due in ${daysLeft}d`
                            : `متبقي ${daysLeft} يوم`
                          : isEn
                          ? 'Past due'
                          : 'انتهى الموعد'}
                      </p>
                    </div>
                    <ClipboardList className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 grid grid-cols-2 gap-3">
          <Link
            to="/my-course"
            className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-cyan)]/40 flex flex-col justify-between gap-2"
          >
            <BookOpen className="w-5 h-5 text-[var(--hc-cyan)]" />
            <div>
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isEn ? 'My 14-Week Course' : 'مقرري (14 أسبوع)'}
              </h3>
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Weekly syllabus & pace' : 'الخطة الأسبوعية للمقرر'}
              </p>
            </div>
          </Link>

          <Link
            to="/mistakes"
            className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-rose-500/40 flex flex-col justify-between gap-2"
          >
            <NotebookPen className="w-5 h-5 text-rose-500" />
            <div>
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isEn ? 'Mistake Notebook' : 'دفتر أخطائي'}
              </h3>
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Diagnose & retry errors' : 'تشخيص الأخطاء وإعادة المحاولة'}
              </p>
            </div>
          </Link>

          <Link
            to="/icpc"
            className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-amber-500/40 flex flex-col justify-between gap-2"
          >
            <Trophy className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isEn ? 'ICPC-Style Zone' : 'مسابقات على نمط ICPC'}
              </h3>
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Teams & timed contests' : 'فرق ومسابقات بالوقت'}
              </p>
            </div>
          </Link>

          <Link
            to={isTeacherOrAdmin ? '/teach' : '/teacher-apply'}
            className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] hover:border-[var(--hc-violet)]/40 flex flex-col justify-between gap-2"
          >
            <GraduationCap className="w-5 h-5 text-[var(--hc-violet)]" />
            <div>
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isTeacherOrAdmin
                  ? isEn
                    ? 'Instructor Dashboard'
                    : 'لوحة الدكاترة'
                  : isEn
                  ? 'I am an Instructor'
                  : 'أنا دكتور / معيد'}
              </h3>
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Manage sections & grades' : 'إدارة الشعب والواجبات'}
              </p>
            </div>
          </Link>
        </section>
      </div>
    </div>
  );
}
