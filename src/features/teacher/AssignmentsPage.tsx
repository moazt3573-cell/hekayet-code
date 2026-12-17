import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Lightbulb,
  Lock,
  Play,
  Send,
  ShieldAlert,
  Timer,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getArenaTaskById,
  getLanguageMeta,
  getLessonById,
  getLevelTest,
} from '../../lib/curriculumLoader';
import { logMistake, normalizeErrorToTaxonomy } from '../../lib/mistakeEngine';
import { getRunnerForLanguage, RunnerResult } from '../../lib/runners';
import {
  fetchStudentClassesAndAssignments,
  submitAssignmentWork,
} from '../../lib/teacherService';
import {
  AssignmentDoc,
  ClassAnnouncementDoc,
  ClassRoomDoc,
  SubmissionDoc,
} from '../../types/academic';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';

function formatCountdown(dueIso: string, isEn: boolean): { text: string; overdue: boolean } {
  const diff = new Date(dueIso).getTime() - Date.now();
  if (Number.isNaN(diff)) return { text: dueIso.slice(0, 10), overdue: false };
  if (diff < 0) {
    const days = Math.abs(Math.floor(diff / 86400000));
    return {
      text: isEn ? `${days}d overdue` : `متأخر ${days} يوم`,
      overdue: true,
    };
  }
  const hours = Math.floor(diff / 3600000);
  if (hours < 24) {
    return { text: isEn ? `${Math.max(1, hours)}h left` : `متبقي ${Math.max(1, hours)} ساعة`, overdue: false };
  }
  const days = Math.floor(hours / 24);
  return { text: isEn ? `${days}d left` : `متبقي ${days} يوم`, overdue: false };
}

