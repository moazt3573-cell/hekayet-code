import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Megaphone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getArenaTasks,
  getCurriculum,
  getLanguages,
  getLessonsForLanguage,
} from '../../lib/curriculumLoader';
import {
  downloadCsvGradebook,
  downloadXlsxGradebook,
  triggerPrintableClassReport,
} from '../../lib/exportUtils';
import {
  createAssignment,
  createClassRoom,
  fetchClassAnnouncements,
  fetchClassAssignments,
  fetchClassMembers,
  fetchClassSubmissions,
  fetchTeacherClasses,
  overrideSubmissionGrade,
  postClassAnnouncement,
  regenerateClassJoinCode,
  removeClassMember,
  sendStudentNudge,
  updateClassRoomSettings,
} from '../../lib/teacherService';
import {
  duplicateTemplateToTeacherTrack,
  fetchTeacherOwnedTracks,
  fetchTrackByIdOrTemplate,
  getAllTrackTemplates,
  saveTeacherTrack,
} from '../../lib/tracksService';
import {
  AssignmentDoc,
  AssignmentKind,
  ClassAnnouncementDoc,
  ClassMemberDoc,
  ClassRoomDoc,
  LatePolicy,
  SubmissionDoc,
  TeacherTrackDoc,
} from '../../types/academic';
import { CodeTestCase, TrackWeek } from '../../types/curriculum';
import { LanguageId } from '../../types/user';

type TeachTab = 'analytics' | 'students' | 'assignments' | 'announcements' | 'tracks';

function computeLineDiff(
  prevCode: string,
  nextCode: string,
): Array<{ type: 'same' | 'add' | 'del'; text: string }> {
  const prevLines = prevCode.split('\n');
  const nextLines = nextCode.split('\n');
  const maxLen = Math.max(prevLines.length, nextLines.length);
  const diff: Array<{ type: 'same' | 'add' | 'del'; text: string }> = [];
  for (let i = 0; i < maxLen; i++) {
    const a = prevLines[i];
    const b = nextLines[i];
    if (a === b && a !== undefined) {
      diff.push({ type: 'same', text: a });
    } else {
      if (a !== undefined) diff.push({ type: 'del', text: a });
      if (b !== undefined) diff.push({ type: 'add', text: b });
    }
  }
  return diff;
}

