import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Info,
  Languages,
  Play,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  isSafeHttpUrl,
  ResearchApiResponse,
  ResearchClientError,
  runAiResearch,
  searchGoogleResources,
  searchYouTubeLessons,
  SearchLang,
  WebSearchResult,
  YouTubeSearchResult,
} from '../../lib/researchService';

type ResourcesTab = 'resources' | 'youtube' | 'research';

interface TopicStarter {
  labelAr: string;
  labelEn: string;
  queryAr: string;
  queryEn: string;
}

const STARTER_TOPICS: Record<ResourcesTab, TopicStarter[]> = {
  resources: [
    {
      labelAr: 'قواميس بايثون',
      labelEn: 'Python Dictionaries',
      queryAr: 'شرح dictionaries في بايثون أمثلة',
      queryEn: 'Python dictionaries tutorial examples',
    },
    {
      labelAr: 'البحث الثنائي Binary Search',
      labelEn: 'Binary Search',
      queryAr: 'شرح خوارزمية Binary Search بالعربي',
      queryEn: 'Binary search algorithm explained with examples',
    },
    {
      labelAr: 'البرمجة الديناميكية DP',
      labelEn: 'Dynamic Programming',
      queryAr: 'مقدمة البرمجة الديناميكية Dynamic Programming',
      queryEn: 'Dynamic programming beginner guide memoization',
    },
    {
      labelAr: 'استعلامات SQL Joins',
      labelEn: 'SQL Joins',
      queryAr: 'شرح SQL Joins أنواعها وأمثلة',
      queryEn: 'SQL INNER JOIN LEFT JOIN tutorial',
    },
    {
      labelAr: 'Recursion في بايثون',
      labelEn: 'Python Recursion',
      queryAr: 'شرح Recursion في بايثون خطوة بخطوة',
      queryEn: 'Python recursion tutorial step by step',
    },
  ],
  youtube: [
    {
      labelAr: 'أساسيات ICPC و C++',
      labelEn: 'ICPC & C++ Basics',
      queryAr: 'كورس حل مسائل ICPC للمبتدئين بالعربي',
      queryEn: 'Competitive programming C++ beginner tutorial',
    },
    {
      labelAr: 'Two Pointers & Prefix Sum',
      labelEn: 'Two Pointers & Prefix Sum',
      queryAr: 'شرح Prefix Sum و Two Pointers بالعربي',
      queryEn: 'Prefix sum and two pointers competitive programming',
    },
    {
      labelAr: 'خوارزميات الجراف BFS / DFS',
      labelEn: 'Graph BFS & DFS',
      queryAr: 'شرح BFS و DFS في الجراف بالعربي',
      queryEn: 'BFS DFS graph traversal competitive programming',
    },
    {
      labelAr: 'Dynamic Programming للمسابقات',
      labelEn: 'DP for Contests',
      queryAr: 'شرح Dynamic Programming للمسابقات البرمجية',
      queryEn: 'Dynamic programming competitive programming lecture',
    },
    {
      labelAr: 'Time Complexity قواعد السرعة',
      labelEn: 'Time Complexity Rules',
      queryAr: 'شرح Time Complexity Big O للمبتدئين',
      queryEn: 'Time complexity Big O competitive programming',
    },
  ],
  research: [
    {
      labelAr: 'كيف نحسب Time Complexity؟',
      labelEn: 'How to analyze Time Complexity?',
      queryAr: 'كيف نحسب Time Complexity وقاعدة 10^8 في المسابقات',
      queryEn: 'How to analyze Big O time complexity and 10^8 rule',
    },
    {
      labelAr: 'الفرق بين List و Tuple و Set',
      labelEn: 'Python List vs Tuple vs Set',
      queryAr: 'الفرق بين List و Tuple و Set في بايثون ومتى نستخدم كل نوع',
      queryEn: 'Python list vs tuple vs set performance and use cases',
    },
    {
      labelAr: 'متى نستخدم BFS ومتى DFS؟',
      labelEn: 'BFS vs DFS: When to use each?',
      queryAr: 'الفرق بين BFS و DFS ومتى نستخدم كل خوارزمية',
      queryEn: 'BFS vs DFS graph traversal when to use which',
    },
    {
      labelAr: 'مشكلة Integer Overflow في المسابقات',
      labelEn: 'Integer Overflow in Contests',
      queryAr: 'مشكلة Integer Overflow في C++ واستخدام long long',
      queryEn: 'Integer overflow in C++ competitive programming long long',
    },
  ],
};

