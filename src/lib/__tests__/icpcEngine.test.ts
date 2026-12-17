import assert from 'node:assert/strict';
import test from 'node:test';
import curriculumJson from '../../../data/icpc/curriculum.json';
import languagesJson from '../../../data/languages.json';
import csharpCurriculumJson from '../../../data/csharp/curriculum.json';
import cppLesson11 from '../../../data/cpp/lessons/1.1.json';
import javaLesson11 from '../../../data/java/lessons/1.1.json';
import csharpLesson11 from '../../../data/csharp/lessons/1.1.json';
import { ICPC_PROBLEMS_BANK, ICPC_MOCK_CONTEST_SETS } from '../../data/icpc/problemsBank';
import { ICPC_PLACEMENT_QUESTIONS } from '../../data/icpc/templates';
import { SERVER_ICPC_HIDDEN_TESTS } from '../../../server/icpcHiddenTests';
import {
  buildBalancedTeamsOf3,
  buildDefaultProgress,
  buildPostMortem,
  canEditTeamCode,
  canRetakePlacement,
  computeIcpcScoreboard,
  computeTeamReadinessReport,
  evaluatePlacement,
  recommendNextProblems,
} from '../icpcEngine';
import { IcpcCoachMemberDoc } from '../../types/icpcAcademy';

test('Every unit problemId in curriculum.json exists in problemsBank and server hidden tests', () => {
  const bankIds = new Set(ICPC_PROBLEMS_BANK.map((p) => p.id));
  for (const unit of curriculumJson.units) {
    for (const pid of unit.problemIds) {
      assert.ok(bankIds.has(pid), `Missing bank problem for unit ${unit.id}: ${pid}`);
      assert.ok(
        Array.isArray(SERVER_ICPC_HIDDEN_TESTS[pid]) && SERVER_ICPC_HIDDEN_TESTS[pid].length > 0,
        `Missing server hidden tests for ${pid}`,
      );
    }
  }
  assert.ok(ICPC_PROBLEMS_BANK.length >= 62, 'Expected >= 62 total bank problems');
  assert.equal(ICPC_MOCK_CONTEST_SETS.length, 4, 'Expected 4 mock contest sets');
  for (const set of ICPC_MOCK_CONTEST_SETS) {
    assert.equal(set.problemIds.length, 8, `Set ${set.id} should have 8 problems`);
    for (const pid of set.problemIds) {
      assert.ok(bankIds.has(pid), `Missing mock problem ${pid} in set ${set.id}`);
    }
  }
});

test('Placement evaluation & 7-day cooldown behave accurately', () => {
  const skipped = evaluatePlacement({}, true);
  assert.equal(skipped.placedTrack, 'foundations');
  assert.equal(skipped.skippedToFoundations, true);

  const allCorrect: Record<string, { correct: boolean }> = {};
  for (const q of ICPC_PLACEMENT_QUESTIONS) {
    allCorrect[q.id] = { correct: true };
  }
  const perfect = evaluatePlacement(allCorrect, false);
  assert.equal(perfect.placedTrack, 'team_ready');

  const partial: Record<string, { correct: boolean }> = {
    plc_f1: { correct: true },
    plc_f2: { correct: true },
    plc_c1: { correct: true },
    plc_c2: { correct: true },
    plc_ds1: { correct: true },
    plc_io1: { correct: true },
  };
  const mid = evaluatePlacement(partial, false);
  assert.equal(mid.placedTrack, 'core_algorithms');

  const now = Date.now();
  assert.equal(canRetakePlacement(new Date(now - 2 * 86400_000).toISOString(), now).allowed, false);
  assert.equal(canRetakePlacement(new Date(now - 8 * 86400_000).toISOString(), now).allowed, true);
});

