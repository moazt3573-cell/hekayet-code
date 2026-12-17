import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Flame,
  Lock,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { formatMsg } from '../../i18n';
import {
  getArenaTasks,
  getDailyChallengeTask,
  getLanguageMeta,
  getLanguages,
} from '../../lib/curriculumLoader';
import { getLanguageProgress } from '../../lib/progressUtils';
import { ArenaCategory, ArenaDifficulty } from '../../types/curriculum';
import { LanguageId } from '../../types/user';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';

const CATEGORY_LABELS: Record<ArenaCategory, { ar: string; en: string }> = {
  algorithms: { ar: 'خوارزميات', en: 'Algorithms' },
  data_wrangling: { ar: 'معالجة البيانات', en: 'Data Wrangling' },
  bug_hunt: { ar: 'صيد الأخطاء', en: 'Bug Hunt' },
  error_lab: { ar: 'مختبر الأخطاء', en: 'Error Lab' },
  edge_cases: { ar: 'حالات الحافة', en: 'Edge Cases' },
  production_incident: { ar: 'حوادث الإنتاج', en: 'Production Incident' },
  refactor: { ar: 'إعادة الهيكلة', en: 'Refactor' },
  performance: { ar: 'تحسين الأداء', en: 'Performance' },
  real_world: { ar: 'مهام واقعية', en: 'Real World' },
};

const DIFFICULTY_META: Record<
  ArenaDifficulty,
  { ar: string; en: string; color: string; xp: number }
> = {
  easy: { ar: 'سهل', en: 'Easy', color: 'text-emerald-700 dark:text-emerald-400', xp: BRAND.xp.arena.easy },
  medium: { ar: 'متوسط', en: 'Medium', color: 'text-amber-700 dark:text-amber-400', xp: BRAND.xp.arena.medium },
  hard: { ar: 'صعب', en: 'Hard', color: 'text-rose-700 dark:text-rose-400', xp: BRAND.xp.arena.hard },
  expert: { ar: 'خبير', en: 'Expert', color: 'text-fuchsia-700 dark:text-fuchsia-400', xp: BRAND.xp.arena.expert },
};

