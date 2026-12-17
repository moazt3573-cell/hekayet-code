import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  ClipboardList,
  Compass,
  Lock,
  Play,
  Swords,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getAllTrackTemplates, getCurrentSemesterWeek, computeWeekUnlocked, fetchTrackByIdOrTemplate } from '../../lib/tracksService';
import { fetchStudentClassesAndAssignments } from '../../lib/teacherService';
import { getLanguageProgress } from '../../lib/progressUtils';
import { AssignmentDoc, ClassRoomDoc } from '../../types/academic';
import { CourseTrack, TrackWeek } from '../../types/curriculum';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { getLanguageMeta } from '../../lib/curriculumLoader';

interface ResolvedCourseView {
  id: string;
  className?: string;
  title: string;
  courseName: string;
  language: CourseTrack['language'];
  releaseMode: 'all_at_once' | 'weekly';
  startDate?: string;
  unlockedWeeks?: number[];
  weeks: TrackWeek[];
}

export function MyCoursePage() {
  const { user, setAuthModalOpen, progress, settings, activeLanguage } = useApp();
  const isEn = settings.locale === 'en';
  const ForwardArrow = isEn ? ChevronRight : ChevronLeft;

  const [enrolledClasses, setEnrolledClasses] = useState<ClassRoomDoc[]>([]);
  const [assignments, setAssignments] = useState<AssignmentDoc[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [courseView, setCourseView] = useState<ResolvedCourseView | null>(null);
  const [loading, setLoading] = useState(true);

  const builtInTemplates = useMemo(() => getAllTrackTemplates(), []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      if (user && user.emailVerified) {
        const res = await fetchStudentClassesAndAssignments(user.uid);
        if (cancelled) return;
        setEnrolledClasses(res.classes);
        setAssignments(res.assignments);
        if (res.classes.length > 0) {
          setSelectedClassId(res.classes[0].id);
        }
      }
      setLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    const resolveCourse = async () => {
      if (selectedClassId) {
        const cls = enrolledClasses.find((c) => c.id === selectedClassId);
        if (cls?.trackId) {
          const loaded = await fetchTrackByIdOrTemplate(cls.trackId);
          if (!cancelled && loaded) {
            setCourseView({
              id: cls.id,
              className: cls.name,
              title: isEn && loaded.titleEn ? loaded.titleEn : loaded.title,
              courseName: loaded.courseName,
              language: loaded.language,
              releaseMode: loaded.releaseMode,
              startDate: loaded.startDate,
              unlockedWeeks: loaded.unlockedWeeks,
              weeks: loaded.weeks,
            });
            return;
          }
        }
      }
      // Fallback: pick matching template for active language
      const fallback =
        builtInTemplates.find((t) => t.language === activeLanguage) || builtInTemplates[0] || null;
      if (!cancelled && fallback) {
        setCourseView({
          id: fallback.id,
          title: isEn && fallback.titleEn ? fallback.titleEn : fallback.title,
          courseName: isEn && fallback.courseNameEn ? fallback.courseNameEn : fallback.courseName,
          language: fallback.language,
          releaseMode: 'all_at_once',
          weeks: fallback.weeks,
        });
      }
    };
    void resolveCourse();
    return () => {
      cancelled = true;
    };
  }, [selectedClassId, enrolledClasses, builtInTemplates, activeLanguage, isEn]);

  const langProgress = courseView ? getLanguageProgress(progress, courseView.language) : null;
  const completedSet = new Set(langProgress?.completedLessons || []);
  const solvedArenaSet = new Set(langProgress?.solvedArenaIds || []);

  const currentWeekNum = useMemo(() => {
    if (!courseView) return 1;
    if (courseView.startDate) {
      return getCurrentSemesterWeek(courseView.startDate, courseView.weeks.length);
    }
    // Infer current week from first incomplete week
    const idx = courseView.weeks.findIndex((w) => {
      const hasIncompleteLesson = w.lessonIds.some((id) => !completedSet.has(id));
      const hasIncompleteArena = w.arenaTaskIds.some((id) => !solvedArenaSet.has(id));
      return hasIncompleteLesson || hasIncompleteArena;
    });
    return idx >= 0 ? courseView.weeks[idx].week : 1;
  }, [courseView, completedSet, solvedArenaSet]);

  const completedLessonsBeforeCurrentWeek = useMemo(() => {
    if (!courseView) return true;
    const priorWeeks = courseView.weeks.filter((w) => w.week < currentWeekNum);
    const totalReq = priorWeeks.reduce((s, w) => s + w.lessonIds.length, 0);
    if (totalReq === 0) return true;
    const doneReq = priorWeeks.reduce(
      (s, w) => s + w.lessonIds.filter((id) => completedSet.has(id)).length,
      0,
    );
    return doneReq >= Math.floor(totalReq * 0.6);
  }, [courseView, currentWeekNum, completedSet]);

  const upcomingDue = useMemo(() => {
    const now = Date.now();
    return assignments
      .filter((a) => new Date(a.dueDate).getTime() >= now - 86400000)
      .slice(0, 3);
  }, [assignments]);

  const continueTarget = useMemo(() => {
    if (!courseView) return null;
    for (const w of courseView.weeks) {
      for (const lid of w.lessonIds) {
        if (!completedSet.has(lid)) {
          return { type: 'lesson' as const, id: lid, week: w.week };
        }
      }
    }
    const firstLesson = courseView.weeks.find((w) => w.lessonIds.length > 0)?.lessonIds[0];
    return firstLesson ? { type: 'lesson' as const, id: firstLesson, week: 1 } : null;
  }, [courseView, completedSet]);

  const langMeta = courseView ? getLanguageMeta(courseView.language) : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--hc-cyan)]">
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? '14-Week University Course Plan' : 'خطة المقرر الجامعي — 14 أسبوع'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'My Course' : 'مقرري الدراسي'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] max-w-2xl">
            {courseView
              ? courseView.title
              : isEn
                ? 'Follow your semester week by week alongside lessons, Arena tasks, and quizzes.'
                : 'تابع أسابيع الفصل الدراسي خطوة بخطوة مع الدروس وتحديات الساحة والاختبارات.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {enrolledClasses.length > 0 ? (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              aria-label={isEn ? 'Select class' : 'اختر الفصل'}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[44px]"
            >
              {enrolledClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} — {cls.course}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={courseView?.id || ''}
              onChange={(e) => {
                const picked = builtInTemplates.find((t) => t.id === e.target.value);
                if (picked) {
                  setCourseView({
                    id: picked.id,
                    title: isEn && picked.titleEn ? picked.titleEn : picked.title,
                    courseName:
                      isEn && picked.courseNameEn ? picked.courseNameEn : picked.courseName,
                    language: picked.language,
                    releaseMode: 'all_at_once',
                    weeks: picked.weeks,
                  });
                }
              }}
              aria-label={isEn ? 'Choose university track template' : 'اختر قالب المقرر'}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] min-h-[44px]"
            >
              {builtInTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {isEn && t.titleEn ? t.titleEn : t.title}
                </option>
              ))}
            </select>
          )}

          {continueTarget && courseView && (
            <Link
              to={`/lesson/${courseView.language}/${continueTarget.id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm min-h-[44px] hover:brightness-105"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {isEn
                  ? `Continue (Week ${continueTarget.week})`
                  : `كمل من الأسبوع ${continueTarget.week}`}
              </span>
            </Link>
          )}
        </div>
      </section>

      {!user && (
        <div className="rounded-2xl px-4 py-3 bg-cyan-500/10 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="text-[var(--hc-text)] font-medium">
            {isEn
              ? 'Viewing template preview. Sign in to join your university class and sync weekly progress.'
              : 'أنت تتصفح قالب المقرر. سجّل دخولك للانضمام لفصلك الجامعي وحفظ تقدمك الأسبوعي.'}
          </span>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs shrink-0"
          >
            {isEn ? 'Sign in' : 'تسجيل الدخول'}
          </button>
        </div>
      )}

      {/* Status Row */}
      {courseView && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center gap-3.5">
            {langMeta && (
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${langMeta.color}20`, color: langMeta.color }}
              >
                <LanguageIcon iconName={langMeta.icon} className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Current Week' : 'الأسبوع الحالي'}
              </p>
              <p className="text-base font-black text-[var(--hc-text)] truncate">
                {isEn ? `Week ${currentWeekNum} of ${courseView.weeks.length}` : `الأسبوع ${currentWeekNum} من ${courseView.weeks.length}`}
              </p>
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Pace Status' : 'حالة التقدم في الخطة'}
              </p>
              <p
                className={`text-base font-black ${
                  completedLessonsBeforeCurrentWeek
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {completedLessonsBeforeCurrentWeek
                  ? isEn
                    ? 'On Track'
                    : 'ماشي على الخطة'
                  : isEn
                    ? 'Slightly Behind'
                    : 'متأخر قليلاً — كمل دروسك'}
              </p>
            </div>
            <CharacterAvatar
              who="student"
              mood={completedLessonsBeforeCurrentWeek ? 'proud' : 'thinking'}
              size={44}
            />
          </div>

          <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn ? 'Class Assignments' : 'الواجبات المرتبطة'}
              </p>
              <p className="text-base font-black text-[var(--hc-text)]">
                {upcomingDue.length > 0
                  ? isEn
                    ? `${upcomingDue.length} upcoming`
                    : `${upcomingDue.length} واجبات قادمة`
                  : isEn
                    ? 'No pending deadlines'
                    : 'لا توجد مواعيد قريبة'}
              </p>
            </div>
            <Link
              to="/assignments"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)] shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>{isEn ? 'Open' : 'واجباتي'}</span>
            </Link>
          </div>
        </div>
      )}

      {/* Join a Class Notice if not enrolled */}
      {!loading && enrolledClasses.length === 0 && (
        <div className="rounded-2xl p-4 bg-cyan-500/10 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[var(--hc-text)]">
            {isEn
              ? 'Have a class join code from your professor or TA? Join your university class to see custom syllabus releases and assignments.'
              : 'معاك كود انضمام من الدكتور أو المعيد؟ انضم لفصل جامعتك عشان تشوف خطة المقرر المخصصة والواجبات.'}
          </p>
          <Link
            to="/join"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-bold text-xs shrink-0"
          >
            <span>{isEn ? 'Join a Class' : 'انضم لفصل'}</span>
            <ForwardArrow className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* 14-Week Timeline */}
      {courseView && (
        <div className="space-y-3">
          {courseView.weeks.map((wk) => {
            const unlocked = computeWeekUnlocked(
              wk.week,
              courseView.releaseMode,
              courseView.startDate,
              courseView.unlockedWeeks,
            );
            const allLessonsDone =
              wk.lessonIds.length > 0 && wk.lessonIds.every((id) => completedSet.has(id));
            const allArenaDone =
              wk.arenaTaskIds.length > 0 && wk.arenaTaskIds.every((id) => solvedArenaSet.has(id));
            const isWeekDone =
              (wk.lessonIds.length > 0 || wk.arenaTaskIds.length > 0) &&
              (wk.lessonIds.length === 0 || allLessonsDone) &&
              (wk.arenaTaskIds.length === 0 || allArenaDone);
            const isCurrent = wk.week === currentWeekNum;

            return (
              <article
                key={wk.week}
                className={`rounded-2xl p-5 border transition-all ${
                  isCurrent
                    ? 'bg-[var(--hc-surface)] hc-gradient-border'
                    : 'bg-[var(--hc-surface)]/80 border-[var(--hc-border)]'
                } ${!unlocked ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-mono font-extrabold px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{isEn ? `Week ${wk.week}` : `الأسبوع ${wk.week}`}</span>
                      </span>
                      {isCurrent && (
                        <span className="text-xs font-extrabold text-violet-700 dark:text-violet-300">
                          {isEn ? '• Active Week' : '• الأسبوع الحالي'}
                        </span>
                      )}
                      {isWeekDone && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Completed' : 'مكتمل'}</span>
                        </span>
                      )}
                      {!unlocked && (
                        <span className="inline-flex items-center gap-1 text-[var(--hc-muted)] font-bold">
                          <Lock className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Scheduled release' : 'يُفتح لاحقاً'}</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-base sm:text-lg font-black text-[var(--hc-text)]">
                      {isEn && wk.titleEn ? wk.titleEn : wk.title}
                    </h2>

                    {wk.lectureNotes && (
                      <p className="text-xs text-[var(--hc-muted)] leading-relaxed">
                        {wk.lectureNotes}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {wk.topics.map((tp) => (
                        <span
                          key={tp}
                          dir="ltr"
                          className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--hc-surface-2)] text-[var(--hc-muted)]"
                        >
                          {tp}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Week Action Links */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {wk.lessonIds.map((lid) => {
                      const done = completedSet.has(lid);
                      return unlocked ? (
                        <Link
                          key={lid}
                          to={`/lesson/${courseView.language}/${lid}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold min-h-[40px] ${
                            done
                              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[var(--hc-surface-2)] border-[var(--hc-border)] text-[var(--hc-text)] hover:border-cyan-500/50'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{isEn ? `Lesson ${lid}` : `درس ${lid}`}</span>
                        </Link>
                      ) : (
                        <span
                          key={lid}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 text-xs font-bold text-[var(--hc-muted)]"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{lid}</span>
                        </span>
                      );
                    })}

                    {wk.arenaTaskIds.map((tid) => {
                      const solved = solvedArenaSet.has(tid);
                      return unlocked ? (
                        <Link
                          key={tid}
                          to={`/arena/${courseView.language}/${tid}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold min-h-[40px] ${
                            solved
                              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                              : 'bg-violet-500/12 border-violet-500/30 text-violet-700 dark:text-violet-300'
                          }`}
                        >
                          <Swords className="w-3.5 h-3.5" />
                          <span className="font-mono">{tid}</span>
                        </Link>
                      ) : null;
                    })}

                    {wk.quizId && unlocked && (
                      <Link
                        to={`/test/${courseView.language}/${wk.quizId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hc-gradient-bg font-bold text-xs min-h-[40px]"
                      >
                        <span>{isEn ? `Quiz L${wk.quizId}` : `اختبار م${wk.quizId}`}</span>
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
