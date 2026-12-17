import { ICPC_PLACEMENT_QUESTIONS } from '../data/icpc/templates';
import {
  IcpcAcademyProgress,
  IcpcBalancedTeamSuggestion,
  IcpcBankProblem,
  IcpcCoachMemberDoc,
  IcpcContestMode,
  IcpcContestSession,
  IcpcCurriculumData,
  IcpcMockContestSet,
  IcpcPathwayStage,
  IcpcPlacementResult,
  IcpcPostMortem,
  IcpcScoreboardRow,
  IcpcTag,
  IcpcTrackId,
} from '../types/icpcAcademy';
import { IcpcSubmissionDoc, MistakeEntry } from '../types/academic';

export interface IcpcRankInfo {
  id: string;
  titleAr: string;
  titleEn: string;
  minRating: number;
  colorClass: string;
}

// Original non-trademarked competitive programming rank titles
export const ICPC_RANK_TITLES: IcpcRankInfo[] = [
  { id: 'novice', titleAr: 'متدرب ناشئ', titleEn: 'Campus Novice', minRating: 0, colorClass: 'text-slate-400' },
  { id: 'solver', titleAr: 'محلّل خوارزميات', titleEn: 'Problem Solver', minRating: 1100, colorClass: 'text-emerald-400' },
  { id: 'specialist', titleAr: 'متأهل محلي', titleEn: 'Local Qualifier', minRating: 1350, colorClass: 'text-cyan-400' },
  { id: 'contender', titleAr: 'منافس وطني', titleEn: 'National Contender', minRating: 1600, colorClass: 'text-violet-400' },
  { id: 'vanguard', titleAr: 'طليعة إقليمية', titleEn: 'Regional Vanguard', minRating: 1850, colorClass: 'text-amber-400' },
  { id: 'luminary', titleAr: 'نجم النهائيات', titleEn: 'Finals Luminary', minRating: 2150, colorClass: 'text-rose-400' },
];

export function computeRankFromRating(rating: number): IcpcRankInfo {
  let matched = ICPC_RANK_TITLES[0];
  for (const r of ICPC_RANK_TITLES) {
    if (rating >= r.minRating) matched = r;
  }
  return matched;
}

export function trackToPathwayStage(track: IcpcTrackId): IcpcPathwayStage {
  switch (track) {
    case 'foundations':
      return 'university';
    case 'core_algorithms':
      return 'national';
    case 'contest_skills':
      return 'regional';
    case 'team_ready':
      return 'finals';
  }
}

export function evaluatePlacement(
  answers: Record<string, { correct: boolean }>,
  skippedToFoundations = false,
): IcpcPlacementResult {
  if (skippedToFoundations) {
    return {
      score: 0,
      maxScore: ICPC_PLACEMENT_QUESTIONS.length,
      placedTrack: 'foundations',
      takenAt: new Date().toISOString(),
      skippedToFoundations: true,
    };
  }

  let earnedWeight = 0;
  let totalWeight = 0;
  let correctCount = 0;

  for (const q of ICPC_PLACEMENT_QUESTIONS) {
    totalWeight += q.difficulty;
    if (answers[q.id]?.correct) {
      earnedWeight += q.difficulty;
      correctCount += 1;
    }
  }

  const ratio = totalWeight > 0 ? earnedWeight / totalWeight : 0;
  let placedTrack: IcpcTrackId = 'foundations';
  if (ratio >= 0.85) {
    placedTrack = 'team_ready';
  } else if (ratio >= 0.65) {
    placedTrack = 'contest_skills';
  } else if (ratio >= 0.4) {
    placedTrack = 'core_algorithms';
  }

  return {
    score: correctCount,
    maxScore: ICPC_PLACEMENT_QUESTIONS.length,
    placedTrack,
    takenAt: new Date().toISOString(),
  };
}

export function canRetakePlacement(lastTakenAt?: string, nowMs = Date.now()): {
  allowed: boolean;
  daysLeft: number;
} {
  if (!lastTakenAt) return { allowed: true, daysLeft: 0 };
  const takenMs = new Date(lastTakenAt).getTime();
  if (Number.isNaN(takenMs)) return { allowed: true, daysLeft: 0 };
  const diffMs = nowMs - takenMs;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  if (diffMs >= sevenDaysMs) return { allowed: true, daysLeft: 0 };
  const daysLeft = Math.ceil((sevenDaysMs - diffMs) / (24 * 60 * 60 * 1000));
  return { allowed: false, daysLeft };
}

