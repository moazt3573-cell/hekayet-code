import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  LogOut,
  Plus,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ICPC_MOCK_CONTEST_SETS, ICPC_PROBLEMS_BANK } from '../../data/icpc/problemsBank';
import {
  buildBalancedTeamsOf3,
  computeTeamReadinessReport,
  exportMembersCsv,
} from '../../lib/icpcEngine';
import {
  createCoachGroup,
  joinCoachGroupWithConsent,
  leaveCoachGroup,
  loadCoachGroupMembers,
  loadCoachGroups,
  updateCoachGroupAssignments,
} from '../../lib/icpcService';
import {
  IcpcAcademyProgress,
  IcpcCoachGroupDoc,
  IcpcCoachMemberDoc,
} from '../../types/icpcAcademy';

interface IcpcCoachViewProps {
  progress: IcpcAcademyProgress;
  userUid?: string;
  userDisplayName: string;
  userUniversity?: string;
  isTeacherOrAdmin: boolean;
  isEn: boolean;
  onOpenAuth: () => void;
}

interface JoinedGroupEntry {
  groupId: string;
  groupName: string;
  joinCode: string;
}

const JOINED_GROUPS_KEY_PREFIX = 'hc_icpc_joined_groups_';

function downloadCsvFile(filename: string, csvText: string) {
  const blob = new Blob([`\ufeff${csvText}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function IcpcCoachView({
  progress,
  userUid,
  userDisplayName,
  userUniversity = '',
  isTeacherOrAdmin,
  isEn,
  onOpenAuth,
}: IcpcCoachViewProps) {
  // Student Join / Leave state
  const [joinCode, setJoinCode] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [joinedGroups, setJoinedGroups] = useState<JoinedGroupEntry[]>([]);

  // Coach state
  const [groups, setGroups] = useState<IcpcCoachGroupDoc[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('');
  const [members, setMembers] = useState<IcpcCoachMemberDoc[]>([]);
  const [groupNameDraft, setGroupNameDraft] = useState('');
  const [groupUniDraft, setGroupUniDraft] = useState(userUniversity);
  const [assignSaved, setAssignSaved] = useState(false);

  useEffect(() => {
    if (!userUid) {
      setJoinedGroups([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`${JOINED_GROUPS_KEY_PREFIX}${userUid}`);
      if (raw) setJoinedGroups(JSON.parse(raw) as JoinedGroupEntry[]);
    } catch {
      setJoinedGroups([]);
    }
  }, [userUid]);

  const persistJoinedGroups = (next: JoinedGroupEntry[]) => {
    setJoinedGroups(next);
    if (!userUid) return;
    try {
      localStorage.setItem(`${JOINED_GROUPS_KEY_PREFIX}${userUid}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const refreshCoachData = useCallback(async () => {
    if (!userUid || !isTeacherOrAdmin) return;
    const list = await loadCoachGroups(userUid);
    setGroups(list);
    if (list.length > 0) {
      const targetId = activeGroupId && list.some((g) => g.id === activeGroupId) ? activeGroupId : list[0].id;
      setActiveGroupId(targetId);
      const loadedMembers = await loadCoachGroupMembers(targetId);
      setMembers(loadedMembers);
    }
  }, [userUid, isTeacherOrAdmin, activeGroupId]);

  useEffect(() => {
    void refreshCoachData();
  }, [refreshCoachData]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId],
  );

  const balancedTeams = useMemo(() => buildBalancedTeamsOf3(members), [members]);
  const readiness = useMemo(() => computeTeamReadinessReport(members), [members]);

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) {
      onOpenAuth();
      return;
    }
    const clean = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const res = await joinCoachGroupWithConsent({
      joinCode: clean,
      uid: userUid,
      displayName: userDisplayName,
      progress,
      consent: consentChecked,
    });
    if (!res.ok) {
      setJoinFeedback({
        ok: false,
        msg: res.error || (isEn ? 'Could not join group.' : 'تعذر الانضمام للمجموعة.'),
      });
      return;
    }
    const entry: JoinedGroupEntry = {
      groupId: res.groupId || clean,
      groupName: res.groupName || clean,
      joinCode: clean,
    };
    const next = [entry, ...joinedGroups.filter((g) => g.joinCode !== clean)];
    persistJoinedGroups(next);
    setJoinCode('');
    setJoinFeedback({
      ok: true,
      msg: isEn ? `Joined ${entry.groupName}!` : `تم الانضمام إلى ${entry.groupName}!`,
    });
  };

  const handleLeaveGroup = async (entry: JoinedGroupEntry) => {
    if (!userUid) return;
    try {
      await leaveCoachGroup(entry.groupId, userUid);
    } catch {
      // also clean up local tracking
    }
    persistJoinedGroups(joinedGroups.filter((g) => g.joinCode !== entry.joinCode));
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !isTeacherOrAdmin || !groupNameDraft.trim()) return;
    const created = await createCoachGroup({
      coachUid: userUid,
      coachName: userDisplayName,
      name: groupNameDraft,
      university: groupUniDraft || 'Egyptian Technological University',
    });
    setGroups((prev) => [created, ...prev]);
    setActiveGroupId(created.id);
    setMembers([]);
    setGroupNameDraft('');
  };

  const handleSelectGroup = async (gid: string) => {
    setActiveGroupId(gid);
    const list = await loadCoachGroupMembers(gid);
    setMembers(list);
  };

  const handleToggleAssignedMock = async (setId: string) => {
    if (!activeGroup) return;
    const exists = activeGroup.assignedContestSetIds.includes(setId);
    const nextSets = exists
      ? activeGroup.assignedContestSetIds.filter((x) => x !== setId)
      : [...activeGroup.assignedContestSetIds, setId];
    const updated = { ...activeGroup, assignedContestSetIds: nextSets };
    setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? updated : g)));
    await updateCoachGroupAssignments({
      groupId: activeGroup.id,
      assignedContestSetIds: nextSets,
      assignedProblemIds: activeGroup.assignedProblemIds,
    });
    setAssignSaved(true);
    setTimeout(() => setAssignSaved(false), 2000);
  };

  const handleToggleAssignedProblem = async (pid: string) => {
    if (!activeGroup) return;
    const exists = activeGroup.assignedProblemIds.includes(pid);
    const nextProbs = exists
      ? activeGroup.assignedProblemIds.filter((x) => x !== pid)
      : [...activeGroup.assignedProblemIds, pid];
    const updated = { ...activeGroup, assignedProblemIds: nextProbs };
    setGroups((prev) => prev.map((g) => (g.id === activeGroup.id ? updated : g)));
    await updateCoachGroupAssignments({
      groupId: activeGroup.id,
      assignedContestSetIds: activeGroup.assignedContestSetIds,
      assignedProblemIds: nextProbs,
    });
    setAssignSaved(true);
    setTimeout(() => setAssignSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Student Join Coach Group with Explicit Consent */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[var(--hc-cyan)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)]">
              {isEn ? 'Join a University Coach Group (With Consent)' : 'الانضمام لمجموعة كوتش الجامعة (بموافقة صريحة)'}
            </h2>
            <p className="text-xs text-[var(--hc-muted)] mt-0.5">
              {isEn
                ? 'Your coach can only view your training rating, strong/weak tags, and readiness metrics after you grant explicit consent — and you may leave at any time.'
                : 'لن يتمكن الكوتش من الاطلاع على تقييمك ونقاط قوتك وضعفك إلا بعد موافقتك الصريحة هنا، ويمكنك المغادرة في أي وقت.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinGroup} className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              dir="ltr"
              type="text"
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="CGXXXXXX"
              className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs uppercase text-[var(--hc-text)]"
            />
            <button type="submit" className="px-5 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs">
              {isEn ? 'Join Coach Group' : 'انضمام للمجموعة'}
            </button>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--hc-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 accent-cyan-500"
            />
            <span>
              {isEn
                ? 'I explicitly consent to sharing my ICPC Academy rating, solved count, and topic strengths/weaknesses with this group coach.'
                : 'أوافق صراحةً على مشاركة تقييمي وعدد المسائل المحلولة ونقاط القوة والضعف مع كوتش هذه المجموعة.'}
            </span>
          </label>
        </form>

        {joinFeedback && (
          <p className={`text-xs font-bold ${joinFeedback.ok ? 'text-emerald-500' : 'text-rose-500'}`}>
            {joinFeedback.msg}
          </p>
        )}

        {joinedGroups.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--hc-border)]">
            {joinedGroups.map((jg) => (
              <div
                key={jg.joinCode}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs font-bold"
              >
                <span>{jg.groupName}</span>
                <code className="font-mono text-[var(--hc-cyan)]">{jg.joinCode}</code>
                <button
                  type="button"
                  onClick={() => void handleLeaveGroup(jg)}
                  className="text-rose-500 hover:underline inline-flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>{isEn ? 'Leave' : 'مغادرة'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Coach / Instructor Section */}
      {isTeacherOrAdmin ? (
        <div className="space-y-5">
          {/* Create University Group + Group Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCreateGroup}
              className="lg:col-span-5 rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3"
            >
              <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[var(--hc-cyan)]" />
                <span>{isEn ? 'Create University Training Group' : 'إنشاء مجموعة تدريب جامعية جديدة'}</span>
              </h3>
              <input
                type="text"
                required
                value={groupNameDraft}
                onChange={(e) => setGroupNameDraft(e.target.value)}
                placeholder={isEn ? 'Group name (e.g. October Tech ECPC Squad)' : 'اسم المجموعة (مثلاً: فريق جامعة 6 أكتوبر)'}
                className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
              />
              <input
                type="text"
                value={groupUniDraft}
                onChange={(e) => setGroupUniDraft(e.target.value)}
                placeholder={isEn ? 'University' : 'الجامعة'}
                className="w-full px-3 py-2 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs">
                {isEn ? 'Create Group & Generate Code' : 'إنشاء المجموعة وإصدار الكود'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl p-4 sm:p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--hc-cyan)]" />
                  <span>{isEn ? 'My Coach Groups' : 'مجموعات التدريب الخاصة بي'}</span>
                </h3>
                {activeGroup && (
                  <div className="flex items-center gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => downloadCsvFile(`icpc-group-${activeGroup.joinCode}.csv`, exportMembersCsv(members))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-bold"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl hc-gradient-bg text-xs font-extrabold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Print Report' : 'طباعة التقرير'}</span>
                    </button>
                  </div>
                )}
              </div>

              {groups.length === 0 ? (
                <p className="text-xs text-[var(--hc-muted)]">
                  {isEn ? 'Create your first university training group to invite students and build teams of 3.' : 'أنشئ أول مجموعة تدريبية لدعوة طلابك وتكوين فرق ثلاثية متوازنة.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => void handleSelectGroup(g.id)}
                      className={`px-3.5 py-2 rounded-xl border text-start transition-all ${
                        g.id === activeGroupId
                          ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                          : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
                      }`}
                    >
                      <p className="text-xs font-black">{g.name}</p>
                      <p className="text-[10px] font-mono text-[var(--hc-cyan)]">Code: {g.joinCode}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {activeGroup && (
            <>
              {/* Consented Members Table */}
              <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                <h3 className="text-sm font-black text-[var(--hc-text)]">
                  {isEn ? `Consented Trainees (${members.length})` : `الطلاب الموافقون في المجموعة (${members.length})`}
                </h3>
                {members.length === 0 ? (
                  <p className="text-xs text-[var(--hc-muted)]">
                    {isEn ? `Share join code ${activeGroup.joinCode} with students to inspect progress here.` : `شارك كود المجموعة ${activeGroup.joinCode} مع طلابك ليظهر تقدمهم بعد موافقتهم.`}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse tabular-nums">
                      <thead>
                        <tr className="border-b border-[var(--hc-border)] text-[var(--hc-muted)]">
                          <th className="py-2 px-2 text-start">{isEn ? 'Student' : 'الطالب'}</th>
                          <th className="py-2 px-2 text-center">{isEn ? 'Rating' : 'التقييم'}</th>
                          <th className="py-2 px-2 text-center">{isEn ? 'Solved' : 'حلول'}</th>
                          <th className="py-2 px-2 text-center">{isEn ? 'Streak' : 'التواصل'}</th>
                          <th className="py-2 px-2 text-start">{isEn ? 'Strong Tags' : 'نقاط القوة'}</th>
                          <th className="py-2 px-2 text-start">{isEn ? 'Weak Tags' : 'نقاط الضعف'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((m) => (
                          <tr key={m.uid} className="border-b border-[var(--hc-border)]/50">
                            <td className="py-2 px-2 font-black text-[var(--hc-text)]">{m.displayName}</td>
                            <td className="py-2 px-2 text-center font-mono text-[var(--hc-cyan)] font-bold">{m.rating}</td>
                            <td className="py-2 px-2 text-center font-bold text-emerald-500">{m.solvedCount}</td>
                            <td className="py-2 px-2 text-center">{m.streakDays}d</td>
                            <td className="py-2 px-2 font-mono text-[11px] text-emerald-500">{m.strongTags.join(', ') || '—'}</td>
                            <td className="py-2 px-2 font-mono text-[11px] text-amber-500">{m.weakTags.join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Balanced Team-of-3 Builder + Readiness Report */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <h3 className="text-sm font-black text-[var(--hc-text)]">
                    {isEn ? 'Balanced Team-of-3 Suggestions' : 'مقترح تكوين فرق ثلاثية متوازنة'}
                  </h3>
                  {balancedTeams.length === 0 ? (
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn ? 'Need at least 3 consented trainees in this group to generate balanced teams.' : 'يلزم وجود 3 طلاب موافقين على الأقل لتكوين فريق ثلاثي متكامل المهارات.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {balancedTeams.map((team) => (
                        <div key={team.teamLabel} className="p-3.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-black">
                            <span className="text-[var(--hc-cyan)]">{team.teamLabel}</span>
                            <span className="font-mono text-emerald-500">
                              {isEn ? `Topics Covered: ${team.coverageScore}` : `تغطية المواضيع: ${team.coverageScore}`}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[var(--hc-text)]">
                            {team.members.map((m) => `${m.displayName} (${m.rating})`).join(' · ')}
                          </p>
                          <p className="text-[11px] text-[var(--hc-muted)]">
                            {isEn ? team.complementarityReasonEn : team.complementarityReasonAr}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[var(--hc-text)]">
                      {isEn ? 'Squad Readiness & 2-Week Plan' : 'تقرير الجاهزية وخطة الأسبوعين'}
                    </h3>
                    <span className="text-lg font-black font-mono text-[var(--hc-cyan)] tabular-nums">
                      {readiness.readinessPercent}%
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-[var(--hc-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--hc-cyan)] rounded-full transition-all"
                      style={{ width: `${readiness.readinessPercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                    {readiness.coveredTags.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-bold">
                        ✓ {t}
                      </span>
                    ))}
                    {readiness.missingTags.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold">
                        ! {t}
                      </span>
                    ))}
                  </div>

                  <ul className="space-y-1.5 text-xs text-[var(--hc-text)] list-disc list-inside">
                    {(isEn ? readiness.twoWeekPlanEn : readiness.twoWeekPlanAr).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </section>
              </div>

              {/* Assign Mock Contests & Target Problems */}
              <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3 print:hidden">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[var(--hc-cyan)]" />
                    <span>{isEn ? 'Assign Mock Contests & Target Problems' : 'تعيين مسابقات ومهام للمجموعة'}</span>
                  </h3>
                  {assignSaved && (
                    <span className="text-xs font-bold text-emerald-500 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {isEn ? 'Updated ✓' : 'تم التحديث ✓'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[var(--hc-muted)]">
                      {isEn ? 'Mock Contest Sets' : 'مجموعات المسابقات'}
                    </p>
                    {ICPC_MOCK_CONTEST_SETS.map((s) => {
                      const checked = activeGroup.assignedContestSetIds.includes(s.id);
                      return (
                        <label key={s.id} className="flex items-center gap-2 text-xs font-bold text-[var(--hc-text)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => void handleToggleAssignedMock(s.id)}
                            className="accent-cyan-500"
                          />
                          <span>{isEn ? s.titleEn : s.titleAr}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[var(--hc-muted)]">
                      {isEn ? 'Priority Practice Problems' : 'مسائل تدريب مختارة'}
                    </p>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pe-1">
                      {ICPC_PROBLEMS_BANK.slice(0, 16).map((p) => {
                        const checked = activeGroup.assignedProblemIds.includes(p.id);
                        return (
                          <label key={p.id} className="flex items-center gap-2 text-xs text-[var(--hc-text)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => void handleToggleAssignedProblem(p.id)}
                              className="accent-cyan-500"
                            />
                            <span className="font-mono text-[var(--hc-cyan)]">{p.code}</span>
                            <span className="truncate">{isEn ? p.titleEn : p.titleAr}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
          {isEn
            ? 'Coach management tools (creating university groups, balanced Team-of-3 builder, readiness reports) unlock automatically for verified Teacher/Coach accounts.'
            : 'أدوات الكوتش (إنشاء مجموعات الجامعة، تكوين الفرق المتوازنة من 3 طلاب، تقارير الجاهزية) متاحة لحسابات الدكاترة والمعيدين المعتمدة.'}
        </div>
      )}
    </div>
  );
}
