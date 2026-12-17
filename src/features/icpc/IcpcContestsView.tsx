import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Keyboard,
  Lock,
  MessageSquare,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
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
import { CodeWorkspaceEditor } from '../../components/editor/CodeWorkspaceEditor';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import { ICPC_MOCK_CONTEST_SETS, getBankProblemById } from '../../data/icpc/problemsBank';
import { isLanguageActive } from '../../lib/curriculumLoader';
import { db } from '../../lib/firebase';
import {
  buildPostMortem,
  canEditTeamCode,
  computeIcpcScoreboard,
  getContestPhaseColor,
  getModeDurationMin,
} from '../../lib/icpcEngine';
import {
  answerClarificationQuestion,
  ensureTeamWorkspace,
  evaluateProblemSubmission,
  loadContestClarifications,
  passTeamKeyboard,
  RemoteJudgeStatus,
  submitClarificationQuestion,
  subscribeTeamWorkspace,
  updateTeamSharedCode,
  updateTeamWhiteboardOrChat,
} from '../../lib/icpcService';
import { pyodideRunner, PyodideLoadStatus } from '../../lib/pyodideRunner';
import { makeId } from '../../lib/teacherService';
import {
  IcpcContestDoc,
  IcpcSubmissionDoc,
  IcpcTeamDoc,
  IcpcTeamInviteDoc,
  IcpcVerdict,
} from '../../types/academic';
import {
  IcpcAcademyProgress,
  IcpcBankProblem,
  IcpcClarification,
  IcpcContestMode,
  IcpcContestSession,
  IcpcLang,
  IcpcPostMortem,
  IcpcTeamSeatRole,
  IcpcTeamWorkspaceDoc,
} from '../../types/icpcAcademy';

interface IcpcContestsViewProps {
  progress: IcpcAcademyProgress;
  judgeStatus: RemoteJudgeStatus;
  userUid?: string;
  userDisplayName: string;
  userUniversity?: string;
  isTeacherOrAdmin: boolean;
  isDark: boolean;
  isEn: boolean;
  reduceMotion: boolean;
  lowDataMode: boolean;
  fontSize: 13 | 14 | 16;
  ligatures: boolean;
  softWrap: boolean;
  onOpenAuth: () => void;
  onAttemptRecorded: (problem: IcpcBankProblem, verdict: IcpcVerdict) => Promise<void>;
  onAwardBadge: (badgeId: string) => void;
  onAddToUpsolveQueue: (problemIds: string[]) => void;
  onOpenTrainingProblem: (problemId: string) => void;
}

function genTeamCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'TM';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function BalloonSvg({ color }: { color: string }) {
  return (
    <svg width="18" height="22" viewBox="0 0 24 30" className="inline-block shrink-0" aria-hidden="true">
      <ellipse cx="12" cy="10" rx="8" ry="10" fill={color} />
      <polygon points="10,20 14,20 12,22" fill={color} />
      <path d="M12 22 Q10 26 13 29" stroke={color} strokeWidth="1.5" fill="none" />
    </svg>
  );
}

const BALLOON_PALETTE = ['#06b6d4', '#8b5cf6', '#f59e0b', '#10b981', '#f43f5e', '#3b82f6', '#ec4899', '#14b8a6'];

