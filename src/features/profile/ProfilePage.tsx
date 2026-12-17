import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Box,
  Braces,
  CalendarCheck,
  Code2,
  Compass,
  Cpu,
  Crown,
  Database,
  ExternalLink,
  FileCode,
  Flame,
  GitBranch,
  Globe,
  GraduationCap,
  Layers,
  Layout,
  List,
  LogOut,
  Palette,
  Repeat,
  Rocket,
  Share2,
  Shield,
  Sparkles,
  Star,
  Swords,
  Table,
  Target,
  Terminal,
  TrendingUp,
  Trophy,
  Type,
  Wrench,
  Zap,
} from 'lucide-react';
import { BADGES } from '../../config/badges';
import { RANK_TIERS, getRankForXp } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { getCurriculum, getLanguageMeta, getLanguages } from '../../lib/curriculumLoader';
import { getLanguageProgress } from '../../lib/progressUtils';
import { AnimatedNumber } from '../../components/common/AnimatedNumber';
import { ProgressRing } from '../../components/common/ProgressRing';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { UserAvatar } from '../../components/brand/UserAvatar';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { CertificateGenerator } from '../../components/profile/CertificateGenerator';
import { ShareProgressModal } from '../../components/profile/ShareProgressModal';
import { LanguageId } from '../../types/user';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Terminal,
  Wrench,
  Sparkles,
  Flame,
  Award,
  Box,
  GitBranch,
  Repeat,
  Type,
  List,
  Database,
  Cpu,
  FileCode,
  Layers,
  Zap,
  GraduationCap,
  Code2,
  Braces,
  Layout,
  Palette,
  Table,
  Compass,
  Globe,
  Swords,
  Shield,
  Trophy,
  Crown,
  CalendarCheck,
  Target,
  TrendingUp,
  Rocket,
  Star,
};