test('ICPC Scoreboard 20-min penalty, tie-breaking, first-solve balloons, and freeze/reveal', () => {
  const pids = ['p1', 'p2', 'p3'];
  const subs = [
    {
      id: 's1',
      contestId: 'c1',
      teamId: 't1',
      teamName: 'Team A',
      problemId: 'p1',
      submitterUid: 'u1',
      language: 'cpp' as const,
      verdict: 'WA' as const,
      submittedAtMin: 10,
      penaltyMinutes: 20,
      isScoreboardEntry: true,
    },
    {
      id: 's2',
      contestId: 'c1',
      teamId: 't1',
      teamName: 'Team A',
      problemId: 'p1',
      submitterUid: 'u1',
      language: 'cpp' as const,
      verdict: 'AC' as const,
      submittedAtMin: 25,
      penaltyMinutes: 25,
      isScoreboardEntry: true,
    },
    // Unsolved wrong attempts on p2 MUST NOT add penalty
    {
      id: 's3',
      contestId: 'c1',
      teamId: 't1',
      teamName: 'Team A',
      problemId: 'p2',
      submitterUid: 'u1',
      language: 'cpp' as const,
      verdict: 'TLE' as const,
      submittedAtMin: 40,
      penaltyMinutes: 20,
      isScoreboardEntry: true,
    },
    // Team B solves p1 later at 30 min (no penalty) and p2 in frozen last hour (min 260)
    {
      id: 's4',
      contestId: 'c1',
      teamId: 't2',
      teamName: 'Team B',
      problemId: 'p1',
      submitterUid: 'u2',
      language: 'cpp' as const,
      verdict: 'AC' as const,
      submittedAtMin: 30,
      penaltyMinutes: 30,
      isScoreboardEntry: true,
    },
    {
      id: 's5',
      contestId: 'c1',
      teamId: 't2',
      teamName: 'Team B',
      problemId: 'p2',
      submitterUid: 'u2',
      language: 'cpp' as const,
      verdict: 'AC' as const,
      submittedAtMin: 260,
      penaltyMinutes: 260,
      isScoreboardEntry: true,
    },
  ];

  // Frozen at 280 min (freezeLastMin = 60, threshold = 240)
  const frozen = computeIcpcScoreboard({
    problemIds: pids,
    submissions: subs,
    durationMin: 300,
    freezeLastMin: 60,
    revealedFreeze: false,
    elapsedContestMin: 280,
  });
  assert.equal(frozen.isFrozenNow, true);
  // During freeze, Team B has 1 solved (30 pen) vs Team A 1 solved (25+20=45 pen) -> Team B ranks 1st
  assert.equal(frozen.rows[0].teamId, 't2');
  assert.equal(frozen.rows[0].problems['p2']?.frozenPending, true);
  assert.equal(frozen.rows[1].penalty, 45);
  assert.equal(frozen.firstSolveByProblem['p1']?.teamId, 't1');

  // Revealed scoreboard unlocks Team B's p2 AC
  const revealed = computeIcpcScoreboard({
    problemIds: pids,
    submissions: subs,
    durationMin: 300,
    freezeLastMin: 60,
    revealedFreeze: true,
    elapsedContestMin: 300,
  });
  assert.equal(revealed.isFrozenNow, false);
  assert.equal(revealed.rows[0].teamId, 't2');
  assert.equal(revealed.rows[0].solved, 2);
  assert.equal(revealed.rows[0].penalty, 290);
});

test('Recommendations prioritize weak tags and upsolve queue', () => {
  const prog = buildDefaultProgress('u1');
  prog.rating = 1250;
  prog.currentTrack = 'core_algorithms';
  prog.tagStats = { dp: { solved: 0, attempts: 4, wrongCount: 4 } };
  prog.upsolveQueue = ['bank_c_knapsack_01'];

  const recs = recommendNextProblems(prog, ICPC_PROBLEMS_BANK, [], 3);
  assert.equal(recs[0].id, 'bank_c_knapsack_01');
});

test('One-computer typist guard enforces single active keyboard holder', () => {
  assert.equal(canEditTeamCode('u1', 'u1'), true);
  assert.equal(canEditTeamCode('u1', 'u2'), false);
  assert.equal(canEditTeamCode('u1', undefined), false);
});

