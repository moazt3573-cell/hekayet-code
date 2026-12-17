import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  buildDefaultProgress,
  canEditTeamCode,
  computeEloDelta,
  getWeakTags,
  trackToPathwayStage,
} from './icpcEngine';
import { DEFAULT_TRD_SNIPPETS } from '../data/icpc/templates';
import {
  IcpcAcademyEventDoc,
  IcpcAcademyProgress,
  IcpcBankProblem,
  IcpcClarification,
  IcpcCoachGroupDoc,
  IcpcCoachMemberDoc,
  IcpcLang,
  IcpcProblemPostDoc,
  IcpcTag,
  IcpcTeamSeatRole,
  IcpcTeamWorkspaceDoc,
  IcpcTrdSnippet,
} from '../types/icpcAcademy';
import { IcpcVerdict } from '../types/academic';
import { isLanguageActive, SIRAJ_LOCKED_EXECUTION_MSG } from './curriculumLoader';
import { pyodideRunner } from './pyodideRunner';

const LOCAL_PROGRESS_PREFIX = 'hc_icpc_progress_v1_';
const LOCAL_TRD_PREFIX = 'hc_icpc_trd_v1_';

function makeClientId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function genGroupCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CG';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export interface RemoteJudgeStatus {
  available: boolean;
  comingSoon: boolean;
  languages: {
    cpp: boolean;
    java: boolean;
    pythonSampleLocal: boolean;
    pythonServerJudge: boolean;
  };
}

export async function fetchRemoteJudgeStatus(): Promise<RemoteJudgeStatus> {
  const judge0Enabled = import.meta.env.VITE_JUDGE0_ENABLED === 'true';
  const cppActive = isLanguageActive('cpp');
  const javaActive = isLanguageActive('java');
  if (!judge0Enabled || (!cppActive && !javaActive)) {
    return {
      available: false,
      comingSoon: true,
      languages: {
        cpp: cppActive,
        java: javaActive,
        pythonSampleLocal: true,
        pythonServerJudge: false,
      },
    };
  }
  try {
    const res = await fetch('/api/icpc/judge-status');
    if (!res.ok) throw new Error('status');
    return (await res.json()) as RemoteJudgeStatus;
  } catch {
    return {
      available: false,
      comingSoon: true,
      languages: {
        cpp: cppActive,
        java: javaActive,
        pythonSampleLocal: true,
        pythonServerJudge: false,
      },
    };
  }
}

export interface JudgeEvalResult {
  available: boolean;
  comingSoon?: boolean;
  verdict?: IcpcVerdict;
  passedTests?: number;
  totalTests?: number;
  detail: string;
}

