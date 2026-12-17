import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Building2, Flame, Lock, Shield, Sparkles, Trophy } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { RANK_TIERS } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { getLanguages } from '../../lib/curriculumLoader';
import { db } from '../../lib/firebase';
import { UserAvatar } from '../../components/brand/UserAvatar';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { PublicProfileDoc } from '../../types/user';

export function PublicProfilePage() {
  const { uid } = useParams<{ uid: string }>();
  const { user, settings, dict, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';

  const [profile, setProfile] = useState<PublicProfileDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !uid) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    getDoc(doc(db, 'publicProfiles', uid))
      .then((snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          setError(isEn ? 'Learner profile not found.' : 'الملف الشخصي غير موجود.');
          setProfile(null);
        } else {
          setProfile(snap.data() as PublicProfileDoc);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(isEn ? 'Unable to load public profile right now.' : 'تعذر تحميل الملف العام حالياً.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, uid, isEn]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Lock className="w-10 h-10 text-[var(--hc-cyan)] mx-auto" />
        <h1 className="text-xl font-black text-[var(--hc-text)]">
          {isEn ? 'Sign in to view learner profiles' : 'سجّل الدخول لعرض ملف المتعلم'}
        </h1>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-sm"
        >
          {dict.nav.signIn}
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <div className="h-32 rounded-2xl bg-[var(--hc-surface)] animate-pulse" />
        <div className="h-48 rounded-2xl bg-[var(--hc-surface)] animate-pulse" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-[var(--hc-muted)]">{error}</p>
        <Link
          to="/leaderboard"
          className="inline-flex px-5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)]"
        >
          {isEn ? 'Back to Leaderboard' : 'العودة للوحة الصدارة'}
        </Link>
      </div>
    );
  }

  const rankTier = RANK_TIERS.find((r) => r.titleEn === profile.rankTitle) ?? RANK_TIERS[0];
  const languages = getLanguages();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <section className="rounded-2xl p-6 sm:p-8 hc-glass hc-gradient-border flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <UserAvatar displayName={profile.displayName} photoURL={profile.photoURL} size={68} />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-black text-[var(--hc-text)]">{profile.displayName}</h1>
              <span
                className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-[var(--hc-surface-2)]"
                style={{ color: rankTier.color }}
              >
                {isEn ? rankTier.titleEn : rankTier.titleAr}
              </span>
            </div>
            {profile.showOnLeaderboard && profile.universityName ? (
              <p className="text-xs sm:text-sm text-[var(--hc-muted)] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                <span>{profile.universityName}</span>
              </p>
            ) : (
              <p className="text-xs text-[var(--hc-muted)] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[var(--hc-muted)]" />
                <span>{isEn ? 'University hidden by privacy settings' : 'الجامعة مخفية حسب إعدادات الخصوصية'}</span>
              </p>
            )}
          </div>
        </div>

        <Link
          to="/leaderboard"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)]"
        >
          <Trophy className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <span>{dict.nav.leaderboard}</span>
        </Link>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--hc-muted)]">{dict.dashboard.totalXp}</p>
            <p className="text-2xl font-black text-[var(--hc-cyan)] mt-1 tabular-nums">
              {profile.totalXp} XP
            </p>
          </div>
          <Sparkles className="w-6 h-6 text-[var(--hc-cyan)]" />
        </div>
        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--hc-muted)]">{isEn ? 'Streak' : 'السلسلة'}</p>
            <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
              {profile.streak} {isEn ? 'days' : 'يوم'}
            </p>
          </div>
          <Flame className="w-6 h-6 text-amber-700 dark:text-amber-400" />
        </div>
        <div className="hc-card-hover rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--hc-muted)]">{isEn ? 'Badges Earned' : 'الشارات'}</p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
              {profile.badgesCount}
            </p>
          </div>
          <Award className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
        </div>
      </section>

      <section className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <h2 className="text-base font-extrabold text-[var(--hc-text)]">
          {isEn ? 'XP Breakdown by Track' : 'توزيع النقاط عبر المسارات'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {languages.map((lang) => {
            const xp = Number(profile[`xp_${lang.id}` as keyof PublicProfileDoc] ?? 0);
            return (
              <div
                key={lang.id}
                className="rounded-xl p-3.5 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <LanguageIcon iconName={lang.icon} className="w-5 h-5 text-[var(--hc-cyan)]" />
                  <span className="text-xs font-bold text-[var(--hc-text)]">
                    {isEn ? lang.nameEn : lang.nameAr}
                  </span>
                </div>
                <span className="text-xs font-mono font-black text-[var(--hc-cyan)] tabular-nums">
                  {xp} XP
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