function parseTabParam(raw: string | null): ResourcesTab {
  if (raw === 'youtube' || raw === 'research') return raw;
  return 'resources';
}

export function ResourcesPage() {
  const { user, isEmailVerified, setAuthModalOpen, settings, dict } = useApp();
  const isEn = settings.locale === 'en';
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = parseTabParam(searchParams.get('tab'));
  const initialQuery = searchParams.get('q') || '';
  const initialLangParam = searchParams.get('lang');

  const [activeTab, setActiveTab] = useState<ResourcesTab>(initialTab);
  const [query, setQuery] = useState<string>(initialQuery);
  const [langOverride, setLangOverride] = useState<SearchLang | null>(
    initialLangParam === 'ar' || initialLangParam === 'en' || initialLangParam === 'both'
      ? initialLangParam
      : null,
  );

  // Follow active UI language by default until user picks a quick search-language override
  const effectiveLang: SearchLang = langOverride ?? (isEn ? 'en' : 'ar');

  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    code?: string;
    retryAfterSec?: number;
  } | null>(null);

  const [webData, setWebData] = useState<{
    query: string;
    lang: SearchLang;
    cached: boolean;
    results: WebSearchResult[];
  } | null>(null);

  const [youtubeData, setYoutubeData] = useState<{
    query: string;
    lang: SearchLang;
    cached: boolean;
    results: YouTubeSearchResult[];
  } | null>(null);

  const [researchData, setResearchData] = useState<ResearchApiResponse | null>(null);
  const lastAutoRunKeyRef = useRef<string>('');
  const requestSeqRef = useRef<number>(0);

  const mapFriendlyError = useCallback(
    (err: unknown) => {
      if (err instanceof ResearchClientError) {
        if (err.code === 'AUTH_REQUIRED') {
          return {
            code: err.code,
            message:
              (isEn ? err.messageEn : err.messageAr) ||
              dict.resources.errors.authRequired,
          };
        }
        if (err.code === 'EMAIL_NOT_VERIFIED') {
          return {
            code: err.code,
            message:
              (isEn ? err.messageEn : err.messageAr) ||
              dict.resources.errors.verifyEmail,
          };
        }
        if (err.code === 'DAILY_USER_LIMIT') {
          return {
            code: err.code,
            retryAfterSec: err.retryAfterSec,
            message:
              (isEn ? err.messageEn : err.messageAr) ||
              dict.resources.errors.dailyUserLimit,
          };
        }
        if (err.code === 'DAILY_GLOBAL_LIMIT') {
          return {
            code: err.code,
            retryAfterSec: err.retryAfterSec,
            message:
              (isEn ? err.messageEn : err.messageAr) ||
              dict.resources.errors.dailyGlobalLimit,
          };
        }
        if (err.code === 'NOT_CONFIGURED') {
          return {
            code: err.code,
            message: dict.resources.errors.notConfigured,
          };
        }
        if (err.code === 'RATE_LIMIT' || err.code === 'UPSTREAM_RATE_LIMIT') {
          return {
            code: err.code,
            retryAfterSec: err.retryAfterSec,
            message: dict.resources.errors.rateLimited.replace(
              '{sec}',
              String(err.retryAfterSec ?? 60),
            ),
          };
        }
        if (err.code === 'VALIDATION_ERROR') {
          return {
            code: err.code,
            message: dict.resources.errors.invalidQuery,
          };
        }
        if (err.code === 'UPSTREAM_TIMEOUT') {
          return {
            code: err.code,
            message:
              (isEn ? err.messageEn : err.messageAr) ||
              dict.resources.errors.upstreamFailed,
          };
        }
        return {
          code: err.code,
          message:
            (isEn ? err.messageEn : err.messageAr) ||
            err.message ||
            dict.resources.errors.upstreamFailed,
        };
      }
      return {
        code: 'NETWORK_ERROR',
        message: dict.resources.errors.networkError,
      };
    },
    [dict.resources.errors, isEn],
  );

  const executeSearch = useCallback(
    async (targetTab: ResourcesTab, rawQuery: string, searchLang: SearchLang) => {
      const cleaned = rawQuery.trim();
      if (!user) {
        setErrorState({
          code: 'AUTH_REQUIRED',
          message: dict.resources.errors.authRequired,
        });
        return;
      }
      if (!isEmailVerified) {
        setErrorState({
          code: 'EMAIL_NOT_VERIFIED',
          message: dict.resources.errors.verifyEmail,
        });
        return;
      }
      if (cleaned.length < 2) {
        setErrorState({
          code: 'VALIDATION_ERROR',
          message: dict.resources.errors.invalidQuery,
        });
        return;
      }

      const seq = ++requestSeqRef.current;
      setLoading(true);
      setErrorState(null);
      try {
        if (targetTab === 'resources') {
          const resp = await searchGoogleResources(cleaned, searchLang, 8);
          if (seq !== requestSeqRef.current) return;
          setWebData({
            query: resp.query,
            lang: resp.lang,
            cached: resp.cached,
            results: resp.results,
          });
        } else if (targetTab === 'youtube') {
          const resp = await searchYouTubeLessons(cleaned, searchLang, 8);
          if (seq !== requestSeqRef.current) return;
          setYoutubeData({
            query: resp.query,
            lang: resp.lang,
            cached: resp.cached,
            results: resp.results,
          });
        } else {
          const resp = await runAiResearch(cleaned, searchLang, true);
          if (seq !== requestSeqRef.current) return;
          setResearchData(resp);
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setErrorState(mapFriendlyError(err));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [dict.resources.errors.authRequired, dict.resources.errors.invalidQuery, dict.resources.errors.verifyEmail, isEmailVerified, mapFriendlyError, user],
  );

  // Sync URL query params (when jumping from Ask Siraj or ICPC Academy)
  useEffect(() => {
    const paramTab = parseTabParam(searchParams.get('tab'));
    const paramQ = (searchParams.get('q') || '').trim();
    const paramLang = searchParams.get('lang');
    if (paramLang === 'ar' || paramLang === 'en' || paramLang === 'both') {
      setLangOverride(paramLang);
    }
    setActiveTab(paramTab);
    if (paramQ) {
      setQuery(paramQ);
      const langToUse =
        paramLang === 'ar' || paramLang === 'en' || paramLang === 'both'
          ? paramLang
          : effectiveLang;
      const runKey = `${paramTab}:${paramQ}:${langToUse}`;
      if (lastAutoRunKeyRef.current !== runKey) {
        lastAutoRunKeyRef.current = runKey;
        void executeSearch(paramTab, paramQ, langToUse);
      }
    }
  }, [searchParams, effectiveLang, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!user) {
      setAuthModalOpen(true);
    }
    if (trimmed) {
      lastAutoRunKeyRef.current = `${activeTab}:${trimmed}:${effectiveLang}`;
    }
    const nextParams: Record<string, string> = { tab: activeTab };
    if (trimmed) nextParams.q = trimmed;
    if (langOverride) nextParams.lang = langOverride;
    setSearchParams(nextParams, { replace: true });
    void executeSearch(activeTab, query, effectiveLang);
  };

  const handleStarterClick = (starter: TopicStarter) => {
    const pickedQuery =
      effectiveLang === 'en' ? starter.queryEn : starter.queryAr;
    setQuery(pickedQuery);
    if (!user) {
      setAuthModalOpen(true);
    }
    lastAutoRunKeyRef.current = `${activeTab}:${pickedQuery}:${effectiveLang}`;
    const nextParams: Record<string, string> = {
      tab: activeTab,
      q: pickedQuery,
    };
    if (langOverride) nextParams.lang = langOverride;
    setSearchParams(nextParams, { replace: true });
    void executeSearch(activeTab, pickedQuery, effectiveLang);
  };

  const handleTabChange = (nextTab: ResourcesTab) => {
    setActiveTab(nextTab);
    setErrorState(null);
    const trimmed = query.trim();
    if (trimmed) {
      lastAutoRunKeyRef.current = `${nextTab}:${trimmed}:${effectiveLang}`;
    }
    const nextParams: Record<string, string> = { tab: nextTab };
    if (trimmed) nextParams.q = trimmed;
    if (langOverride) nextParams.lang = langOverride;
    setSearchParams(nextParams, { replace: true });

    if (user && isEmailVerified && trimmed.length >= 2) {
      const normalized = trimmed.toLowerCase();
      const alreadyLoaded =
        (nextTab === 'resources' &&
          webData?.query.toLowerCase() === normalized &&
          webData.lang === effectiveLang) ||
        (nextTab === 'youtube' &&
          youtubeData?.query.toLowerCase() === normalized &&
          youtubeData.lang === effectiveLang) ||
        (nextTab === 'research' &&
          researchData?.query.toLowerCase() === normalized &&
          researchData.lang === effectiveLang);

      if (!alreadyLoaded) {
        void executeSearch(nextTab, trimmed, effectiveLang);
      }
    }
  };

  const starters = useMemo(() => STARTER_TOPICS[activeTab], [activeTab]);

  const tabs: Array<{
    id: ResourcesTab;
    label: string;
    desc: string;
    Icon: typeof Globe;
  }> = [
    {
      id: 'resources',
      label: dict.resources.tabs.resources,
      desc: dict.resources.tabs.resourcesDesc,
      Icon: BookOpen,
    },
    {
      id: 'youtube',
      label: dict.resources.tabs.youtube,
      desc: dict.resources.tabs.youtubeDesc,
      Icon: Youtube,
    },
    {
      id: 'research',
      label: dict.resources.tabs.research,
      desc: dict.resources.tabs.researchDesc,
      Icon: Sparkles,
    },
  ];

  const langOptions: Array<{ id: SearchLang; label: string }> = [
    { id: 'ar', label: isEn ? 'Arabic' : 'العربية' },
    { id: 'en', label: 'English' },
    { id: 'both', label: isEn ? 'Both' : 'كلاهما' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-3xl p-5 sm:p-7 bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{dict.resources.eyebrow}</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black text-[var(--hc-text)]">
              {dict.resources.title}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed">
              {dict.resources.subtitle}
            </p>
          </div>

          {/* Quick Search Language Toggle (matches UI language by default) */}
          <div className="flex flex-col items-start sm:items-end gap-1.5">
            <span className="text-[11px] font-bold text-[var(--hc-muted)] inline-flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
              <span>
                {dict.resources.searchLangLabel}
                {!langOverride && ` (${dict.resources.matchesUi})`}
              </span>
            </span>
            <div
              role="group"
              aria-label={dict.resources.searchLangLabel}
              className="inline-flex rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-1 text-xs font-extrabold"
            >
              {langOptions.map((opt) => {
                const selected = effectiveLang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLangOverride(opt.id)}
                    className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-xs'
                        : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {tabs.map(({ id, label, desc, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                className={`rounded-2xl p-3.5 border text-start transition-all flex items-start gap-3 ${
                  active
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 hover:border-[var(--hc-cyan)]/40'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                      : 'bg-[var(--hc-surface)] text-[var(--hc-muted)] border border-[var(--hc-border)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-black text-[var(--hc-text)]">
                    {label}
                  </p>
                  <p className="text-[11px] text-[var(--hc-muted)] mt-0.5 line-clamp-2">
                    {desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Inline Auth Prompt inside search card so it's immediately visible */}
        {(!user || !isEmailVerified) && (
          <div className="rounded-2xl p-3.5 bg-cyan-500/10 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <p className="font-semibold text-[var(--hc-text)]">
              {!user
                ? dict.resources.errors.authRequired
                : dict.resources.errors.verifyEmail}
            </p>
            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs shrink-0"
              >
                {dict.nav.signIn}
              </button>
            )}
          </div>
        )}

        {/* Unified Search Form */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--hc-muted)] absolute top-3.5 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={160}
              placeholder={
                activeTab === 'youtube'
                  ? dict.resources.placeholders.youtube
                  : activeTab === 'research'
                    ? dict.resources.placeholders.research
                    : dict.resources.placeholders.resources
              }
              className="w-full ps-10 pe-4 py-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] placeholder:text-[var(--hc-muted)] focus:outline-none focus:border-[var(--hc-cyan)]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="whitespace-nowrap shrink-0 px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm hover:brightness-110 disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2"
          >
            {activeTab === 'research' ? (
              <Sparkles className="w-4 h-4" />
            ) : activeTab === 'youtube' ? (
              <Youtube className="w-4 h-4" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>
              {loading
                ? dict.resources.searchingBtn
                : activeTab === 'research'
                  ? dict.resources.researchBtn
                  : dict.resources.searchBtn}
            </span>
          </button>
        </form>

        {/* Quick Topic Starters */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-bold text-[var(--hc-muted)]">
            {dict.resources.quickTopics}
          </span>
          {starters.map((st) => (
            <button
              key={st.labelEn}
              type="button"
              onClick={() => handleStarterClick(st)}
              className="px-3 py-1 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-cyan)] text-xs font-bold text-[var(--hc-text)] transition-colors"
            >
              {isEn ? st.labelEn : st.labelAr}
            </button>
          ))}
        </div>
      </motion.section>

      {/* Error Banner (Dual-Coded: Icon + Label) */}
      {errorState && (
        <div
          role="alert"
          className="rounded-2xl p-4 bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-black">
                {errorState.code === 'RATE_LIMIT' ||
                errorState.code === 'UPSTREAM_RATE_LIMIT' ||
                errorState.code === 'DAILY_USER_LIMIT' ||
                errorState.code === 'DAILY_GLOBAL_LIMIT'
                  ? dict.resources.errors.rateLimitTitle
                  : dict.resources.errors.noticeTitle}
              </p>
              <p>{errorState.message}</p>
            </div>
          </div>
          {errorState.code === 'AUTH_REQUIRED' && !user && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs shrink-0"
            >
              {dict.nav.signIn}
            </button>
          )}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3 animate-pulse"
            >
              <div className="h-3 w-36 rounded bg-[var(--hc-surface-2)]" />
              <div className="h-5 w-3/4 rounded bg-[var(--hc-surface-2)]" />
              <div className="h-12 w-full rounded bg-[var(--hc-surface-2)]" />
            </div>
          ))}
        </div>
      )}

      {/* TAB 1: SMART LEARNING RESOURCES (Google Search) */}
      {!loading && activeTab === 'resources' && (
        <section className="space-y-4">
          {!webData && !errorState && (
            <EmptySearchPrompt
              title={dict.resources.empty.resourcesTitle}
              body={dict.resources.empty.resourcesBody}
              Icon={BookOpen}
            />
          )}

          {webData && (
            <>
              <ResultHeaderBar
                query={webData.query}
                count={webData.results.length}
                cached={webData.cached}
                countLabel={dict.resources.resultsCount}
                cachedLabel={dict.resources.cachedBadge}
              />
              {webData.results.length === 0 ? (
                <EmptySearchPrompt
                  title={dict.resources.empty.noResultsTitle}
                  body={dict.resources.empty.noResultsBody}
                  Icon={Search}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {webData.results.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-card-hover flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        {/* Unboxed dot-separated metadata */}
                        <p className="text-[11px] font-mono text-[var(--hc-muted)] truncate">
                          <span className="font-bold text-[var(--hc-cyan)]">{item.source}</span>
                          <span> · </span>
                          <span>{item.displayUrl}</span>
                        </p>
                        <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] leading-snug">
                          {item.title}
                        </h2>
                        {item.snippet && (
                          <p className="text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed line-clamp-3">
                            {item.snippet}
                          </p>
                        )}
                      </div>

                      {isSafeHttpUrl(item.url) && (
                        <div className="pt-2 border-t border-[var(--hc-border)] flex items-center justify-between">
                          <span className="text-[11px] font-mono text-[var(--hc-muted)]">
                            #{item.position}
                          </span>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--hc-cyan)] hover:underline"
                          >
                            <span>{dict.resources.openResource}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 2: YOUTUBE LEARNING (Competitive Programming Videos) */}
      {!loading && activeTab === 'youtube' && (
        <section className="space-y-4">
          {!youtubeData && !errorState && (
            <EmptySearchPrompt
              title={dict.resources.empty.youtubeTitle}
              body={dict.resources.empty.youtubeBody}
              Icon={Youtube}
            />
          )}

          {youtubeData && (
            <>
              <ResultHeaderBar
                query={youtubeData.query}
                count={youtubeData.results.length}
                cached={youtubeData.cached}
                countLabel={dict.resources.resultsCount}
                cachedLabel={dict.resources.cachedBadge}
              />
              {youtubeData.results.length === 0 ? (
                <EmptySearchPrompt
                  title={dict.resources.empty.noResultsTitle}
                  body={dict.resources.empty.noResultsBody}
                  Icon={Youtube}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {youtubeData.results.map((video) => (
                    <article
                      key={video.id}
                      className="rounded-2xl overflow-hidden bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-card-hover flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative aspect-video bg-[var(--hc-surface-2)] flex items-center justify-center overflow-hidden">
                          {isSafeHttpUrl(video.thumbnailUrl) ? (
                            <img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Youtube className="w-10 h-10 text-rose-500/80" />
                          )}
                          {video.duration && (
                            <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-mono font-bold inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {video.duration}
                            </span>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <h2 className="text-sm font-black text-[var(--hc-text)] leading-snug line-clamp-2">
                            {video.title}
                          </h2>
                          {/* Unboxed dot-separated metadata */}
                          <p className="text-[11px] font-semibold text-[var(--hc-muted)]">
                            <span className="text-[var(--hc-cyan)] font-bold">
                              {video.channelName}
                            </span>
                            {video.views ? ` · ${video.views}` : ''}
                            {video.publishedDate ? ` · ${video.publishedDate}` : ''}
                          </p>
                          {video.description && (
                            <p className="text-xs text-[var(--hc-muted)] line-clamp-2 leading-relaxed">
                              {video.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {isSafeHttpUrl(video.url) && (
                        <div className="px-4 py-3 border-t border-[var(--hc-border)] flex items-center justify-end">
                          <a
                            href={video.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--hc-cyan)] hover:underline"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{dict.resources.watchVideo}</span>
                          </a>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 3: AI RESEARCH ASSISTANT (SerpApi + Gemini Bilingual Synthesis) */}
      {!loading && activeTab === 'research' && (
        <section className="space-y-5">
          {!researchData && !errorState && (
            <EmptySearchPrompt
              title={dict.resources.empty.researchTitle}
              body={dict.resources.empty.researchBody}
              Icon={Sparkles}
            />
          )}

          {researchData && (
            <div className="space-y-5">
              <ResultHeaderBar
                query={researchData.query}
                count={researchData.citations.length}
                cached={researchData.cached}
                countLabel={dict.resources.citationsCount}
                cachedLabel={dict.resources.cachedBadge}
              />

              {!researchData.aiAvailable && researchData.aiError && (
                <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-500/35 flex items-start gap-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                  <Info className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <p>{researchData.aiError}</p>
                </div>
              )}

              {researchData.aiAvailable && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Arabic Synthesis Card */}
                  <div
                    dir="rtl"
                    className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4 text-right"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--hc-border)] pb-3">
                      <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--hc-cyan)]" />
                        <span>الشرح التعليمي بالعربية</span>
                      </h2>
                      <span className="text-[11px] font-mono font-bold text-[var(--hc-cyan)]">
                        AR
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed whitespace-pre-line">
                      {researchData.explanationAr}
                    </p>
                    {researchData.takeawaysAr.length > 0 && (
                      <div className="rounded-xl p-3.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] space-y-2">
                        <h3 className="text-xs font-black text-[var(--hc-cyan)]">
                          أهم النقاط المستخلصة
                        </h3>
                        <ul className="space-y-1.5 text-xs text-[var(--hc-text)]">
                          {researchData.takeawaysAr.map((pt, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hc-success)] shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* English Synthesis Card */}
                  <div
                    dir="ltr"
                    className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4 text-left"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--hc-border)] pb-3">
                      <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--hc-violet)]" />
                        <span>English Study Brief</span>
                      </h2>
                      <span className="text-[11px] font-mono font-bold text-[var(--hc-violet)]">
                        EN
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed whitespace-pre-line">
                      {researchData.explanationEn}
                    </p>
                    {researchData.takeawaysEn.length > 0 && (
                      <div className="rounded-xl p-3.5 bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] space-y-2">
                        <h3 className="text-xs font-black text-[var(--hc-violet)]">
                          Key Takeaways
                        </h3>
                        <ul className="space-y-1.5 text-xs text-[var(--hc-text)]">
                          {researchData.takeawaysEn.map((pt, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hc-success)] shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Cited Source Links */}
              {researchData.citations.length > 0 && (
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[var(--hc-cyan)]" />
                    <span>{dict.resources.citedSourcesTitle}</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {researchData.citations.map((cite) =>
                      isSafeHttpUrl(cite.url) ? (
                        <a
                          key={cite.url}
                          href={cite.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl p-3.5 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] hover:border-[var(--hc-cyan)] transition-colors flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[11px] font-mono text-[var(--hc-muted)] flex items-center gap-1.5">
                              {cite.kind === 'video' ? (
                                <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              ) : (
                                <BookOpen className="w-3.5 h-3.5 text-[var(--hc-cyan)] shrink-0" />
                              )}
                              <span className="truncate">{cite.source}</span>
                            </p>
                            <p className="text-xs sm:text-sm font-bold text-[var(--hc-text)] line-clamp-2">
                              {cite.title}
                            </p>
                          </div>
                          <ExternalLink className="w-4 h-4 text-[var(--hc-cyan)] shrink-0 mt-1" />
                        </a>
                      ) : null,
                    )}
                  </div>
                </div>
              )}

              {/* Supporting Video Walkthroughs if returned */}
              {researchData.videoResults.length > 0 && (
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                    <Youtube className="w-4 h-4 text-rose-500" />
                    <span>{dict.resources.relatedVideosTitle}</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {researchData.videoResults.map((v) =>
                      isSafeHttpUrl(v.url) ? (
                        <a
                          key={v.id}
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl p-3 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] hover:border-[var(--hc-cyan)] transition-colors space-y-1.5"
                        >
                          <p className="text-xs font-black text-[var(--hc-text)] line-clamp-2">
                            {v.title}
                          </p>
                          <p className="text-[11px] text-[var(--hc-muted)] truncate">
                            {v.channelName}
                            {v.duration ? ` · ${v.duration}` : ''}
                          </p>
                        </a>
                      ) : null,
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function EmptySearchPrompt({
  title,
  body,
  Icon,
}: {
  title: string;
  body: string;
  Icon: typeof BookOpen;
}) {
  return (
    <div className="rounded-2xl p-8 sm:p-10 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-2.5">
      <div className="w-12 h-12 rounded-2xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] mx-auto flex items-center justify-center text-[var(--hc-cyan)]">
        <Icon className="w-5 h-5" />
      </div>
      <h2 className="text-base font-black text-[var(--hc-text)]">{title}</h2>
      <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-lg mx-auto leading-relaxed">
        {body}
      </p>
    </div>
  );
}

function ResultHeaderBar({
  query,
  count,
  cached,
  countLabel,
  cachedLabel,
}: {
  query: string;
  count: number;
  cached: boolean;
  countLabel: string;
  cachedLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--hc-muted)]">
      <p className="font-bold">
        <span className="text-[var(--hc-text)]">{query}</span>
        <span> · </span>
        <span className="tabular-nums">
          {countLabel.replace('{count}', String(count))}
        </span>
      </p>
      {cached && (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--hc-success)]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{cachedLabel}</span>
        </span>
      )}
    </div>
  );
}