export async function evaluateProblemSubmission(params: {
  problem: IcpcBankProblem;
  language: IcpcLang;
  code: string;
  officialMode: boolean;
  locale: 'ar' | 'en';
}): Promise<JudgeEvalResult> {
  const { problem, language, code, officialMode, locale } = params;
  const isEn = locale === 'en';

  // Practice mode with Python runs visible samples locally via Pyodide cleanly
  if (language === 'python' && !officialMode) {
    const tests = problem.samples.map((s, idx) => ({
      stdin: s.stdin,
      expectedStdout: s.expectedStdout,
      description: `Sample ${idx + 1}`,
    }));
    const res = await pyodideRunner.evaluateTests(code, tests);
    let verdict: IcpcVerdict = 'WA';
    if (res.passed) verdict = 'AC';
    else if (res.timedOut) verdict = 'TLE';
    else if (res.friendlyError) {
      verdict = /SyntaxError/i.test(res.friendlyError.rawTraceback || '') ? 'CE' : 'RE';
    }
    const errDetail = res.friendlyError
      ? isEn
        ? res.friendlyError.titleEn
        : res.friendlyError.titleAr
      : '';
    return {
      available: true,
      verdict,
      passedTests: res.passedTests,
      totalTests: res.totalTests,
      detail:
        verdict === 'AC'
          ? isEn
            ? `Samples Passed (${res.passedTests}/${res.totalTests})! Official hidden tests require server Judge.`
            : `نجحت الأمثلة (${res.passedTests}/${res.totalTests})! الاختبارات المخفية تتطلب التحكيم على الخادم.`
          : isEn
          ? `${verdict}: passed ${res.passedTests}/${res.totalTests} sample tests. ${errDetail}`.trim()
          : `النتيجة ${verdict}: اجتاز ${res.passedTests}/${res.totalTests} من الأمثلة. ${errDetail}`.trim(),
    };
  }

  // Never call Judge0 or external remote judge for locked languages or when Judge0 is disabled
  const judge0Enabled = import.meta.env.VITE_JUDGE0_ENABLED === 'true';
  if (language !== 'python' && (!isLanguageActive(language) || !judge0Enabled)) {
    return {
      available: false,
      comingSoon: true,
      detail: isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar,
    };
  }
  if (language === 'python' && officialMode && !judge0Enabled) {
    return {
      available: false,
      comingSoon: true,
      detail: isEn
        ? 'Official server hidden-test judging will be activated soon with Judge0.'
        : 'التحكيم الرسمي بالاختبارات المخفية على الخادم هيتفعل قريباً. يمكنك التدرب محلياً بوضع Practice بـ Python.',
    };
  }

  // Server-side evaluation for C++, Java, or Official Timed Contests (hidden tests live strictly server-side)
  try {
    const res = await fetch('/api/icpc/judge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemId: problem.id,
        language,
        code,
        samples: problem.samples,
        locale,
      }),
    });
    const data = (await res.json()) as {
      available?: boolean;
      comingSoon?: boolean;
      verdict?: IcpcVerdict;
      passedTests?: number;
      totalTests?: number;
      detail?: string;
      message?: string;
    };
    if (!data.available) {
      return {
        available: false,
        comingSoon: true,
        detail:
          data.message ||
          (isEn
            ? 'Remote C++/Java & hidden-test Judge is coming soon!'
            : 'التحكيم السحابي لـ C++/Java والاختبارات المخفية سيتوفر قريباً!'),
      };
    }
    return {
      available: true,
      verdict: data.verdict || 'WA',
      passedTests: data.passedTests ?? 0,
      totalTests: data.totalTests ?? 0,
      detail: data.detail || '',
    };
  } catch {
    return {
      available: false,
      comingSoon: true,
      detail: isEn
        ? 'Cloud Judge service is coming soon!'
        : 'خدمة التحكيم السحابية ستتوفر قريباً!',
    };
  }
}

export async function loadAcademyProgress(uid: string | undefined): Promise<IcpcAcademyProgress> {
  const localKey = `${LOCAL_PROGRESS_PREFIX}${uid || 'guest'}`;
  let localData: IcpcAcademyProgress | null = null;
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) localData = JSON.parse(raw) as IcpcAcademyProgress;
  } catch {
    // ignore storage errors
  }

  if (!uid) {
    return localData ?? buildDefaultProgress('guest');
  }

  try {
    const snap = await getDoc(doc(db, 'icpcAcademyProgress', uid));
    if (snap.exists()) {
      const remote = snap.data() as IcpcAcademyProgress;
      try {
        localStorage.setItem(localKey, JSON.stringify(remote));
      } catch {
        // ignore
      }
      return remote;
    }
  } catch {
    // fallback to local
  }

  return localData ?? buildDefaultProgress(uid);
}