export function TeacherDashboardPage() {
  const { user, progress, isTeacherOrAdmin, settings } = useApp();
  const isEn = settings.locale === 'en';
  const availableLanguages = useMemo(
    () => getLanguages().filter((l) => l.status === 'active'),
    [],
  );
  const trackTemplates = useMemo(() => getAllTrackTemplates(), []);

  const [classes, setClasses] = useState<ClassRoomDoc[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [members, setMembers] = useState<ClassMemberDoc[]>([]);
  const [assignments, setAssignments] = useState<AssignmentDoc[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);
  const [announcements, setAnnouncements] = useState<ClassAnnouncementDoc[]>([]);
  const [ownedTracks, setOwnedTracks] = useState<TeacherTrackDoc[]>([]);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const [tab, setTab] = useState<TeachTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [classLoading, setClassLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Create class modal
  const [showNewClass, setShowNewClass] = useState(false);
  const [clsName, setClsName] = useState('');
  const [clsCourse, setClsCourse] = useState('');
  const [clsUni, setClsUni] = useState(progress?.university || '');
  const [clsSem, setClsSem] = useState('خريف 2026');
  const [clsLang, setClsLang] = useState<LanguageId>('python');
  const [clsTrackId, setClsTrackId] = useState<string>('cs101-python');
  const [creatingClass, setCreatingClass] = useState(false);

  // Student search & drawer
  const [studentQuery, setStudentQuery] = useState('');
  const [drawerStudent, setDrawerStudent] = useState<ClassMemberDoc | null>(null);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { score: string; comment: string }>>({});
  const [savingGradeId, setSavingGradeId] = useState<string | null>(null);

  // Nudge modal
  const [nudgeTarget, setNudgeTarget] = useState<ClassMemberDoc | null>(null);
  const [nudgeTitle, setNudgeTitle] = useState('');
  const [nudgeBody, setNudgeBody] = useState('');
  const [sendingNudge, setSendingNudge] = useState(false);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  // Assignment builder modal
  const [showNewAsg, setShowNewAsg] = useState(false);
  const [asgKind, setAsgKind] = useState<AssignmentKind>('custom_task');
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDesc, setAsgDesc] = useState('');
  const [asgRefId, setAsgRefId] = useState('1.1');
  const [asgDueDate, setAsgDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
  );
  const [asgMaxAttempts, setAsgMaxAttempts] = useState(5);
  const [asgLatePolicy, setAsgLatePolicy] = useState<LatePolicy>('allow_late');
  const [asgShowSolution, setAsgShowSolution] = useState(true);
  const [asgTargetAll, setAsgTargetAll] = useState(true);
  const [asgSelectedStudents, setAsgSelectedStudents] = useState<string[]>([]);
  // Custom task fields
  const [ctStatement, setCtStatement] = useState('');
  const [ctStarter, setCtStarter] = useState('# اكتب الحل هنا\n');
  const [ctSolution, setCtSolution] = useState('');
  const [ctDifficulty, setCtDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [ctHintsRaw, setCtHintsRaw] = useState('');
  const [ctTests, setCtTests] = useState<CodeTestCase[]>([
    { stdin: '', expectedStdout: '', description: 'Test 1' },
  ]);
  // Exam fields
  const [exDurationMin, setExDurationMin] = useState(30);
  const [exShuffle, setExShuffle] = useState(true);
  const [exDisableCopyPaste, setExDisableCopyPaste] = useState(false);
  const [exLogTabSwitches, setExLogTabSwitches] = useState(true);
  const [creatingAsg, setCreatingAsg] = useState(false);

  // Track Editor state
  const [editingTrack, setEditingTrack] = useState<TeacherTrackDoc | null>(null);
  const [savingTrack, setSavingTrack] = useState(false);
  const [weekLessonDraft, setWeekLessonDraft] = useState<Record<number, string>>({});
  const [weekArenaDraft, setWeekArenaDraft] = useState<Record<number, string>>({});

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? classes[0] ?? null,
    [classes, selectedClassId],
  );

  const loadTeacherOverview = useCallback(async () => {
    if (!user || !isTeacherOrAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [clsList, trkList] = await Promise.all([
        fetchTeacherClasses(user.uid),
        fetchTeacherOwnedTracks(user.uid),
      ]);
      setClasses(clsList);
      setOwnedTracks(trkList);
      if (clsList.length > 0) {
        setSelectedClassId((prev) =>
          prev && clsList.some((c) => c.id === prev) ? prev : clsList[0].id,
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user, isTeacherOrAdmin]);

  useEffect(() => {
    void loadTeacherOverview();
  }, [loadTeacherOverview]);

  const loadClassDetails = useCallback(async (cls: ClassRoomDoc | null) => {
    if (!cls) return;
    setClassLoading(true);
    try {
      const [mList, aList, sList, annList] = await Promise.all([
        fetchClassMembers(cls.id).catch(() => []),
        fetchClassAssignments(cls.id).catch(() => []),
        fetchClassSubmissions(cls.id).catch(() => []),
        fetchClassAnnouncements(cls.id).catch(() => []),
      ]);
      setMembers(mList);
      setAssignments(aList);
      setSubmissions(sList);
      setAnnouncements(annList);

      const inviteUrl = `${window.location.origin}/join/${cls.joinCode}`;
      QRCode.toDataURL(inviteUrl, { width: 190, margin: 1 })
        .then((url) => setQrDataUrl(url))
        .catch(() => setQrDataUrl(''));

      if (cls.trackId) {
        const trk = await fetchTrackByIdOrTemplate(cls.trackId);
        if (trk?.customDoc) {
          setEditingTrack(trk.customDoc);
        } else {
          setEditingTrack(null);
        }
      } else {
        setEditingTrack(null);
      }
    } finally {
      setClassLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeClass) {
      void loadClassDetails(activeClass);
    }
  }, [activeClass, loadClassDetails]);

  const classLangLessons = useMemo(
    () => getLessonsForLanguage(activeClass?.language || 'python'),
    [activeClass?.language],
  );
  const classLangCurriculum = useMemo(
    () => getCurriculum(activeClass?.language || 'python'),
    [activeClass?.language],
  );
  const classLangArena = useMemo(
    () => getArenaTasks(activeClass?.language || 'python'),
    [activeClass?.language],
  );

  // Analytics Computations
  const analytics = useMemo(() => {
    const totalStudents = members.length;
    const totalLessonsAvail = Math.max(1, classLangLessons.length);
    const completionRates = members.map((m) =>
      Math.min(100, Math.round(((m.summary?.completedLessonsCount || 0) / totalLessonsAvail) * 100)),
    );
    const avgCompletion =
      totalStudents > 0
        ? Math.round(completionRates.reduce((s, v) => s + v, 0) / totalStudents)
        : 0;

    const scoredStudents = members
      .map((m) => m.summary?.avgScore)
      .filter((v): v is number => typeof v === 'number');
    const subScores = submissions.map((s) => s.finalScore);
    const combinedScores = [...scoredStudents, ...subScores];
    const avgScore =
      combinedScores.length > 0
        ? Math.round(combinedScores.reduce((s, v) => s + v, 0) / combinedScores.length)
        : 0;

    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const activeThisWeek = members.filter(
      (m) => (m.summary?.lastActiveDate || '') >= sevenDaysAgo,
    ).length;

    // Score distribution buckets
    const buckets = [
      { label: '0–49%', count: 0, color: 'bg-rose-500' },
      { label: '50–69%', count: 0, color: 'bg-amber-500' },
      { label: '70–84%', count: 0, color: 'bg-cyan-500' },
      { label: '85–100%', count: 0, color: 'bg-emerald-500' },
    ];
    for (const sc of combinedScores) {
      if (sc < 50) buckets[0].count += 1;
      else if (sc < 70) buckets[1].count += 1;
      else if (sc < 85) buckets[2].count += 1;
      else buckets[3].count += 1;
    }
    const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

    // Concept Mastery & Top Errors across class
    const errorCounts = new Map<string, number>();
    for (const m of members) {
      for (const err of m.summary?.topErrors || []) {
        errorCounts.set(err.errorType, (errorCounts.get(err.errorType) || 0) + err.count);
      }
    }
    const topClassErrors = Array.from(errorCounts.entries())
      .map(([errorType, count]) => ({ errorType, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Hardest Assignments (lowest avg score / pass rate)
    const hardestAssignments = assignments
      .map((a) => {
        const subs = submissions.filter((s) => s.assignmentId === a.id);
        const avg =
          subs.length > 0
            ? Math.round(subs.reduce((sum, s) => sum + s.finalScore, 0) / subs.length)
            : null;
        return { assignment: a, count: subs.length, avg };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => (a.avg ?? 100) - (b.avg ?? 100))
      .slice(0, 4);

    // Needs Attention Struggle Detection
    const nowIso = new Date().toISOString();
    const attentionList: Array<{ member: ClassMemberDoc; reasons: string[] }> = [];
    for (const m of members) {
      const reasons: string[] = [];
      if ((m.summary?.lastActiveDate || '') < sevenDaysAgo) {
        reasons.push(isEn ? 'Inactive 7+ days' : 'غير نشط منذ 7+ أيام');
      }
      if (typeof m.summary?.avgScore === 'number' && m.summary.avgScore < 60) {
        reasons.push(isEn ? `Low avg (${m.summary.avgScore}%)` : `متوسط منخفض (${m.summary.avgScore}%)`);
      }
      const repErr = (m.summary?.topErrors || []).find((e) => e.count >= 3);
      if (repErr) {
        reasons.push(
          isEn
            ? `Repeating ${repErr.errorType} (${repErr.count}×)`
            : `تكرار ${repErr.errorType} (${repErr.count}×)`,
        );
      }
      if (m.summary?.stuckLessonId) {
        const lastCompleted = (m.summary.completedLessons || []).includes(m.summary.stuckLessonId);
        if (!lastCompleted) {
          reasons.push(
            isEn ? `In progress: ${m.summary.stuckLessonId}` : `متوقف عند درس ${m.summary.stuckLessonId}`,
          );
        }
      }
      const overdueMissed = assignments.some(
        (a) =>
          a.dueDate < nowIso &&
          (a.targetAll || (a.targetStudentIds || []).includes(m.uid)) &&
          !submissions.some((s) => s.assignmentId === a.id && s.studentUid === m.uid),
      );
      if (overdueMissed) {
        reasons.push(isEn ? 'Missed overdue assignment' : 'تأخر عن واجب');
      }

      if (reasons.length > 0) {
        attentionList.push({ member: m, reasons });
      }
    }

    return {
      totalStudents,
      avgCompletion,
      avgScore,
      activeThisWeek,
      buckets,
      maxBucket,
      topClassErrors,
      hardestAssignments,
      attentionList,
    };
  }, [members, classLangLessons.length, submissions, assignments, isEn]);

  const heatmapLessons = useMemo(() => classLangLessons.slice(0, 12), [classLangLessons]);

  const filteredMembers = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.studentCode || '').toLowerCase().includes(q),
    );
  }, [members, studentQuery]);

  if (!user || !isTeacherOrAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <GraduationCap className="w-12 h-12 text-[var(--hc-cyan)] mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'Instructor Dashboard' : 'لوحة الدكاترة والمعيدين'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'This area is reserved for approved university instructors and TAs.'
            : 'هذه اللوحة مخصصة لأعضاء هيئة التدريس والمعيدين المعتمدين.'}
        </p>
        <Link
          to="/teacher-apply"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm"
        >
          <span>{isEn ? 'Apply for Instructor Access' : 'التقديم كدكتور / معيد'}</span>
        </Link>
      </div>
    );
  }

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim() || !clsCourse.trim()) return;
    setCreatingClass(true);
    try {
      const created = await createClassRoom({
        ownerId: user.uid,
        ownerName: progress?.displayName || user.displayName || 'Instructor',
        name: clsName,
        course: clsCourse,
        university: clsUni,
        semester: clsSem,
        language: clsLang,
        trackId: clsTrackId,
      });
      setClasses((prev) => [created, ...prev]);
      setSelectedClassId(created.id);
      setShowNewClass(false);
      setClsName('');
      setClsCourse('');
      setStatusMsg(isEn ? 'Class created!' : 'تم إنشاء الشعبة بنجاح!');
    } finally {
      setCreatingClass(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (!activeClass) return;
    const newCode = await regenerateClassJoinCode(activeClass);
    setClasses((prev) =>
      prev.map((c) => (c.id === activeClass.id ? { ...c, joinCode: newCode } : c)),
    );
    setStatusMsg(isEn ? `New join code: ${newCode}` : `كود الانضمام الجديد: ${newCode}`);
  };

  const handleCopyInviteLink = () => {
    if (!activeClass) return;
    const url = `${window.location.origin}/join/${activeClass.joinCode}`;
    navigator.clipboard.writeText(url).catch(() => undefined);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleExportGradebook = (format: 'csv' | 'xlsx') => {
    if (!activeClass) return;
    const headers = [
      isEn ? 'Student Name' : 'اسم الطالب',
      isEn ? 'Student Code' : 'الكود الجامعي',
      isEn ? 'Level' : 'المستوى',
      isEn ? 'Completed Lessons' : 'الدروس المكتملة',
      isEn ? 'Total XP' : 'نقاط XP',
      isEn ? 'Avg Score %' : 'متوسط الدرجات %',
      isEn ? 'Streak' : 'الاستمرارية',
      ...assignments.map((a) => a.title),
    ];

    const rows = members.map((m) => {
      const asgScores = assignments.map((a) => {
        const sub = submissions.find((s) => s.assignmentId === a.id && s.studentUid === m.uid);
        return sub ? sub.finalScore : '-';
      });
      return [
        m.displayName,
        m.studentCode || '',
        m.summary?.level || 1,
        m.summary?.completedLessonsCount || 0,
        m.summary?.totalXp || 0,
        m.summary?.avgScore ?? '-',
        m.summary?.streak || 0,
        ...asgScores,
      ];
    });

    const baseName = `${activeClass.course.replace(/\s+/g, '_')}_gradebook`;
    if (format === 'csv') {
      downloadCsvGradebook(baseName, headers, rows);
    } else {
      downloadXlsxGradebook(baseName, activeClass.course, headers, rows);
    }
  };

  const handleRemoveMember = async (member: ClassMemberDoc) => {
    if (!activeClass) return;
    await removeClassMember(activeClass.id, member.uid);
    setMembers((prev) => prev.filter((m) => m.uid !== member.uid));
    if (drawerStudent?.uid === member.uid) setDrawerStudent(null);
    setStatusMsg(isEn ? 'Student removed from class.' : 'تمت إزالة الطالب من الشعبة.');
  };

  const handleSendNudge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !nudgeTarget || !nudgeTitle.trim() || !nudgeBody.trim()) return;
    setSendingNudge(true);
    try {
      await sendStudentNudge({
        classId: activeClass.id,
        className: activeClass.name,
        teacherId: user.uid,
        teacherName: progress?.displayName || user.displayName || 'Instructor',
        studentUid: nudgeTarget.uid,
        title: nudgeTitle,
        body: nudgeBody,
      });
      setNudgeTarget(null);
      setNudgeTitle('');
      setNudgeBody('');
      setStatusMsg(isEn ? 'Nudge sent to student notification bell.' : 'تم إرسال التنبيه لجرس إشعارات الطالب.');
    } finally {
      setSendingNudge(false);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !annTitle.trim() || !annBody.trim()) return;
    setPostingAnn(true);
    try {
      const created = await postClassAnnouncement({
        classId: activeClass.id,
        authorId: user.uid,
        authorName: progress?.displayName || user.displayName || 'Instructor',
        title: annTitle,
        body: annBody,
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle('');
      setAnnBody('');
    } finally {
      setPostingAnn(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !asgTitle.trim()) return;
    setCreatingAsg(true);
    try {
      const hints = ctHintsRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createAssignment({
        classId: activeClass.id,
        authorId: user.uid,
        title: asgTitle,
        description: asgDesc,
        kind: asgKind,
        language: activeClass.language,
        refId:
          asgKind === 'lesson' || asgKind === 'level_test' || asgKind === 'arena_task'
            ? asgRefId
            : undefined,
        customTask:
          asgKind === 'custom_task' || asgKind === 'exam'
            ? {
                title: asgTitle,
                statement: ctStatement || asgDesc || asgTitle,
                starterCode: ctStarter,
                solutionCode: ctSolution,
                tests: ctTests.filter((t) => (t.expectedStdout || '').trim().length > 0),
                difficulty: ctDifficulty,
                hints: hints.length > 0 ? hints : ['راجع صياغة الكود واختبر المدخلات.'],
              }
            : null,
        examConfig:
          asgKind === 'exam'
            ? {
                durationMin: Math.max(5, Math.min(180, exDurationMin)),
                shuffleQuestions: exShuffle,
                disableCopyPaste: exDisableCopyPaste,
                logTabSwitches: exLogTabSwitches,
              }
            : null,
        targetAll: asgTargetAll,
        targetStudentIds: asgTargetAll ? [] : asgSelectedStudents,
        dueDate: new Date(asgDueDate).toISOString(),
        maxAttempts: Math.max(1, asgMaxAttempts),
        latePolicy: asgLatePolicy,
        showSolutionAfterDue: asgShowSolution,
      });

      setAssignments((prev) => [...prev, created]);
      setShowNewAsg(false);
      setAsgTitle('');
      setAsgDesc('');
      setCtStatement('');
      setStatusMsg(isEn ? 'Assignment published!' : 'تم نشر الواجب للشعبة!');
    } finally {
      setCreatingAsg(false);
    }
  };

  const handleOverrideGrade = async (sub: SubmissionDoc) => {
    const entry = gradeInputs[sub.id];
    const scoreNum = Number(entry?.score ?? sub.finalScore);
    if (Number.isNaN(scoreNum)) return;
    setSavingGradeId(sub.id);
    try {
      await overrideSubmissionGrade({
        submissionId: sub.id,
        overrideScore: scoreNum,
        teacherComment: entry?.comment ?? sub.teacherComment ?? '',
      });
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === sub.id
            ? {
                ...s,
                overrideScore: Math.max(0, Math.min(100, Math.round(scoreNum))),
                finalScore: Math.max(0, Math.min(100, Math.round(scoreNum))),
                teacherComment: entry?.comment ?? s.teacherComment,
                status: 'graded',
              }
            : s,
        ),
      );
      setStatusMsg(isEn ? 'Grade saved!' : 'تم حفظ الدرجة والتعليق.');
    } finally {
      setSavingGradeId(null);
    }
  };

  const handleDuplicateTemplateForClass = async (templateId: string) => {
    if (!activeClass) return;
    const tpl = trackTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    const custom = await duplicateTemplateToTeacherTrack(
      tpl,
      user.uid,
      `${tpl.title} — ${activeClass.course}`,
    );
    setOwnedTracks((prev) => [custom, ...prev]);
    setEditingTrack(custom);
    await updateClassRoomSettings(activeClass.id, { trackId: custom.id });
    setClasses((prev) =>
      prev.map((c) => (c.id === activeClass.id ? { ...c, trackId: custom.id } : c)),
    );
    setStatusMsg(
      isEn
        ? 'Course track cloned & linked to class! Edit weeks below.'
        : 'تم نسخ الخطة وربطها بالشعبة! يمكنك تعديل الأسابيع أدناه.',
    );
  };

  const handleAttachTrackId = async (trackId: string) => {
    if (!activeClass) return;
    await updateClassRoomSettings(activeClass.id, { trackId });
    setClasses((prev) =>
      prev.map((c) => (c.id === activeClass.id ? { ...c, trackId } : c)),
    );
    const trk = await fetchTrackByIdOrTemplate(trackId);
    setEditingTrack(trk?.customDoc ?? null);
  };

  const handleUpdateWeek = (idx: number, patch: Partial<TrackWeek>) => {
    if (!editingTrack) return;
    setEditingTrack({
      ...editingTrack,
      weeks: editingTrack.weeks.map((w, i) => (i === idx ? { ...w, ...patch } : w)),
    });
  };

  const handleMoveWeek = (idx: number, dir: -1 | 1) => {
    if (!editingTrack) return;
    const target = idx + dir;
    if (target < 0 || target >= editingTrack.weeks.length) return;
    const copy = [...editingTrack.weeks];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    const renumbered = copy.map((w, i) => ({ ...w, week: i + 1 }));
    setEditingTrack({ ...editingTrack, weeks: renumbered });
  };

  const handleSaveTrack = async () => {
    if (!editingTrack) return;
    setSavingTrack(true);
    try {
      await saveTeacherTrack(editingTrack);
      setOwnedTracks((prev) => prev.map((t) => (t.id === editingTrack.id ? editingTrack : t)));
      setStatusMsg(isEn ? 'Track syllabus saved!' : 'تم حفظ تعديلات المقرر الدراسي!');
    } finally {
      setSavingTrack(false);
    }
  };

  const drawerSubmissions = drawerStudent
    ? submissions.filter((s) => s.studentUid === drawerStudent.uid)
    : [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header + Class Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)] flex items-center gap-2.5">
            <GraduationCap className="w-7 h-7 text-[var(--hc-cyan)]" />
            <span>{isEn ? 'Instructor Dashboard' : 'لوحة الدكاترة والمعيدين'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-[var(--hc-muted)] mt-1">
            {isEn
              ? 'Manage university sections, custom assignments, struggle alerts, and 14-week syllabi.'
              : 'إدارة الشعب الجامعية، الواجبات المخصصة، اكتشاف المتعثرين، وخطط الـ 14 أسبوع.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {classes.length > 0 && (
            <select
              value={activeClass?.id || ''}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.course})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setShowNewClass(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Class' : 'شعبة جديدة'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl px-4 py-2.5 bg-emerald-500/12 border border-emerald-500/35 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl p-10 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center text-sm text-[var(--hc-muted)]">
          {isEn ? 'Loading classes...' : 'جاري تحميل الشعب...'}
        </div>
      ) : !activeClass ? (
        <div className="rounded-2xl p-10 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center space-y-4">
          <Users className="w-10 h-10 text-[var(--hc-cyan)] mx-auto" />
          <h2 className="text-lg font-black text-[var(--hc-text)]">
            {isEn ? 'Create your first university section' : 'أنشئ أول شعبة جامعية لك'}
          </h2>
          <p className="text-xs text-[var(--hc-muted)] max-w-md mx-auto">
            {isEn
              ? 'Each class gets a unique join code, QR invite, 14-week course track, and student consent analytics.'
              : 'كل شعبة تحصل على كود انضمام فريد ورابط وQR ومقرر 14 أسبوع وتحليلات بموافقة الطالب.'}
          </p>
          <button
            type="button"
            onClick={() => setShowNewClass(true)}
            className="px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
          >
            {isEn ? 'Create Class' : 'إنشاء شعبة الآن'}
          </button>
        </div>
      ) : (
        <>
          {/* Class Invite Banner + QR */}
          <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--hc-muted)]">
                <span className="text-[var(--hc-cyan)]">{activeClass.course}</span>
                {activeClass.university && <span>· {activeClass.university}</span>}
                {activeClass.semester && <span>· {activeClass.semester}</span>}
              </div>
              <h2 className="text-lg font-black text-[var(--hc-text)]">{activeClass.name}</h2>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'Join Code:' : 'كود الانضمام:'}
                </span>
                <code
                  dir="ltr"
                  className="px-3 py-1 rounded-lg bg-[var(--hc-surface-2)] font-mono font-black text-sm text-[var(--hc-cyan)] tracking-widest"
                >
                  {activeClass.joinCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedCode ? (isEn ? 'Copied!' : 'تم النسخ!') : isEn ? 'Copy Link' : 'نسخ الرابط'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateCode}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Regenerate' : 'تغيير الكود'}</span>
                </button>
              </div>
            </div>

            {qrDataUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white text-slate-900 border border-[var(--hc-border)]">
                <img src={qrDataUrl} alt="Class Invite QR" className="w-20 h-20 rounded" />
                <div className="text-[10px] font-bold max-w-[110px] space-y-1">
                  <QrCode className="w-4 h-4 text-cyan-600" />
                  <p>{isEn ? 'Scan to join class with consent' : 'امسح الكود للانضمام للشعبة'}</p>
                </div>
              </div>
            )}
          </section>

          {/* Sub-Tabs Navigation */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['analytics', BarChart3, isEn ? 'Analytics & Struggle' : 'التحليلات والمتعثرون'],
                ['students', Users, isEn ? `Students (${members.length})` : `الطلاب (${members.length})`],
                ['assignments', ClipboardList, isEn ? `Assignments (${assignments.length})` : `الواجبات (${assignments.length})`],
                ['announcements', Megaphone, isEn ? 'Announcements' : 'الإعلانات'],
                ['tracks', BookOpen, isEn ? '14-Week Track' : 'المقرر الدراسي'],
              ] as const
            ).map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold border transition-all ${
                  tab === key
                    ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-cyan)]'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {classLoading ? (
            <div className="rounded-2xl p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center text-xs text-[var(--hc-muted)]">
              {isEn ? 'Refreshing class data...' : 'جاري تحديث بيانات الشعبة...'}
            </div>
          ) : tab === 'analytics' ? (
            <div className="space-y-6">
              {/* Export Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? 'Class Health & Gradebook Exports' : 'صحة الشعبة وتصدير الدرجات'}
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportGradebook('csv')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold hover:border-[var(--hc-cyan)]"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportGradebook('xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold hover:border-emerald-500"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={triggerPrintableClassReport}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold hover:border-[var(--hc-violet)]"
                  >
                    <Printer className="w-3.5 h-3.5 text-[var(--hc-violet)]" />
                    <span>{isEn ? 'Print / PDF' : 'طباعة / PDF'}</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)]">
                  <p className="text-[11px] font-bold text-[var(--hc-muted)]">
                    {isEn ? 'Consented Students' : 'الطلاب المنضمون'}
                  </p>
                  <p className="text-2xl font-black text-[var(--hc-cyan)] mt-1 tabular-nums">
                    {analytics.totalStudents}
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)]">
                  <p className="text-[11px] font-bold text-[var(--hc-muted)]">
                    {isEn ? 'Avg Completion' : 'متوسط الإنجاز'}
                  </p>
                  <p className="text-2xl font-black text-emerald-500 mt-1 tabular-nums">
                    {analytics.avgCompletion}%
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)]">
                  <p className="text-[11px] font-bold text-[var(--hc-muted)]">
                    {isEn ? 'Avg Assessment Score' : 'متوسط الدرجات'}
                  </p>
                  <p className="text-2xl font-black text-[var(--hc-violet)] mt-1 tabular-nums">
                    {analytics.avgScore}%
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)]">
                  <p className="text-[11px] font-bold text-[var(--hc-muted)]">
                    {isEn ? 'Active This Week' : 'نشطون هذا الأسبوع'}
                  </p>
                  <p className="text-2xl font-black text-amber-500 mt-1 tabular-nums">
                    {analytics.activeThisWeek}
                  </p>
                </div>
              </div>

              {/* Needs Attention Struggle Auto-Flags */}
              <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-amber-500/35 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-amber-700 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span>
                      {isEn
                        ? `Needs Attention (${analytics.attentionList.length})`
                        : `طلاب يحتاجون متابعة (${analytics.attentionList.length})`}
                    </span>
                  </h3>
                </div>

                {analytics.attentionList.length === 0 ? (
                  <p className="text-xs text-[var(--hc-muted)]">
                    {isEn
                      ? 'All enrolled students are on pace with no struggle alerts.'
                      : 'ممتاز! جميع الطلاب يسيرون بمعدل جيد حالياً.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analytics.attentionList.map(({ member, reasons }) => (
                      <div
                        key={member.uid}
                        className="rounded-xl p-3.5 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setDrawerStudent(member)}
                            className="text-xs font-black text-[var(--hc-text)] hover:text-[var(--hc-cyan)]"
                          >
                            {member.displayName}
                          </button>
                          <div className="flex flex-wrap gap-1.5">
                            {reasons.map((r, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNudgeTarget(member);
                            setNudgeTitle(
                              isEn ? 'Quick check-in from your instructor' : 'متابعة سريعة من دكتور المادة',
                            );
                            setNudgeBody(
                              isEn
                                ? 'We noticed you might need a hand on the recent lessons. Try reviewing your Mistake Notebook or reach out during office hours!'
                                : 'لاحظنا إنك متوقف عند جزئية معينة — جرّب مراجعة دفتر الأخطاء أو تواصل معنا في الساعات المكتبية.',
                            );
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--hc-cyan)]/15 text-[var(--hc-cyan)] text-xs font-extrabold hover:bg-[var(--hc-cyan)]/25"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Send Nudge' : 'أرسل تنبيه'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Score Distribution + Concept Errors + Hardest Assignments */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Score Distribution */}
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
                  <h3 className="text-xs font-black text-[var(--hc-text)]">
                    {isEn ? 'Score Distribution' : 'توزيع الدرجات'}
                  </h3>
                  <div className="space-y-3">
                    {analytics.buckets.map((b) => (
                      <div key={b.label} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-bold text-[var(--hc-muted)]">
                          <span dir="ltr">{b.label}</span>
                          <span className="tabular-nums">{b.count}</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[var(--hc-surface-2)] overflow-hidden">
                          <div
                            className={`h-full ${b.color}`}
                            style={{ width: `${Math.round((b.count / analytics.maxBucket) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Concept Mastery / Frequent Class Errors */}
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <h3 className="text-xs font-black text-[var(--hc-text)]">
                    {isEn ? 'Top Class Friction Errors' : 'أكثر الأخطاء شيوعاً في الشعبة'}
                  </h3>
                  {analytics.topClassErrors.length === 0 ? (
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn ? 'No frequent error data synced yet.' : 'لا توجد أخطاء متكررة مسجلة بعد.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {analytics.topClassErrors.map((e) => (
                        <div
                          key={e.errorType}
                          className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[var(--hc-surface-2)]"
                        >
                          <code dir="ltr" className="font-mono font-bold text-rose-500">
                            {e.errorType}
                          </code>
                          <span className="font-bold text-[var(--hc-muted)] tabular-nums">
                            {e.count}×
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Hardest Assignments */}
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <h3 className="text-xs font-black text-[var(--hc-text)]">
                    {isEn ? 'Hardest Assignments' : 'أصعب الواجبات حسب الدرجات'}
                  </h3>
                  {analytics.hardestAssignments.length === 0 ? (
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn ? 'No graded submissions yet.' : 'لا توجد تسليمات مصححة بعد.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {analytics.hardestAssignments.map(({ assignment, count, avg }) => (
                        <div
                          key={assignment.id}
                          className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--hc-surface-2)]"
                        >
                          <span className="font-bold text-[var(--hc-text)] truncate">
                            {assignment.title}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-amber-500 shrink-0">
                            {avg}% ({count})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Students × Lessons Heatmap */}
              <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? 'Students × Lessons Completion Heatmap' : 'خريطة إنجاز الطلاب عبر الدروس'}
                </h3>
                {members.length === 0 ? (
                  <p className="text-xs text-[var(--hc-muted)]">
                    {isEn ? 'Share the join code above so students can enroll.' : 'شارك كود الانضمام مع طلابك ليظهر تقدمهم هنا.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="text-[var(--hc-muted)] border-b border-[var(--hc-border)]">
                          <th className="py-2 px-2 text-start font-bold">
                            {isEn ? 'Student' : 'الطالب'}
                          </th>
                          {heatmapLessons.map((l) => (
                            <th key={l.id} className="py-2 px-1 text-center font-mono text-[10px]">
                              {l.id}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((m) => {
                          const completed = new Set(m.summary?.completedLessons || []);
                          return (
                            <tr
                              key={m.uid}
                              className="border-b border-[var(--hc-border)]/50 hover:bg-[var(--hc-surface-2)]/60"
                            >
                              <td className="py-2 px-2 font-bold text-[var(--hc-text)] whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setDrawerStudent(m)}
                                  className="hover:text-[var(--hc-cyan)]"
                                >
                                  {m.displayName}
                                </button>
                              </td>
                              {heatmapLessons.map((l) => {
                                const done = completed.has(l.id);
                                const active = m.summary?.stuckLessonId === l.id && !done;
                                return (
                                  <td key={l.id} className="py-1.5 px-1 text-center">
                                    <span
                                      title={`${l.id}: ${l.title}`}
                                      className={`inline-block w-5 h-5 rounded-md ${
                                        done
                                          ? 'bg-emerald-500/80'
                                          : active
                                          ? 'bg-amber-500/60'
                                          : 'bg-[var(--hc-surface-2)]'
                                      }`}
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : tab === 'students' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder={isEn ? 'Search student name or code...' : 'ابحث باسم الطالب أو الكود الجامعي...'}
                  className="w-full sm:w-80 px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMembers.map((m) => (
                  <div
                    key={m.uid}
                    className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setDrawerStudent(m)}
                        className="text-sm font-black text-[var(--hc-text)] hover:text-[var(--hc-cyan)] truncate block"
                      >
                        {m.displayName}
                      </button>
                      <p className="text-[11px] text-[var(--hc-muted)] tabular-nums">
                        {m.studentCode ? `#${m.studentCode} · ` : ''}
                        Lv.{m.summary?.level || 1} · {m.summary?.completedLessonsCount || 0}{' '}
                        {isEn ? 'lessons' : 'دروس'} · {m.summary?.totalXp || 0} XP
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDrawerStudent(m)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-cyan)]"
                      >
                        {isEn ? 'Details' : 'التفاصيل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m)}
                        title={isEn ? 'Remove student' : 'إزالة الطالب'}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : tab === 'assignments' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? 'Class Assignments & Exams' : 'الواجبات والاختبارات المجدولة'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewAsg(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isEn ? 'Create Assignment / Exam' : 'إنشاء واجب أو اختبار'}</span>
                </button>
              </div>

              {assignments.length === 0 ? (
                <div className="rounded-2xl p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center text-xs text-[var(--hc-muted)]">
                  {isEn ? 'No assignments created for this class yet.' : 'لم يتم نشر أي واجبات لهذه الشعبة بعد.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {assignments.map((a) => {
                    const subCount = submissions.filter((s) => s.assignmentId === a.id).length;
                    return (
                      <div
                        key={a.id}
                        className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-[var(--hc-cyan)] text-[10px] font-extrabold uppercase">
                              {a.kind}
                            </span>
                            <h4 className="text-sm font-black text-[var(--hc-text)]">{a.title}</h4>
                          </div>
                          <p className="text-xs text-[var(--hc-muted)]">
                            {isEn ? 'Due:' : 'الموعد النهائي:'}{' '}
                            {new Date(a.dueDate).toLocaleString(isEn ? 'en-US' : 'ar-EG')} ·{' '}
                            {a.maxAttempts} {isEn ? 'attempts' : 'محاولات'}
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-lg bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)]">
                          {subCount} / {members.length} {isEn ? 'submitted' : 'تسليم'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === 'announcements' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handlePostAnnouncement}
                className="lg:col-span-5 rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3 h-fit"
              >
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? 'Post Class Announcement' : 'نشر إعلان للشعبة'}
                </h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder={isEn ? 'Announcement title' : 'عنوان الإعلان'}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
                <textarea
                  rows={4}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder={isEn ? 'Write details for students...' : 'اكتب نص الإعلان أو تعليمات السكشن...'}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
                <button
                  type="submit"
                  disabled={postingAnn}
                  className="w-full py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
                >
                  {postingAnn ? (isEn ? 'Posting...' : 'جاري النشر...') : isEn ? 'Publish Announcement' : 'نشر الإعلان'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {announcements.length === 0 ? (
                  <div className="rounded-2xl p-8 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-center text-xs text-[var(--hc-muted)]">
                    {isEn ? 'No announcements posted yet.' : 'لا توجد إعلانات منشورة بعد.'}
                  </div>
                ) : (
                  announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-1.5"
                    >
                      <h4 className="text-sm font-black text-[var(--hc-text)]">{ann.title}</h4>
                      <p className="text-xs text-[var(--hc-muted)] whitespace-pre-line">{ann.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* Tab: 14-Week Course Track Editor */
            <div className="space-y-5">
              <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-[var(--hc-text)]">
                      {isEn ? 'Attach or Customize a 14-Week Track' : 'ربط أو تخصيص خطة الـ 14 أسبوع'}
                    </h3>
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn
                        ? 'Select a built-in template or clone one to customize topics, pacing, and weekly unlocks.'
                        : 'اختر خطة جاهزة أو انسخها لتعديل الأسابيع والدروس وإتاحة الأسابيع تدريجياً.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={activeClass.trackId || ''}
                      onChange={(e) => handleAttachTrackId(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
                    >
                      <option value="">{isEn ? '— Select Track —' : '— اختر مقرر —'}</option>
                      {trackTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.courseName})
                        </option>
                      ))}
                      {ownedTracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          ★ {t.title}
                        </option>
                      ))}
                    </select>

                    {!editingTrack && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDuplicateTemplateForClass(
                            activeClass.trackId &&
                              trackTemplates.some((t) => t.id === activeClass.trackId)
                              ? activeClass.trackId
                              : trackTemplates[0]?.id || 'cs101-python',
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Clone & Customize' : 'انسخ وخصّص الخطة'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {editingTrack && (
                <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-cyan)]/40 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-[220px]">
                      <input
                        type="text"
                        value={editingTrack.title}
                        onChange={(e) =>
                          setEditingTrack({ ...editingTrack, title: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm font-black text-[var(--hc-text)]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={editingTrack.releaseMode}
                        onChange={(e) =>
                          setEditingTrack({
                            ...editingTrack,
                            releaseMode: e.target.value as 'all_at_once' | 'weekly',
                          })
                        }
                        className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
                      >
                        <option value="all_at_once">
                          {isEn ? 'Release: All Weeks Open' : 'الإتاحة: كل الأسابيع مفتوحة'}
                        </option>
                        <option value="weekly">
                          {isEn ? 'Release: Weekly Unlock' : 'الإتاحة: أسبوعياً بالتدريج'}
                        </option>
                      </select>

                      <button
                        type="button"
                        onClick={handleSaveTrack}
                        disabled={savingTrack}
                        className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
                      >
                        {savingTrack
                          ? isEn
                            ? 'Saving...'
                            : 'جاري الحفظ...'
                          : isEn
                          ? 'Save Track'
                          : 'حفظ المقرر'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {editingTrack.weeks.map((wk, idx) => {
                      const isManuallyUnlocked = (editingTrack.unlockedWeeks || []).includes(
                        wk.week,
                      );
                      return (
                        <div
                          key={wk.week}
                          className="rounded-xl p-4 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                              <span className="px-2.5 py-1 rounded-lg bg-[var(--hc-surface)] text-xs font-black text-[var(--hc-cyan)]">
                                {isEn ? `W${wk.week}` : `أسبوع ${wk.week}`}
                              </span>
                              <input
                                type="text"
                                value={wk.title}
                                onChange={(e) => handleUpdateWeek(idx, { title: e.target.value })}
                                className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
                              />
                            </div>

                            <div className="flex items-center gap-1.5">
                              {editingTrack.releaseMode === 'weekly' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const current = new Set(editingTrack.unlockedWeeks || []);
                                    if (current.has(wk.week)) current.delete(wk.week);
                                    else current.add(wk.week);
                                    setEditingTrack({
                                      ...editingTrack,
                                      unlockedWeeks: Array.from(current),
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                    isManuallyUnlocked
                                      ? 'bg-emerald-500/20 text-emerald-500'
                                      : 'bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                                  }`}
                                >
                                  {isManuallyUnlocked
                                    ? isEn
                                      ? 'Unlocked'
                                      : 'مفتوح'
                                    : isEn
                                    ? 'Locked'
                                    : 'مقفل'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleMoveWeek(idx, -1)}
                                disabled={idx === 0}
                                className="p-1.5 rounded-lg bg-[var(--hc-surface)] disabled:opacity-30"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveWeek(idx, 1)}
                                disabled={idx === editingTrack.weeks.length - 1}
                                className="p-1.5 rounded-lg bg-[var(--hc-surface)] disabled:opacity-30"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={wk.lectureNotes || ''}
                            onChange={(e) => handleUpdateWeek(idx, { lectureNotes: e.target.value })}
                            placeholder={isEn ? 'Lecture notes / syllabus summary...' : 'ملاحظات المحاضرة أو ملخص الأسبوع...'}
                            className="w-full px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                          />

                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-bold text-[var(--hc-muted)]">
                              {isEn ? 'Lessons:' : 'الدروس:'}
                            </span>
                            {wk.lessonIds.map((lid) => (
                              <span
                                key={lid}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--hc-surface)] font-mono font-bold text-[var(--hc-cyan)]"
                              >
                                {lid}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWeek(idx, {
                                      lessonIds: wk.lessonIds.filter((x) => x !== lid),
                                    })
                                  }
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                            <select
                              value={weekLessonDraft[wk.week] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                if (!wk.lessonIds.includes(val)) {
                                  handleUpdateWeek(idx, { lessonIds: [...wk.lessonIds, val] });
                                }
                                setWeekLessonDraft((p) => ({ ...p, [wk.week]: '' }));
                              }}
                              className="px-2 py-1 rounded bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[11px]"
                            >
                              <option value="">{isEn ? '+ Add lesson' : '+ أضف درس'}</option>
                              {classLangLessons.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.id} — {l.title}
                                </option>
                              ))}
                            </select>

                            <span className="font-bold text-[var(--hc-muted)] ms-2">
                              {isEn ? 'Arena:' : 'تحديات:'}
                            </span>
                            {(wk.arenaTaskIds || []).map((aid) => (
                              <span
                                key={aid}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--hc-surface)] font-mono font-bold text-[var(--hc-violet)]"
                              >
                                {aid}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateWeek(idx, {
                                      arenaTaskIds: (wk.arenaTaskIds || []).filter((x) => x !== aid),
                                    })
                                  }
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                            <select
                              value={weekArenaDraft[wk.week] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                if (!(wk.arenaTaskIds || []).includes(val)) {
                                  handleUpdateWeek(idx, {
                                    arenaTaskIds: [...(wk.arenaTaskIds || []), val],
                                  });
                                }
                                setWeekArenaDraft((p) => ({ ...p, [wk.week]: '' }));
                              }}
                              className="px-2 py-1 rounded bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[11px]"
                            >
                              <option value="">{isEn ? '+ Add task' : '+ أضف تحدي'}</option>
                              {classLangArena.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.id} — {a.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Create Class Modal */}
      {showNewClass && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateClass}
            className="w-full max-w-lg rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[var(--hc-text)]">
                {isEn ? 'Create New Class Section' : 'إنشاء شعبة دراسية جديدة'}
              </h2>
              <button type="button" onClick={() => setShowNewClass(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder={isEn ? 'Section name (e.g. Group A)' : 'اسم الشعبة (مثلاً: مجموعة أ)'}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />
              <input
                type="text"
                required
                value={clsCourse}
                onChange={(e) => setClsCourse(e.target.value)}
                placeholder={isEn ? 'Course code (e.g. CS101)' : 'كود المادة (مثلاً: CS101)'}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />
              <input
                type="text"
                value={clsUni}
                onChange={(e) => setClsUni(e.target.value)}
                placeholder={isEn ? 'University' : 'الجامعة'}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />
              <input
                type="text"
                value={clsSem}
                onChange={(e) => setClsSem(e.target.value)}
                placeholder={isEn ? 'Semester' : 'الفصل الدراسي'}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />
              <select
                value={clsLang}
                onChange={(e) => setClsLang(e.target.value as LanguageId)}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              >
                {availableLanguages.map((l) => (
                  <option key={l.id} value={l.id}>
                    {isEn ? l.nameEn : l.nameAr}
                  </option>
                ))}
              </select>
              <select
                value={clsTrackId}
                onChange={(e) => setClsTrackId(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              >
                {trackTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingClass}
              className="w-full py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
            >
              {creatingClass ? (isEn ? 'Creating...' : 'جاري الإنشاء...') : isEn ? 'Create Class' : 'إنشاء الشعبة'}
            </button>
          </form>
        </div>
      )}

      {/* Create Assignment / Exam Modal */}
      {showNewAsg && activeClass && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateAssignment}
            className="w-full max-w-2xl rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[var(--hc-text)]">
                {isEn ? 'New Assignment or Exam' : 'إنشاء واجب أو اختبار'}
              </h2>
              <button type="button" onClick={() => setShowNewAsg(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={asgKind}
                onChange={(e) => setAsgKind(e.target.value as AssignmentKind)}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)]"
              >
                <option value="custom_task">{isEn ? 'Custom Coding Task' : 'مسألة برمجية مخصصة'}</option>
                <option value="exam">{isEn ? 'Timed Exam Mode' : 'اختبار مؤقت (Exam Mode)'}</option>
                <option value="lesson">{isEn ? 'Existing Lesson' : 'درس من المنهج'}</option>
                <option value="arena_task">{isEn ? 'Arena Challenge' : 'تحدي من الساحة'}</option>
                <option value="level_test">{isEn ? 'Level Test' : 'اختبار مستوى'}</option>
              </select>

              <input
                type="text"
                required
                value={asgTitle}
                onChange={(e) => setAsgTitle(e.target.value)}
                placeholder={isEn ? 'Assignment title' : 'عنوان الواجب'}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />

              <input
                type="datetime-local"
                value={asgDueDate}
                onChange={(e) => setAsgDueDate(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={asgMaxAttempts}
                  onChange={(e) => setAsgMaxAttempts(Number(e.target.value))}
                  placeholder={isEn ? 'Max attempts' : 'عدد المحاولات'}
                  className="px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
                <select
                  value={asgLatePolicy}
                  onChange={(e) => setAsgLatePolicy(e.target.value as LatePolicy)}
                  className="px-2 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                >
                  <option value="allow_late">{isEn ? 'Allow late' : 'مسموح بالتأخير'}</option>
                  <option value="penalty_20">{isEn ? '-20% late penalty' : 'خصم 20% للتأخير'}</option>
                  <option value="no_late">{isEn ? 'Lock after due' : 'إغلاق بعد الموعد'}</option>
                </select>
              </div>
            </div>

            {(asgKind === 'lesson' || asgKind === 'arena_task' || asgKind === 'level_test') && (
              <select
                value={asgRefId}
                onChange={(e) => setAsgRefId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
              >
                {asgKind === 'lesson' &&
                  classLangLessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id} — {l.title}
                    </option>
                  ))}
                {asgKind === 'arena_task' &&
                  classLangArena.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.title}
                    </option>
                  ))}
                {asgKind === 'level_test' &&
                  classLangCurriculum.levels.map((lvl) => (
                    <option key={lvl.level} value={String(lvl.level)}>
                      Level {lvl.level} — {isEn ? lvl.titleEn : lvl.titleAr}
                    </option>
                  ))}
              </select>
            )}

            {(asgKind === 'custom_task' || asgKind === 'exam') && (
              <div className="space-y-3 rounded-xl p-4 bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                <textarea
                  rows={2}
                  value={ctStatement}
                  onChange={(e) => setCtStatement(e.target.value)}
                  placeholder={isEn ? 'Problem statement in Arabic/English' : 'نص المسألة المطلوب حلها'}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-[var(--hc-muted)]">Starter Code</label>
                    <textarea
                      dir="ltr"
                      rows={3}
                      value={ctStarter}
                      onChange={(e) => setCtStarter(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs text-[var(--hc-text)]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[var(--hc-muted)]">Solution Code</label>
                    <textarea
                      dir="ltr"
                      rows={3}
                      value={ctSolution}
                      onChange={(e) => setCtSolution(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs text-[var(--hc-text)]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[var(--hc-muted)]">
                      {isEn ? 'Hidden Auto-Grader Tests' : 'اختبارات التصحيح التلقائي'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCtTests((p) => [
                          ...p,
                          { stdin: '', expectedStdout: '', description: `Test ${p.length + 1}` },
                        ])
                      }
                      className="text-[11px] font-bold text-[var(--hc-cyan)]"
                    >
                      + {isEn ? 'Add Test' : 'أضف اختبار'}
                    </button>
                  </div>
                  {ctTests.map((t, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        dir="ltr"
                        type="text"
                        value={t.stdin}
                        onChange={(e) =>
                          setCtTests((p) =>
                            p.map((item, i) => (i === idx ? { ...item, stdin: e.target.value } : item)),
                          )
                        }
                        placeholder="stdin (optional)"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs"
                      />
                      <input
                        dir="ltr"
                        type="text"
                        value={t.expectedStdout}
                        onChange={(e) =>
                          setCtTests((p) =>
                            p.map((item, i) =>
                              i === idx ? { ...item, expectedStdout: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="expected stdout"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={t.description}
                          onChange={(e) =>
                            setCtTests((p) =>
                              p.map((item, i) =>
                                i === idx ? { ...item, description: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Label"
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                        />
                        {ctTests.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCtTests((p) => p.filter((_, i) => i !== idx))}
                            className="p-1 text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={ctDifficulty}
                    onChange={(e) => setCtDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                    className="px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <input
                    type="text"
                    value={ctHintsRaw}
                    onChange={(e) => setCtHintsRaw(e.target.value)}
                    placeholder={isEn ? 'Hint for students' : 'تلميح للطالب'}
                    className="px-3 py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                  />
                </div>
              </div>
            )}

            {asgKind === 'exam' && (
              <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2">
                    <span>{isEn ? 'Duration (min):' : 'المدة (دقيقة):'}</span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={exDurationMin}
                      onChange={(e) => setExDurationMin(Number(e.target.value))}
                      className="w-20 px-2 py-1 rounded bg-[var(--hc-surface)] border border-[var(--hc-border)]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={exShuffle}
                      onChange={(e) => setExShuffle(e.target.checked)}
                    />
                    <span>{isEn ? 'Shuffle tests' : 'خلط الاختبارات'}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={exDisableCopyPaste}
                      onChange={(e) => setExDisableCopyPaste(e.target.checked)}
                    />
                    <span>{isEn ? 'Disable editor copy/paste' : 'منع النسخ واللصق بالمحرر'}</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={exLogTabSwitches}
                      onChange={(e) => setExLogTabSwitches(e.target.checked)}
                    />
                    <span>{isEn ? 'Log tab switches' : 'تسجيل تبديل التبويبات'}</span>
                  </label>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={asgShowSolution}
                  onChange={(e) => setAsgShowSolution(e.target.checked)}
                />
                <span>{isEn ? 'Show solution after due date' : 'إظهار الحل النموذجي بعد الموعد'}</span>
              </label>

              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={asgTargetAll}
                  onChange={(e) => setAsgTargetAll(e.target.checked)}
                />
                <span>{isEn ? 'Assign to entire class' : 'إرسال لجميع طلاب الشعبة'}</span>
              </label>
            </div>

            {!asgTargetAll && (
              <div className="max-h-32 overflow-y-auto rounded-xl p-2 bg-[var(--hc-surface-2)] grid grid-cols-2 gap-1.5 text-xs">
                {members.map((m) => (
                  <label key={m.uid} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={asgSelectedStudents.includes(m.uid)}
                      onChange={(e) =>
                        setAsgSelectedStudents((p) =>
                          e.target.checked ? [...p, m.uid] : p.filter((id) => id !== m.uid),
                        )
                      }
                    />
                    <span className="truncate">{m.displayName}</span>
                  </label>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={creatingAsg}
              className="w-full py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
            >
              {creatingAsg
                ? isEn
                  ? 'Publishing...'
                  : 'جاري النشر...'
                : isEn
                ? 'Publish Assignment'
                : 'نشر الواجب'}
            </button>
          </form>
        </div>
      )}

      {/* Send Nudge Modal */}
      {nudgeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSendNudge}
            className="w-full max-w-md rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[var(--hc-text)]">
                {isEn ? `Send Nudge to ${nudgeTarget.displayName}` : `إرسال تنبيه إلى ${nudgeTarget.displayName}`}
              </h3>
              <button type="button" onClick={() => setNudgeTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={nudgeTitle}
              onChange={(e) => setNudgeTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
            />
            <textarea
              rows={3}
              required
              value={nudgeBody}
              onChange={(e) => setNudgeBody(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
            />
            <button
              type="submit"
              disabled={sendingNudge}
              className="w-full py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs"
            >
              {sendingNudge ? (isEn ? 'Sending...' : 'جاري الإرسال...') : isEn ? 'Send Nudge' : 'إرسال التنبيه'}
            </button>
          </form>
        </div>
      )}

      {/* Student Detail Drawer */}
      {drawerStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-xl h-full overflow-y-auto bg-[var(--hc-surface)] border-s border-[var(--hc-border)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[var(--hc-text)]">
                  {drawerStudent.displayName}
                </h2>
                <p className="text-xs text-[var(--hc-muted)]">
                  {drawerStudent.studentCode ? `#${drawerStudent.studentCode} · ` : ''}
                  {isEn ? 'Last active:' : 'آخر نشاط:'} {drawerStudent.summary?.lastActiveDate || '-'} ·{' '}
                  {drawerStudent.summary?.todayMinutes || 0} {isEn ? 'min today' : 'دقيقة اليوم'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerStudent(null)}
                className="p-2 rounded-lg bg-[var(--hc-surface-2)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress & Concept Bars */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
                <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Streak' : 'الاستمرارية'}</p>
                <p className="text-base font-black text-amber-500">{drawerStudent.summary?.streak || 0}d</p>
              </div>
              <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
                <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Completed' : 'المكتمل'}</p>
                <p className="text-base font-black text-emerald-500">
                  {drawerStudent.summary?.completedLessonsCount || 0}
                </p>
              </div>
              <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
                <p className="text-[11px] text-[var(--hc-muted)]">{isEn ? 'Mistakes Fixed' : 'أخطاء أُصلحت'}</p>
                <p className="text-base font-black text-[var(--hc-cyan)]">
                  {drawerStudent.summary?.fixedMistakesCount || 0} / {drawerStudent.summary?.totalMistakesCount || 0}
                </p>
              </div>
            </div>

            {/* Frequent Mistake Notebook Errors */}
            <div className="rounded-xl p-4 bg-[var(--hc-surface-2)] space-y-2">
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isEn ? 'Frequent Mistake Notebook Errors' : 'الأخطاء المتكررة من دفتر الأخطاء'}
              </h3>
              {(drawerStudent.summary?.topErrors || []).length === 0 ? (
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'No frequent errors recorded.' : 'لا توجد أخطاء متكررة مسجلة.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(drawerStudent.summary?.topErrors || []).map((err) => (
                    <span
                      key={err.errorType}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/12 text-rose-500 font-mono text-xs font-bold"
                    >
                      {err.errorType} ({err.count}×)
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Submissions & Code Diff + Override Grade */}
            <div className="space-y-3">
              <h3 className="text-xs font-black text-[var(--hc-text)]">
                {isEn ? 'Assignment Submissions & Diff' : 'تسليمات الواجبات ومقارنة المحاولات'}
              </h3>
              {drawerSubmissions.length === 0 ? (
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'No assignment submissions yet.' : 'لا توجد تسليمات واجبات لهذا الطالب بعد.'}
                </p>
              ) : (
                drawerSubmissions.map((sub) => {
                  const asg = assignments.find((a) => a.id === sub.assignmentId);
                  const prevAttempt =
                    sub.history && sub.history.length >= 2
                      ? sub.history[sub.history.length - 2]
                      : null;
                  const diffLines = prevAttempt ? computeLineDiff(prevAttempt.code, sub.code) : null;
                  const gVal = gradeInputs[sub.id] ?? {
                    score: String(sub.finalScore),
                    comment: sub.teacherComment || '',
                  };

                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl p-4 bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-[var(--hc-text)]">
                          {asg?.title || sub.assignmentId}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-500">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {sub.finalScore}% ({sub.attemptsCount} tries)
                        </span>
                      </div>

                      {typeof sub.tabSwitches === 'number' && sub.tabSwitches > 0 && (
                        <p className="text-[11px] text-amber-500 font-bold">
                          {isEn
                            ? `Tab switches logged: ${sub.tabSwitches} (deterrent indicator only, not definitive proof)`
                            : `تبديل التبويبات المسجل: ${sub.tabSwitches} (مؤشر تنظيمي فقط وليس دليلاً قاطعاً)`}
                        </p>
                      )}

                      <pre
                        dir="ltr"
                        className="p-3 rounded-lg bg-[var(--hc-bg)] text-[11px] font-mono text-[var(--hc-text)] overflow-x-auto max-h-40"
                      >
                        {sub.code}
                      </pre>

                      {diffLines && (
                        <details className="text-[11px]">
                          <summary className="cursor-pointer font-bold text-[var(--hc-cyan)]">
                            {isEn ? 'Compare with previous attempt' : 'مقارنة مع المحاولة السابقة'}
                          </summary>
                          <pre
                            dir="ltr"
                            className="mt-2 p-2.5 rounded-lg bg-[var(--hc-bg)] font-mono overflow-x-auto max-h-36"
                          >
                            {diffLines.map((ln, idx) => (
                              <div
                                key={idx}
                                className={
                                  ln.type === 'add'
                                    ? 'text-emerald-400'
                                    : ln.type === 'del'
                                    ? 'text-rose-400'
                                    : 'text-slate-400'
                                }
                              >
                                {ln.type === 'add' ? '+ ' : ln.type === 'del' ? '- ' : '  '}
                                {ln.text}
                              </div>
                            ))}
                          </pre>
                        </details>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={gVal.score}
                          onChange={(e) =>
                            setGradeInputs((p) => ({
                              ...p,
                              [sub.id]: { ...gVal, score: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={gVal.comment}
                          onChange={(e) =>
                            setGradeInputs((p) => ({
                              ...p,
                              [sub.id]: { ...gVal, comment: e.target.value },
                            }))
                          }
                          placeholder={isEn ? 'Teacher note...' : 'ملاحظة الدكتور...'}
                          className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleOverrideGrade(sub)}
                          disabled={savingGradeId === sub.id}
                          className="px-3 py-1.5 rounded-lg hc-gradient-bg font-extrabold text-xs"
                        >
                          {savingGradeId === sub.id ? '...' : isEn ? 'Save' : 'حفظ'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