export function computeEloDelta(
  userRating: number,
  problemRating: number,
  solved: boolean,
  wrongTriesBeforeAc: number,
): number {
  const expected = 1 / (1 + Math.pow(10, (problemRating - userRating) / 400));
  const actual = solved ? Math.max(0.55, 1 - wrongTriesBeforeAc * 0.1) : 0;
  const k = 32;
  return Math.round(k * (actual - expected));
}

export function computeIcpcScoreboard(params: {
  problemIds: string[];
  submissions: IcpcSubmissionDoc[];
  durationMin: number;
  freezeLastMin: number;
  revealedFreeze?: boolean;
  ghostTeams?: IcpcMockContestSet['ghostTeams'];
  elapsedContestMin?: number;
}): {
  rows: IcpcScoreboardRow[];
  firstSolveByProblem: Record<string, { teamId: string; minute: number }>;
  isFrozenNow: boolean;
} {
  const {
    problemIds,
    submissions,
    durationMin,
    freezeLastMin,
    revealedFreeze = false,
    ghostTeams = [],
    elapsedContestMin = durationMin,
  } = params;

  const freezeThreshold = Math.max(0, durationMin - freezeLastMin);
  const isFrozenNow =
    !revealedFreeze &&
    freezeLastMin > 0 &&
    elapsedContestMin >= freezeThreshold &&
    elapsedContestMin <= durationMin;

  type CombinedEvent = {
    teamId: string;
    teamName: string;
    university?: string;
    isGhost?: boolean;
    problemId: string;
    verdict: string;
    minute: number;
  };

  const events: CombinedEvent[] = submissions
    .filter((s) => problemIds.includes(s.problemId))
    .map((s) => ({
      teamId: s.teamId,
      teamName: s.teamName,
      problemId: s.problemId,
      verdict: s.verdict,
      minute: s.submittedAtMin,
    }));

  for (const ghost of ghostTeams) {
    const ghostId = `ghost_${ghost.teamName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    for (const ev of ghost.events) {
      if (ev.minute <= elapsedContestMin && problemIds.includes(ev.problemId)) {
        events.push({
          teamId: ghostId,
          teamName: ghost.teamName,
          university: ghost.university,
          isGhost: true,
          problemId: ev.problemId,
          verdict: ev.verdict,
          minute: ev.minute,
        });
      }
    }
  }

  events.sort((a, b) => a.minute - b.minute);

  const rowMap = new Map<string, IcpcScoreboardRow>();
  const firstSolveByProblem: Record<string, { teamId: string; minute: number }> = {};

  for (const ev of events) {
    let row = rowMap.get(ev.teamId);
    if (!row) {
      row = {
        teamId: ev.teamId,
        teamName: ev.teamName,
        university: ev.university,
        isGhost: ev.isGhost,
        solved: 0,
        penalty: 0,
        lastAcMin: 0,
        problems: {},
      };
      rowMap.set(ev.teamId, row);
    }

    const cell = row.problems[ev.problemId] ?? { solved: false, wrongTries: 0 };
    if (cell.solved) continue;

    const maskedByFreeze = isFrozenNow && ev.minute >= freezeThreshold;
    if (maskedByFreeze) {
      cell.frozenPending = true;
      row.problems[ev.problemId] = cell;
      continue;
    }

    if (ev.verdict === 'AC') {
      cell.solved = true;
      cell.solveMin = ev.minute;
      cell.frozenPending = false;
      row.solved += 1;
      row.penalty += ev.minute + cell.wrongTries * 20;
      row.lastAcMin = Math.max(row.lastAcMin, ev.minute);

      if (
        !firstSolveByProblem[ev.problemId] ||
        ev.minute < firstSolveByProblem[ev.problemId].minute
      ) {
        firstSolveByProblem[ev.problemId] = { teamId: ev.teamId, minute: ev.minute };
        cell.isFirstSolve = true;
      }
    } else {
      cell.wrongTries += 1;
    }
    row.problems[ev.problemId] = cell;
  }

  // Ensure firstSolve flag accurately marks only the true earliest AC
  for (const row of rowMap.values()) {
    for (const [pid, cell] of Object.entries(row.problems)) {
      cell.isFirstSolve = firstSolveByProblem[pid]?.teamId === row.teamId && cell.solved;
    }
  }

  const rows = Array.from(rowMap.values()).sort(
    (a, b) =>
      b.solved - a.solved ||
      a.penalty - b.penalty ||
      a.lastAcMin - b.lastAcMin ||
      a.teamName.localeCompare(b.teamName),
  );

  return { rows, firstSolveByProblem, isFrozenNow };
}

export function buildPostMortem(params: {
  session: IcpcContestSession;
  problemBank: IcpcBankProblem[];
  problemIds: string[];
  teamRow?: IcpcScoreboardRow;
}): IcpcPostMortem {
  const { session, problemBank, problemIds, teamRow } = params;
  const solvedIds: string[] = [];
  const missedIds: string[] = [];
  const weakTagCounts = new Map<IcpcTag, number>();
  let totalWrongAttempts = 0;

  const timePerProblem = problemIds.map((pid, idx) => {
    const prob = problemBank.find((p) => p.id === pid);
    const cell = teamRow?.problems[pid];
    const solved = Boolean(cell?.solved);
    const wrongTries = cell?.wrongTries ?? 0;
    const minutes = cell?.solveMin ?? session.durationMin;
    totalWrongAttempts += wrongTries;

    if (solved) {
      solvedIds.push(pid);
    } else {
      missedIds.push(pid);
      for (const tag of prob?.tags ?? []) {
        weakTagCounts.set(tag, (weakTagCounts.get(tag) ?? 0) + 1);
      }
    }

    return {
      problemId: pid,
      code: prob?.code ?? String.fromCharCode(65 + idx),
      minutes,
      wrongTries,
      solved,
    };
  });

  const weakTagsToStudy = Array.from(weakTagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t]) => t);

  return {
    contestId: session.id,
    titleAr: session.titleAr,
    titleEn: session.titleEn,
    mode: session.mode,
    solvedIds,
    missedIds,
    totalWrongAttempts,
    penaltyMinutes: teamRow?.penalty ?? 0,
    timePerProblem,
    weakTagsToStudy,
    upsolveIds: missedIds,
    generatedAt: new Date().toISOString(),
  };
}

export function mapMistakeConceptToIcpcTags(concept: string): IcpcTag[] {
  const lower = concept.toLowerCase();
  const tags: IcpcTag[] = [];
  if (lower.includes('loop') || lower.includes('array') || lower.includes('list')) tags.push('arrays');
  if (lower.includes('string') || lower.includes('slice')) tags.push('strings');
  if (lower.includes('overflow') || lower.includes('int') || lower.includes('float')) tags.push('overflow');
  if (lower.includes('sort')) tags.push('sorting');
  if (lower.includes('graph') || lower.includes('bfs') || lower.includes('dfs')) tags.push('graphs');
  if (lower.includes('dp') || lower.includes('dynamic')) tags.push('dp');
  if (lower.includes('binary')) tags.push('binary-search');
  if (lower.includes('math') || lower.includes('mod') || lower.includes('prime')) tags.push('number-theory');
  if (lower.includes('stack') || lower.includes('queue') || lower.includes('bracket')) tags.push('stack-queue');
  return tags;
}

export function getWeakTags(
  progress: IcpcAcademyProgress,
  mistakes: MistakeEntry[] = [],
): IcpcTag[] {
  const scoreMap = new Map<IcpcTag, number>();

  for (const [tag, stat] of Object.entries(progress.tagStats || {})) {
    if (!stat) continue;
    const t = tag as IcpcTag;
    const failWeight = stat.wrongCount * 2 + Math.max(0, stat.attempts - stat.solved);
    if (failWeight > 0) scoreMap.set(t, (scoreMap.get(t) ?? 0) + failWeight);
  }

  for (const m of mistakes) {
    if (m.fixed) continue;
    const sources = m.concepts && m.concepts.length > 0 ? m.concepts : [m.errorType];
    for (const c of sources) {
      for (const tag of mapMistakeConceptToIcpcTags(c)) {
        scoreMap.set(tag, (scoreMap.get(tag) ?? 0) + Math.max(1, m.occurrences || 1));
      }
    }
  }

  return Array.from(scoreMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);
}

export function recommendNextProblems(
  progress: IcpcAcademyProgress,
  problems: IcpcBankProblem[],
  mistakes: MistakeEntry[] = [],
  count = 4,
): IcpcBankProblem[] {
  const weakTags = new Set(getWeakTags(progress, mistakes));
  const unsolved = problems.filter((p) => !progress.problemStates[p.id]?.solved);
  const upsolveSet = new Set(progress.upsolveQueue || []);

  return unsolved
    .map((p) => {
      const ratingDist = Math.abs(p.rating - Math.max(850, progress.rating));
      const weakMatches = p.tags.filter((t) => weakTags.has(t)).length;
      const upsolveBonus = upsolveSet.has(p.id) ? 350 : 0;
      const trackBonus = p.trackId === progress.currentTrack ? 140 : 0;
      const score = weakMatches * 220 + upsolveBonus + trackBonus - ratingDist * 0.45;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map((item) => item.p);
}

export function getDailyIcpcProblem(
  problems: IcpcBankProblem[],
  dateKey?: string,
): IcpcBankProblem | null {
  if (problems.length === 0) return null;
  const key = dateKey || new Date().toISOString().slice(0, 10);
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 33 + key.charCodeAt(i)) >>> 0;
  }
  return problems[h % problems.length] ?? problems[0];
}

export function buildBalancedTeamsOf3(
  members: IcpcCoachMemberDoc[],
): IcpcBalancedTeamSuggestion[] {
  const consented = members.filter((m) => m.consent);
  if (consented.length < 3) return [];

  const sorted = [...consented].sort((a, b) => b.rating - a.rating);
  const remaining = [...sorted];
  const suggestions: IcpcBalancedTeamSuggestion[] = [];
  let teamIndex = 1;

  while (remaining.length >= 3) {
    const anchor = remaining.shift()!;
    const anchorTags = new Set(anchor.strongTags);

    let bestPair: [number, number] | null = null;
    let bestScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      for (let j = i + 1; j < remaining.length; j++) {
        const unionTags = new Set<IcpcTag>([
          ...anchorTags,
          ...remaining[i].strongTags,
          ...remaining[j].strongTags,
        ]);
        const ratingSpread =
          Math.max(anchor.rating, remaining[i].rating, remaining[j].rating) -
          Math.min(anchor.rating, remaining[i].rating, remaining[j].rating);
        const score = unionTags.size * 100 - ratingSpread * 0.12;
        if (score > bestScore) {
          bestScore = score;
          bestPair = [i, j];
        }
      }
    }

    if (!bestPair) break;
    const [idxA, idxB] = bestPair;
    const second = remaining[idxA];
    const third = remaining[idxB];
    remaining.splice(idxB, 1);
    remaining.splice(idxA, 1);

    const covered = Array.from(
      new Set<IcpcTag>([
        ...anchor.strongTags,
        ...second.strongTags,
        ...third.strongTags,
      ]),
    ).slice(0, 6);

    suggestions.push({
      teamLabel: `Team #${teamIndex++}`,
      members: [anchor, second, third],
      complementarityReasonAr: `تغطية تكاملية في ${covered.join(' · ') || 'الأساسيات والسرعة'} بمتوسط تقييم ${Math.round(
        (anchor.rating + second.rating + third.rating) / 3,
      )}.`,
      complementarityReasonEn: `Complementary coverage across ${covered.join(', ') || 'core fundamentals & speed'} with avg rating ${Math.round(
        (anchor.rating + second.rating + third.rating) / 3,
      )}.`,
      coverageScore: covered.length,
    });
  }

  return suggestions;
}