export async function saveAcademyProgress(
  uid: string | undefined,
  next: IcpcAcademyProgress,
  profileMeta?: { displayName?: string; universityName?: string; showOnLeaderboard?: boolean },
): Promise<void> {
  const localKey = `${LOCAL_PROGRESS_PREFIX}${uid || 'guest'}`;
  const clean: IcpcAcademyProgress = {
    ...next,
    uid: uid || 'guest',
    pathwayStage: trackToPathwayStage(next.currentTrack),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(localKey, JSON.stringify(clean));
  } catch {
    // ignore
  }

  if (!uid) return;

  try {
    const { updatedAt: _u, ...rest } = clean;
    const batch = writeBatch(db);
    batch.set(doc(db, 'icpcAcademyProgress', uid), {
      ...rest,
      updatedAt: serverTimestamp(),
    });

    const solvedCount = Object.values(clean.problemStates).filter((p) => p.solved).length;
    const show = Boolean(profileMeta?.showOnLeaderboard ?? true);
    batch.set(doc(db, 'icpcAcademyLeaderboard', uid), {
      uid,
      displayName: (profileMeta?.displayName || 'Coder').slice(0, 120),
      universityName: show ? (profileMeta?.universityName || '').slice(0, 160) : '',
      showOnLeaderboard: show,
      rating: Math.max(100, Math.min(4000, Math.round(clean.rating))),
      trainingXp: Math.max(0, Math.round(clean.trainingXp)),
      solvedCount,
      streakDays: clean.streakDays,
      pathwayStage: clean.pathwayStage,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // offline or unverified user stays saved locally cleanly
  }
}

export function applyProblemAttemptToProgress(
  prev: IcpcAcademyProgress,
  problem: IcpcBankProblem,
  verdict: IcpcVerdict,
): { next: IcpcAcademyProgress; newlySolved: boolean; earnedBadges: string[] } {
  const today = new Date().toISOString().slice(0, 10);
  const existingState = prev.problemStates[problem.id] ?? {
    solved: false,
    attempts: 0,
    wrongTriesBeforeAc: 0,
  };

  const alreadySolved = existingState.solved;
  const isAc = verdict === 'AC';
  const newlySolved = isAc && !alreadySolved;

  const updatedProblemState = {
    solved: alreadySolved || isAc,
    attempts: existingState.attempts + 1,
    wrongTriesBeforeAc: alreadySolved
      ? existingState.wrongTriesBeforeAc
      : isAc
      ? existingState.wrongTriesBeforeAc
      : existingState.wrongTriesBeforeAc + 1,
    solvedAt: isAc ? existingState.solvedAt || new Date().toISOString() : existingState.solvedAt,
    bestVerdict: alreadySolved ? 'AC' : verdict,
  };

  const nextTagStats = { ...(prev.tagStats || {}) };
  for (const tag of problem.tags) {
    const cur = nextTagStats[tag] ?? { solved: 0, attempts: 0, wrongCount: 0 };
    nextTagStats[tag] = {
      solved: cur.solved + (newlySolved ? 1 : 0),
      attempts: cur.attempts + 1,
      wrongCount: cur.wrongCount + (isAc ? 0 : 1),
    };
  }

  let streakDays = prev.streakDays;
  if (prev.lastTrainedDate !== today) {
    const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
    streakDays = prev.lastTrainedDate === yesterday ? streakDays + 1 : 1;
  }

  let firstTryStreak = prev.firstTryStreak;
  let bestFirstTryStreak = prev.bestFirstTryStreak;
  if (newlySolved) {
    if (updatedProblemState.wrongTriesBeforeAc === 0) {
      firstTryStreak += 1;
      bestFirstTryStreak = Math.max(bestFirstTryStreak, firstTryStreak);
    } else {
      firstTryStreak = 0;
    }
  } else if (!isAc && !alreadySolved) {
    firstTryStreak = 0;
  }

  let rating = prev.rating;
  const ratingHistory = [...(prev.ratingHistory || [])];
  if (newlySolved) {
    const delta = computeEloDelta(rating, problem.rating, true, updatedProblemState.wrongTriesBeforeAc);
    rating = Math.max(400, Math.min(3500, rating + delta));
    ratingHistory.push({
      date: today,
      rating,
      delta,
      label: problem.code,
    });
  }

  const nextProblemStates = {
    ...prev.problemStates,
    [problem.id]: updatedProblemState,
  };

  const solvedTotal = Object.values(nextProblemStates).filter((s) => s.solved).length;
  const earnedBadges = [...(prev.icpcBadges || [])];
  const pushBadge = (id: string) => {
    if (!earnedBadges.includes(id)) earnedBadges.push(id);
  };

  if (newlySolved) pushBadge('icpc_first_ac');
  if (streakDays >= 30) pushBadge('icpc_streak_30');
  if (solvedTotal >= 100) pushBadge('icpc_100_solved');
  if (firstTryStreak >= 5) pushBadge('icpc_first_try_streak');

  const next: IcpcAcademyProgress = {
    ...prev,
    rating,
    trainingXp: prev.trainingXp + (newlySolved ? 35 + Math.round((problem.rating - 700) / 25) : isAc ? 5 : 2),
    streakDays,
    lastTrainedDate: today,
    firstTryStreak,
    bestFirstTryStreak,
    problemStates: nextProblemStates,
    tagStats: nextTagStats,
    ratingHistory: ratingHistory.slice(-60),
    icpcBadges: earnedBadges,
    upsolveQueue: isAc
      ? prev.upsolveQueue.filter((id) => id !== problem.id)
      : prev.upsolveQueue,
  };

  return { next, newlySolved, earnedBadges };
}

export async function recordSolvedMarker(uid: string | undefined, problemId: string): Promise<void> {
  if (!uid) return;
  try {
    const markerId = `${uid}_${problemId}`;
    await setDoc(doc(db, 'icpcSolvedMarkers', markerId), {
      uid,
      problemId,
      solvedAt: serverTimestamp(),
    });
  } catch {
    // ignore if unverified
  }
}

export async function loadProblemDiscussions(problemId: string): Promise<IcpcProblemPostDoc[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'icpcProblemDiscussions', problemId, 'posts'),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    );
    return snap.docs.map((d) => d.data() as IcpcProblemPostDoc);
  } catch {
    return [];
  }
}

