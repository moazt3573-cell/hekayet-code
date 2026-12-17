import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Code2,
  Flame,
  Lock,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Target,
  Youtube,
} from 'lucide-react';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import { ICPC_PROBLEMS_BANK } from '../../data/icpc/problemsBank';
import { isLanguageActive } from '../../lib/curriculumLoader';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import {
  getDailyIcpcProblem,
  getWeakTags,
  recommendNextProblems,
} from '../../lib/icpcEngine';
import {
  createProblemDiscussionPost,
  evaluateProblemSubmission,
  loadProblemDiscussions,
  RemoteJudgeStatus,
} from '../../lib/icpcService';
import { IcpcVerdict, MistakeEntry } from '../../types/academic';
import {
  IcpcAcademyProgress,
  IcpcBankProblem,
  IcpcLang,
  IcpcProblemPostDoc,
  IcpcTag,
  IcpcTrackId,
} from '../../types/icpcAcademy';

interface IcpcTrainingBankViewProps {
  progress: IcpcAcademyProgress;
  mistakes: MistakeEntry[];
  judgeStatus: RemoteJudgeStatus;
  initialProblemId?: string;
  userUid?: string;
  userDisplayName: string;
  isDark: boolean;
  isEn: boolean;
  lowDataMode: boolean;
  fontSize: 13 | 14 | 16;
  ligatures: boolean;
  softWrap: boolean;
  onAttemptRecorded: (problem: IcpcBankProblem, verdict: IcpcVerdict) => Promise<void>;
}

