import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { getCachedMistakes } from './mistakeEngine';
import { getLanguageProgress, getTotalXp } from './progressUtils';
import {
  AssignmentDoc,
  ClassAnnouncementDoc,
  ClassInviteDoc,
  ClassMemberDoc,
  ClassRoomDoc,
  StudentClassSummary,
  SubmissionDoc,
  TeacherRequestDoc,
  UserRole,
} from '../types/academic';
import { LanguageId, UserProgressDoc } from '../types/user';

function generateJoinCode(prefix = 'HC'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}${suffix}`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// --- A1: Teacher Requests & Roles ---

export async function submitTeacherRequest(params: {
  uid: string;
  fullName: string;
  university: string;
  faculty: string;
  workEmail: string;
  note?: string;
}): Promise<TeacherRequestDoc> {
  const reqDoc: TeacherRequestDoc = {
    uid: params.uid,
    fullName: params.fullName.trim().slice(0, 120),
    university: params.university.trim().slice(0, 160),
    faculty: params.faculty.trim().slice(0, 120),
    workEmail: params.workEmail.trim().slice(0, 200),
    note: (params.note || '').trim().slice(0, 600),
    status: 'pending',
  };
  await setDoc(doc(db, 'teacherRequests', params.uid), {
    ...reqDoc,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return reqDoc;
}

export async function getMyTeacherRequest(uid: string): Promise<TeacherRequestDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'teacherRequests', uid));
    return snap.exists() ? (snap.data() as TeacherRequestDoc) : null;
  } catch {
    return null;
  }
}

export async function listTeacherRequestsAdmin(): Promise<TeacherRequestDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'teacherRequests'), orderBy('createdAt', 'desc'), limit(60)),
  );
  return snap.docs.map((d) => d.data() as TeacherRequestDoc);
}

export async function reviewTeacherRequestAdmin(params: {
  targetUid: string;
  decision: 'approved' | 'rejected';
  reviewerUid: string;
  reviewNote?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'teacherRequests', params.targetUid), {
    status: params.decision,
    reviewedBy: params.reviewerUid,
    reviewNote: (params.reviewNote || '').slice(0, 300),
    updatedAt: serverTimestamp(),
  });

  if (params.decision === 'approved') {
    batch.set(doc(db, 'roles', params.targetUid), {
      uid: params.targetUid,
      role: 'teacher',
      updatedBy: params.reviewerUid,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function setManualUserRoleAdmin(
  targetUid: string,
  role: UserRole,
  adminUid: string,
): Promise<void> {
  await setDoc(doc(db, 'roles', targetUid), {
    uid: targetUid.trim(),
    role,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
}

// Admin-only explicit demo class seeder (<= 10 writes: 1 class + 1 invite + 3 demo students + 2 assignments + 1 announcement = 8 docs)
export async function seedDemoClassAdmin(adminUid: string, adminName: string): Promise<ClassRoomDoc> {
  const classId = `cls_demo_${Date.now().toString(36)}`;
  const joinCode = generateJoinCode('DEMO');

  const cls: ClassRoomDoc = {
    id: classId,
    ownerId: adminUid,
    ownerName: adminName.slice(0, 120) || 'Instructor',
    coTeacherIds: [],
    name: 'شعبة تجريبية — أساسيات بايثون (CS101)',
    course: 'برمجة 1 (CS101)',
    university: 'جامعة القاهرة التكنولوجية',
    semester: 'خريف 2026',
    language: 'python',
    trackId: 'cs101-python',
    joinCode,
    archived: false,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'classes', classId), {
    ...cls,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'classInvites', joinCode), {
    joinCode,
    classId,
    ownerId: adminUid,
    ownerName: cls.ownerName,
    name: cls.name,
    course: cls.course,
    university: cls.university,
    semester: cls.semester,
    language: cls.language,
    active: true,
    updatedAt: serverTimestamp(),
  });

  const demoStudents: Array<{ uid: string; name: string; code: string; summary: StudentClassSummary }> = [
    {
      uid: 'demo_student_sara',
      name: 'سارة محمود (نموذج تجريبي)',
      code: '2026101',
      summary: {
        totalXp: 640,
        langXp: 640,
        level: 3,
        completedLessonsCount: 14,
        completedLessons: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '3.1'],
        levelScores: { '1': 92, '2': 85 },
        solvedArenaCount: 4,
        streak: 6,
        lastActiveDate: new Date().toISOString().slice(0, 10),
        todayMinutes: 25,
        topErrors: [{ errorType: 'IndentationError', count: 2 }],
        totalMistakesCount: 2,
        fixedMistakesCount: 2,
        avgScore: 89,
      },
    },
    {
      uid: 'demo_student_omar',
      name: 'عمر حسن (نموذج تجريبي)',
      code: '2026102',
      summary: {
        totalXp: 210,
        langXp: 210,
        level: 2,
        completedLessonsCount: 6,
        completedLessons: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'],
        levelScores: { '1': 58 },
        solvedArenaCount: 1,
        streak: 1,
        lastActiveDate: new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10),
        todayMinutes: 0,
        topErrors: [
          { errorType: 'SyntaxError', count: 5 },
          { errorType: 'TypeError', count: 3 },
        ],
        totalMistakesCount: 8,
        fixedMistakesCount: 1,
        avgScore: 58,
        stuckLessonId: '2.2',
      },
    },
    {
      uid: 'demo_student_nada',
      name: 'ندى علي (نموذج تجريبي)',
      code: '2026103',
      summary: {
        totalXp: 420,
        langXp: 420,
        level: 2,
        completedLessonsCount: 10,
        completedLessons: ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3', '2.4'],
        levelScores: { '1': 80 },
        solvedArenaCount: 2,
        streak: 3,
        lastActiveDate: new Date().toISOString().slice(0, 10),
        todayMinutes: 15,
        topErrors: [{ errorType: 'NameError', count: 3 }],
        totalMistakesCount: 4,
        fixedMistakesCount: 2,
        avgScore: 80,
      },
    },
  ];

  for (const ds of demoStudents) {
    batch.set(doc(db, 'classes', classId, 'members', ds.uid), {
      uid: ds.uid,
      classId,
      displayName: ds.name,
      studentCode: ds.code,
      consent: true,
      isDemo: true,
      summary: ds.summary,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const dueSoon = new Date(Date.now() + 5 * 86400000).toISOString();
  const a1Id = makeId('asg');
  batch.set(doc(db, 'assignments', a1Id), {
    id: a1Id,
    classId,
    authorId: adminUid,
    title: 'واجب الأسبوع 1: طباعة بيانات الطالب',
    description: 'اكتب برنامج يقرأ اسم الطالب ويطبع رسالة ترحيب جامعية.',
    kind: 'custom_task',
    language: 'python',
    customTask: {
      title: 'ترحيب الطالب الجامعي',
      statement: 'اقرأ اسم الطالب من input() واطبع: Welcome, <name>!',
      starterCode: 'name = input()\n# اطبع الترحيب\n',
      solutionCode: 'name = input()\nprint(f"Welcome, {name}!")',
      tests: [
        { stdin: 'Koko\n', expectedStdout: 'Welcome, Koko!', description: 'Basic input test' },
        { stdin: 'Sara\n', expectedStdout: 'Welcome, Sara!', description: 'Second student test' },
      ],
      difficulty: 'easy',
      hints: ['استخدم f-string مع المتغير name.'],
    },
    targetAll: true,
    dueDate: dueSoon,
    maxAttempts: 5,
    latePolicy: 'allow_late',
    showSolutionAfterDue: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const annId = makeId('ann');
  batch.set(doc(db, 'classes', classId, 'announcements', annId), {
    id: annId,
    classId,
    authorId: adminUid,
    authorName: cls.ownerName,
    title: 'مرحباً بكم في مقرر برمجة 1',
    body: 'ابدأوا بدروس المستوى الأول وحلوا واجب الأسبوع الأول قبل الموعد المحدد.',
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  return cls;
}

// --- A2: Classes & Invites & Members ---

export async function createClassRoom(params: {
  ownerId: string;
  ownerName: string;
  name: string;
  course: string;
  university?: string;
  semester?: string;
  language: LanguageId;
  trackId?: string;
}): Promise<ClassRoomDoc> {
  const id = makeId('cls');
  const joinCode = generateJoinCode('HC');

  const cls: ClassRoomDoc = {
    id,
    ownerId: params.ownerId,
    ownerName: params.ownerName.slice(0, 120),
    coTeacherIds: [],
    name: params.name.trim().slice(0, 160),
    course: params.course.trim().slice(0, 160),
    university: (params.university || '').trim().slice(0, 160),
    semester: (params.semester || '').trim().slice(0, 64),
    language: params.language,
    trackId: params.trackId || '',
    joinCode,
    archived: false,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'classes', id), {
    ...cls,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'classInvites', joinCode), {
    joinCode,
    classId: id,
    ownerId: params.ownerId,
    ownerName: cls.ownerName,
    name: cls.name,
    course: cls.course,
    university: cls.university,
    semester: cls.semester,
    language: cls.language,
    active: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return cls;
}

export async function updateClassRoomSettings(
  classId: string,
  patch: Partial<Pick<ClassRoomDoc, 'name' | 'course' | 'university' | 'semester' | 'trackId' | 'coTeacherIds'>>,
): Promise<void> {
  const snap = await getDoc(doc(db, 'classes', classId));
  if (!snap.exists()) return;
  const current = snap.data() as ClassRoomDoc;
  const next: ClassRoomDoc = {
    ...current,
    ...patch,
    name: (patch.name ?? current.name).slice(0, 160),
    course: (patch.course ?? current.course).slice(0, 160),
  };
  await setDoc(doc(db, 'classes', classId), {
    ...next,
    createdAt: current.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function regenerateClassJoinCode(cls: ClassRoomDoc): Promise<string> {
  const newCode = generateJoinCode('HC');
  const batch = writeBatch(db);
  if (cls.joinCode) {
    batch.delete(doc(db, 'classInvites', cls.joinCode));
  }
  batch.update(doc(db, 'classes', cls.id), {
    ...cls,
    joinCode: newCode,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'classInvites', newCode), {
    joinCode: newCode,
    classId: cls.id,
    ownerId: cls.ownerId,
    ownerName: cls.ownerName,
    name: cls.name,
    course: cls.course,
    university: cls.university || '',
    semester: cls.semester || '',
    language: cls.language,
    active: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return newCode;
}

export async function fetchTeacherClasses(uid: string): Promise<ClassRoomDoc[]> {
  const [ownedSnap, coSnap] = await Promise.all([
    getDocs(query(collection(db, 'classes'), where('ownerId', '==', uid), limit(30))),
    getDocs(query(collection(db, 'classes'), where('coTeacherIds', 'array-contains', uid), limit(20))).catch(
      () => null,
    ),
  ]);
  const map = new Map<string, ClassRoomDoc>();
  ownedSnap.docs.forEach((d) => map.set(d.id, d.data() as ClassRoomDoc));
  coSnap?.docs.forEach((d) => map.set(d.id, d.data() as ClassRoomDoc));
  return Array.from(map.values());
}

export async function lookupClassInviteByCode(joinCode: string): Promise<ClassInviteDoc | null> {
  const clean = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 4 || clean.length > 24) return null;
  const snap = await getDoc(doc(db, 'classInvites', clean));
  if (!snap.exists()) return null;
  return snap.data() as ClassInviteDoc;
}

export function buildStudentSummaryFromProgress(
  progress: UserProgressDoc | null,
  langId: LanguageId,
): StudentClassSummary {
  const lp = getLanguageProgress(progress, langId);
  const mistakes = getCachedMistakes(progress?.uid);
  const langMistakes = mistakes.filter((m) => m.language === langId || mistakes.length > 0);
  const errMap = new Map<string, number>();
  let fixedCount = 0;
  for (const m of langMistakes) {
    errMap.set(m.errorType, (errMap.get(m.errorType) || 0) + (m.occurrences || 1));
    if (m.fixed) fixedCount += 1;
  }
  const topErrors = Array.from(errMap.entries())
    .map(([errorType, count]) => ({ errorType, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const scoreVals = Object.values(lp.levelScores || {});
  const avgScore =
    scoreVals.length > 0
      ? Math.round(scoreVals.reduce((s, v) => s + v, 0) / scoreVals.length)
      : undefined;

  return {
    totalXp: getTotalXp(progress),
    langXp: lp.xp || 0,
    level: lp.level || 1,
    completedLessonsCount: (lp.completedLessons || []).length,
    completedLessons: (lp.completedLessons || []).slice(0, 60),
    levelScores: lp.levelScores || {},
    solvedArenaCount: (lp.solvedArenaIds || []).length,
    streak: progress?.streak || 0,
    lastActiveDate: progress?.lastActiveDate || new Date().toISOString().slice(0, 10),
    todayMinutes: progress?.todayMinutes || 0,
    topErrors,
    totalMistakesCount: langMistakes.length,
    fixedMistakesCount: fixedCount,
    avgScore,
    stuckLessonId: lp.lastLessonId,
  };
}

export async function joinClassWithConsent(params: {
  invite: ClassInviteDoc;
  uid: string;
  progress: UserProgressDoc | null;
  displayNameFallback: string;
}): Promise<void> {
  const summary = buildStudentSummaryFromProgress(params.progress, params.invite.language);
  const member: ClassMemberDoc = {
    uid: params.uid,
    classId: params.invite.classId,
    displayName: (params.progress?.displayName || params.displayNameFallback || 'طالب').slice(0, 120),
    studentCode: (params.progress?.studentCode || '').slice(0, 32),
    consent: true,
    summary,
  };
  await setDoc(doc(db, 'classes', params.invite.classId, 'members', params.uid), {
    ...member,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function leaveClass(classId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, 'classes', classId, 'members', uid));
}

export async function removeClassMember(classId: string, memberUid: string): Promise<void> {
  await deleteDoc(doc(db, 'classes', classId, 'members', memberUid));
}

export async function fetchClassMembers(classId: string): Promise<ClassMemberDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'classes', classId, 'members'), limit(200)),
  );
  return snap.docs.map((d) => d.data() as ClassMemberDoc);
}

export async function syncStudentSummaryToEnrolledClasses(
  uid: string,
  progress: UserProgressDoc | null,
): Promise<void> {
  if (!auth.currentUser?.emailVerified) return;
  try {
    const membersSnap = await getDocs(
      query(collectionGroup(db, 'members'), where('uid', '==', uid), limit(15)),
    );
    if (membersSnap.empty) return;
    for (const memberDoc of membersSnap.docs) {
      const mData = memberDoc.data() as ClassMemberDoc;
      const clsSnap = await getDoc(doc(db, 'classes', mData.classId)).catch(() => null);
      const langId: LanguageId = (clsSnap?.exists()
        ? (clsSnap.data() as ClassRoomDoc).language
        : 'python');
      const summary = buildStudentSummaryFromProgress(progress, langId);
      await updateDoc(memberDoc.ref, {
        displayName: (progress?.displayName || mData.displayName).slice(0, 120),
        studentCode: (progress?.studentCode || '').slice(0, 32),
        summary,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch {
    // non-blocking background summary sync
  }
}

export async function fetchClassAnnouncements(classId: string): Promise<ClassAnnouncementDoc[]> {
  const snap = await getDocs(
    query(
      collection(db, 'classes', classId, 'announcements'),
      orderBy('createdAt', 'desc'),
      limit(30),
    ),
  );
  return snap.docs.map((d) => d.data() as ClassAnnouncementDoc);
}

export async function postClassAnnouncement(params: {
  classId: string;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
}): Promise<ClassAnnouncementDoc> {
  const id = makeId('ann');
  const ann: ClassAnnouncementDoc = {
    id,
    classId: params.classId,
    authorId: params.authorId,
    authorName: params.authorName.slice(0, 120),
    title: params.title.trim().slice(0, 160),
    body: params.body.trim().slice(0, 2000),
  };
  await setDoc(doc(db, 'classes', params.classId, 'announcements', id), {
    ...ann,
    createdAt: serverTimestamp(),
  });
  return ann;
}

// --- A3: Assignments & Submissions ---

export async function createAssignment(
  input: Omit<AssignmentDoc, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<AssignmentDoc> {
  const id = makeId('asg');
  const clean: AssignmentDoc = {
    ...input,
    id,
    title: input.title.trim().slice(0, 200),
    description: (input.description || '').trim().slice(0, 2000),
  };
  await setDoc(doc(db, 'assignments', id), {
    ...clean,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return clean;
}

export async function fetchClassAssignments(classId: string): Promise<AssignmentDoc[]> {
  const snap = await getDocs(
    query(
      collection(db, 'assignments'),
      where('classId', '==', classId),
      orderBy('dueDate', 'asc'),
      limit(100),
    ),
  );
  return snap.docs.map((d) => d.data() as AssignmentDoc);
}

export async function fetchClassSubmissions(classId: string): Promise<SubmissionDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'submissions'), where('classId', '==', classId), limit(500)),
  );
  return snap.docs.map((d) => d.data() as SubmissionDoc);
}

export async function fetchStudentClassesAndAssignments(uid: string): Promise<{
  classes: ClassRoomDoc[];
  assignments: AssignmentDoc[];
  submissions: SubmissionDoc[];
  announcements: ClassAnnouncementDoc[];
}> {
  try {
    const memberSnap = await getDocs(
      query(collectionGroup(db, 'members'), where('uid', '==', uid), limit(25)),
    );
    const classIds = memberSnap.docs.map((d) => (d.data() as ClassMemberDoc).classId);
    if (classIds.length === 0) {
      return { classes: [], assignments: [], submissions: [], announcements: [] };
    }

    const classes: ClassRoomDoc[] = [];
    const assignments: AssignmentDoc[] = [];
    const announcements: ClassAnnouncementDoc[] = [];

    for (const cid of classIds.slice(0, 10)) {
      const clsSnap = await getDoc(doc(db, 'classes', cid)).catch(() => null);
      if (clsSnap?.exists()) {
        classes.push(clsSnap.data() as ClassRoomDoc);
      }
      const asgList = await fetchClassAssignments(cid).catch(() => []);
      for (const a of asgList) {
        if (a.targetAll || (a.targetStudentIds || []).includes(uid)) {
          assignments.push(a);
        }
      }
      const annList = await fetchClassAnnouncements(cid).catch(() => []);
      announcements.push(...annList);
    }

    const subSnap = await getDocs(
      query(collection(db, 'submissions'), where('studentUid', '==', uid), limit(150)),
    ).catch(() => null);
    const submissions = subSnap ? subSnap.docs.map((d) => d.data() as SubmissionDoc) : [];

    assignments.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return { classes, assignments, submissions, announcements };
  } catch {
    return { classes: [], assignments: [], submissions: [], announcements: [] };
  }
}

export async function submitAssignmentWork(params: {
  assignment: AssignmentDoc;
  studentUid: string;
  studentName: string;
  code: string;
  autoScore: number;
  passed: boolean;
  tabSwitches?: number;
  existingSubmission?: SubmissionDoc | null;
}): Promise<SubmissionDoc> {
  const id = `${params.assignment.id}_${params.studentUid}`;
  const prevAttempts = params.existingSubmission?.attemptsCount || 0;
  const nextAttempts = prevAttempts + 1;

  // Apply late policy
  const isLate = Date.now() > new Date(params.assignment.dueDate).getTime();
  let effectiveScore = Math.max(0, Math.min(100, Math.round(params.autoScore)));
  if (isLate && params.assignment.latePolicy === 'penalty_20') {
    effectiveScore = Math.max(0, Math.round(effectiveScore * 0.8));
  }

  const prevHistory = params.existingSubmission?.history || [];
  const nextHistory = [
    ...prevHistory,
    {
      attempt: nextAttempts,
      code: params.code.slice(0, 3500),
      score: effectiveScore,
      passed: params.passed,
      timestamp: new Date().toISOString(),
    },
  ].slice(-6);

  const finalScore =
    params.existingSubmission?.overrideScore !== undefined &&
    params.existingSubmission?.overrideScore !== null
      ? params.existingSubmission.overrideScore
      : effectiveScore;

  const submission: SubmissionDoc = {
    id,
    assignmentId: params.assignment.id,
    classId: params.assignment.classId,
    studentUid: params.studentUid,
    studentName: params.studentName.slice(0, 120),
    language: params.assignment.language,
    code: params.code.slice(0, 15000),
    attemptsCount: nextAttempts,
    autoScore: effectiveScore,
    finalScore,
    passed: params.passed,
    history: nextHistory,
    tabSwitches: Math.max(params.existingSubmission?.tabSwitches || 0, params.tabSwitches || 0),
    status: 'submitted',
    submittedAt: new Date().toISOString(),
  };

  if (params.existingSubmission) {
    await updateDoc(doc(db, 'submissions', id), {
      code: submission.code,
      attemptsCount: submission.attemptsCount,
      autoScore: submission.autoScore,
      finalScore: submission.finalScore,
      passed: submission.passed,
      history: submission.history,
      tabSwitches: submission.tabSwitches,
      status: 'submitted',
      submittedAt: submission.submittedAt,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(doc(db, 'submissions', id), {
      ...submission,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  return submission;
}

export async function overrideSubmissionGrade(params: {
  submissionId: string;
  overrideScore: number;
  teacherComment: string;
}): Promise<void> {
  const cleanScore = Math.max(0, Math.min(100, Math.round(params.overrideScore)));
  await updateDoc(doc(db, 'submissions', params.submissionId), {
    overrideScore: cleanScore,
    finalScore: cleanScore,
    teacherComment: params.teacherComment.trim().slice(0, 1000),
    status: 'graded',
    updatedAt: serverTimestamp(),
  });
}

// --- A4: Nudges ---

export async function sendStudentNudge(params: {
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  studentUid: string;
  title: string;
  body: string;
}): Promise<void> {
  const id = makeId('ndg');
  await setDoc(doc(db, 'nudges', id), {
    id,
    classId: params.classId,
    className: params.className.slice(0, 160),
    teacherId: params.teacherId,
    teacherName: params.teacherName.slice(0, 120),
    studentUid: params.studentUid,
    title: params.title.trim().slice(0, 160),
    body: params.body.trim().slice(0, 500),
    read: false,
    createdAt: serverTimestamp(),
  });
}