export async function createProblemDiscussionPost(params: {
  problemId: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  approachTag: string;
}): Promise<IcpcProblemPostDoc> {
  const id = makeClientId('post');
  const docData: IcpcProblemPostDoc = {
    id,
    problemId: params.problemId,
    authorUid: params.authorUid,
    authorName: params.authorName.slice(0, 120),
    title: params.title.trim().slice(0, 160),
    body: params.body.trim().slice(0, 3000),
    approachTag: params.approachTag.trim().slice(0, 64),
  };
  await setDoc(doc(db, 'icpcProblemDiscussions', params.problemId, 'posts', id), {
    ...docData,
    createdAt: serverTimestamp(),
  });
  return docData;
}

export function subscribeTeamWorkspace(
  teamId: string,
  onData: (ws: IcpcTeamWorkspaceDoc | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'icpcTeamWorkspaces', teamId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as IcpcTeamWorkspaceDoc) : null);
    },
    () => onData(null),
  );
}

export async function ensureTeamWorkspace(params: {
  teamId: string;
  holderUid: string;
  holderName: string;
  activeProblemId: string;
  activeLanguage: IcpcLang;
  starterCode: string;
}): Promise<IcpcTeamWorkspaceDoc> {
  const ref = doc(db, 'icpcTeamWorkspaces', params.teamId);
  const snap = await getDoc(ref);
  if (snap.exists()) return snap.data() as IcpcTeamWorkspaceDoc;
  const fresh: IcpcTeamWorkspaceDoc = {
    teamId: params.teamId,
    keyboardHolderUid: params.holderUid,
    keyboardHolderName: params.holderName.slice(0, 120),
    rolesByUid: { [params.holderUid]: 'typist' },
    activeProblemId: params.activeProblemId,
    activeLanguage: params.activeLanguage,
    sharedCode: params.starterCode.slice(0, 20000),
    whiteboardNotes: '',
    chatMessages: [],
  };
  await setDoc(ref, { ...fresh, updatedAt: serverTimestamp() });
  return fresh;
}

export async function passTeamKeyboard(params: {
  teamId: string;
  nextHolderUid: string;
  nextHolderName: string;
  rolesByUid: Record<string, IcpcTeamSeatRole>;
}): Promise<void> {
  await updateDoc(doc(db, 'icpcTeamWorkspaces', params.teamId), {
    keyboardHolderUid: params.nextHolderUid,
    keyboardHolderName: params.nextHolderName.slice(0, 120),
    rolesByUid: params.rolesByUid,
    updatedAt: serverTimestamp(),
  });
}

export async function updateTeamSharedCode(params: {
  workspace: IcpcTeamWorkspaceDoc;
  currentUid: string;
  sharedCode: string;
  activeProblemId?: string;
  activeLanguage?: IcpcLang;
}): Promise<boolean> {
  if (!canEditTeamCode(params.workspace.keyboardHolderUid, params.currentUid)) {
    return false;
  }
  await updateDoc(doc(db, 'icpcTeamWorkspaces', params.workspace.teamId), {
    sharedCode: params.sharedCode.slice(0, 20000),
    ...(params.activeProblemId ? { activeProblemId: params.activeProblemId } : {}),
    ...(params.activeLanguage ? { activeLanguage: params.activeLanguage } : {}),
    updatedAt: serverTimestamp(),
  });
  return true;
}

export async function updateTeamWhiteboardOrChat(params: {
  teamId: string;
  whiteboardNotes?: string;
  chatMessages?: IcpcTeamWorkspaceDoc['chatMessages'];
}): Promise<void> {
  await updateDoc(doc(db, 'icpcTeamWorkspaces', params.teamId), {
    ...(params.whiteboardNotes !== undefined ? { whiteboardNotes: params.whiteboardNotes.slice(0, 8000) } : {}),
    ...(params.chatMessages !== undefined ? { chatMessages: params.chatMessages.slice(-60) } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function loadContestClarifications(contestId: string): Promise<IcpcClarification[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'icpcClarifications'),
        where('contestId', '==', contestId),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    );
    return snap.docs.map((d) => d.data() as IcpcClarification);
  } catch {
    return [];
  }
}

export async function submitClarificationQuestion(params: {
  contestId: string;
  problemId: string;
  authorUid: string;
  authorName: string;
  question: string;
}): Promise<IcpcClarification> {
  const id = makeClientId('clar');
  const item: IcpcClarification = {
    id,
    contestId: params.contestId,
    problemId: params.problemId,
    authorUid: params.authorUid,
    authorName: params.authorName.slice(0, 120),
    question: params.question.trim().slice(0, 600),
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'icpcClarifications', id), {
    ...item,
    updatedAt: serverTimestamp(),
  });
  return item;
}