export function IcpcTrainingBankView({
  progress,
  mistakes,
  judgeStatus,
  initialProblemId,
  userUid,
  userDisplayName,
  isDark,
  isEn,
  lowDataMode,
  fontSize,
  ligatures,
  softWrap,
  onAttemptRecorded,
}: IcpcTrainingBankViewProps) {
  const [selectedId, setSelectedId] = useState<string>(initialProblemId || ICPC_PROBLEMS_BANK[0].id);
  const [search, setSearch] = useState('');
  const [trackFilter, setTrackFilter] = useState<'all' | IcpcTrackId>('all');
  const [tagFilter, setTagFilter] = useState<'all' | IcpcTag>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsolved' | 'solved'>('all');
  const [lang, setLang] = useState<IcpcLang>(progress.preferredLang || 'cpp');
  const [codeByKey, setCodeByKey] = useState<Record<string, string>>({});
  const [mobilePane, setMobilePane] = useState<'statement' | 'editor'>('statement');
  const [workbenchTab, setWorkbenchTab] = useState<'statement' | 'editorial' | 'discussions'>('statement');
  const [isRunning, setIsRunning] = useState(false);
  const [verdictBanner, setVerdictBanner] = useState<{
    comingSoon?: boolean;
    verdict?: IcpcVerdict;
    detail: string;
  } | null>(null);
  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());

  // Spoiler-guarded Discussions
  const [posts, setPosts] = useState<IcpcProblemPostDoc[]>([]);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postTag, setPostTag] = useState('O(N) / Clean');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (initialProblemId) setSelectedId(initialProblemId);
  }, [initialProblemId]);

  useEffect(() => {
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    if (!lowDataMode && lang === 'python') {
      pyodideRunner.preload();
    }
    return unsub;
  }, [lang, lowDataMode]);

  const activeProblem = useMemo(
    () => ICPC_PROBLEMS_BANK.find((p) => p.id === selectedId) ?? ICPC_PROBLEMS_BANK[0],
    [selectedId],
  );

  const problemState = progress.problemStates[activeProblem.id];
  const isSolved = Boolean(problemState?.solved);
  const editorialUnlocked = isSolved || (problemState?.wrongTriesBeforeAc ?? 0) >= 5;

  useEffect(() => {
    if (workbenchTab === 'discussions' && isSolved) {
      void loadProblemDiscussions(activeProblem.id).then(setPosts);
    }
  }, [workbenchTab, activeProblem.id, isSolved]);

  const weakTags = useMemo(() => getWeakTags(progress, mistakes), [progress, mistakes]);
  const recommended = useMemo(
    () => recommendNextProblems(progress, ICPC_PROBLEMS_BANK, mistakes, 4),
    [progress, mistakes],
  );
  const dailyProblem = useMemo(() => getDailyIcpcProblem(ICPC_PROBLEMS_BANK), []);

  const allTags = useMemo(() => {
    const s = new Set<IcpcTag>();
    ICPC_PROBLEMS_BANK.forEach((p) => p.tags.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, []);

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ICPC_PROBLEMS_BANK.filter((p) => {
      if (trackFilter !== 'all' && p.trackId !== trackFilter) return false;
      if (tagFilter !== 'all' && !p.tags.includes(tagFilter)) return false;
      const solved = Boolean(progress.problemStates[p.id]?.solved);
      if (statusFilter === 'solved' && !solved) return false;
      if (statusFilter === 'unsolved' && solved) return false;
      if (!q) return true;
      return (
        p.titleAr.toLowerCase().includes(q) ||
        p.titleEn.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [search, trackFilter, tagFilter, statusFilter, progress.problemStates]);

  const editorKey = `${activeProblem.id}_${lang}`;
  const currentCode = codeByKey[editorKey] ?? activeProblem.starterCode[lang] ?? '';
  const isLangLocked = lang !== 'python' && !isLanguageActive(lang);
  const isServerJudgeLocked = isLangLocked || !judgeStatus.available;

  const handleRunPractice = async (officialMode: boolean) => {
    if (isRunning || isLangLocked) return;
    setIsRunning(true);
    setVerdictBanner(null);
    const res = await evaluateProblemSubmission({
      problem: activeProblem,
      language: lang,
      code: currentCode,
      officialMode,
      locale: isEn ? 'en' : 'ar',
    });

    if (!res.available) {
      setVerdictBanner({ comingSoon: true, detail: res.detail });
      setIsRunning(false);
      return;
    }

    const v = res.verdict ?? 'WA';
    setVerdictBanner({ verdict: v, detail: res.detail });
    await onAttemptRecorded(activeProblem, v);
    setIsRunning(false);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !isSolved || !postTitle.trim() || !postBody.trim() || posting) return;
    setPosting(true);
    try {
      const created = await createProblemDiscussionPost({
        problemId: activeProblem.id,
        authorUid: userUid,
        authorName: userDisplayName,
        title: postTitle,
        body: postBody,
        approachTag: postTag,
      });
      setPosts((prev) => [created, ...prev]);
      setPostTitle('');
      setPostBody('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Daily Problem & Adaptive Weakness Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {dailyProblem && (
          <div className="lg:col-span-4 rounded-2xl p-4 bg-gradient-to-br from-cyan-500/12 to-violet-500/10 border border-[var(--hc-cyan)]/35 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px] font-black text-[var(--hc-cyan)]">
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  {isEn ? 'Daily Training Problem' : 'مسألة التدريب اليومية'}
                </span>
                <span className="font-mono">{dailyProblem.rating} Elo</span>
              </div>
              <h3 className="text-sm font-black text-[var(--hc-text)] mt-1.5">
                {dailyProblem.code}. {isEn ? dailyProblem.titleEn : dailyProblem.titleAr}
              </h3>
              <p className="text-[11px] text-[var(--hc-muted)] mt-1">
                {dailyProblem.tags.join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedId(dailyProblem.id);
                setVerdictBanner(null);
              }}
              className="w-full py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
            >
              {isEn ? 'Solve Daily Problem' : 'حل مسألة اليوم'}
            </button>
          </div>
        )}

        <div className="lg:col-span-8 rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--hc-cyan)]" />
              <h3 className="text-xs sm:text-sm font-black text-[var(--hc-text)]">
                {isEn ? 'Recommended Next For Your Weak Tags' : 'مسائل مقترحة لنقاط ضعفك الحالية'}
              </h3>
            </div>
            {weakTags.length > 0 && (
              <span className="text-[11px] font-mono text-amber-500 font-bold">
                {isEn ? 'Focus: ' : 'التركيز: '}
                {weakTags.join(' · ')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
            {recommended.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => {
                  setSelectedId(rec.id);
                  setVerdictBanner(null);
                }}
                className="rounded-xl p-3 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-cyan)] text-start space-y-1 transition-all"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--hc-muted)]">
                  <span className="text-[var(--hc-cyan)] font-black">{rec.code}</span>
                  <span>{rec.rating}</span>
                </div>
                <p className="text-xs font-black text-[var(--hc-text)] line-clamp-1">
                  {isEn ? rec.titleEn : rec.titleAr}
                </p>
                <p className="text-[10px] text-[var(--hc-muted)] truncate">{rec.tags[0]}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters + Problem List + Interactive Solver Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Filterable Problem Bank List */}
        <aside className="lg:col-span-4 rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--hc-muted)] absolute top-3 start-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? 'Search 70+ problems...' : 'ابحث في 70 مسألة...'}
              className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <select
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value as 'all' | IcpcTrackId)}
              className="px-2 py-1.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-text)] font-bold"
            >
              <option value="all">{isEn ? 'All Tracks' : 'كل المسارات'}</option>
              <option value="foundations">{isEn ? 'Foundations' : 'الأساسيات'}</option>
              <option value="core_algorithms">{isEn ? 'Core Algos' : 'الخوارزميات'}</option>
              <option value="contest_skills">{isEn ? 'Skills' : 'المهارات'}</option>
              <option value="team_ready">{isEn ? 'Team Ready' : 'الفريق'}</option>
            </select>

            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value as 'all' | IcpcTag)}
              className="px-2 py-1.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-text)] font-bold"
            >
              <option value="all">{isEn ? 'All Tags' : 'كل المواضيع'}</option>
              {allTags.map((tg) => (
                <option key={tg} value={tg}>
                  {tg}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unsolved' | 'solved')}
              className="px-2 py-1.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-text)] font-bold"
            >
              <option value="all">{isEn ? 'All' : 'الكل'}</option>
              <option value="unsolved">{isEn ? 'Unsolved' : 'غير محلول'}</option>
              <option value="solved">{isEn ? 'Solved' : 'محلول'}</option>
            </select>
          </div>

          <div className="space-y-1.5 max-h-[540px] overflow-y-auto pe-1">
            {filteredProblems.map((p) => {
              const selected = p.id === activeProblem.id;
              const solved = Boolean(progress.problemStates[p.id]?.solved);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id);
                    setVerdictBanner(null);
                  }}
                  className={`w-full rounded-xl px-3 py-2.5 border text-start flex items-center justify-between gap-2 transition-all ${
                    selected
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/12'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/60 hover:border-[var(--hc-cyan)]/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-[var(--hc-muted)]">
                      <span className="font-black text-[var(--hc-cyan)]">{p.code}</span>
                      <span>·</span>
                      <span>{p.rating}</span>
                      <span>·</span>
                      <span className="truncate">{p.tags.slice(0, 2).join(', ')}</span>
                    </div>
                    <p className="text-xs font-bold text-[var(--hc-text)] truncate mt-0.5">
                      {isEn ? p.titleEn : p.titleAr}
                    </p>
                  </div>
                  {solved && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Problem Statement + Code Editor Workbench */}
        <div className="lg:col-span-8 space-y-4">
          {/* Mobile Statement/Editor Switcher */}
          <div className="flex md:hidden rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setMobilePane('statement')}
              className={`flex-1 py-2 rounded-lg ${
                mobilePane === 'statement' ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
              }`}
            >
              {isEn ? 'Problem Statement' : 'نص المسألة'}
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('editor')}
              className={`flex-1 py-2 rounded-lg ${
                mobilePane === 'editor' ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
              }`}
            >
              {isEn ? 'Code Editor' : 'محرر الكود'}
            </button>
          </div>

          <section
            className={`rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4 ${
              mobilePane === 'editor' ? 'hidden md:block' : 'block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hc-border)] pb-3">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--hc-muted)]">
                  <span className="font-black text-[var(--hc-cyan)]">{activeProblem.code}</span>
                  <span>·</span>
                  <span>{activeProblem.rating} Elo</span>
                  <span>·</span>
                  <span>TL {(activeProblem.timeLimitMs / 1000).toFixed(1)}s</span>
                  <span>·</span>
                  <span>{activeProblem.memoryLimitMb}MB</span>
                </div>
                <h2 className="text-lg font-black text-[var(--hc-text)] mt-0.5">
                  {isEn ? activeProblem.titleEn : activeProblem.titleAr}
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs font-extrabold">
                {(
                  [
                    ['statement', BookOpen, isEn ? 'Statement' : 'النص'],
                    ['editorial', Sparkles, isEn ? 'Editorial' : 'الشرح'],
                    ['discussions', MessageCircle, isEn ? 'Discussion' : 'المناقشة'],
                  ] as const
                ).map(([key, Icon, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setWorkbenchTab(key)}
                    className={`px-3 py-1.5 rounded-xl border inline-flex items-center gap-1 ${
                      workbenchTab === key
                        ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-cyan)]'
                        : 'border-[var(--hc-border)] text-[var(--hc-muted)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
                <Link
                  to={`/resources?tab=youtube&q=${encodeURIComponent(`${activeProblem.tags[0] || activeProblem.titleEn} competitive programming`)}&lang=${isEn ? 'en' : 'ar'}`}
                  className="px-3 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:border-[var(--hc-cyan)] inline-flex items-center gap-1"
                >
                  <Youtube className="w-3.5 h-3.5 text-rose-500" />
                  <span>{isEn ? 'YouTube CP' : 'فيديوهات شرح'}</span>
                </Link>
              </div>
            </div>

            {workbenchTab === 'statement' && (
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                  {isEn ? activeProblem.statementEn : activeProblem.statementAr}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[var(--hc-surface-2)] p-3.5 rounded-xl border border-[var(--hc-border)]">
                  <div>
                    <span className="font-black text-[var(--hc-cyan)]">
                      {isEn ? 'Input Format: ' : 'المدخلات: '}
                    </span>
                    <span className="text-[var(--hc-muted)]">
                      {isEn ? activeProblem.inputFormatEn : activeProblem.inputFormatAr}
                    </span>
                  </div>
                  <div>
                    <span className="font-black text-[var(--hc-cyan)]">
                      {isEn ? 'Output Format: ' : 'المخرجات: '}
                    </span>
                    <span className="text-[var(--hc-muted)]">
                      {isEn ? activeProblem.outputFormatEn : activeProblem.outputFormatAr}
                    </span>
                  </div>
                </div>
                <p dir="ltr" className="text-[11px] font-mono text-[var(--hc-muted)]">
                  Constraints: {isEn ? activeProblem.constraintsEn : activeProblem.constraintsAr}
                </p>
                <div className="space-y-2">
                  {activeProblem.samples.map((smp, idx) => (
                    <div
                      key={idx}
                      dir="ltr"
                      className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-950 font-mono text-xs text-left"
                    >
                      <div>
                        <p className="text-[10px] text-slate-400 mb-1">Sample Input {idx + 1}</p>
                        <pre className="text-cyan-300 whitespace-pre-wrap">{smp.stdin}</pre>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 mb-1">Sample Output {idx + 1}</p>
                        <pre className="text-emerald-300 whitespace-pre-wrap">{smp.expectedStdout}</pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {workbenchTab === 'editorial' && (
              <div className="space-y-3">
                {editorialUnlocked ? (
                  <>
                    <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                      {isEn ? activeProblem.editorialEn : activeProblem.editorialAr}
                    </p>
                    <pre dir="ltr" className="p-3.5 rounded-xl bg-slate-950 text-cyan-200 font-mono text-xs overflow-x-auto text-left">
                      {lang === 'python' ? activeProblem.solutionCodePython : activeProblem.solutionCodeCpp}
                    </pre>
                  </>
                ) : (
                  <div className="p-6 text-center space-y-2">
                    <Lock className="w-7 h-7 text-amber-500 mx-auto" />
                    <p className="text-xs font-bold text-[var(--hc-muted)]">
                      {isEn
                        ? `Solve this problem or reach 5 failed tries (${problemState?.wrongTriesBeforeAc ?? 0}/5) to unlock editorial.`
                        : `حل المسألة أو أكمل 5 محاولات (${problemState?.wrongTriesBeforeAc ?? 0}/5) لفتح الحل التوضيحي.`}
                    </p>
                  </div>
                )}
              </div>
            )}

            {workbenchTab === 'discussions' && (
              <div className="space-y-4">
                {!isSolved ? (
                  <div className="p-6 text-center space-y-2 rounded-xl bg-[var(--hc-surface-2)]">
                    <Lock className="w-7 h-7 text-amber-500 mx-auto" />
                    <p className="text-xs font-black text-[var(--hc-text)]">
                      {isEn ? 'Spoiler-Protected Discussion' : 'مناقشة محمية ضد الحرق (Spoiler Guard)'}
                    </p>
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn
                        ? 'Discussions are strictly locked in both UI and Firestore security rules until you earn an AC verdict on this problem.'
                        : 'المناقشات مقفولة في الواجهة وقواعد قاعدة البيانات حتى تحقق قبول (AC) في هذه المسألة.'}
                    </p>
                  </div>
                ) : (
                  <>
                    {userUid && (
                      <form onSubmit={handleCreatePost} className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            required
                            value={postTitle}
                            onChange={(e) => setPostTitle(e.target.value)}
                            placeholder={isEn ? 'Approach headline...' : 'عنوان فكرتك...'}
                            className="sm:col-span-2 px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                          />
                          <input
                            type="text"
                            value={postTag}
                            onChange={(e) => setPostTag(e.target.value)}
                            placeholder="O(N log N)"
                            className="px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-mono"
                          />
                        </div>
                        <textarea
                          rows={2}
                          required
                          value={postBody}
                          onChange={(e) => setPostBody(e.target.value)}
                          placeholder={isEn ? 'Share your reasoning or edge-case tip...' : 'شارك فكرة الحل أو حالة حافة مهمة...'}
                          className="w-full px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                        />
                        <button
                          type="submit"
                          disabled={posting}
                          className="px-4 py-1.5 rounded-lg hc-gradient-bg font-extrabold text-xs"
                        >
                          {isEn ? 'Post Solution Note' : 'نشر الفكرة'}
                        </button>
                      </form>
                    )}

                    {posts.length === 0 ? (
                      <p className="text-xs text-[var(--hc-muted)]">
                        {isEn ? 'No notes posted yet for this problem — be the first!' : 'لا توجد مشاركات بعد لهذه المسألة — كن أول من يشارك!'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {posts.map((post) => (
                          <div key={post.id} className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-[var(--hc-cyan)]">{post.title}</span>
                              <span className="font-mono text-[var(--hc-muted)]">{post.approachTag} · {post.authorName}</span>
                            </div>
                            <p className="text-xs text-[var(--hc-text)]">{post.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>

          {/* Code Editor Section */}
          <div className={`space-y-3 ${mobilePane === 'statement' ? 'hidden md:block' : 'block'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-extrabold">
                {(['cpp', 'java', 'python'] as IcpcLang[]).map((l) => {
                  const locked = l !== 'python' && !isLanguageActive(l);
                  return (
                    <button
                      key={l}
                      type="button"
                      onClick={() => {
                        setLang(l);
                        setVerdictBanner(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono uppercase ${
                        lang === l ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
                      }`}
                    >
                      <span>{l === 'cpp' ? 'C++' : l}</span>
                      {locked && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-[9px] font-sans font-extrabold text-amber-700 dark:text-amber-300">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          {isEn ? 'Soon' : 'قريباً'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isLangLocked && <NotifyTrackButton langId={lang} size="sm" />}
                {isServerJudgeLocked && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {isEn ? 'Cloud Judge: Coming Soon' : 'التحكيم السحابي: قريباً'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => void handleRunPractice(true)}
                  disabled={isRunning || isServerJudgeLocked}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isServerJudgeLocked ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Send className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>
                    {isServerJudgeLocked
                      ? isEn
                        ? 'Server Judge (Coming Soon)'
                        : 'التحكيم الكامل (قريباً)'
                      : isEn
                      ? 'Submit to Server Judge'
                      : 'تسليم للتحكيم الكامل'}
                  </span>
                </button>
              </div>
            </div>

            {lang === 'python' && (
              <div className="rounded-xl px-3.5 py-2 bg-amber-500/10 border border-amber-500/25 text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <Code2 className="w-4 h-4 shrink-0" />
                <span>
                  {isEn
                    ? 'Python Practice Mode runs visible samples in-browser; Python is slower than C++/Java on strict contest limits.'
                    : 'تشغيل Python يختبر الأمثلة في المتصفح — تذكّر أن Python أبطأ من C++/Java في المسابقات الحقيقية.'}
                </span>
              </div>
            )}

            {verdictBanner && (
              <div
                className={`rounded-xl p-3.5 border flex items-center justify-between gap-2 text-xs font-bold ${
                  verdictBanner.comingSoon
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-600 dark:text-amber-300'
                    : verdictBanner.verdict === 'AC'
                    ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-500'
                    : 'bg-rose-500/12 border-rose-500/40 text-rose-500'
                }`}
              >
                <span>{verdictBanner.detail}</span>
                <span className="font-mono font-black px-2 py-0.5 rounded bg-black/20">
                  {verdictBanner.comingSoon ? (isEn ? 'COMING SOON' : 'قريباً') : verdictBanner.verdict}
                </span>
              </div>
            )}

            <CodeWorkspaceEditor
              language={lang}
              editorMode={lang}
              code={currentCode}
              onChange={(val) => setCodeByKey((p) => ({ ...p, [editorKey]: val }))}
              onRun={() => void handleRunPractice(false)}
              onReset={() => setCodeByKey((p) => ({ ...p, [editorKey]: activeProblem.starterCode[lang] || '' }))}
              isDark={isDark}
              locale={isEn ? 'en' : 'ar'}
              isRunning={isRunning}
              pyodideStatus={pyodideStatus}
              runResult={null}
              runLabel={lang === 'python' ? (isEn ? 'Run Samples (Local)' : 'تشغيل الأمثلة (محلي)') : isEn ? 'Run Judge' : 'تشغيل التحكيم'}
              minHeight="280px"
              fontSize={fontSize}
              ligatures={ligatures}
              softWrap={softWrap}
              lowDataMode={lowDataMode}
              showMobileSymbols
            />
          </div>
        </div>
      </div>
    </div>
  );
}
