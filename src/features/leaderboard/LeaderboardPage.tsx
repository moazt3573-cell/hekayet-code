import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Building2,
  Crown,
  Flame,
  Globe2,
  Lock,
  RefreshCw,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  DocumentData,
  QueryConstraint,
  QueryDocumentSnapshot,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from 'firebase/firestore';
import { motion } from 'motion/react';
import { RANK_TIERS } from '../../config/brand';
import { EGYPTIAN_TECH_UNIVERSITIES } from '../../config/universities';
import { useApp } from '../../context/AppContext';
import { getLanguages } from '../../lib/curriculumLoader';
import { db, isQuotaExceededError } from '../../lib/firebase';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { UserAvatar } from '../../components/brand/UserAvatar';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { LanguageId, PublicProfileDoc } from '../../types/user';

type ScopeMode = 'global' | 'language' | 'university';
type PeriodMode = 'all' | 'weekly' | 'monthly';

interface CachedQueryState {
  items: PublicProfileDoc[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  fetchedAt: number;
}

const PAGE_SIZE = 50;
const CACHE_TTL_MS = 60_000;
const leaderboardCache = new Map<string, CachedQueryState>();

function getRankColor(rankTitleEn: string): string {
  return RANK_TIERS.find((r) => r.titleEn === rankTitleEn)?.color ?? '#94A3B8';
}

function getRankLabel(rankTitleEn: string, isEn: boolean): string {
  const tier = RANK_TIERS.find((r) => r.titleEn === rankTitleEn);
  if (!tier) return rankTitleEn;
  return isEn ? tier.titleEn : tier.titleAr;
}

function getDisplayedXp(
  entry: PublicProfileDoc,
  scope: ScopeMode,
  selectedLang: LanguageId,
  period: PeriodMode,
): number {
  if (scope === 'language') {
    const field = `xp_${selectedLang}` as keyof PublicProfileDoc;
    return Number(entry[field] ?? 0);
  }
  if (scope === 'global') {
    if (period === 'weekly') return entry.weeklyXp ?? 0;
    if (period === 'monthly') return entry.monthlyXp ?? 0;
  }
  return entry.totalXp ?? 0;
}

export function LeaderboardPage() {
  const { user, progress, totalXp, settings, dict, setAuthModalOpen, saveProgress } = useApp();
  const isEn = settings.locale === 'en';
  const languages = useMemo(() => getLanguages().filter((l) => l.status === 'active'), []);

  const [scope, setScope] = useState<ScopeMode>('global');
  const [period, setPeriod] = useState<PeriodMode>('all');
  const [selectedLang, setSelectedLang] = useState<LanguageId>('python');
  const [selectedUni, setSelectedUni] = useState<string>(
    () => progress?.universityName || EGYPTIAN_TECH_UNIVERSITIES[0].nameAr,
  );

  const [items, setItems] = useState<PublicProfileDoc[]>([]);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (progress?.universityName) {
      setSelectedUni(progress.universityName);
    }
  }, [progress?.universityName]);

  const universityOptions = useMemo(() => {
    const opts = new Set<string>();
    if (progress?.universityName) opts.add(progress.universityName);
    for (const u of EGYPTIAN_TECH_UNIVERSITIES) {
      if (u.id === 'other') continue;
      opts.add(isEn ? u.nameEn : u.nameAr);
      opts.add(u.nameAr);
    }
    return Array.from(opts);
  }, [progress?.universityName, isEn]);

  const sortField = useMemo(() => {
    if (scope === 'language') return `xp_${selectedLang}`;
    if (scope === 'university') return 'totalXp';
    if (period === 'weekly') return 'weeklyXp';
    if (period === 'monthly') return 'monthlyXp';
    return 'totalXp';
  }, [scope, selectedLang, period]);

  const cacheKey = `${scope}:${period}:${selectedLang}:${scope === 'university' ? selectedUni : ''}`;

  const fetchLeaderboard = useCallback(
    async (append: boolean, forceRefresh = false) => {
      if (!user) return;
      if (scope === 'university' && !selectedUni.trim()) {
        setItems([]);
        setHasMore(false);
        return;
      }

      if (!append && !forceRefresh) {
        const cached = leaderboardCache.get(cacheKey);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
          setItems(cached.items);
          setLastDoc(cached.lastDoc);
          setHasMore(cached.hasMore);
          setErrorMsg(null);
          return;
        }
      }

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setErrorMsg(null);
      }

      try {
        const constraints: QueryConstraint[] = [where('showOnLeaderboard', '==', true)];
        if (scope === 'university') {
          constraints.push(where('universityName', '==', selectedUni));
        }
        constraints.push(orderBy(sortField, 'desc'));
        if (append && lastDoc) {
          constraints.push(startAfter(lastDoc));
        }
        constraints.push(limit(PAGE_SIZE));

        const q = query(collection(db, 'publicProfiles'), ...constraints);
        const snap = await getDocs(q);
        const docs = snap.docs.map((d) => d.data() as PublicProfileDoc);
        const nextLast = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
        const more = snap.docs.length === PAGE_SIZE;

        setItems((prev) => {
          const merged = append ? [...prev, ...docs] : docs;
          leaderboardCache.set(cacheKey, {
            items: merged,
            lastDoc: nextLast,
            hasMore: more,
            fetchedAt: Date.now(),
          });
          return merged;
        });
        setLastDoc(nextLast);
        setHasMore(more);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          setErrorMsg(
            isEn
              ? 'Daily database read quota reached. Please try again later.'
              : 'تم الوصول للحد اليومي لقراءات قاعدة البيانات. حاول لاحقاً.',
          );
        } else {
          setErrorMsg(
            isEn
              ? 'Could not load leaderboard rankings right now. Check your connection or Firestore indexes.'
              : 'تعذر تحميل لوحة الصدارة حالياً. تأكد من الاتصال بالإنترنت أو فهارس Firestore.',
          );
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [user, scope, selectedUni, sortField, cacheKey, lastDoc, isEn],
  );

  useEffect(() => {
    void fetchLeaderboard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, cacheKey]);

  const myIndex = useMemo(() => {
    if (!user) return -1;
    return items.findIndex((item) => item.uid === user.uid);
  }, [items, user]);

  const podium = items.slice(0, 3);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 sm:p-7 hc-glass hc-gradient-border flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-700 dark:text-amber-400">
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Friendly Campus & Global Competition' : 'منافسة إيجابية بين طلاب الجامعات التكنولوجية'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {dict.leaderboard.title}
          </h1>
          <p className="text-sm text-[var(--hc-muted)]">{dict.leaderboard.subtitle}</p>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => void fetchLeaderboard(false, true)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Refresh' : 'تحديث'}</span>
          </button>
        )}
      </section>

      {!user ? (
        <section className="rounded-2xl p-10 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-4">
          <CharacterAvatar who="teacher" mood="happy" size={72} className="mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-[var(--hc-text)]">
              {isEn ? 'Sign in to view the Leaderboard' : 'سجّل الدخول لعرض لوحة الصدارة'}
            </h2>
            <p className="text-sm text-[var(--hc-muted)] max-w-md mx-auto">
              {isEn
                ? 'Rankings are visible to signed-in learners only, and participation is always opt-in.'
                : 'لوحة الصدارة متاحة للأعضاء المسجلين فقط، والظهور فيها اختياري بالكامل من إعدادات الخصوصية.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-6 py-3 rounded-2xl hc-gradient-bg font-extrabold text-sm hover:brightness-105"
          >
            {dict.nav.signIn}
          </button>
        </section>
      ) : (
        <>
          {/* Opt-in notice if user hasn't enabled showOnLeaderboard */}
          {progress && !progress.showOnLeaderboard && (
            <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[var(--hc-muted)]">
                <Lock className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" />
                <span>{dict.leaderboard.optInPrompt}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  saveProgress((prev) => ({ ...prev, showOnLeaderboard: true }), true)
                }
                className="px-3.5 py-1.5 rounded-xl hc-gradient-bg text-xs font-extrabold whitespace-nowrap"
              >
                {isEn ? 'Join Leaderboard' : 'أظهر اسمي الآن'}
              </button>
            </section>
          )}

          {/* Filters */}
          <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Scope tabs */}
              <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-bold">
                {(
                  [
                    { id: 'global', label: dict.leaderboard.tabGlobal, icon: Globe2 },
                    { id: 'language', label: dict.leaderboard.tabLanguage, icon: Sparkles },
                    { id: 'university', label: dict.leaderboard.tabUniversity, icon: Building2 },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScope(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                      scope === id
                        ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                        : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Period filter (Global scope) */}
              {scope === 'global' && (
                <div className="inline-flex rounded-xl bg-[var(--hc-surface-2)] p-1 text-xs font-bold">
                  {(
                    [
                      { id: 'all', label: dict.leaderboard.tabAllTime },
                      { id: 'weekly', label: dict.leaderboard.tabWeekly },
                      { id: 'monthly', label: dict.leaderboard.tabMonthly },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriod(p.id)}
                      className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                        period === p.id
                          ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                          : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sub-filter: Language selector */}
            {scope === 'language' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {languages.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setSelectedLang(lang.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      selectedLang === lang.id
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/10 text-[var(--hc-text)]'
                        : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/60 text-[var(--hc-muted)]'
                    }`}
                  >
                    <LanguageIcon iconName={lang.icon} className="w-4 h-4" />
                    <span>{isEn ? lang.nameEn : lang.nameAr}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Sub-filter: University selector */}
            {scope === 'university' && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label
                  htmlFor="uni-leaderboard-select"
                  className="text-xs font-bold text-[var(--hc-muted)]"
                >
                  {isEn ? 'Select University:' : 'اختر الجامعة:'}
                </label>
                <select
                  id="uni-leaderboard-select"
                  value={selectedUni}
                  onChange={(e) => setSelectedUni(e.target.value)}
                  className="flex-1 min-w-[220px] max-w-md px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm font-semibold text-[var(--hc-text)]"
                >
                  {universityOptions.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* Pinned current user bar */}
          <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <UserAvatar
                displayName={progress?.displayName || user.displayName || 'H'}
                photoURL={progress?.photoURL || user.photoURL || ''}
                avatarChoice={progress?.avatarChoice || 'koko'}
                size={38}
              />
              <div>
                <p className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.leaderboard.yourRank}
                </p>
                <p className="text-sm font-extrabold text-[var(--hc-text)]">
                  {progress?.displayName || user.displayName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs sm:text-sm font-bold tabular-nums">
              <span className="text-[var(--hc-cyan)]">{totalXp} XP</span>
              <span aria-hidden="true">·</span>
              <span className="text-[var(--hc-text)]">
                {myIndex >= 0
                  ? `#${myIndex + 1}`
                  : progress?.showOnLeaderboard
                  ? isEn
                    ? 'Outside top page'
                    : 'خارج الصفحة الحالية'
                  : isEn
                  ? 'Hidden'
                  : 'مخفي'}
              </span>
            </div>
          </section>

          {errorMsg && (
            <div className="rounded-2xl p-4 bg-rose-500/10 border border-rose-500/30 text-sm text-rose-700 dark:text-rose-400">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] animate-pulse"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <section className="rounded-2xl p-10 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-3">
              <Award className="w-9 h-9 text-[var(--hc-muted)] mx-auto" />
              <p className="text-sm text-[var(--hc-muted)]">{dict.leaderboard.empty}</p>
            </section>
          ) : (
            <>
              {/* Animated Top-3 Podium */}
              {podium.length > 0 && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  {podium.map((entry, idx) => {
                    const rankNo = idx + 1;
                    const xp = getDisplayedXp(entry, scope, selectedLang, period);
                    const ringColor =
                      rankNo === 1
                        ? 'border-amber-400/60'
                        : rankNo === 2
                        ? 'border-slate-300/45'
                        : 'border-amber-700/50';
                    const badgeColor =
                      rankNo === 1
                        ? 'text-amber-700 dark:text-amber-400'
                        : rankNo === 2
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-amber-800 dark:text-amber-500';

                    return (
                      <motion.div
                        key={entry.uid}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: idx * 0.06 }}
                        className={rankNo === 1 ? 'md:order-2' : rankNo === 2 ? 'md:order-1' : 'md:order-3'}
                      >
                        <Link
                          to={`/u/${entry.uid}`}
                          className={`hc-card-hover block rounded-2xl p-5 bg-[var(--hc-surface)] border ${ringColor} hover:brightness-105 transition-all text-center space-y-3`}
                        >
                          <div className="flex items-center justify-center gap-1.5 text-xs font-black">
                            <Crown className={`w-4 h-4 ${badgeColor}`} />
                            <span className={badgeColor}>#{rankNo}</span>
                          </div>
                          <UserAvatar
                            displayName={entry.displayName}
                            photoURL={entry.photoURL}
                            size={rankNo === 1 ? 62 : 52}
                            className="mx-auto"
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-black text-[var(--hc-text)] truncate">
                              {entry.displayName}
                            </h3>
                            <p
                              className="text-xs font-bold mt-0.5"
                              style={{ color: getRankColor(entry.rankTitle) }}
                            >
                              {getRankLabel(entry.rankTitle, isEn)}
                            </p>
                            {entry.universityName && (
                              <p className="text-[11px] text-[var(--hc-muted)] truncate mt-0.5">
                                {entry.universityName}
                              </p>
                            )}
                          </div>
                          <div className="pt-2 border-t border-[var(--hc-border)] flex items-center justify-center gap-3 text-xs font-bold tabular-nums">
                            <span className="text-[var(--hc-cyan)]">{xp} XP</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <Flame className="w-3.5 h-3.5" />
                              {entry.streak}
                            </span>
                          </div>
                        </Link>
                      </motion.div>
                    );
                  })}
                </section>
              )}

              {/* Full Ranked Table */}
              <section className="rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] overflow-hidden">
                <div className="divide-y divide-[var(--hc-border)]">
                  {items.map((entry, idx) => {
                    const isSelf = entry.uid === user.uid;
                    const xp = getDisplayedXp(entry, scope, selectedLang, period);
                    return (
                      <Link
                        key={entry.uid}
                        to={`/u/${entry.uid}`}
                        className={`flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-[var(--hc-surface-2)]/55 transition-colors ${
                          isSelf ? 'bg-cyan-500/8' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="w-7 text-center font-mono text-xs font-black text-[var(--hc-muted)] tabular-nums shrink-0">
                            #{idx + 1}
                          </span>
                          <UserAvatar
                            displayName={entry.displayName}
                            photoURL={entry.photoURL}
                            size={38}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-[var(--hc-text)] truncate">
                                {entry.displayName}
                              </p>
                              {isSelf && (
                                <span className="text-[11px] font-extrabold text-[var(--hc-cyan)]">
                                  ({isEn ? 'You' : 'أنت'})
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--hc-muted)]">
                              <span style={{ color: getRankColor(entry.rankTitle) }}>
                                {getRankLabel(entry.rankTitle, isEn)}
                              </span>
                              {entry.universityName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[200px]">{entry.universityName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-xs font-bold tabular-nums shrink-0">
                          <span className="hidden sm:inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                            <Flame className="w-3.5 h-3.5" />
                            {entry.streak}
                          </span>
                          <span className="hidden sm:inline-flex items-center gap-1 text-[var(--hc-muted)]">
                            <Shield className="w-3.5 h-3.5" />
                            {entry.badgesCount}
                          </span>
                          <span className="text-sm font-black text-[var(--hc-cyan)]">{xp} XP</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>

              {hasMore && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => void fetchLeaderboard(true)}
                    disabled={loadingMore}
                    className="px-5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)] disabled:opacity-60"
                  >
                    {loadingMore
                      ? dict.common.loading
                      : dict.leaderboard.loadMore}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