test('Balanced team builder & readiness report cover 3 complementary members', () => {
  const members: IcpcCoachMemberDoc[] = [
    {
      uid: 'a',
      groupId: 'g1',
      displayName: 'Ali',
      consent: true,
      rating: 1500,
      trainingXp: 500,
      solvedCount: 25,
      streakDays: 8,
      currentTrack: 'core_algorithms',
      pathwayStage: 'national',
      strongTags: ['number-theory', 'math'],
      weakTags: ['dp'],
      tagScores: {},
      contestCount: 3,
      avgSolveRate: 60,
    },
    {
      uid: 'b',
      groupId: 'g1',
      displayName: 'Sara',
      consent: true,
      rating: 1450,
      trainingXp: 480,
      solvedCount: 22,
      streakDays: 6,
      currentTrack: 'core_algorithms',
      pathwayStage: 'national',
      strongTags: ['graphs', 'dp'],
      weakTags: ['strings'],
      tagScores: {},
      contestCount: 3,
      avgSolveRate: 55,
    },
    {
      uid: 'c',
      groupId: 'g1',
      displayName: 'Omar',
      consent: true,
      rating: 1380,
      trainingXp: 420,
      solvedCount: 19,
      streakDays: 4,
      currentTrack: 'core_algorithms',
      pathwayStage: 'national',
      strongTags: ['strings', 'simulation'],
      weakTags: ['dsu'],
      tagScores: {},
      contestCount: 2,
      avgSolveRate: 50,
    },
  ];

  const teams = buildBalancedTeamsOf3(members);
  assert.equal(teams.length, 1);
  assert.equal(teams[0].members.length, 3);
  assert.ok(teams[0].coverageScore >= 5);

  const readiness = computeTeamReadinessReport(members);
  assert.ok(readiness.readinessPercent > 30);
  assert.equal(readiness.twoWeekPlanAr.length, 4);

  const post = buildPostMortem({
    session: {
      id: 'sess1',
      contestSetId: 'mock_set_1_uni',
      titleAr: 'Test',
      titleEn: 'Test',
      mode: 'solo',
      startTimeMs: Date.now() - 60000,
      durationMin: 180,
      freezeLastMin: 60,
      tabSwitches: 0,
    },
    problemBank: ICPC_PROBLEMS_BANK,
    problemIds: ['mock_u1', 'mock_u2'],
    teamRow: {
      teamId: 't1',
      teamName: 'T1',
      solved: 1,
      penalty: 12,
      lastAcMin: 12,
      problems: { mock_u1: { solved: true, wrongTries: 0, solveMin: 12 } },
    },
  });
  assert.deepEqual(post.solvedIds, ['mock_u1']);
  assert.deepEqual(post.missedIds, ['mock_u2']);
});

test('Language registry flags active browser tracks and coming_soon remote tracks cleanly', () => {
  const byId = new Map(languagesJson.languages.map((l) => [l.id, l]));
  for (const activeId of ['python', 'javascript', 'htmlcss', 'sql']) {
    assert.equal(byId.get(activeId)?.status, 'active', `${activeId} should be active`);
  }
  for (const lockedId of ['cpp', 'java', 'csharp']) {
    assert.equal(byId.get(lockedId)?.status, 'coming_soon', `${lockedId} should be coming_soon`);
    assert.equal(byId.get(lockedId)?.runnerType, 'remote', `${lockedId} should use remote runner`);
  }
  assert.equal(csharpCurriculumJson.levels.length, 8);
  assert.ok(csharpCurriculumJson.levels.every((lvl) => lvl.lessons.length >= 1));

  for (const [id, lesson] of [
    ['cpp', cppLesson11],
    ['java', javaLesson11],
    ['csharp', csharpLesson11],
  ] as const) {
    assert.equal(lesson.id, '1.1');
    assert.equal(lesson.language, id);
    assert.ok(Array.isArray(lesson.steps) && lesson.steps.length >= 4);
  }
});