export async function answerClarificationQuestion(params: {
  clarId: string;
  answer: string;
  answeredBy: string;
}): Promise<void> {
  await updateDoc(doc(db, 'icpcClarifications', params.clarId), {
    answer: params.answer.trim().slice(0, 1000),
    answeredBy: params.answeredBy.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
}

export async function loadAcademyEvents(): Promise<IcpcAcademyEventDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'icpcEvents'), limit(30)));
    return snap.docs.map((d) => d.data() as IcpcAcademyEventDoc);
  } catch {
    return [];
  }
}

export async function createAcademyEvent(
  event: Omit<IcpcAcademyEventDoc, 'id' | 'createdAt' | 'registeredUids' | 'registeredTeamIds'>,
): Promise<IcpcAcademyEventDoc> {
  const id = makeClientId('evt');
  const full: IcpcAcademyEventDoc = {
    ...event,
    id,
    registeredUids: [],
    registeredTeamIds: [],
  };
  await setDoc(doc(db, 'icpcEvents', id), {
    ...full,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return full;
}

export async function toggleEventRegistration(
  ev: IcpcAcademyEventDoc,
  uid: string,
): Promise<IcpcAcademyEventDoc> {
  const exists = ev.registeredUids.includes(uid);
  const nextUids = exists
    ? ev.registeredUids.filter((id) => id !== uid)
    : [...ev.registeredUids, uid].slice(0, 500);
  await updateDoc(doc(db, 'icpcEvents', ev.id), {
    registeredUids: nextUids,
    updatedAt: serverTimestamp(),
  });
  return { ...ev, registeredUids: nextUids };
}

export async function loadTrdDoc(uid: string | undefined): Promise<{
  teamTitle: string;
  snippets: IcpcTrdSnippet[];
}> {
  const localKey = `${LOCAL_TRD_PREFIX}${uid || 'guest'}`;
  if (uid) {
    try {
      const snap = await getDoc(doc(db, 'icpcTrdDocs', uid));
      if (snap.exists()) {
        const d = snap.data() as { teamTitle: string; snippets: IcpcTrdSnippet[] };
        return d;
      }
    } catch {
      // fallback
    }
  }
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) return JSON.parse(raw) as { teamTitle: string; snippets: IcpcTrdSnippet[] };
  } catch {
    // ignore
  }
  return {
    teamTitle: 'Hekayet Code Team Reference',
    snippets: DEFAULT_TRD_SNIPPETS,
  };
}

export async function saveTrdDoc(
  uid: string | undefined,
  teamTitle: string,
  snippets: IcpcTrdSnippet[],
): Promise<void> {
  const payload = {
    teamTitle: teamTitle.trim().slice(0, 120) || 'Team Reference Document',
    snippets: snippets.slice(0, 40),
  };
  try {
    localStorage.setItem(`${LOCAL_TRD_PREFIX}${uid || 'guest'}`, JSON.stringify(payload));
  } catch {
    // ignore
  }
  if (!uid) return;
  try {
    await setDoc(doc(db, 'icpcTrdDocs', uid), {
      uid,
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // ignore offline
  }
}

export async function loadAcademyLeaderboard(): Promise<
  Array<{
    uid: string;
    displayName: string;
    universityName: string;
    rating: number;
    trainingXp: number;
    solvedCount: number;
    streakDays: number;
    pathwayStage: string;
  }>
> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'icpcAcademyLeaderboard'),
        where('showOnLeaderboard', '==', true),
        orderBy('rating', 'desc'),
        limit(50),
      ),
    );
    return snap.docs.map((d) => d.data() as {
      uid: string;
      displayName: string;
      universityName: string;
      rating: number;
      trainingXp: number;
      solvedCount: number;
      streakDays: number;
      pathwayStage: string;
    });
  } catch {
    return [];
  }
}