export function ProfilePage() {
  const {
    user,
    progress,
    activeLanguage,
    totalXp,
    settings,
    dict,
    setAuthModalOpen,
    logout,
    authBusy,
  } = useApp();

  const isEn = settings.locale === 'en';
  const [selectedLang, setSelectedLang] = useState<LanguageId>(activeLanguage);
  const [shareOpen, setShareOpen] = useState(false);
  const availableTracks = useMemo(
    () => getLanguages().filter((l) => l.status === 'active'),
    [],
  );

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <CharacterAvatar who="teacher" mood="happy" size={76} className="mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">{dict.nav.profile}</h1>
        <p className="text-sm text-[var(--hc-muted)] leading-relaxed">{dict.auth.subtitle}</p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          disabled={authBusy}
          className="px-6 py-3 rounded-2xl hc-gradient-bg font-extrabold text-sm hover:brightness-105"
        >
          {dict.nav.signIn}
        </button>
      </div>
    );
  }

  const langMeta = getLanguageMeta(selectedLang);
  const langProgress = getLanguageProgress(progress, selectedLang);
  const curriculum = getCurriculum(selectedLang);
  const completedSet = new Set(langProgress.completedLessons ?? []);
  const earnedBadges = new Set(progress?.badges ?? []);
  const availableLevels = curriculum.levels.filter((l) => l.status === 'available');
  const passedTestsCount = Object.values(langProgress.levelScores ?? {}).filter((s) => s >= 70).length;
  const solvedArenaCount = (langProgress.solvedArenaIds ?? []).length;

  const rank = getRankForXp(totalXp);
  const nextRank = RANK_TIERS.find((r) => r.minXp > totalXp);
  const rankPct = nextRank
    ? Math.min(100, Math.round(((totalXp - rank.minXp) / (nextRank.minXp - rank.minXp)) * 100))
    : 100;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Identity & Main Stats */}
      <section className="rounded-2xl p-6 sm:p-8 hc-glass hc-gradient-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <UserAvatar
            displayName={progress?.displayName || user.displayName || 'H'}
            photoURL={progress?.photoURL || user.photoURL || ''}
            avatarChoice={progress?.avatarChoice || 'koko'}
            size={64}
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
                {progress?.displayName || user.displayName || (isEn ? 'Hekayet Coder' : 'متعلم حكاية كود')}
              </h1>
              <span
                className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-[var(--hc-surface-2)]"
                style={{ color: rank.color }}
              >
                {isEn ? rank.titleEn : rank.titleAr}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-[var(--hc-muted)]">
              <span className="tabular-nums">
                {earnedBadges.size} / {BADGES.length} {isEn ? 'badges' : 'شارة'}
              </span>
              {progress?.universityName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{progress.universityName}</span>
                </>
              )}
              {progress?.faculty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{progress.faculty}</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-[var(--hc-muted)] flex items-center gap-1 pt-0.5">
              <Shield className="w-3 h-3 text-[var(--hc-cyan)]" />
              <span>
                {progress?.showOnLeaderboard
                  ? isEn
                    ? 'Name & university visible on leaderboard (email & student code are strictly private)'
                    : 'اسمك وجامعتك ظاهران في الصدارة (البريد وكود الطالب خاصان تماماً)'
                  : isEn
                  ? 'Private profile (hidden from leaderboard)'
                  : 'ملف خاص (مخفي من لوحة الصدارة)'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hc-gradient-bg text-xs font-extrabold hover:brightness-105"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{isEn ? 'Share Card' : 'مشاركة بطاقة'}</span>
          </button>
          <Link
            to={`/u/${user.uid}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)] hover:brightness-110"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{isEn ? 'Public Profile' : 'الملف العام'}</span>
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>{dict.auth.logout}</span>
          </button>
        </div>
      </section>

      {/* KPI Row + Rank Tier Progress */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--hc-muted)]">{dict.dashboard.totalXp}</p>
            <p className="text-2xl font-black text-[var(--hc-cyan)] mt-1">
              <AnimatedNumber value={totalXp} /> XP
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 flex items-center justify-center">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--hc-muted)]">
              {isEn ? 'Daily Streak' : 'سلسلة التعلم'}
            </p>
            <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
              {progress?.streak ?? 0} {isEn ? 'days' : 'يوم'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <Flame className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-[var(--hc-muted)]">
              {isEn ? 'Arena Solved' : 'تحديات الساحة'}
            </p>
            <p className="text-2xl font-black text-violet-700 dark:text-violet-400 mt-1 tabular-nums">
              {Object.values(progress?.languages || {}).reduce(
                (acc, l) => acc + (l?.solvedArenaIds?.length || 0),
                0,
              )}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-400 flex items-center justify-center">
            <Swords className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--hc-muted)]">{dict.dashboard.currentRank}</span>
            <span className="font-bold text-[var(--hc-cyan)] tabular-nums">{rankPct}%</span>
          </div>
          <p className="text-sm font-black" style={{ color: rank.color }}>
            {isEn ? rank.titleEn : rank.titleAr}
          </p>
          <div className="h-1.5 rounded-full bg-[var(--hc-surface-2)] overflow-hidden">
            <div className="h-full hc-gradient-bg" style={{ width: `${rankPct}%` }} />
          </div>
        </div>
      </section>

      {/* Multi-Language Selector & Track Progress */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[var(--hc-text)]">
            {isEn ? 'Track Progress & Certificates' : 'تقدم المسارات والشهادات'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {availableTracks.map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setSelectedLang(lang.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  selectedLang === lang.id
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                }`}
              >
                <LanguageIcon iconName={lang.icon} className="w-4 h-4" />
                <span>{isEn ? lang.nameEn : lang.nameAr}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs sm:text-sm">
          <div className="flex items-center gap-3">
            <LanguageIcon iconName={langMeta.icon} className="w-6 h-6 text-[var(--hc-cyan)]" />
            <div>
              <p className="font-extrabold text-[var(--hc-text)]">
                {isEn ? langMeta.nameEn : langMeta.nameAr}
              </p>
              <p className="text-xs text-[var(--hc-muted)] tabular-nums">
                {isEn ? `Level ${langProgress.level}` : `المستوى ${langProgress.level}`} ·{' '}
                {langProgress.xp} XP · {langProgress.completedLessons.length}{' '}
                {isEn ? 'lessons' : 'دروس'} · {solvedArenaCount}{' '}
                {isEn ? 'arena tickets' : 'تذاكر ساحة'}
              </p>
            </div>
          </div>
          <Link
            to={`/map/${selectedLang}`}
            className="text-xs font-bold text-[var(--hc-cyan)] hover:underline"
          >
            {isEn ? 'Open Track Map →' : 'افتح خريطة المسار ←'}
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {availableLevels.map((lvl) => {
            const done = lvl.lessons.filter((l) => completedSet.has(l.id)).length;
            const pct = lvl.lessons.length ? (done / lvl.lessons.length) * 100 : 0;
            const score = langProgress.levelScores[String(lvl.level)];
            return (
              <div
                key={lvl.level}
                className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center gap-4"
              >
                <ProgressRing percent={pct} size={62} strokeWidth={5} label={isEn ? lvl.titleEn : lvl.titleAr} />
                <div className="min-w-0">
                  <p className="text-xs text-[var(--hc-muted)] tabular-nums">
                    {isEn ? `Level ${lvl.level}` : `المستوى ${lvl.level}`} · {done}/
                    {lvl.lessons.length}
                  </p>
                  <p className="text-sm font-bold text-[var(--hc-text)] truncate mt-0.5">
                    {isEn ? lvl.titleEn : lvl.titleAr}
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {typeof score === 'number'
                      ? isEn
                        ? `Best test: ${score}%`
                        : `أعلى درجة اختبار: ${score}%`
                      : isEn
                      ? 'Test pending'
                      : 'الاختبار قيد الانتظار'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Certificate Generator for selected language */}
        <CertificateGenerator
          uid={user.uid}
          displayName={progress?.displayName || user.displayName || 'Hekayet Coder'}
          langId={selectedLang}
          langNameAr={langMeta.nameAr}
          langNameEn={langMeta.nameEn}
          completedLessonsCount={langProgress.completedLessons.length}
          passedTestsCount={passedTestsCount}
          solvedArenaCount={solvedArenaCount}
          isEn={isEn}
        />
      </section>

      {/* Badges Gallery (37 Badges) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[var(--hc-text)]">
            {isEn ? 'Badges & Achievements' : 'الشارات والإنجازات'}
          </h2>
          <span className="text-xs font-bold text-[var(--hc-cyan)] tabular-nums">
            {earnedBadges.size} / {BADGES.length}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {BADGES.map((badge) => {
            const unlocked = earnedBadges.has(badge.id);
            const Icon = ICON_MAP[badge.icon] || Award;
            return (
              <div
                key={badge.id}
                className={`hc-card-hover rounded-2xl p-4 border transition-all space-y-2.5 ${
                  unlocked
                    ? 'bg-[var(--hc-surface)] border-cyan-500/35'
                    : 'bg-[var(--hc-surface)]/45 border-[var(--hc-border)] opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      unlocked
                        ? 'bg-gradient-to-br from-cyan-500/20 to-violet-500/20 text-[var(--hc-cyan)]'
                        : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span
                    className={`text-[11px] font-bold ${
                      unlocked ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    {unlocked ? (isEn ? 'Unlocked' : 'مفتوحة') : isEn ? 'Locked' : 'مغلقة'}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--hc-text)]">
                    {isEn ? badge.titleEn : badge.titleAr}
                  </h3>
                  <p className="text-xs text-[var(--hc-muted)] mt-0.5 leading-relaxed">
                    {isEn ? badge.descriptionEn : badge.descriptionAr}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      <ShareProgressModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        displayName={progress?.displayName || user.displayName || 'Hekayet Coder'}
        totalXp={totalXp}
        streak={progress?.streak ?? 0}
        badgesCount={earnedBadges.size}
        activeTracksCount={Object.values(progress?.languages || {}).filter((l) => (l?.xp || 0) > 0).length || 1}
        isEn={isEn}
      />
    </div>
  );
}