export function AssignmentsPage() {
  const { user, progress, settings, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';

  const [classes, setClasses] = useState<ClassRoomDoc[]>([]);
  const [assignments, setAssignments] = useState<AssignmentDoc[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);
  const [announcements, setAnnouncements] = useState<ClassAnnouncementDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'due' | 'completed' | 'announcements'>('due');
  const [activeAssignment, setActiveAssignment] = useState<AssignmentDoc | null>(null);
  const [editorCode, setEditorCode] = useState('');
  const [runResult, setRunResult] = useState<RunnerResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);

  // Exam Mode states
  const [examStarted, setExamStarted] = useState(false);
  const [examSecondsLeft, setExamSecondsLeft] = useState(0);
  const [tabSwitches, setTabSwitches] = useState(0);

  const loadData = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const data = await fetchStudentClassesAndAssignments(user.uid);
    setClasses(data.classes);
    setAssignments(data.assignments);
    setSubmissions(data.submissions);
    setAnnouncements(data.announcements);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const submissionByAsg = useMemo(() => {
    const map = new Map<string, SubmissionDoc>();
    submissions.forEach((s) => map.set(s.assignmentId, s));
    return map;
  }, [submissions]);

  const classById = useMemo(() => {
    const map = new Map<string, ClassRoomDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const openAssignmentWorkspace = (asg: AssignmentDoc) => {
    const sub = submissionByAsg.get(asg.id);
    setActiveAssignment(asg);
    setRunResult(null);
    setHintsShown(0);
    setShowSolution(false);
    setSubmitBanner(null);
    setTabSwitches(sub?.tabSwitches || 0);

    if (asg.kind === 'custom_task' && asg.customTask) {
      setEditorCode(sub?.code || asg.customTask.starterCode || '');
      setExamStarted(false);
    } else if (asg.kind === 'arena_task' && asg.refId) {
      const task = getArenaTaskById(asg.language, asg.refId);
      setEditorCode(sub?.code || task?.starterCode || '');
      setExamStarted(false);
    } else if (asg.kind === 'exam') {
      const custom = asg.customTask;
      const lvlTest = asg.refId ? getLevelTest(Number(asg.refId), asg.language) : null;
      const firstCodeQ = lvlTest?.questions.find((q) => q.type === 'code_challenge');
      setEditorCode(
        sub?.code ||
          custom?.starterCode ||
          (firstCodeQ && firstCodeQ.type === 'code_challenge' ? firstCodeQ.starterCode : '') ||
          '',
      );
      setExamStarted(false);
      setExamSecondsLeft((asg.examConfig?.durationMin || 30) * 60);
    }
  };

  // Exam timer countdown
  useEffect(() => {
    if (!activeAssignment || activeAssignment.kind !== 'exam' || !examStarted || examSecondsLeft <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setExamSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeAssignment, examStarted, examSecondsLeft]);

  // Exam tab-switch visibility counter (strictly honest deterrent)
  useEffect(() => {
    if (!activeAssignment || activeAssignment.kind !== 'exam' || !examStarted) return;
    if (!activeAssignment.examConfig?.logTabSwitches) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        setTabSwitches((c) => c + 1);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [activeAssignment, examStarted]);

  const resolvedTests = useMemo(() => {
    if (!activeAssignment) return [];
    if (activeAssignment.customTask?.tests?.length) {
      return activeAssignment.customTask.tests;
    }
    if (activeAssignment.kind === 'arena_task' && activeAssignment.refId) {
      const t = getArenaTaskById(activeAssignment.language, activeAssignment.refId);
      if (t) return [...t.visibleTests, ...t.hiddenTests];
    }
    if (activeAssignment.kind === 'exam' && activeAssignment.refId) {
      const lt = getLevelTest(Number(activeAssignment.refId), activeAssignment.language);
      const cq = lt?.questions.find((q) => q.type === 'code_challenge');
      if (cq && cq.type === 'code_challenge') return cq.tests;
    }
    return [];
  }, [activeAssignment]);

  const handleRunAndGrade = async (andSubmit: boolean) => {
    if (!activeAssignment || !user) return;
    const existingSub = submissionByAsg.get(activeAssignment.id);
    const attemptsUsed = existingSub?.attemptsCount || 0;
    const overdue = Date.now() > new Date(activeAssignment.dueDate).getTime();

    if (andSubmit && overdue && activeAssignment.latePolicy === 'no_late') {
      setSubmitBanner(
        isEn
          ? 'This assignment does not accept submissions after the due date.'
          : 'هذا الواجب لا يقبل التسليم بعد انتهاء الموعد النهائي.',
      );
      return;
    }
    if (andSubmit && attemptsUsed >= activeAssignment.maxAttempts) {
      setSubmitBanner(
        isEn
          ? `Maximum attempts (${activeAssignment.maxAttempts}) reached.`
          : `وصلت للحد الأقصى للمحاولات (${activeAssignment.maxAttempts}).`,
      );
      return;
    }

    setIsRunning(true);
    const runner = getRunnerForLanguage(activeAssignment.language);
    const res = await runner.run(editorCode, resolvedTests, undefined, 5000, {
      setupSql: activeAssignment.customTask?.setupSql,
    });
    setRunResult(res);
    setIsRunning(false);

    if (!res.passed) {
      void logMistake(user.uid, {
        language: activeAssignment.language,
        sourceType: 'assignment',
        taskId: activeAssignment.id,
        concepts: [activeAssignment.title],
        errorType: normalizeErrorToTaxonomy({
          language: activeAssignment.language,
          rawError: res.stderr,
          errorTypeHint: res.friendlyError?.errorType,
          failedDescription: res.failedDescription,
          timedOut: res.timedOut,
        }),
        errorMessage: res.stderr || res.failedDescription || activeAssignment.title,
        codeSnippet: editorCode,
      });
    }

    if (andSubmit) {
      setIsSubmitting(true);
      try {
        const autoScore =
          res.totalTests > 0
            ? Math.round((res.passedTests / res.totalTests) * 100)
            : res.passed
              ? 100
              : 0;
        const saved = await submitAssignmentWork({
          assignment: activeAssignment,
          studentUid: user.uid,
          studentName: progress?.displayName || user.displayName || 'Student',
          code: editorCode,
          autoScore,
          passed: res.passed,
          tabSwitches,
          existingSubmission: existingSub,
        });
        setSubmissions((prev) => [
          ...prev.filter((s) => s.id !== saved.id),
          saved,
        ]);
        setSubmitBanner(
          isEn
            ? `Submitted! Score recorded: ${saved.finalScore}% (Attempt ${saved.attemptsCount}/${activeAssignment.maxAttempts})`
            : `تم التسليم بنجاح! الدرجة المسجلة: ${saved.finalScore}% (محاولة ${saved.attemptsCount}/${activeAssignment.maxAttempts})`,
        );
      } catch (err) {
        setSubmitBanner(err instanceof Error ? err.message : 'Failed to submit');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center space-y-4">
        <CharacterAvatar who="student" mood="thinking" size={70} className="mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'My Assignments' : 'واجباتي'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'Sign in to view your university class assignments, deadlines, and instructor feedback.'
            : 'سجّل دخولك لعرض واجبات فصولك الدراسية ومواعيد التسليم وتعليقات الدكتور.'}
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm"
        >
          {isEn ? 'Sign In' : 'تسجيل الدخول'}
        </button>
      </div>
    );
  }

  const dueList = assignments.filter((a) => !submissionByAsg.get(a.id)?.passed);
  const completedList = assignments.filter((a) => submissionByAsg.get(a.id)?.passed);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <ClipboardList className="w-4 h-4" />
            <span>{isEn ? 'Class Tasks, Deadlines & Exams' : 'الواجبات والاختبارات الجامعية'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'My Assignments' : 'واجباتي'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
            {classes.length > 0
              ? isEn
                ? `Enrolled in ${classes.length} class(es).`
                : `مسجل في ${classes.length} فصول دراسية.`
              : isEn
                ? 'Join a university class with a join code to receive assignments.'
                : 'انضم لفصل دراسي بالكود لاستلام واجبات دكتور المادة.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/join"
            className="px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-extrabold text-[var(--hc-text)] min-h-[44px] inline-flex items-center"
          >
            {isEn ? 'Join Another Class' : 'انضم لفصل بكود'}
          </Link>
          <Link
            to="/my-course"
            className="px-4 py-2.5 rounded-xl hc-gradient-bg text-xs font-extrabold min-h-[44px] inline-flex items-center"
          >
            {isEn ? 'My Course Plan' : 'خطة مقرري'}
          </Link>
        </div>
      </section>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('due')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold min-h-[40px] ${
            activeTab === 'due'
              ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          {isEn ? `Pending (${dueList.length})` : `مطلوب تسليمها (${dueList.length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('completed')}
          className={`px-4 py-2 rounded-lg text-xs font-extrabold min-h-[40px] ${
            activeTab === 'completed'
              ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          {isEn ? `Completed (${completedList.length})` : `مكتملة (${completedList.length})`}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('announcements')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold min-h-[40px] ${
            activeTab === 'announcements'
              ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
              : 'text-[var(--hc-muted)]'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>
            {isEn ? `Announcements (${announcements.length})` : `إعلانات الفصل (${announcements.length})`}
          </span>
        </button>
      </div>

      {/* Main List */}
      {loading ? (
        <div className="h-44 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] animate-pulse" />
      ) : activeTab === 'announcements' ? (
        <div className="space-y-3">
          {announcements.length === 0 ? (
            <div className="rounded-2xl p-8 text-center bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
              {isEn ? 'No class announcements yet.' : 'لا توجد إعلانات من المحاضرين حتى الآن.'}
            </div>
          ) : (
            announcements.map((ann) => (
              <article
                key={ann.id}
                className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-[var(--hc-muted)]">
                  <span className="font-bold text-[var(--hc-cyan)]">
                    {classById.get(ann.classId)?.name || ''}
                  </span>
                  <span>{ann.authorName}</span>
                </div>
                <h2 className="text-base font-black text-[var(--hc-text)]">{ann.title}</h2>
                <p className="text-sm text-[var(--hc-text)] whitespace-pre-wrap leading-relaxed">
                  {ann.body}
                </p>
              </article>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(activeTab === 'due' ? dueList : completedList).length === 0 ? (
            <div className="md:col-span-2 rounded-2xl p-10 text-center bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <CharacterAvatar who="teacher" mood="happy" size={60} className="mx-auto" />
              <p className="text-sm font-bold text-[var(--hc-text)]">
                {activeTab === 'due'
                  ? isEn
                    ? 'You have no pending assignments!'
                    : 'مفيش واجبات متأخرة أو مطلوبة حالياً!'
                  : isEn
                    ? 'No completed assignments yet.'
                    : 'لا توجد واجبات مكتملة بعد.'}
              </p>
            </div>
          ) : (
            (activeTab === 'due' ? dueList : completedList).map((asg) => {
              const cls = classById.get(asg.classId);
              const sub = submissionByAsg.get(asg.id);
              const cd = formatCountdown(asg.dueDate, isEn);
              const meta = getLanguageMeta(asg.language);

              return (
                <article
                  key={asg.id}
                  className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[var(--hc-cyan)]">
                        {cls?.name || asg.classId} · {isEn ? meta.nameEn : meta.nameAr}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          cd.overdue
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>{cd.text}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-black text-[var(--hc-text)]">{asg.title}</h2>
                      {asg.kind === 'exam' && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300">
                          {isEn ? 'EXAM MODE' : 'امتحان'}
                        </span>
                      )}
                    </div>

                    {asg.description && (
                      <p className="text-xs text-[var(--hc-muted)] line-clamp-2">
                        {asg.description}
                      </p>
                    )}

                    {sub && (
                      <div className="p-3 rounded-xl bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-[var(--hc-text)]">
                            {isEn ? `Score: ${sub.finalScore}%` : `الدرجة: ${sub.finalScore}%`}
                          </span>
                          <span className="text-[var(--hc-muted)] tabular-nums">
                            {isEn
                              ? `Attempts ${sub.attemptsCount}/${asg.maxAttempts}`
                              : `المحاولات ${sub.attemptsCount}/${asg.maxAttempts}`}
                          </span>
                        </div>
                        {sub.teacherComment && (
                          <p className="text-[var(--hc-cyan)] font-semibold">
                            {isEn ? 'Instructor feedback: ' : 'تعليق الدكتور: '}
                            {sub.teacherComment}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hc-border)]">
                    {asg.kind === 'lesson' && asg.refId ? (
                      <Link
                        to={`/lesson/${asg.language}/${asg.refId}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs min-h-[40px]"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{isEn ? `Open Lesson ${asg.refId}` : `افتح الدرس ${asg.refId}`}</span>
                      </Link>
                    ) : asg.kind === 'level_test' && asg.refId ? (
                      <Link
                        to={`/test/${asg.language}/${asg.refId}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs min-h-[40px]"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isEn ? `Take Level ${asg.refId} Test` : `بدء اختبار المستوى ${asg.refId}`}</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAssignmentWorkspace(asg)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs min-h-[40px]"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {asg.kind === 'exam'
                            ? isEn
                              ? 'Enter Exam'
                              : 'دخول الامتحان'
                            : isEn
                              ? 'Solve & Submit'
                              : 'حل وتسليم'}
                        </span>
                      </button>
                    )}

                    {sub?.passed && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isEn ? 'Passed' : 'ناجح'}</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Assignment / Exam Workspace Modal */}
      {activeAssignment && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => {
            if (!examStarted) setActiveAssignment(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[var(--hc-cyan)]">
                  {classById.get(activeAssignment.classId)?.name || ''}
                </p>
                <h2 className="text-lg sm:text-xl font-black text-[var(--hc-text)]">
                  {activeAssignment.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {activeAssignment.kind === 'exam' && examStarted && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 font-mono text-xs font-bold tabular-nums">
                    <Timer className="w-3.5 h-3.5" />
                    <span>
                      {String(Math.floor(examSecondsLeft / 60)).padStart(2, '0')}:
                      {String(examSecondsLeft % 60).padStart(2, '0')}
                    </span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setActiveAssignment(null)}
                  aria-label={isEn ? 'Close' : 'إغلاق'}
                  className="p-2 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] min-w-[40px] min-h-[40px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {activeAssignment.kind === 'exam' && !examStarted ? (
              <div className="rounded-2xl p-6 bg-[var(--hc-surface-2)]/70 border border-amber-500/35 space-y-4">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-extrabold text-sm">
                  <ShieldAlert className="w-5 h-5" />
                  <span>{isEn ? 'Exam Mode Rules & Notice' : 'تعليمات وضع الامتحان'}</span>
                </div>
                <ul className="list-disc list-inside text-xs sm:text-sm text-[var(--hc-text)] space-y-1.5">
                  <li>
                    {isEn
                      ? `Time limit: ${activeAssignment.examConfig?.durationMin || 30} minutes · Max attempts: ${activeAssignment.maxAttempts}`
                      : `المدة الزمنية: ${activeAssignment.examConfig?.durationMin || 30} دقيقة · الحد الأقصى للمحاولات: ${activeAssignment.maxAttempts}`}
                  </li>
                  {activeAssignment.examConfig?.disableCopyPaste && (
                    <li>
                      {isEn
                        ? 'Copy/paste inside the exam code editor is disabled.'
                        : 'تم تعطيل النسخ واللصق داخل محرر كود الامتحان.'}
                    </li>
                  )}
                  {activeAssignment.examConfig?.logTabSwitches && (
                    <li className="font-bold">
                      {isEn
                        ? 'Tab switches are counted and shown to your instructor as an organizational deterrent only — not conclusive proof of cheating.'
                        : 'سيتم عدّ مرات الخروج من التبويب وعرضها للدكتور كرادع تنظيمي فقط، وليس دليلاً قاطعاً على الغش.'}
                    </li>
                  )}
                </ul>
                <button
                  type="button"
                  onClick={() => setExamStarted(true)}
                  className="px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm min-h-[44px]"
                >
                  {isEn ? 'Start Timed Exam Now' : 'ابدأ الامتحان الآن'}
                </button>
              </div>
            ) : (
              <>
                {activeAssignment.kind === 'exam' && activeAssignment.examConfig?.logTabSwitches && (
                  <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {isEn
                          ? 'Tab-switch counter is an organizational deterrent, not proof of cheating.'
                          : 'عدّاد مغادرة التبويب رادع تنظيمي فقط وليس دليلاً قاطعاً على الغش.'}
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[var(--hc-text)] tabular-nums">
                      {isEn ? `Tab switches: ${tabSwitches}` : `مرات تغيير التبويب: ${tabSwitches}`}
                    </span>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-[var(--hc-surface-2)]/70 border border-[var(--hc-border)] text-sm text-[var(--hc-text)] leading-relaxed whitespace-pre-wrap">
                  {activeAssignment.customTask?.statement ||
                    (activeAssignment.kind === 'arena_task' && activeAssignment.refId
                      ? getArenaTaskById(activeAssignment.language, activeAssignment.refId)?.scenario
                      : '') ||
                    activeAssignment.description ||
                    getLessonById(activeAssignment.refId || '1.1', activeAssignment.language)?.title}
                </div>

                <CodeWorkspaceEditor
                  language={activeAssignment.language}
                  editorMode={getLanguageMeta(activeAssignment.language).editorMode}
                  code={editorCode}
                  onChange={setEditorCode}
                  onRun={() => void handleRunAndGrade(false)}
                  onReset={() => {
                    setEditorCode(activeAssignment.customTask?.starterCode || '');
                    setRunResult(null);
                  }}
                  isDark={settings.theme === 'dark'}
                  locale={settings.locale}
                  isRunning={isRunning}
                  runResult={runResult}
                  runLabel={isEn ? 'Test Code' : 'تشغيل واختبار'}
                  minHeight="210px"
                  fontSize={settings.editorFontSize}
                  softWrap={settings.editorSoftWrap}
                  disableCopyPaste={Boolean(
                    activeAssignment.kind === 'exam' && activeAssignment.examConfig?.disableCopyPaste,
                  )}
                />

                {/* Hints & Post-Due Solution */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeAssignment.customTask?.hints &&
                      activeAssignment.customTask.hints.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setHintsShown((h) =>
                              Math.min(activeAssignment.customTask?.hints?.length || 0, h + 1),
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold"
                        >
                          <Lightbulb className="w-3.5 h-3.5" />
                          <span>
                            {isEn
                              ? `Hint (${hintsShown}/${activeAssignment.customTask.hints.length})`
                              : `تلميح (${hintsShown}/${activeAssignment.customTask.hints.length})`}
                          </span>
                        </button>
                      )}

                    {activeAssignment.showSolutionAfterDue &&
                      activeAssignment.customTask?.solutionCode && (
                        Date.now() > new Date(activeAssignment.dueDate).getTime() ? (
                          <button
                            type="button"
                            onClick={() => setShowSolution((v) => !v)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 text-xs font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Show Solution' : 'عرض الحل النموذجي'}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--hc-muted)]">
                            <Lock className="w-3 h-3" />
                            <span>
                              {isEn
                                ? 'Solution unlocks after due date'
                                : 'الحل النموذجي يُفتح بعد الموعد النهائي'}
                            </span>
                          </span>
                        )
                      )}
                  </div>

                  <button
                    type="button"
                    disabled={isRunning || isSubmitting}
                    onClick={() => void handleRunAndGrade(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm min-h-[44px] disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? isEn
                          ? 'Submitting...'
                          : 'جاري التسليم...'
                        : isEn
                          ? 'Run & Submit Assignment'
                          : 'تصحيح وتسليم الواجب'}
                    </span>
                  </button>
                </div>

                {hintsShown > 0 && activeAssignment.customTask?.hints && (
                  <div className="space-y-1.5">
                    {activeAssignment.customTask.hints.slice(0, hintsShown).map((h, i) => (
                      <p
                        key={i}
                        className="text-xs p-2.5 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-text)]"
                      >
                        <strong>#{i + 1}: </strong>
                        {h}
                      </p>
                    ))}
                  </div>
                )}

                {showSolution && activeAssignment.customTask?.solutionCode && (
                  <pre
                    dir="ltr"
                    className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs text-left overflow-x-auto"
                  >
                    {activeAssignment.customTask.solutionCode}
                  </pre>
                )}

                {submitBanner && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {submitBanner}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