export async function loadCoachGroups(coachUid: string): Promise<IcpcCoachGroupDoc[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'icpcCoachGroups'),
        where('coachUid', '==', coachUid),
        orderBy('createdAt', 'desc'),
        limit(20),
      ),
    );
    return snap.docs.map((d) => d.data() as IcpcCoachGroupDoc);
  } catch {
    return [];
  }
}

export async function createCoachGroup(params: {
  coachUid: string;
  coachName: string;
  name: string;
  university: string;
}): Promise<IcpcCoachGroupDoc> {
  const id = makeClientId('cg');
  const joinCode = genGroupCode();
  const group: IcpcCoachGroupDoc = {
    id,
    coachUid: params.coachUid,
    coachName: params.coachName.slice(0, 120),
    name: params.name.trim().slice(0, 160),
    university: params.university.trim().slice(0, 160),
    joinCode,
    assignedContestSetIds: [],
    assignedProblemIds: [],
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'icpcCoachGroups', id), {
    ...group,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'icpcCoachGroupInvites', joinCode), {
    joinCode,
    groupId: id,
    coachUid: params.coachUid,
    groupName: group.name,
    university: group.university,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return group;
}

export async function joinCoachGroupWithConsent(params: {
  joinCode: string;
  uid: string;
  displayName: string;
  progress: IcpcAcademyProgress;
  consent: boolean;
}): Promise<{ ok: boolean; groupId?: string; groupName?: string; error?: string }> {
  if (!params.consent) return { ok: false, error: 'Consent is required.' };
  const cleanCode = params.joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const invSnap = await getDoc(doc(db, 'icpcCoachGroupInvites', cleanCode));
  if (!invSnap.exists()) return { ok: false, error: 'Join code not found.' };

  const inv = invSnap.data() as { groupId: string; groupName: string };
  const weakTags = getWeakTags(params.progress, []);
  const tagScores: Partial<Record<IcpcTag, number>> = {};
  const strongTags: IcpcTag[] = [];

  for (const [tag, stat] of Object.entries(params.progress.tagStats || {})) {
    if (!stat || stat.attempts === 0) continue;
    const score = Math.round((stat.solved / stat.attempts) * 100);
    tagScores[tag as IcpcTag] = score;
    if (score >= 65 && stat.solved >= 1) strongTags.push(tag as IcpcTag);
  }

  const solvedCount = Object.values(params.progress.problemStates).filter((s) => s.solved).length;
  const totalAttempts = Object.values(params.progress.problemStates).reduce((a, s) => a + s.attempts, 0);

  const member: IcpcCoachMemberDoc = {
    uid: params.uid,
    groupId: inv.groupId,
    displayName: params.displayName.slice(0, 120),
    consent: true,
    rating: params.progress.rating,
    trainingXp: params.progress.trainingXp,
    solvedCount,
    streakDays: params.progress.streakDays,
    currentTrack: params.progress.currentTrack,
    pathwayStage: params.progress.pathwayStage,
    strongTags: strongTags.slice(0, 10),
    weakTags: weakTags.slice(0, 10),
    tagScores,
    contestCount: Math.max(0, (params.progress.ratingHistory?.length || 1) - 1),
    avgSolveRate: totalAttempts > 0 ? Math.min(100, Math.round((solvedCount / totalAttempts) * 100)) : 0,
  };

  await setDoc(doc(db, 'icpcCoachGroups', inv.groupId, 'members', params.uid), {
    ...member,
    updatedAt: serverTimestamp(),
  });
  return { ok: true, groupId: inv.groupId, groupName: inv.groupName };
}

export async function leaveCoachGroup(groupId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, 'icpcCoachGroups', groupId, 'members', uid));
}

export async function loadCoachGroupMembers(groupId: string): Promise<IcpcCoachMemberDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'icpcCoachGroups', groupId, 'members'), limit(100)));
    return snap.docs.map((d) => d.data() as IcpcCoachMemberDoc).filter((m) => m.consent);
  } catch {
    return [];
  }
}

export async function updateCoachGroupAssignments(params: {
  groupId: string;
  assignedContestSetIds: string[];
  assignedProblemIds: string[];
}): Promise<void> {
  await updateDoc(doc(db, 'icpcCoachGroups', params.groupId), {
    assignedContestSetIds: params.assignedContestSetIds.slice(0, 30),
    assignedProblemIds: params.assignedProblemIds.slice(0, 60),
    updatedAt: serverTimestamp(),
  });
}