export function computeTeamReadinessReport(
  members: IcpcCoachMemberDoc[],
): {
  readinessPercent: number;
  coveredTags: IcpcTag[];
  missingTags: IcpcTag[];
  twoWeekPlanAr: string[];
  twoWeekPlanEn: string[];
} {
  const coreChecklist: IcpcTag[] = [
    'io',
    'binary-search',
    'greedy',
    'graphs',
    'shortest-paths',
    'dsu',
    'dp',
    'number-theory',
    'strings',
    'seg-tree',
  ];

  const covered = new Set<IcpcTag>();
  let totalSolved = 0;
  let totalContests = 0;

  for (const m of members) {
    totalSolved += m.solvedCount;
    totalContests += m.contestCount;
    for (const t of m.strongTags) covered.add(t);
  }

  const coveredTags = coreChecklist.filter((t) => covered.has(t));
  const missingTags = coreChecklist.filter((t) => !covered.has(t));

  const tagScore = (coveredTags.length / coreChecklist.length) * 55;
  const practiceScore = Math.min(25, (totalSolved / Math.max(1, members.length)) * 0.9);
  const contestScore = Math.min(20, (totalContests / Math.max(1, members.length)) * 5);
  const readinessPercent = Math.min(100, Math.round(tagScore + practiceScore + contestScore));

  const focusTag = missingTags[0] || 'dp';
  const secondTag = missingTags[1] || 'graphs';

  return {
    readinessPercent,
    coveredTags,
    missingTags,
    twoWeekPlanAr: [
      `الأسبوع 1: تكثيف حل 6 مسائل متوسطة في ${focusTag} و ${secondTag} + مراجعة دفتر الأخطاء.`,
      `الأسبوع 1 (نهايته): خوض محاكاة سباق ساعتين (Sprint) بمشاركة الفريق على جهاز واحد.`,
      `الأسبوع 2: تحديث ملف الـ TRD المطبوع (القوالب الرياضية والجراف) وتقسيم الأدوار (قارئ/كاتب/مصحح).`,
      `الأسبوع 2 (نهايته): محاكاة 5 ساعات كاملة مع تجميد آخر ساعة ثم Upsolve لجميع المسائل غير المحلولة.`,
    ],
    twoWeekPlanEn: [
      `Week 1: Targeted drills (6 medium tasks) on ${focusTag} & ${secondTag} + Mistake Notebook review.`,
      `Week 1 (weekend): Run a 2-hour Sprint mock in One-Computer team mode.`,
      `Week 2: Finalize printed TRD snippets & calibrate Reader/Typist/Debugger seat handoffs.`,
      `Week 2 (weekend): Full 5-hour simulation with last-hour freeze followed by complete upsolving.`,
    ],
  };
}