export function IcpcContestsView({
  progress,
  judgeStatus,
  userUid,
  userDisplayName,
  userUniversity = '',
  isTeacherOrAdmin,
  isDark,
  isEn,
  reduceMotion,
  lowDataMode,
  fontSize,
  ligatures,
  softWrap,
  onOpenAuth,
  onAttemptRecorded,
  onAwardBadge,
  onAddToUpsolveQueue,
  onOpenTrainingProblem,
}: IcpcContestsViewProps) {
  const [selectedSetId, setSelectedSetId] = useState<string>(ICPC_MOCK_CONTEST_SETS[0].id);
  const [mode, setMode] = useState<IcpcContestMode>('solo');
  const [customContests, setCustomContests] = useState<IcpcContestDoc[]>([]);
  const [session, setSession] = useState<IcpcContestSession>(() => ({
    id: `mock_${ICPC_MOCK_CONTEST_SETS[0].id}`,
    contestSetId: ICPC_MOCK_CONTEST_SETS[0].id,
    titleAr: ICPC_MOCK_CONTEST_SETS[0].titleAr,
    titleEn: ICPC_MOCK_CONTEST_SETS[0].titleEn,
    mode: 'solo',
    startTimeMs: Date.now(),
    durationMin: ICPC_MOCK_CONTEST_SETS[0].durationMin,
    freezeLastMin: ICPC_MOCK_CONTEST_SETS[0].freezeLastMin,
    revealedFreeze: false,
    tabSwitches: 0,
    finished: false,
  }));
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [postMortem, setPostMortem] = useState<IcpcPostMortem | null>(null);
  const [balloonToast, setBalloonToast] = useState<string | null>(null);
  const [upsolveAddedMsg, setUpsolveAddedMsg] = useState<boolean>(false);

  // Problems & Editor
  const [activeProblemId, setActiveProblemId] = useState<string>(ICPC_MOCK_CONTEST_SETS[0].problemIds[0]);
  const [lang, setLang] = useState<IcpcLang>(progress.preferredLang || 'cpp');
  const [codeByKey, setCodeByKey] = useState<Record<string, string>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [pyodideStatus, setPyodideStatus] = useState<PyodideLoadStatus>(pyodideRunner.getStatus());
  const [verdictBanner, setVerdictBanner] = useState<{
    comingSoon?: boolean;
    verdict?: IcpcVerdict;
    detail: string;
  } | null>(null);

  // Teams & 1-PC Workspace
  const [myTeams, setMyTeams] = useState<IcpcTeamDoc[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [workspace, setWorkspace] = useState<IcpcTeamWorkspaceDoc | null>(null);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [teamUniDraft, setTeamUniDraft] = useState(userUniversity);
  const [joinCodeDraft, setJoinCodeDraft] = useState('');
  const [teamFeedback, setTeamFeedback] = useState<string | null>(null);
  const [chatDraft, setChatDraft] = useState('');

  // Submissions & Clarifications
  const [submissions, setSubmissions] = useState<IcpcSubmissionDoc[]>([]);
  const [clarifications, setClarifications] = useState<IcpcClarification[]>([]);
  const [clarQuestion, setClarQuestion] = useState('');
  const [clarReplyById, setClarReplyById] = useState<Record<string, string>>({});

  // Pyodide preload for Python
  useEffect(() => {
    const unsub = pyodideRunner.subscribe(setPyodideStatus);
    if (!lowDataMode && lang === 'python') pyodideRunner.preload();
    return unsub;
  }, [lang, lowDataMode]);

  // 1-second timer tick
  useEffect(() => {
    if (session.finished) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [session.finished]);

  // Deterrence Anti-Cheat Tab-Switch listener (never auto-disqualifies)
  useEffect(() => {
    if (session.finished) return;
    const onVis = () => {
      if (document.hidden) {
        setSession((prev) => ({ ...prev, tabSwitches: prev.tabSwitches + 1 }));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [session.finished]);

  // Load Teams & Custom Public Contests
  const loadTeamsAndContests = useCallback(async () => {
    if (!userUid) return;
    try {
      const [teamsSnap, contestsSnap] = await Promise.all([
        getDocs(query(collection(db, 'icpcTeams'), where('memberUids', 'array-contains', userUid), limit(10))),
        getDocs(query(collection(db, 'icpcContests'), where('isPublic', '==', true), limit(10))),
      ]);
      const teams = teamsSnap.docs.map((d) => d.data() as IcpcTeamDoc);
      setMyTeams(teams);
      if (teams.length > 0) {
        setSelectedTeamId((prev) => (prev && teams.some((t) => t.id === prev) ? prev : teams[0].id));
      }
      setCustomContests(contestsSnap.docs.map((d) => d.data() as IcpcContestDoc));
    } catch {
      // ignore offline
    }
  }, [userUid]);

  useEffect(() => {
    void loadTeamsAndContests();
  }, [loadTeamsAndContests]);

  // Active Mock Set & Problems
  const activeSet = useMemo(
    () => ICPC_MOCK_CONTEST_SETS.find((s) => s.id === selectedSetId) ?? ICPC_MOCK_CONTEST_SETS[0],
    [selectedSetId],
  );

  const contestProblems = useMemo(() => {
    const custom = customContests.find((c) => c.id === selectedSetId);
    const ids = custom ? custom.problemIds : activeSet.problemIds;
    return ids.map((id) => getBankProblemById(id)).filter((p): p is IcpcBankProblem => Boolean(p));
  }, [activeSet, customContests, selectedSetId]);

  const activeProblem = useMemo(
    () => contestProblems.find((p) => p.id === activeProblemId) ?? contestProblems[0],
    [contestProblems, activeProblemId],
  );

  const selectedTeam = useMemo(
    () => myTeams.find((t) => t.id === selectedTeamId) ?? null,
    [myTeams, selectedTeamId],
  );

  // Load scoreboard entries & clarifications
  useEffect(() => {
    if (!userUid) return;
    void loadContestClarifications(session.id).then(setClarifications);
    void (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'icpcSubmissions'),
            where('contestId', '==', session.id),
            where('isScoreboardEntry', '==', true),
            orderBy('createdAt', 'asc'),
            limit(200),
          ),
        );
        setSubmissions(snap.docs.map((d) => d.data() as IcpcSubmissionDoc));
      } catch {
        // keep local submissions
      }
    })();
  }, [userUid, session.id]);

  // Subscribe to One-Computer Team Workspace
  useEffect(() => {
    if (mode !== 'team_one_pc' || !selectedTeam || !userUid || !activeProblem) {
      setWorkspace(null);
      return;
    }
    void ensureTeamWorkspace({
      teamId: selectedTeam.id,
      holderUid: selectedTeam.captainUid || userUid,
      holderName: selectedTeam.memberNames[0] || userDisplayName,
      activeProblemId: activeProblem.id,
      activeLanguage: lang,
      starterCode: activeProblem.starterCode[lang] || '',
    });
    return subscribeTeamWorkspace(selectedTeam.id, (ws) => {
      setWorkspace(ws);
    });
  }, [mode, selectedTeam, userUid, userDisplayName, activeProblem, lang]);

  // Timing & Phase
  const totalSec = session.durationMin * 60;
  const elapsedSec = Math.max(0, Math.floor((nowMs - session.startTimeMs) / 1000));
  const remainingSec = Math.max(0, totalSec - elapsedSec);
  const elapsedMin = Math.floor(elapsedSec / 60);
  const phaseColor = getContestPhaseColor(remainingSec, totalSec, session.freezeLastMin * 60);

  const scoreboard = useMemo(
    () =>
      computeIcpcScoreboard({
        problemIds: contestProblems.map((p) => p.id),
        submissions,
        durationMin: session.durationMin,
        freezeLastMin: session.freezeLastMin,
        revealedFreeze: session.revealedFreeze,
        ghostTeams: mode === 'virtual_replay' || mode === 'full_5h' || mode === 'sprint_2h' ? activeSet.ghostTeams : [],
        elapsedContestMin: mode === 'virtual_replay' ? Math.max(elapsedMin, 15) : session.durationMin,
      }),
    [contestProblems, submissions, session.durationMin, session.freezeLastMin, session.revealedFreeze, mode, activeSet.ghostTeams, elapsedMin],
  );

  const startContestSession = (nextSetId: string, nextMode: IcpcContestMode) => {
    const mock = ICPC_MOCK_CONTEST_SETS.find((s) => s.id === nextSetId);
    const custom = customContests.find((c) => c.id === nextSetId);
    const durationMin = getModeDurationMin(nextMode, custom?.durationMin ?? mock?.durationMin ?? 180);
    setSelectedSetId(nextSetId);
    setMode(nextMode);
    setPostMortem(null);
    setVerdictBanner(null);
    setBalloonToast(null);
    setUpsolveAddedMsg(false);

    const firstPid = custom?.problemIds[0] ?? mock?.problemIds[0] ?? '';
    if (firstPid) setActiveProblemId(firstPid);

    setSession({
      id: `mock_${nextSetId}_${nextMode}`,
      contestSetId: nextSetId,
      titleAr: mock?.titleAr || custom?.title || 'مسابقة تدريبية',
      titleEn: mock?.titleEn || custom?.titleEn || custom?.title || 'Practice Mock',
      mode: nextMode,
      teamId: selectedTeam?.id,
      teamName: selectedTeam?.name,
      startTimeMs: Date.now(),
      durationMin,
      freezeLastMin: mock?.freezeLastMin ?? 60,
      revealedFreeze: false,
      tabSwitches: 0,
      finished: false,
    });
  };

  const editorKey = `${activeProblem?.id || 'none'}_${lang}`;
  const isOnePcMode = mode === 'team_one_pc' && Boolean(selectedTeam);
  const canTypeInWorkspace = !isOnePcMode || canEditTeamCode(workspace?.keyboardHolderUid, userUid);
  const currentCode =
    isOnePcMode && workspace && workspace.activeProblemId === activeProblem?.id
      ? workspace.sharedCode
      : codeByKey[editorKey] ?? activeProblem?.starterCode[lang] ?? '';

  const handleCodeChange = (val: string) => {
    if (!canTypeInWorkspace) return;
    setCodeByKey((p) => ({ ...p, [editorKey]: val }));
    if (isOnePcMode && workspace && userUid) {
      void updateTeamSharedCode({
        workspace,
        currentUid: userUid,
        sharedCode: val,
        activeProblemId: activeProblem?.id,
        activeLanguage: lang,
      });
    }
  };

  const isLangLocked = lang !== 'python' && !isLanguageActive(lang);
  const isServerJudgeLocked = isLangLocked || !judgeStatus.available;

  const handleJudgeAttempt = async (officialMode: boolean) => {
    if (!activeProblem || isRunning || isLangLocked) return;
    if (officialMode && !userUid) {
      onOpenAuth();
      return;
    }
    setIsRunning(true);
    setVerdictBanner(null);
    setBalloonToast(null);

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

    const verdict = res.verdict ?? 'WA';
    setVerdictBanner({ verdict, detail: res.detail });

    if (officialMode && userUid) {
      const effectiveTeamId = selectedTeam?.id || `solo_${userUid}`;
      const effectiveTeamName = selectedTeam?.name || userDisplayName;
      const subId = makeId('sub');
      const subDoc: IcpcSubmissionDoc = {
        id: subId,
        contestId: session.id,
        teamId: effectiveTeamId,
        teamName: effectiveTeamName.slice(0, 100),
        problemId: activeProblem.id,
        submitterUid: userUid,
        language: lang === 'python' ? 'python' : 'javascript',
        verdict,
        submittedAtMin: Math.max(1, elapsedMin),
        penaltyMinutes: verdict === 'AC' ? Math.max(1, elapsedMin) : 20,
        isScoreboardEntry: true,
      };
      setSubmissions((prev) => [...prev, subDoc]);
      await onAttemptRecorded(activeProblem, verdict);

      if (verdict === 'AC') {
        const alreadySolved = scoreboard.firstSolveByProblem[activeProblem.id];
        if (!alreadySolved || alreadySolved.teamId === effectiveTeamId) {
          onAwardBadge('icpc_first_balloon');
          setBalloonToast(
            isEn
              ? `First-to-Solve Balloon claimed on ${activeProblem.code}!`
              : `حصلت على بالون أول حل (First Solve) للمسألة ${activeProblem.code}!`,
          );
        }
      }

      try {
        await setDoc(doc(db, 'icpcSubmissions', subId), {
          ...subDoc,
          createdAt: serverTimestamp(),
        });
      } catch {
        // local state already updated cleanly
      }
    }

    setIsRunning(false);
  };

  const handleFinishContest = () => {
    const effectiveTeamId = selectedTeam?.id || (userUid ? `solo_${userUid}` : 'guest');
    const myRow = scoreboard.rows.find((r) => r.teamId === effectiveTeamId);
    const report = buildPostMortem({
      session: { ...session, finished: true, finishedAtMs: Date.now() },
      problemBank: contestProblems,
      problemIds: contestProblems.map((p) => p.id),
      teamRow: myRow,
    });
    setSession((prev) => ({ ...prev, finished: true, finishedAtMs: Date.now(), revealedFreeze: true }));
    setPostMortem(report);
    if (session.durationMin >= 300) {
      onAwardBadge('icpc_5h_finisher');
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !teamNameDraft.trim()) return;
    const teamId = makeId('tm');
    const joinCode = genTeamCode();
    const team: IcpcTeamDoc = {
      id: teamId,
      name: teamNameDraft.trim().slice(0, 100),
      university: teamUniDraft.trim().slice(0, 160),
      joinCode,
      captainUid: userUid,
      memberUids: [userUid],
      memberNames: [userDisplayName.slice(0, 80)],
    };
    const invite: IcpcTeamInviteDoc = {
      joinCode,
      teamId,
      teamName: team.name,
      captainUid: userUid,
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'icpcTeams', teamId), {
      ...team,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'icpcTeamInvites', joinCode), {
      ...invite,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    setMyTeams((prev) => [team, ...prev]);
    setSelectedTeamId(teamId);
    setTeamNameDraft('');
    setTeamFeedback(isEn ? `Team created! Share code: ${joinCode}` : `تم إنشاء الفريق! كود الانضمام: ${joinCode}`);
  };

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !joinCodeDraft.trim()) return;
    const cleanCode = joinCodeDraft.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const invSnap = await getDoc(doc(db, 'icpcTeamInvites', cleanCode));
    if (!invSnap.exists()) {
      setTeamFeedback(isEn ? 'Team invite code not found.' : 'كود الانضمام غير موجود.');
      return;
    }
    const inv = invSnap.data() as IcpcTeamInviteDoc;
    const teamSnap = await getDoc(doc(db, 'icpcTeams', inv.teamId));
    if (!teamSnap.exists()) return;
    const teamData = teamSnap.data() as IcpcTeamDoc;
    if (teamData.memberUids.includes(userUid)) {
      setTeamFeedback(isEn ? 'Already a member.' : 'أنت عضو بالفعل في هذا الفريق.');
      return;
    }
    if (teamData.memberUids.length >= 3) {
      setTeamFeedback(isEn ? 'Team already has 3 members (ICPC max).' : 'الفريق مكتمل (3 أعضاء كحد أقصى).');
      return;
    }
    await updateDoc(doc(db, 'icpcTeams', teamData.id), {
      memberUids: arrayUnion(userUid),
      memberNames: arrayUnion(userDisplayName.slice(0, 80)),
      updatedAt: serverTimestamp(),
    });
    const updated: IcpcTeamDoc = {
      ...teamData,
      memberUids: [...teamData.memberUids, userUid],
      memberNames: [...teamData.memberNames, userDisplayName.slice(0, 80)],
    };
    setMyTeams((prev) => [updated, ...prev]);
    setSelectedTeamId(updated.id);
    setJoinCodeDraft('');
    setTeamFeedback(isEn ? `Joined ${updated.name}!` : `انضممت إلى ${updated.name}!`);
  };

  const handlePassKeyboard = async (idx: number) => {
    if (!selectedTeam || !workspace) return;
    const nextUid = selectedTeam.memberUids[idx];
    const nextName = selectedTeam.memberNames[idx] || 'Teammate';
    const nextRoles: Record<string, IcpcTeamSeatRole> = { ...(workspace.rolesByUid || {}) };
    selectedTeam.memberUids.forEach((uid, i) => {
      nextRoles[uid] = uid === nextUid ? 'typist' : i % 2 === 0 ? 'reader' : 'debugger';
    });
    await passTeamKeyboard({
      teamId: selectedTeam.id,
      nextHolderUid: nextUid,
      nextHolderName: nextName,
      rolesByUid: nextRoles,
    });
  };

  const handleSendTeamChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeam || !workspace || !userUid || !chatDraft.trim()) return;
    const nextMsgs = [
      ...(workspace.chatMessages || []),
      {
        id: makeId('msg'),
        uid: userUid,
        senderName: userDisplayName,
        text: chatDraft.trim().slice(0, 400),
        createdAt: new Date().toISOString(),
      },
    ];
    setChatDraft('');
    await updateTeamWhiteboardOrChat({ teamId: selectedTeam.id, chatMessages: nextMsgs });
  };

  const handleAskClarification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !activeProblem || !clarQuestion.trim()) return;
    const created = await submitClarificationQuestion({
      contestId: session.id,
      problemId: activeProblem.id,
      authorUid: userUid,
      authorName: userDisplayName,
      question: clarQuestion,
    });
    setClarifications((prev) => [created, ...prev]);
    setClarQuestion('');
  };

  const handleReplyClarification = async (clarId: string) => {
    const ans = clarReplyById[clarId]?.trim();
    if (!isTeacherOrAdmin || !ans) return;
    await answerClarificationQuestion({ clarId, answer: ans, answeredBy: userDisplayName });
    setClarifications((prev) =>
      prev.map((c) => (c.id === clarId ? { ...c, answer: ans, answeredBy: userDisplayName } : c)),
    );
    setClarReplyById((p) => ({ ...p, [clarId]: '' }));
  };

  return (
    <div className="space-y-5">
      {/* Contest Controls, Mode Switcher, & Live Phase-Colored Clock */}
      <div className="rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSetId}
              onChange={(e) => startContestSession(e.target.value, mode)}
              className="px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-extrabold text-[var(--hc-text)]"
            >
              {ICPC_MOCK_CONTEST_SETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {isEn ? s.titleEn : s.titleAr} ({s.problemIds.length}p)
                </option>
              ))}
              {customContests.map((c) => (
                <option key={c.id} value={c.id}>
                  {isEn && c.titleEn ? c.titleEn : c.title}
                </option>
              ))}
            </select>

            <div className="inline-flex flex-wrap rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] p-1 text-[11px] font-extrabold">
              {(
                [
                  ['solo', isEn ? 'Solo' : 'فردي'],
                  ['team_one_pc', isEn ? '1-PC Team' : 'فريق (جهاز واحد)'],
                  ['sprint_2h', isEn ? '2h Sprint' : 'سباق ساعتين'],
                  ['full_5h', isEn ? '5h Full' : 'محاكاة 5 ساعات'],
                  ['virtual_replay', isEn ? 'Virtual Replay' : 'إعادة افتراضية'],
                ] as Array<[IcpcContestMode, string]>
              ).map(([mId, label]) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => startContestSession(selectedSetId, mId)}
                  className={`whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg transition-all ${
                    mode === mId
                      ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)]'
                      : 'text-[var(--hc-muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Phase Clock */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`px-3.5 py-2 rounded-xl border font-mono text-xs font-black tabular-nums inline-flex items-center gap-2 ${
                phaseColor === 'rose'
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                  : phaseColor === 'amber'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatClock(remainingSec)}</span>
              {scoreboard.isFrozenNow && (
                <span className="text-[10px] font-sans font-black">
                  · {isEn ? 'FROZEN' : 'الترتيب مجمد'}
                </span>
              )}
            </div>

            {!session.revealedFreeze && (
              <button
                type="button"
                onClick={() => setSession((p) => ({ ...p, revealedFreeze: true }))}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-extrabold text-[var(--hc-text)] hover:border-[var(--hc-cyan)]"
              >
                <Eye className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                <span>{isEn ? 'Reveal Freeze' : 'فك التجميد'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFinishContest}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{isEn ? 'End & Post-Mortem' : 'إنهاء وتحليل الأداء'}</span>
            </button>
          </div>
        </div>

        {/* Honest Deterrence Anti-Cheat Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--hc-border)] text-[11px] text-[var(--hc-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {isEn
              ? `Integrity deterrence monitor: ${session.tabSwitches} tab switch(es) logged for coach review — never auto-disqualifies.`
              : `مؤشر النزاهة التوعوي: تم رصد ${session.tabSwitches} تبديل نافذة لمراجعة الكوتش — لا يتم استبعاد أي طالب تلقائياً.`}
          </span>
          {selectedTeam && (
            <span className="font-bold text-[var(--hc-cyan)]">
              {isEn ? `Competing as Team: ${selectedTeam.name}` : `المنافسة باسم الفريق: ${selectedTeam.name}`}
            </span>
          )}
        </div>
      </div>

      {/* First-Solve Balloon Notification */}
      {balloonToast && (
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="rounded-2xl p-4 bg-gradient-to-r from-amber-500/15 via-cyan-500/15 to-violet-500/15 border border-amber-500/40 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <BalloonSvg color="#f59e0b" />
            <span className="text-xs sm:text-sm font-black text-[var(--hc-text)]">{balloonToast}</span>
          </div>
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
        </motion.div>
      )}

      {/* Post-Mortem Automatic Summary */}
      {postMortem && (
        <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-cyan)]/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-black text-[var(--hc-cyan)]">
                {isEn ? 'AUTOMATIC POST-MORTEM REPORT' : 'التقرير التلقائي بعد المسابقة'}
              </span>
              <h3 className="text-base sm:text-lg font-black text-[var(--hc-text)]">
                {isEn ? postMortem.titleEn : postMortem.titleAr}
              </h3>
            </div>
            {postMortem.upsolveIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onAddToUpsolveQueue(postMortem.upsolveIds);
                  setUpsolveAddedMsg(true);
                }}
                className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs"
              >
                {upsolveAddedMsg
                  ? isEn
                    ? 'Added to Upsolve Queue ✓'
                    : 'أُضيفت لقائمة الـ Upsolve ✓'
                  : isEn
                  ? `Add ${postMortem.upsolveIds.length} Missed to Upsolve`
                  : `أضف ${postMortem.upsolveIds.length} مسائل للـ Upsolve`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
            <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
              <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Solved' : 'محلولة'}</p>
              <p className="text-lg font-black text-emerald-500">{postMortem.solvedIds.length}</p>
            </div>
            <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
              <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Missed' : 'لم تُحل'}</p>
              <p className="text-lg font-black text-rose-500">{postMortem.missedIds.length}</p>
            </div>
            <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
              <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Wrong Tries' : 'محاولات خاطئة'}</p>
              <p className="text-lg font-black text-amber-500">{postMortem.totalWrongAttempts}</p>
            </div>
            <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]">
              <p className="text-[10px] text-[var(--hc-muted)]">{isEn ? 'Penalty (min)' : 'العقوبة (دقيقة)'}</p>
              <p className="text-lg font-black text-[var(--hc-cyan)]">{postMortem.penaltyMinutes}</p>
            </div>
          </div>

          {postMortem.weakTagsToStudy.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[var(--hc-muted)]">
                {isEn ? 'Topics to drill next:' : 'مواضيع مقترحة للمراجعة:'}
              </span>
              {postMortem.weakTagsToStudy.map((tg) => (
                <span key={tg} className="px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)] font-mono text-[11px] font-bold text-amber-500">
                  {tg}
                </span>
              ))}
              {postMortem.missedIds[0] && (
                <button
                  type="button"
                  onClick={() => onOpenTrainingProblem(postMortem.missedIds[0])}
                  className="text-[var(--hc-cyan)] font-extrabold underline ms-auto"
                >
                  {isEn ? 'Upsolve First Missed Problem →' : 'ابدأ حل أول مسألة فائتة ←'}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* One-Computer Team Mode Panel (active when 1-PC Team selected) */}
      {mode === 'team_one_pc' && (
        <section className="rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-violet)]/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Keyboard className="w-5 h-5 text-[var(--hc-violet)]" />
              <div>
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? 'One-Computer ICPC Team Simulation' : 'محاكاة الفريق على جهاز واحد (One-PC Mode)'}
                </h3>
                <p className="text-[11px] text-[var(--hc-muted)]">
                  {isEn
                    ? 'Only 1 teammate holds the keyboard lock at a time while others act as Reader & Debugger.'
                    : 'عضو واحد فقط يملك صلاحية الكتابة في المحرر بينما يتولى الباقون القراءة ومراجعة الحالات الحافة.'}
                </p>
              </div>
            </div>

            {selectedTeam && workspace && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-violet-500/15 text-violet-400 text-xs font-black">
                  {isEn ? `Typist: ${workspace.keyboardHolderName}` : `الكاتب الحالي: ${workspace.keyboardHolderName}`}
                </span>
                {selectedTeam.memberUids.map((uid, idx) => {
                  const isHolder = uid === workspace.keyboardHolderUid;
                  return (
                    <button
                      key={uid}
                      type="button"
                      disabled={isHolder || (workspace.keyboardHolderUid !== userUid && selectedTeam.captainUid !== userUid)}
                      onClick={() => void handlePassKeyboard(idx)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border ${
                        isHolder
                          ? 'border-[var(--hc-cyan)] bg-cyan-500/15 text-[var(--hc-cyan)]'
                          : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-text)] disabled:opacity-45'
                      }`}
                    >
                      {isHolder
                        ? `${selectedTeam.memberNames[idx] || 'Member'} (Typist)`
                        : isEn
                        ? `Pass to ${selectedTeam.memberNames[idx] || 'Member'}`
                        : `مرّر الكيبورد لـ ${selectedTeam.memberNames[idx] || 'العضو'}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!selectedTeam ? (
            <p className="text-xs font-bold text-amber-500">
              {isEn
                ? 'Create or join a team below to enable shared One-Computer keyboard handoff & team chat.'
                : 'أنشئ فريقاً أو انضم لفريق بالأسفل لتفعيل تمرير الكيبورد واللوح المشترك.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-[var(--hc-muted)]">
                  {isEn ? 'Shared Team Whiteboard (Ideas / Edge Cases)' : 'لوح الأفكار المشترك للفريق'}
                </label>
                <textarea
                  rows={3}
                  value={workspace?.whiteboardNotes || ''}
                  onChange={(e) =>
                    void updateTeamWhiteboardOrChat({
                      teamId: selectedTeam.id,
                      whiteboardNotes: e.target.value,
                    })
                  }
                  placeholder={isEn ? 'Jot complexity bounds or edge cases for your team...' : 'سجل الملاحظات والتعقيد الزمني وحالات الحافة...'}
                  className="w-full p-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-[var(--hc-muted)]">
                  {isEn ? 'Team Quick Chat' : 'محادثة الفريق السريعة'}
                </label>
                <div className="h-20 overflow-y-auto p-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-1 text-[11px]">
                  {(workspace?.chatMessages || []).length === 0 ? (
                    <span className="text-[var(--hc-muted)]">{isEn ? 'No team messages yet.' : 'لا توجد رسائل بعد.'}</span>
                  ) : (
                    (workspace?.chatMessages || []).map((m) => (
                      <p key={m.id} className="text-[var(--hc-text)]">
                        <strong className="text-[var(--hc-cyan)]">{m.senderName}: </strong>
                        {m.text}
                      </p>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendTeamChat} className="flex gap-1.5">
                  <input
                    type="text"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder={isEn ? 'Ping teammate...' : 'رسالة للفريق...'}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
                  />
                  <button type="submit" className="px-3 py-1.5 rounded-lg hc-gradient-bg text-xs font-extrabold">
                    {isEn ? 'Send' : 'إرسال'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Contest Grid: Problems + Scoreboard + Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {contestProblems.map((p, idx) => {
              const bColor = BALLOON_PALETTE[idx % BALLOON_PALETTE.length];
              const hasFirst = Boolean(scoreboard.firstSolveByProblem[p.id]);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActiveProblemId(p.id);
                    setVerdictBanner(null);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 transition-all ${
                    activeProblem?.id === p.id
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-cyan)]'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                  }`}
                >
                  {hasFirst && <BalloonSvg color={bColor} />}
                  <span>
                    {String.fromCharCode(65 + idx)}. {isEn ? p.titleEn : p.titleAr}
                  </span>
                </button>
              );
            })}
          </div>

          {activeProblem && (
            <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-black text-[var(--hc-text)]">
                  {activeProblem.code}. {isEn ? activeProblem.titleEn : activeProblem.titleAr}
                </h3>
                <span className="font-mono text-[11px] font-bold text-[var(--hc-muted)]">
                  TL {(activeProblem.timeLimitMs / 1000).toFixed(1)}s · {activeProblem.memoryLimitMb}MB
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--hc-text)] leading-relaxed">
                {isEn ? activeProblem.statementEn : activeProblem.statementAr}
              </p>
              <div className="text-xs space-y-1.5">
                <p>
                  <strong className="text-[var(--hc-cyan)]">{isEn ? 'Input: ' : 'المدخلات: '}</strong>
                  <span className="text-[var(--hc-muted)]">
                    {isEn ? activeProblem.inputFormatEn : activeProblem.inputFormatAr}
                  </span>
                </p>
                <p>
                  <strong className="text-[var(--hc-cyan)]">{isEn ? 'Output: ' : 'المخرجات: '}</strong>
                  <span className="text-[var(--hc-muted)]">
                    {isEn ? activeProblem.outputFormatEn : activeProblem.outputFormatAr}
                  </span>
                </p>
              </div>
              <div className="space-y-2">
                {activeProblem.samples.map((smp, i) => (
                  <div key={i} dir="ltr" className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-950 font-mono text-xs text-left">
                    <div>
                      <p className="text-[10px] text-slate-400">Sample Input</p>
                      <pre className="text-cyan-300 whitespace-pre-wrap">{smp.stdin}</pre>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Sample Output</p>
                      <pre className="text-emerald-300 whitespace-pre-wrap">{smp.expectedStdout}</pre>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Animated Scoreboard with Freeze & First-Solve Balloons */}
          <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>{isEn ? 'ICPC Scoreboard (20m Penalty)' : 'جدول الترتيب (عقوبة 20 دقيقة)'}</span>
              </h3>
              <span className="text-[11px] font-mono text-[var(--hc-muted)] tabular-nums">
                {scoreboard.rows.length} {isEn ? 'teams' : 'فريق'}
              </span>
            </div>

            {scoreboard.rows.length === 0 ? (
              <p className="text-xs text-[var(--hc-muted)]">
                {isEn ? 'Submit an attempt or switch to Virtual Replay to see live standings.' : 'أرسل تسليماً أو جرّب وضع الإعادة الافتراضية لرؤية الترتيب والبالونات.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--hc-border)] text-[var(--hc-muted)]">
                      <th className="py-2 px-1.5 text-start">#</th>
                      <th className="py-2 px-1.5 text-start">{isEn ? 'Team' : 'الفريق'}</th>
                      <th className="py-2 px-1.5 text-center">{isEn ? 'AC' : 'حل'}</th>
                      <th className="py-2 px-1.5 text-center">{isEn ? 'Pen' : 'عقوبة'}</th>
                      {contestProblems.map((p, idx) => (
                        <th key={p.id} className="py-2 px-1 text-center font-mono">
                          {String.fromCharCode(65 + idx)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scoreboard.rows.map((row, rIdx) => (
                      <motion.tr
                        key={row.teamId}
                        layout={!reduceMotion}
                        className="border-b border-[var(--hc-border)]/50"
                      >
                        <td className="py-2 px-1.5 font-mono font-bold">{rIdx + 1}</td>
                        <td className="py-2 px-1.5 font-bold text-[var(--hc-text)] max-w-[130px] truncate">
                          {row.teamName}
                          {row.isGhost && (
                            <span className="text-[9px] text-[var(--hc-muted)] ms-1">(Ghost)</span>
                          )}
                        </td>
                        <td className="py-2 px-1.5 text-center font-black text-emerald-500">{row.solved}</td>
                        <td className="py-2 px-1.5 text-center font-mono text-[var(--hc-muted)]">{row.penalty}</td>
                        {contestProblems.map((p, pIdx) => {
                          const cell = row.problems[p.id];
                          return (
                            <td key={p.id} className="py-1.5 px-1 text-center font-mono">
                              {cell?.frozenPending ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-black">?</span>
                              ) : cell?.solved ? (
                                <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-500 font-bold">
                                  {cell.isFirstSolve && <BalloonSvg color={BALLOON_PALETTE[pIdx % BALLOON_PALETTE.length]} />}
                                  +{cell.wrongTries > 0 ? cell.wrongTries : ''}
                                </span>
                              ) : cell && cell.wrongTries > 0 ? (
                                <span className="px-1 py-0.5 rounded bg-rose-500/20 text-rose-500">
                                  -{cell.wrongTries}
                                </span>
                              ) : (
                                <span className="text-[var(--hc-muted)]">·</span>
                              )}
                            </td>
                          );
                        })}
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right: Code Editor + Clarifications + Team Management */}
        <div className="lg:col-span-7 space-y-4">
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
                  {isEn ? 'Server Judge: Coming Soon' : 'التحكيم السحابي: قريباً'}
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleJudgeAttempt(true)}
                disabled={isRunning || !canTypeInWorkspace || isServerJudgeLocked}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isServerJudgeLocked ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Send className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>
                  {isServerJudgeLocked
                    ? isEn
                      ? 'Contest Judge (Coming Soon)'
                      : 'التحكيم الرسمي (قريباً)'
                    : isEn
                    ? 'Submit Contest Solution'
                    : 'تسليم رسمي للمسابقة'}
                </span>
              </button>
            </div>
          </div>

          {!canTypeInWorkspace && (
            <div className="rounded-xl p-3 bg-violet-500/12 border border-violet-500/35 text-xs font-bold text-violet-300">
              {isEn
                ? `Editor locked: ${workspace?.keyboardHolderName} currently holds the One-Computer keyboard.`
                : `المحرر للقراءة فقط: الكيبورد الآن مع ${workspace?.keyboardHolderName}.`}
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
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {verdictBanner.detail}
              </span>
              <span className="font-mono font-black px-2 py-0.5 rounded bg-black/20">
                {verdictBanner.comingSoon ? (isEn ? 'COMING SOON' : 'قريباً') : verdictBanner.verdict}
              </span>
            </div>
          )}

          {activeProblem && (
            <CodeWorkspaceEditor
              language={lang}
              editorMode={lang}
              code={currentCode}
              onChange={handleCodeChange}
              onRun={() => void handleJudgeAttempt(false)}
              onReset={() => handleCodeChange(activeProblem.starterCode[lang] || '')}
              readOnly={!canTypeInWorkspace}
              isDark={isDark}
              locale={isEn ? 'en' : 'ar'}
              isRunning={isRunning}
              pyodideStatus={pyodideStatus}
              runResult={null}
              runLabel={lang === 'python' ? (isEn ? 'Run Samples' : 'اختبار الأمثلة') : isEn ? 'Run Judge' : 'تشغيل'}
              minHeight="280px"
              fontSize={fontSize}
              ligatures={ligatures}
              softWrap={softWrap}
              lowDataMode={lowDataMode}
              showMobileSymbols
            />
          )}

          {/* Contest Clarifications Feed */}
          <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
            <h3 className="text-xs sm:text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--hc-cyan)]" />
              <span>{isEn ? 'Judge Clarifications' : 'استفسارات لجنة التحكيم (Clarifications)'}</span>
            </h3>
            {userUid && (
              <form onSubmit={handleAskClarification} className="flex gap-2">
                <input
                  type="text"
                  value={clarQuestion}
                  onChange={(e) => setClarQuestion(e.target.value)}
                  placeholder={isEn ? 'Ask judges about constraints or statement...' : 'اسأل اللجنة عن صيغة المدخلات أو الحدود...'}
                  className="flex-1 px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
                />
                <button type="submit" className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs">
                  {isEn ? 'Ask' : 'إرسال'}
                </button>
              </form>
            )}
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {clarifications.length === 0 ? (
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'No clarifications asked yet.' : 'لا توجد استفسارات بعد.'}
                </p>
              ) : (
                clarifications.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-1.5 text-xs">
                    <div className="flex justify-between text-[11px] font-bold text-[var(--hc-muted)]">
                      <span>{c.authorName}</span>
                      <span className="font-mono text-[var(--hc-cyan)]">{c.problemId}</span>
                    </div>
                    <p className="font-bold text-[var(--hc-text)]">Q: {c.question}</p>
                    {c.answer ? (
                      <p className="text-emerald-500 font-bold">
                        A ({c.answeredBy}): {c.answer}
                      </p>
                    ) : (
                      isTeacherOrAdmin && (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            value={clarReplyById[c.id] || ''}
                            onChange={(e) => setClarReplyById((p) => ({ ...p, [c.id]: e.target.value }))}
                            placeholder={isEn ? 'Coach reply...' : 'رد الكوتش...'}
                            className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReplyClarification(c.id)}
                            className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-500 font-extrabold text-[11px]"
                          >
                            {isEn ? 'Reply' : 'رد'}
                          </button>
                        </div>
                      )
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Team Management (1-3 members) */}
          <section className="rounded-2xl p-4 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--hc-cyan)]" />
                <span>{isEn ? 'ICPC Teams (1–3 Members)' : 'فرق ICPC (من 1 إلى 3 أعضاء)'}</span>
              </h3>
              {myTeams.length > 0 && (
                <select
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-cyan)]"
                >
                  <option value="">{isEn ? 'Compete Solo' : 'مشاركة فردية'}</option>
                  {myTeams.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {tm.name} ({tm.joinCode})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!userUid ? (
              <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl hc-gradient-bg font-extrabold text-xs">
                {isEn ? 'Sign in to create or join a team' : 'سجّل دخولك لتكوين أو الانضمام لفريق'}
              </button>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <form onSubmit={handleCreateTeam} className="space-y-2 p-3 rounded-xl bg-[var(--hc-surface-2)]">
                  <p className="text-xs font-black text-[var(--hc-text)] inline-flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                    {isEn ? 'Create Team' : 'إنشاء فريق'}
                  </p>
                  <input
                    type="text"
                    required
                    value={teamNameDraft}
                    onChange={(e) => setTeamNameDraft(e.target.value)}
                    placeholder={isEn ? 'Team name' : 'اسم الفريق'}
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                  />
                  <input
                    type="text"
                    value={teamUniDraft}
                    onChange={(e) => setTeamUniDraft(e.target.value)}
                    placeholder={isEn ? 'University' : 'الجامعة'}
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs"
                  />
                  <button type="submit" className="w-full py-2 rounded-lg hc-gradient-bg font-extrabold text-xs">
                    {isEn ? 'Create' : 'إنشاء'}
                  </button>
                </form>

                <form onSubmit={handleJoinTeam} className="space-y-2 p-3 rounded-xl bg-[var(--hc-surface-2)]">
                  <p className="text-xs font-black text-[var(--hc-text)] inline-flex items-center gap-1">
                    <UserPlus className="w-3.5 h-3.5 text-[var(--hc-violet)]" />
                    {isEn ? 'Join by Invite Code' : 'انضمام بكود الفريق'}
                  </p>
                  <input
                    dir="ltr"
                    type="text"
                    required
                    value={joinCodeDraft}
                    onChange={(e) => setJoinCodeDraft(e.target.value)}
                    placeholder="TMXXXXXX"
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] font-mono text-xs uppercase"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-extrabold text-[var(--hc-cyan)]"
                  >
                    {isEn ? 'Join Team' : 'انضم للفريق'}
                  </button>
                </form>
              </div>
            )}

            {teamFeedback && <p className="text-xs font-bold text-emerald-500">{teamFeedback}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