export function ArenaPage() {
  const navigate = useNavigate();
  const { progress, settings, dict } = useApp();
  const isEn = settings.locale === 'en';
  const allTasks = useMemo(() => getArenaTasks(), []);
  const dailyTask = useMemo(() => getDailyChallengeTask(), []);
  const availableLangs = useMemo(
    () => getLanguages().filter((l) => getArenaTasks(l.id).length > 0),
    [],
  );

  const [langFilter, setLangFilter] = useState<'all' | LanguageId>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | ArenaDifficulty>('all');
  const [catFilter, setCatFilter] = useState<'all' | ArenaCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'solved' | 'unsolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const solvedSet = useMemo(() => {
    const s = new Set<string>();
    if (progress) {
      for (const lp of Object.values(progress.languages || {})) {
        for (const id of lp.solvedArenaIds || []) {
          s.add(id);
        }
      }
    }
    return s;
  }, [progress]);

  const isTaskUnlocked = (taskLang: LanguageId, minLevel: number) => {
    if (!progress) return minLevel <= 1;
    const lp = getLanguageProgress(progress, taskLang);
    const highestTested =
      lp.testedOutLevels && lp.testedOutLevels.length > 0 ? Math.max(...lp.testedOutLevels) + 1 : 1;
    return Math.max(lp.level, highestTested) >= minLevel;
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTasks.filter((t) => {
      if (langFilter !== 'all' && t.language !== langFilter) return false;
      if (diffFilter !== 'all' && t.difficulty !== diffFilter) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      const solved = solvedSet.has(t.id);
      if (statusFilter === 'solved' && !solved) return false;
      if (statusFilter === 'unsolved' && solved) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.scenario.toLowerCase().includes(q) &&
        !t.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [allTasks, langFilter, diffFilter, catFilter, statusFilter, searchQuery, solvedSet]);

  const solvedByDiff = useMemo(() => {
    const counts = { easy: 0, medium: 0, hard: 0, expert: 0 };
    for (const t of allTasks) {
      if (solvedSet.has(t.id)) {
        counts[t.difficulty]++;
      }
    }
    return counts;
  }, [allTasks, solvedSet]);

  const handleOpenRandomUnsolved = () => {
    const filteredPool = filteredTasks.filter(
      (t) =>
        getLanguageMeta(t.language).status === 'active' &&
        !solvedSet.has(t.id) &&
        isTaskUnlocked(t.language, t.minLevel),
    );
    const pool =
      filteredPool.length > 0
        ? filteredPool
        : allTasks.filter(
            (t) =>
              getLanguageMeta(t.language).status === 'active' &&
              !solvedSet.has(t.id) &&
              isTaskUnlocked(t.language, t.minLevel),
          );
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    navigate(`/arena/${picked.language}/${picked.id}`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Arena Header + Stats */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--hc-cyan)]">
            <Swords className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Problem-Solving Arena' : 'ساحة التحدي والمهام الهندسية'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {dict.arena.title}
          </h1>
          <p className="text-sm text-[var(--hc-muted)] max-w-xl">{dict.arena.subtitle}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="rounded-xl px-4 py-3 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Solved' : 'تم حله'}</p>
            <p className="text-lg font-black text-[var(--hc-cyan)] tabular-nums">
              {solvedSet.size} / {allTasks.length}
            </p>
          </div>
          <div className="rounded-xl px-4 py-3 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Easy' : 'سهل'}</p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums">{solvedByDiff.easy}</p>
          </div>
          <div className="rounded-xl px-4 py-3 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Medium' : 'متوسط'}</p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-400 tabular-nums">{solvedByDiff.medium}</p>
          </div>
          <div className="rounded-xl px-4 py-3 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)]">
            <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Hard / Expert' : 'صعب / خبير'}</p>
            <p className="text-lg font-black text-fuchsia-700 dark:text-fuchsia-400 tabular-nums">
              {solvedByDiff.hard + solvedByDiff.expert}
            </p>
          </div>
        </div>
      </section>

      {/* Daily Challenge Banner */}
      {dailyTask && (
        <section className="rounded-2xl p-5 bg-gradient-to-l from-amber-500/15 via-violet-500/10 to-cyan-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-amber-700 dark:text-amber-400">{dict.arena.dailyBanner}</p>
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--hc-text)] mt-0.5">
                {dailyTask.title}
              </h2>
              <p className="text-xs text-[var(--hc-muted)] mt-0.5">
                {isEn ? getLanguageMeta(dailyTask.language).nameEn : getLanguageMeta(dailyTask.language).nameAr}{' '}
                · {isEn ? DIFFICULTY_META[dailyTask.difficulty].en : DIFFICULTY_META[dailyTask.difficulty].ar}{' '}
                · {isEn ? CATEGORY_LABELS[dailyTask.category].en : CATEGORY_LABELS[dailyTask.category].ar}
              </p>
            </div>
          </div>

          <Link
            to={`/arena/${dailyTask.language}/${dailyTask.id}`}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm hover:brightness-105 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Solve Daily Challenge' : 'خُض التحدي اليومي'}</span>
          </Link>
        </section>
      )}

      {/* Filters Toolbar */}
      <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[var(--hc-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isEn ? 'Search tasks or tags...' : 'ابحث بالعنوان أو الوسم...'}
              className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
            />
          </div>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | LanguageId)}
            aria-label={isEn ? 'Filter by language' : 'تصفية حسب اللغة'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none"
          >
            <option value="all">{isEn ? 'All Languages' : 'كل اللغات'}</option>
            {availableLangs.map((l) => (
              <option key={l.id} value={l.id}>
                {isEn ? l.nameEn : l.nameAr}
                {l.status === 'coming_soon' ? (isEn ? ' (Coming Soon)' : ' (قريباً)') : ''}
              </option>
            ))}
          </select>

          <select
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value as 'all' | ArenaDifficulty)}
            aria-label={isEn ? 'Filter by difficulty' : 'تصفية حسب الصعوبة'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none"
          >
            <option value="all">{dict.arena.allDifficulties}</option>
            {(['easy', 'medium', 'hard', 'expert'] as ArenaDifficulty[]).map((d) => (
              <option key={d} value={d}>
                {isEn ? DIFFICULTY_META[d].en : DIFFICULTY_META[d].ar}
              </option>
            ))}
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | ArenaCategory)}
            aria-label={isEn ? 'Filter by category' : 'تصفية حسب التصنيف'}
            className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none"
          >
            <option value="all">{dict.arena.allCategories}</option>
            {(Object.keys(CATEGORY_LABELS) as ArenaCategory[]).map((c) => (
              <option key={c} value={c}>
                {isEn ? CATEGORY_LABELS[c].en : CATEGORY_LABELS[c].ar}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            {(['all', 'unsolved', 'solved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  statusFilter === st
                    ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                    : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                {st === 'all'
                  ? dict.arena.statusAll
                  : st === 'solved'
                  ? dict.arena.statusSolved
                  : dict.arena.statusUnsolved}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleOpenRandomUnsolved}
              disabled={
                allTasks.filter((t) => !solvedSet.has(t.id) && isTaskUnlocked(t.language, t.minLevel))
                  .length === 0
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-700 dark:text-violet-300 text-xs font-bold hover:bg-violet-500/25 disabled:opacity-40 transition-colors"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Random Ticket' : 'تحدي عشوائي'}</span>
            </button>
            <span className="text-xs text-[var(--hc-muted)] tabular-nums">
              {filteredTasks.length} {isEn ? 'tasks' : 'تحدي'}
            </span>
          </div>
        </div>
      </section>

      {/* Tasks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTasks.map((task, idx) => {
          const langMeta = getLanguageMeta(task.language);
          const isLangLocked = langMeta.status === 'coming_soon';
          const diff = DIFFICULTY_META[task.difficulty];
          const cat = CATEGORY_LABELS[task.category];
          const unlocked = !isLangLocked && isTaskUnlocked(task.language, task.minLevel);
          const solved = solvedSet.has(task.id);
          const isDaily = dailyTask?.id === task.id;

          return (
            <motion.article
              key={task.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.24) }}
              className={`hc-card-hover rounded-2xl p-5 border flex flex-col justify-between gap-4 transition-all ${
                solved
                  ? 'bg-emerald-500/8 border-emerald-500/30'
                  : unlocked
                  ? 'bg-[var(--hc-surface)] border-[var(--hc-border)] hover:border-[var(--hc-cyan)]/45'
                  : 'bg-[var(--hc-surface)]/55 border-[var(--hc-border)] opacity-80'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--hc-muted)]">
                    <span style={{ color: langMeta.color }}>
                      <LanguageIcon iconName={langMeta.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span>{isEn ? langMeta.nameEn : langMeta.nameAr}</span>
                    <span aria-hidden="true">·</span>
                    <span className={diff.color}>{isEn ? diff.en : diff.ar}</span>
                  </span>

                  {isLangLocked ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                      {isEn ? 'Coming Soon' : 'قريباً'}
                    </span>
                  ) : (
                    <span className="font-mono font-bold text-[var(--hc-cyan)] tabular-nums">
                      +{diff.xp} XP
                    </span>
                  )}
                </div>

                <h2 className="text-base font-extrabold text-[var(--hc-text)] flex items-start gap-2">
                  {solved && <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-1" />}
                  {!unlocked && <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-1" />}
                  <span>{task.title}</span>
                </h2>

                <p className="text-xs text-[var(--hc-muted)] line-clamp-2 leading-relaxed">
                  {task.scenario}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--hc-muted)]">
                  <span>{isEn ? cat.en : cat.ar}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isEn ? `Min Lv.${task.minLevel}` : `المستوى ${task.minLevel}+`}
                  </span>
                  {isDaily && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-amber-700 dark:text-amber-400">
                        {isEn ? 'Daily (+100 XP)' : 'تحدي اليوم'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--hc-border)] flex items-center justify-between gap-2">
                {isLangLocked ? (
                  <Link
                    to={`/arena/${task.language}/${task.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isEn ? 'Coming Soon' : 'قريباً'}</span>
                  </Link>
                ) : unlocked ? (
                  <Link
                    to={`/arena/${task.language}/${task.id}`}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:bg-[var(--hc-cyan)] hover:text-[var(--hc-on-gradient)] transition-all"
                  >
                    <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{solved ? (isEn ? 'Solve Again' : 'مراجعة الحل') : isEn ? 'Open Ticket' : 'افتح التذكرة'}</span>
                  </Link>
                ) : (
                  <Link
                    to={`/map/${task.language}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-[var(--hc-surface-2)]/60 text-amber-700 dark:text-amber-400 hover:brightness-110"
                  >
                    <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {formatMsg(dict.arena.lockedLevel, {
                        level: task.minLevel,
                        lang: isEn ? langMeta.nameEn : langMeta.nameAr,
                      })}
                    </span>
                  </Link>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