export function canEditTeamCode(
  keyboardHolderUid: string | undefined,
  currentUid: string | undefined,
): boolean {
  if (!currentUid) return false;
  if (!keyboardHolderUid) return true;
  return keyboardHolderUid === currentUid;
}

export function getContestPhaseColor(
  remainingSec: number,
  totalSec: number,
  freezeLastSec: number,
): 'green' | 'amber' | 'rose' {
  if (remainingSec <= 0 || remainingSec <= freezeLastSec) return 'rose';
  if (remainingSec <= totalSec * 0.4) return 'amber';
  return 'green';
}

export function sanitizeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  const escaped = s.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportMembersCsv(members: IcpcCoachMemberDoc[]): string {
  const header = ['UID', 'DisplayName', 'Rating', 'Solved', 'StreakDays', 'Track', 'StrongTags', 'WeakTags']
    .map(sanitizeCsvCell)
    .join(',');
  const rows = members.map((m) =>
    [
      m.uid,
      m.displayName,
      m.rating,
      m.solvedCount,
      m.streakDays,
      m.currentTrack,
      m.strongTags.join(' | '),
      m.weakTags.join(' | '),
    ]
      .map(sanitizeCsvCell)
      .join(','),
  );
  return [header, ...rows].join('\n');
}

export function buildDefaultProgress(uid: string): IcpcAcademyProgress {
  const today = new Date().toISOString().slice(0, 10);
  return {
    uid,
    preferredLang: 'cpp',
    currentTrack: 'foundations',
    pathwayStage: 'university',
    rating: 900,
    trainingXp: 0,
    streakDays: 0,
    lastTrainedDate: '',
    firstTryStreak: 0,
    bestFirstTryStreak: 0,
    completedUnitIds: [],
    passedQuizUnitIds: [],
    problemStates: {},
    tagStats: {},
    ratingHistory: [{ date: today, rating: 900, delta: 0, label: 'Start' }],
    icpcBadges: [],
    activeStudyPlanId: 'plan_8w',
    completedPlanWeeks: [],
    upsolveQueue: [],
  };
}

export function getTrackProgressSummary(
  curriculum: IcpcCurriculumData,
  progress: IcpcAcademyProgress,
): Record<IcpcTrackId, { completed: number; total: number; percent: number }> {
  const result = {
    foundations: { completed: 0, total: 0, percent: 0 },
    core_algorithms: { completed: 0, total: 0, percent: 0 },
    contest_skills: { completed: 0, total: 0, percent: 0 },
    team_ready: { completed: 0, total: 0, percent: 0 },
  };
  const doneSet = new Set(progress.completedUnitIds || []);
  for (const unit of curriculum.units) {
    result[unit.trackId].total += 1;
    if (doneSet.has(unit.id)) result[unit.trackId].completed += 1;
  }
  (Object.keys(result) as IcpcTrackId[]).forEach((k) => {
    const r = result[k];
    r.percent = r.total > 0 ? Math.round((r.completed / r.total) * 100) : 0;
  });
  return result;
}

export function getModeDurationMin(mode: IcpcContestMode, defaultMin: number): number {
  switch (mode) {
    case 'sprint_2h':
      return 120;
    case 'full_5h':
    case 'team_one_pc':
      return 300;
    default:
      return defaultMin;
  }
}
