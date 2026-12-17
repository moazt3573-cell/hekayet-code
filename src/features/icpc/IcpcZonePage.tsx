import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  Code2,
  FileText,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getIcpcCurriculum } from '../../lib/curriculumLoader';
import {
  buildDefaultProgress,
  trackToPathwayStage,
} from '../../lib/icpcEngine';
import {
  applyProblemAttemptToProgress,
  fetchRemoteJudgeStatus,
  loadAcademyProgress,
  recordSolvedMarker,
  RemoteJudgeStatus,
  saveAcademyProgress,
} from '../../lib/icpcService';
import { fetchMistakes } from '../../lib/mistakeEngine';
import { IcpcVerdict, MistakeEntry } from '../../types/academic';
import {
  IcpcAcademyProgress,
  IcpcBankProblem,
  IcpcLang,
  IcpcPlacementResult,
  IcpcTrackId,
} from '../../types/icpcAcademy';
import { IcpcCoachView } from './IcpcCoachView';
import { IcpcContestsView } from './IcpcContestsView';
import { IcpcCurriculumView } from './IcpcCurriculumView';
import { IcpcEventsView } from './IcpcEventsView';
import { IcpcGamificationView } from './IcpcGamificationView';
import { IcpcPlacementModal } from './IcpcPlacementModal';
import { IcpcRoadmapHeader } from './IcpcRoadmapHeader';
import { IcpcTrdBuilderView } from './IcpcTrdBuilderView';
import { IcpcTrainingBankView } from './IcpcTrainingBankView';

type AcademyTab =
  | 'roadmap'
  | 'training'
  | 'contests'
  | 'events'
  | 'trd'
  | 'coach'
  | 'analytics';

export function IcpcZonePage() {
  const {
    user,
    progress: appProgress,
    settings,
    dict,
    isTeacherOrAdmin,
    awardBadge,
    setAuthModalOpen,
  } = useApp();

  const isEn = settings.locale === 'en';
  const curriculum = useMemo(() => getIcpcCurriculum(), []);

  const [tab, setTab] = useState<AcademyTab>('roadmap');
  const [academyProgress, setAcademyProgress] = useState<IcpcAcademyProgress>(() =>
    buildDefaultProgress(user?.uid || 'guest'),
  );
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [judgeStatus, setJudgeStatus] = useState<RemoteJudgeStatus>({
    available: false,
    comingSoon: true,
    languages: {
      cpp: false,
      java: false,
      pythonSampleLocal: true,
      pythonServerJudge: false,
    },
  });
  const [placementOpen, setPlacementOpen] = useState(false);
  const [focusedProblemId, setFocusedProblemId] = useState<string | undefined>(undefined);

  useEffect(() => {
    void loadAcademyProgress(user?.uid).then(setAcademyProgress);
    void fetchMistakes(user?.uid).then(setMistakes);
    void fetchRemoteJudgeStatus().then(setJudgeStatus);
  }, [user?.uid]);

  const persistProgress = useCallback(
    async (next: IcpcAcademyProgress) => {
      setAcademyProgress(next);
      await saveAcademyProgress(user?.uid, next, {
        displayName: appProgress?.displayName || user?.displayName || 'Coder',
        universityName: appProgress?.universityName || appProgress?.university || '',
        showOnLeaderboard: appProgress?.showOnLeaderboard ?? true,
      });
    },
    [user?.uid, user?.displayName, appProgress?.displayName, appProgress?.universityName, appProgress?.university, appProgress?.showOnLeaderboard],
  );

  const handleSelectLang = (lang: IcpcLang) => {
    void persistProgress({ ...academyProgress, preferredLang: lang });
  };

  const handlePlacementComplete = (result: IcpcPlacementResult) => {
    setPlacementOpen(false);
    void persistProgress({
      ...academyProgress,
      placement: result,
      currentTrack: result.placedTrack,
      pathwayStage: trackToPathwayStage(result.placedTrack),
    });
  };

  const handleSelectTrack = (trackId: IcpcTrackId) => {
    void persistProgress({
      ...academyProgress,
      currentTrack: trackId,
      pathwayStage: trackToPathwayStage(trackId),
    });
  };

  const handleCompleteUnit = (unitId: string) => {
    const exists = academyProgress.completedUnitIds.includes(unitId);
    const nextUnits = exists
      ? academyProgress.completedUnitIds
      : [...academyProgress.completedUnitIds, unitId];
    void persistProgress({
      ...academyProgress,
      completedUnitIds: nextUnits,
      trainingXp: academyProgress.trainingXp + (exists ? 0 : 25),
    });
  };

  const handlePassQuiz = (unitId: string) => {
    const exists = academyProgress.passedQuizUnitIds.includes(unitId);
    const nextQuizzes = exists
      ? academyProgress.passedQuizUnitIds
      : [...academyProgress.passedQuizUnitIds, unitId];
    void persistProgress({
      ...academyProgress,
      passedQuizUnitIds: nextQuizzes,
      trainingXp: academyProgress.trainingXp + (exists ? 0 : 15),
    });
  };

  const handleSwitchStudyPlan = (planId: 'plan_8w' | 'plan_16w') => {
    void persistProgress({ ...academyProgress, activeStudyPlanId: planId });
  };

  const handleTogglePlanWeek = (weekNum: number) => {
    const exists = academyProgress.completedPlanWeeks.includes(weekNum);
    const nextWeeks = exists
      ? academyProgress.completedPlanWeeks.filter((w) => w !== weekNum)
      : [...academyProgress.completedPlanWeeks, weekNum];
    void persistProgress({ ...academyProgress, completedPlanWeeks: nextWeeks });
  };

  const handleAttemptRecorded = useCallback(
    async (problem: IcpcBankProblem, verdict: IcpcVerdict) => {
      const { next, newlySolved, earnedBadges } = applyProblemAttemptToProgress(
        academyProgress,
        problem,
        verdict,
      );
      await persistProgress(next);
      if (verdict === 'AC') {
        await recordSolvedMarker(user?.uid, problem.id);
        awardBadge('icpc_solver');
      }
      if (newlySolved || earnedBadges.length > academyProgress.icpcBadges.length) {
        earnedBadges.forEach((b) => awardBadge(b));
      }
    },
    [academyProgress, persistProgress, user?.uid, awardBadge],
  );

  const handleAddToUpsolveQueue = (problemIds: string[]) => {
    const merged = Array.from(new Set([...academyProgress.upsolveQueue, ...problemIds]));
    void persistProgress({ ...academyProgress, upsolveQueue: merged });
  };

  const handleAwardIcpcBadge = (badgeId: string) => {
    awardBadge(badgeId);
    if (!academyProgress.icpcBadges.includes(badgeId)) {
      void persistProgress({
        ...academyProgress,
        icpcBadges: [...academyProgress.icpcBadges, badgeId],
      });
    }
  };

  const tabs: Array<{ id: AcademyTab; label: string; Icon: typeof BookOpen }> = [
    { id: 'roadmap', label: dict.icpcAcademy.tabs.roadmap, Icon: BookOpen },
    { id: 'training', label: dict.icpcAcademy.tabs.training, Icon: Code2 },
    { id: 'contests', label: dict.icpcAcademy.tabs.contests, Icon: Trophy },
    { id: 'events', label: dict.icpcAcademy.tabs.events, Icon: Calendar },
    { id: 'trd', label: dict.icpcAcademy.tabs.trd, Icon: FileText },
    { id: 'coach', label: dict.icpcAcademy.tabs.coach, Icon: Users },
    { id: 'analytics', label: dict.icpcAcademy.tabs.analytics, Icon: BarChart3 },
  ];

  const userDisplayName = appProgress?.displayName || user?.displayName || 'Coder';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <IcpcRoadmapHeader
        curriculum={curriculum}
        progress={academyProgress}
        isEn={isEn}
        reduceMotion={settings.reduceMotion}
        onSelectLang={handleSelectLang}
        onOpenPlacement={() => setPlacementOpen(true)}
      />

      {/* Horizontal Navigation Strip */}
      <nav
        aria-label="ICPC Academy Sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 print:hidden"
      >
        {tabs.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold border transition-all ${
              tab === id
                ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-cyan)]'
                : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {tab === 'roadmap' && (
        <IcpcCurriculumView
          curriculum={curriculum}
          progress={academyProgress}
          isEn={isEn}
          onSelectTrack={handleSelectTrack}
          onCompleteUnit={handleCompleteUnit}
          onPassQuiz={handlePassQuiz}
          onSwitchStudyPlan={handleSwitchStudyPlan}
          onTogglePlanWeek={handleTogglePlanWeek}
          onOpenProblem={(pid) => {
            setFocusedProblemId(pid);
            setTab('training');
          }}
        />
      )}

      {tab === 'training' && (
        <IcpcTrainingBankView
          progress={academyProgress}
          mistakes={mistakes}
          judgeStatus={judgeStatus}
          initialProblemId={focusedProblemId}
          userUid={user?.uid}
          userDisplayName={userDisplayName}
          isDark={settings.theme === 'dark'}
          isEn={isEn}
          lowDataMode={settings.lowDataMode}
          fontSize={settings.editorFontSize}
          ligatures={settings.editorLigatures}
          softWrap={settings.editorSoftWrap}
          onAttemptRecorded={handleAttemptRecorded}
        />
      )}

      {tab === 'contests' && (
        <IcpcContestsView
          progress={academyProgress}
          judgeStatus={judgeStatus}
          userUid={user?.uid}
          userDisplayName={userDisplayName}
          userUniversity={appProgress?.universityName || appProgress?.university || ''}
          isTeacherOrAdmin={isTeacherOrAdmin}
          isDark={settings.theme === 'dark'}
          isEn={isEn}
          reduceMotion={settings.reduceMotion}
          lowDataMode={settings.lowDataMode}
          fontSize={settings.editorFontSize}
          ligatures={settings.editorLigatures}
          softWrap={settings.editorSoftWrap}
          onOpenAuth={() => setAuthModalOpen(true)}
          onAttemptRecorded={handleAttemptRecorded}
          onAwardBadge={handleAwardIcpcBadge}
          onAddToUpsolveQueue={handleAddToUpsolveQueue}
          onOpenTrainingProblem={(pid) => {
            setFocusedProblemId(pid);
            setTab('training');
          }}
        />
      )}

      {tab === 'events' && (
        <IcpcEventsView
          progress={academyProgress}
          userUid={user?.uid}
          userDisplayName={userDisplayName}
          isTeacherOrAdmin={isTeacherOrAdmin}
          isEn={isEn}
          onOpenAuth={() => setAuthModalOpen(true)}
        />
      )}

      {tab === 'trd' && (
        <IcpcTrdBuilderView userUid={user?.uid} isEn={isEn} />
      )}

      {tab === 'coach' && (
        <IcpcCoachView
          progress={academyProgress}
          userUid={user?.uid}
          userDisplayName={userDisplayName}
          userUniversity={appProgress?.universityName || appProgress?.university || ''}
          isTeacherOrAdmin={isTeacherOrAdmin}
          isEn={isEn}
          onOpenAuth={() => setAuthModalOpen(true)}
        />
      )}

      {tab === 'analytics' && (
        <IcpcGamificationView progress={academyProgress} isEn={isEn} />
      )}

      <IcpcPlacementModal
        open={placementOpen}
        lastTakenAt={academyProgress.placement?.takenAt}
        isEn={isEn}
        onClose={() => setPlacementOpen(false)}
        onComplete={handlePlacementComplete}
      />
    </div>
  );
}
