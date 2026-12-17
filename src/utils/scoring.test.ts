import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRosterPlayerToSheet,
  addSubPlayerToSheet,
  buildSheetCsvUrlFromGid,
  CONFIG_CSV_URL,
  COURSES,
  exportCompletedRounds,
  getActiveEndpoints,
  loadAdminWeekData,
  loadLeagueData,
  loadSheetEndpoints,
  normalizeSheetUrl,
  parseAdminCsv,
  parseAdminPasswordCsv,
  parseAdminWeekCsv,
  parseConfigCsv,
  parseConfigCsvEntries,
  parseHandicapsCsv,
  parsePlayerStatusCsv,
  parsePointsCsv,
  parseRosterCsv,
  parseScheduleCsv,
  parseSubsCsv,
  removeSubPlayerFromSheet,
  resetActiveEndpoints,
  saveAdminPlayerScoreToSheet,
  saveAdminTeamPointsToSheet,
  saveCurrentWeekToSheet,
  savePlayerStatusToSheet,
  saveWeekScheduleToSheet,
  verifyAdminPassword,
} from '../data/leagueData';
import type { Player, Team } from '../types/league';
import {
  applyRosterAddition,
  applySubAddition,
  applySubRemoval,
  applyTeamPointsToScoreEntries,
  applyWeekScheduleUpdate,
  findScheduledOpponentTeamId,
  formatScheduleTeamValue,
  getAllowedScoreWeeks,
  getNextTeamSuggestion,
  getRequiredRemovalCount,
  getWeekScheduleEntry,
  getWeekSchedulePairs,
  hasDuplicatePersonName,
  mergeAdminScoreEntry,
  mergeAdminTeamPointsEntry,
  reconcileMatchSetupWithRoster,
  resolveCourseFromSchedule,
  validateWeekMatchups,
} from './admin';
import {
  applyAbsentPlayersToMatchState,
  areAllNineHolesCompleted,
  areAllPlayersNoShow,
  buildAbsentNameSet,
  buildExportPayload,
  buildNoShowExportPayload,
  calculateDots,
  computeHoleMatchPoints,
  computeHolePlayerMetrics,
  computeMatchSummary,
  computePlayerTotals,
  formatRelativeToPar,
  getAdjustedScore,
  getGhostScratchScore,
  getLowestMatchHandicap,
  getRelativeHandicap,
  getSubmitterNames,
  resolveTeamActivePlayers,
  upsertPlayerStatusRecord,
} from './scoring';
import {
  buildRankedTeamStandings,
  enrichAndFilterHandicaps,
} from './standings';
import {
  clearStoredAppCache,
  createDefaultState,
  createEmptyScoresMap,
  loadPersistedState,
  loadStoredPlayerStatuses,
  savePersistedState,
  saveStoredPlayerStatuses,
} from './storage';
import { MAX_HOLE_SCORE, MIN_HOLE_SCORE, SCORE_OPTIONS } from './uiHelpers';

const TEST_TEAMS: Team[] = [
  { id: 't1', name: 'Team 1', players: [{ name: 'Pete H', handicap: 2 }, { name: 'Mark T', handicap: 9 }] },
  { id: 't2', name: 'Team 2', players: [{ name: 'John S', handicap: 11 }, { name: 'Tom W', handicap: 10 }] },
  { id: 't3', name: 'Team 3', players: [{ name: 'Jim B', handicap: 10 }, { name: 'James L', handicap: 17 }] },
  { id: 't4', name: 'Team 4', players: [{ name: 'Tony F', handicap: 14 }, { name: 'Bruce C', handicap: 3 }] },
  { id: 't5', name: 'Team 5', players: [{ name: 'Colin', handicap: 8 }, { name: 'Gene', handicap: 14 }] },
  { id: 't6', name: 'Team 6', players: [{ name: 'Tom K', handicap: 8 }, { name: 'Matt G', handicap: 15 }] },
  { id: 't7', name: 'Team 7', players: [{ name: 'Bob', handicap: 14 }, { name: 'Doug', handicap: 14 }] },
  { id: 't8', name: 'Team 8', players: [{ name: 'Dick', handicap: 11 }, { name: 'Penny', handicap: 11 }] },
];

const TEST_SUBS: Player[] = [
  { name: 'Yvonne', handicap: 5 },
  { name: 'Phil', handicap: 6 },
  { name: 'Matt K', handicap: 16 },
  { name: 'Ed Held', handicap: 8 },
  { name: 'Mark W', handicap: 18 },
  { name: 'Chris', handicap: 36 },
];

test('calculateDots follows 9-hole handicap dot allocation formula', () => {
  // Hcp 0 -> 0 dots everywhere
  for (let si = 1; si <= 9; si++) {
    assert.equal(calculateDots(0, si), 0);
  }

  // Hcp 2 -> 1 dot on SI 1-2, 0 on SI 3-9
  assert.equal(calculateDots(2, 1), 1);
  assert.equal(calculateDots(2, 2), 1);
  assert.equal(calculateDots(2, 3), 0);
  assert.equal(calculateDots(2, 9), 0);

  // Hcp 13 (9 + 4) -> 2 dots on SI 1-4, 1 dot on SI 5-9
  assert.equal(calculateDots(13, 1), 2);
  assert.equal(calculateDots(13, 4), 2);
  assert.equal(calculateDots(13, 5), 1);
  assert.equal(calculateDots(13, 9), 1);

  // Hcp 18 -> 2 dots on all 9 holes
  for (let si = 1; si <= 9; si++) {
    assert.equal(calculateDots(18, si), 2);
  }

  // Hcp 36 -> 4 dots on all 9 holes
  for (let si = 1; si <= 9; si++) {
    assert.equal(calculateDots(36, si), 4);
  }
});

test('formatRelativeToPar and getAdjustedScore handle E, +, -, and Par+3 cap', () => {
  assert.equal(formatRelativeToPar(0), 'E');
  assert.equal(formatRelativeToPar(2), '+2');
  assert.equal(formatRelativeToPar(-1), '-1');

  assert.deepEqual(getAdjustedScore(7, 4), { adj: 7, isCapped: false });
  assert.deepEqual(getAdjustedScore(8, 4), { adj: 7, isCapped: true });
  assert.deepEqual(getAdjustedScore(6, 3), { adj: 6, isCapped: false });
  assert.deepEqual(getAdjustedScore(9, 5), { adj: 8, isCapped: true });
});

test('computeHolePlayerMetrics computes gross, net, dots, and adjusted cap properly', () => {
  // Par 4, SI 2, Hcp 13 -> 2 dots. Gross 8 -> +4, Net 6 (+2), Adj 7 (capped)
  const metrics = computeHolePlayerMetrics(8, 4, 2, 13);
  assert.equal(metrics.dots, 2);
  assert.equal(metrics.grossDiffText, '+4');
  assert.equal(metrics.grossTone, 'over');
  assert.equal(metrics.net, 6);
  assert.equal(metrics.netDiffText, '+2');
  assert.equal(metrics.netTone, 'over');
  assert.equal(metrics.adj, 7);
  assert.equal(metrics.isCapped, true);
});

test('lowest handicap player gets 0 dots and others get dots relative to lowest handicap', () => {
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Pete H (2), Mark T (9)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Tony F (14), Bruce C (3)

  const lowest = getLowestMatchHandicap(teamA, teamB);
  assert.equal(lowest, 2);

  // Lowest Hcp player (Pete H, Hcp 2 -> rel 0) gets 0 dots on every hole including SI 1
  for (let si = 1; si <= 9; si++) {
    assert.equal(calculateDots(getRelativeHandicap(teamA[0].handicap, lowest), si), 0);
  }
  // Bruce C (Hcp 3 -> rel 1) gets 1 dot only on SI 1
  assert.equal(calculateDots(getRelativeHandicap(teamB[1].handicap, lowest), 1), 1);
  assert.equal(calculateDots(getRelativeHandicap(teamB[1].handicap, lowest), 2), 0);
  // Mark T (Hcp 9 -> rel 7) gets 1 dot on SI 1-7, 0 on SI 8-9
  assert.equal(calculateDots(getRelativeHandicap(teamA[1].handicap, lowest), 7), 1);
  assert.equal(calculateDots(getRelativeHandicap(teamA[1].handicap, lowest), 8), 0);
  // Tony F (Hcp 14 -> rel 12) gets 2 dots on SI 1-3, 1 dot on SI 4-9
  assert.equal(calculateDots(getRelativeHandicap(teamB[0].handicap, lowest), 3), 2);
  assert.equal(calculateDots(getRelativeHandicap(teamB[0].handicap, lowest), 4), 1);

  // Full-team no-show uses Scratch Hcp 0, so active players keep full strokes
  assert.equal(getLowestMatchHandicap(teamA, []), 0);
});

test('hole match-play points allocate 4 pts per hole using relative handicaps', () => {
  const course = COURSES[0]; // Lake Front, Hole 0: par 3, SI 5
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Pete H (Hcp 2 -> rel 0 -> 0 dots on SI 5), Mark T (Hcp 9 -> rel 7 -> 1 dot on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Tony F (Hcp 14 -> rel 12 -> 1 dot on SI 5), Bruce C (Hcp 3 -> rel 1 -> 0 dots on SI 5)

  const scores = createEmptyScoresMap();
  // Hole 0 (Par 3, SI 5):
  // Team A: Pete H shoots 3 (net 3), Mark T shoots 4 (net 3) -> bestNet = 3, combined = 6
  // Team B: Tony F shoots 5 (net 4), Bruce C shoots 4 (net 4) -> bestNet = 4, combined = 8
  scores.A0[0] = 3;
  scores.A1[0] = 4;
  scores.B0[0] = 5;
  scores.B1[0] = 4;

  const res = computeHoleMatchPoints(course, 0, teamA, teamB, scores);
  assert.equal(res.completed, true);
  assert.equal(res.teamABestNet, 3);
  assert.equal(res.teamBBestNet, 4);
  assert.equal(res.bestNetPtsA, 2);
  assert.equal(res.bestNetPtsB, 0);
  assert.equal(res.teamACombinedNet, 6);
  assert.equal(res.teamBCombinedNet, 8);
  assert.equal(res.combinedNetPtsA, 2);
  assert.equal(res.combinedNetPtsB, 0);
  assert.equal(res.totalPtsA, 4);
  assert.equal(res.totalPtsB, 0);
});

test('single-player no-show doubles single player net for Combined Team Net', () => {
  const course = COURSES[0]; // Hole 0: Par 3, SI 5
  // Team A has only Pete H (Hcp 2 -> rel 0 -> 0 dots on SI 5)
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  // Team B has Tony F (Hcp 14 -> rel 12 -> 1 dot on SI 5) & Bruce C (Hcp 3 -> rel 1 -> 0 dots on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );

  const scores = createEmptyScoresMap();
  scores.A0[0] = 3; // net 3 -> bestNet 3, combinedNet 6
  scores.B0[0] = 5; // net 4
  scores.B1[0] = 4; // net 4 -> bestNet 4, combinedNet 8

  const res = computeHoleMatchPoints(course, 0, teamA, teamB, scores);
  assert.equal(res.completed, true);
  assert.equal(res.teamABestNet, 3);
  assert.equal(res.teamACombinedNet, 6);
  assert.equal(res.bestNetPtsA, 2);
  assert.equal(res.combinedNetPtsA, 2);
  assert.equal(res.totalPtsA, 4);
  assert.equal(res.totalPtsB, 0);
});

test('full-team no-show uses scratch player (Hcp 0) shooting +6 across hardest 6 SI holes', () => {
  const course = COURSES[0]; // Lake Front
  // Verify ghost shoots +6 total over par across all 9 holes
  const courseParTotal = course.pars.reduce((a, b) => a + b, 0);
  const ghostTotal = course.pars.reduce(
    (sum, par, idx) => sum + getGhostScratchScore(par, course.strokeIndex[idx]),
    0
  );
  assert.equal(ghostTotal, courseParTotal + 6);

  // Team A active (Pete H Hcp 2, Mark T Hcp 9) vs Team B full no-show
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  assert.equal(teamB.length, 0);

  const scores = createEmptyScoresMap();
  // Enter par for both Team A players on all 9 holes
  for (let i = 0; i < 9; i++) {
    scores.A0[i] = course.pars[i];
    scores.A1[i] = course.pars[i];
  }

  const summary = computeMatchSummary(course, teamA, teamB, scores);
  assert.equal(summary.completedHolesCount, 9);
  assert.equal(summary.totalPointsA + summary.totalPointsB, 36);
  // Team A shoots gross par minus dots, so beats or ties ghost on every hole
  assert.ok(summary.totalPointsA > summary.totalPointsB);
});

test('areAllNineHolesCompleted only returns true when all active players have 9 scores', () => {
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: true, subName: 'Yvonne' }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const scores = createEmptyScoresMap();
  assert.equal(areAllNineHolesCompleted(teamA, scores), false);

  for (let i = 0; i < 9; i++) {
    scores.A0[i] = 4;
    scores.A1[i] = 5;
  }
  assert.equal(areAllNineHolesCompleted(teamA, scores), true);

  scores.A1[8] = null;
  assert.equal(areAllNineHolesCompleted(teamA, scores), false);
});

test('computePlayerTotals sums gross, net, and adjusted totals for completed holes', () => {
  const course = COURSES[0]; // Hole 0 par 3 (SI 5), Hole 1 par 5 (SI 3)
  const scores = [7, 6, null, null, null, null, null, null, null];
  // Hcp 3 -> 0 dots on SI 5, 1 dot on SI 3
  // Hole 0: gross 7 (par 3 -> adj 6, net 7)
  // Hole 1: gross 6 (par 5 -> adj 6, net 5)
  const totals = computePlayerTotals(course, scores, 3);
  assert.equal(totals.holesCompleted, 2);
  assert.equal(totals.grossTotal, 13);
  assert.equal(totals.grossDiffText, '+5');
  assert.equal(totals.netTotal, 12);
  assert.equal(totals.netDiffText, '+4');
  assert.equal(totals.adjTotal, 12);
  assert.equal(totals.adjDiffText, '+4');
  assert.equal(totals.adjTone, 'over');
});

test('CSV parsers handle Roster CSV and Subs CSV formats with spaced and unspaced headers, BOM, and CRLF', () => {
  const rosterCsv = [
    '\uFEFFTeamId,Team Name,Player Name,Handicap',
    't1,Team 1,Pete H,4',
    't1,Team 1,Mark T,10',
  ].join('\r\n');
  const parsedTeams = parseRosterCsv(rosterCsv);
  assert.equal(parsedTeams.length, 1);
  assert.equal(parsedTeams[0].name, 'Team 1');
  assert.equal(parsedTeams[0].players[0].name, 'Pete H');
  assert.equal(parsedTeams[0].players[0].handicap, 4);
  assert.equal(parsedTeams[0].players[1].handicap, 10);

  const legacyRosterCsv = [
    '\uFEFFTeamId,TeamName,PlayerName,Handicap',
    't2,Team 2,John S,14',
  ].join('\r\n');
  assert.equal(parseRosterCsv(legacyRosterCsv)[0]?.players[0]?.name, 'John S');

  const subsCsv = ['\uFEFFPlayer Name,Handicap', 'Yvonne,4', 'Chris,24'].join('\r\n');
  const parsedSubs = parseSubsCsv(subsCsv);
  assert.equal(parsedSubs.length, 2);
  assert.equal(parsedSubs[0].name, 'Yvonne');
  assert.equal(parsedSubs[1].handicap, 24);

  const legacySubsCsv = ['\uFEFFPlayerName,Handicap', 'Phil,6'].join('\r\n');
  assert.equal(parseSubsCsv(legacySubsCsv)[0]?.name, 'Phil');
});

test('CONFIG_CSV_URL resolves update endpoint and exportCompletedRounds sends expected { week, course, rows } payload', async () => {
  assert.ok(CONFIG_CSV_URL.startsWith('https://docs.google.com/spreadsheets/'));

  const course = COURSES[0];
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const scores = createEmptyScoresMap();
  for (let i = 0; i < 9; i++) {
    scores.A0[i] = course.pars[i];
    scores.A1[i] = course.pars[i] + 1;
    scores.B0[i] = course.pars[i] + 1;
    scores.B1[i] = course.pars[i] + 4; // capped to par+3 in adjGrossTotal
  }

  const payload = buildExportPayload(
    11,
    course,
    teamA,
    teamB,
    scores,
    'Pete H',
    'Team 1',
    'Team 4'
  );
  assert.equal(payload.week, 11);
  assert.equal(payload.course, 'Lake Front');
  assert.equal(payload.submittedBy, 'Pete H');
  assert.equal(payload.teamMatchPoints.teamA.teamName, 'Team 1');
  assert.equal(payload.teamMatchPoints.teamB.teamName, 'Team 4');
  assert.equal(
    payload.teamMatchPoints.teamA.points + payload.teamMatchPoints.teamB.points,
    36
  );
  assert.equal(payload.rows.length, 4);
  assert.equal(payload.rows[0].teamName, 'Team 1');
  assert.equal(payload.rows[0].team, 'A');
  assert.equal(payload.rows[0].playerName, 'Pete H');
  assert.equal(payload.rows[0].isSub, false);
  assert.equal(payload.rows[0].handicap, 2);
  assert.equal(payload.rows[0].scores.length, 9);
  assert.equal('grossTotal' in payload.rows[0], false);
  assert.equal(payload.rows[0].adjGrossTotal, 35);
  assert.equal(payload.rows[3].adjGrossTotal, 62);
  assert.equal(payload.rows[0].matchPoints + payload.rows[2].matchPoints, 36);

  const originalFetch = globalThis.fetch;
  const mockUpdateUrl = 'https://script.google.com/macros/s/test-exec/exec';
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL\nUpdate,${mockUpdateUrl}`, { status: 200 });
    }
    capturedUrl = u;
    capturedInit = init;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const result = await exportCompletedRounds(payload);

    assert.equal(result.ok, true);
    assert.equal(result.mode, 'remote');
    assert.equal(capturedUrl, mockUpdateUrl);
    assert.equal(capturedInit?.method, 'POST');
    assert.deepEqual(capturedInit?.headers, {
      'Content-Type': 'text/plain;charset=utf-8',
    });
    const parsedBody = JSON.parse(String(capturedInit?.body));
    assert.equal(parsedBody.week, 11);
    assert.equal(parsedBody.course, 'Lake Front');
    assert.equal(parsedBody.submittedBy, 'Pete H');
    assert.equal(parsedBody.teamMatchPoints.teamA.teamName, 'Team 1');
    assert.equal(parsedBody.teamMatchPoints.teamB.teamName, 'Team 4');
    assert.equal(Array.isArray(parsedBody.rows), true);
    assert.equal(parsedBody.rows.length, 4);
    assert.equal(parsedBody.rows[0].playerName, 'Pete H');
    assert.equal('grossTotal' in parsedBody.rows[0], false);
    assert.equal(parsedBody.rows[0].adjGrossTotal, 35);
    assert.equal(typeof parsedBody.rows[0].matchPoints, 'number');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('getSubmitterNames returns a single sorted unique list of all player and sub names', () => {
  const names = getSubmitterNames(TEST_TEAMS, TEST_SUBS);
  assert.equal(names.length, 22);
  assert.equal(names.includes('Pete H'), true);
  assert.equal(names.includes('Yvonne'), true);
  for (let i = 1; i < names.length; i++) {
    assert.ok(names[i - 1].localeCompare(names[i]) <= 0);
  }
});

test('areAllPlayersNoShow only returns true when both teams are selected, all 4 players are no-shows, and no subs are selected', () => {
  const allNoShow = {
    teamId: 't1',
    slots: [
      { isNoShow: true, subName: null },
      { isNoShow: true, subName: null },
    ] as [{ isNoShow: boolean; subName: string | null }, { isNoShow: boolean; subName: string | null }],
  };
  const teamBNoShow = {
    teamId: 't4',
    slots: [
      { isNoShow: true, subName: null },
      { isNoShow: true, subName: null },
    ] as [{ isNoShow: boolean; subName: string | null }, { isNoShow: boolean; subName: string | null }],
  };

  assert.equal(areAllPlayersNoShow(allNoShow, teamBNoShow, TEST_TEAMS), true);

  // Missing a team
  assert.equal(
    areAllPlayersNoShow({ ...allNoShow, teamId: '' }, teamBNoShow, TEST_TEAMS),
    false
  );

  // One player showed up
  assert.equal(
    areAllPlayersNoShow(
      allNoShow,
      {
        teamId: 't4',
        slots: [
          { isNoShow: true, subName: null },
          { isNoShow: false, subName: null },
        ],
      },
      TEST_TEAMS
    ),
    false
  );

  // One sub selected
  assert.equal(
    areAllPlayersNoShow(
      allNoShow,
      {
        teamId: 't4',
        slots: [
          { isNoShow: true, subName: 'Yvonne' },
          { isNoShow: true, subName: null },
        ],
      },
      TEST_TEAMS
    ),
    false
  );
});

test('buildNoShowExportPayload builds one dummy row per team with 0 match points', () => {
  const payload = buildNoShowExportPayload(5, null, TEST_TEAMS[0], TEST_TEAMS[3], 'Pete H');
  assert.equal(payload.week, 5);
  assert.equal(payload.course, '');
  assert.equal(payload.submittedBy, 'Pete H');
  assert.deepEqual(payload.teamMatchPoints, {
    teamA: { teamName: 'Team 1', points: 0 },
    teamB: { teamName: 'Team 4', points: 0 },
  });
  assert.equal(payload.rows.length, 2);
  assert.equal(payload.rows[0].teamName, 'Team 1');
  assert.equal(payload.rows[0].team, 'A');
  assert.equal(payload.rows[0].playerName, 'No-Show');
  assert.equal(payload.rows[0].adjGrossTotal, '');
  assert.equal(payload.rows[0].matchPoints, 0);
  assert.equal('grossTotal' in payload.rows[0], false);
  assert.equal(payload.rows[1].teamName, 'Team 4');
  assert.equal(payload.rows[1].team, 'B');
  assert.equal(payload.rows[1].playerName, 'No-Show');
  assert.equal(payload.rows[1].matchPoints, 0);
});

test('buildExportPayload includes one dummy No-Show row when an entire opposing team is absent', () => {
  const course = COURSES[0];
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const scores = createEmptyScoresMap();
  for (let i = 0; i < 9; i++) {
    scores.A0[i] = course.pars[i];
    scores.A1[i] = course.pars[i];
  }

  const payloadTeamBNoShow = buildExportPayload(
    7,
    course,
    teamA,
    teamB,
    scores,
    'Pete H',
    'Team 1',
    'Team 4'
  );
  assert.equal(payloadTeamBNoShow.rows.length, 3);
  assert.equal(payloadTeamBNoShow.rows[0].playerName, 'Pete H');
  assert.equal(payloadTeamBNoShow.rows[1].playerName, 'Mark T');
  assert.equal(payloadTeamBNoShow.rows[2].teamName, 'Team 4');
  assert.equal(payloadTeamBNoShow.rows[2].team, 'B');
  assert.equal(payloadTeamBNoShow.rows[2].playerName, 'No-Show');
  assert.equal(payloadTeamBNoShow.rows[2].isSub, false);
  assert.equal(payloadTeamBNoShow.rows[2].handicap, 0);
  assert.deepEqual(payloadTeamBNoShow.rows[2].scores, ['', '', '', '', '', '', '', '', '']);
  assert.equal(payloadTeamBNoShow.rows[2].adjGrossTotal, '');
  assert.equal(
    payloadTeamBNoShow.rows[2].matchPoints,
    payloadTeamBNoShow.teamMatchPoints.teamB.points
  );
  assert.equal('grossTotal' in payloadTeamBNoShow.rows[2], false);

  // Also test Team A full no-show while Team B plays
  const teamANoShow = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamBActive = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const scoresB = createEmptyScoresMap();
  for (let i = 0; i < 9; i++) {
    scoresB.B0[i] = course.pars[i];
    scoresB.B1[i] = course.pars[i];
  }
  const payloadTeamANoShow = buildExportPayload(
    7,
    course,
    teamANoShow,
    teamBActive,
    scoresB,
    'Tony F',
    'Team 1',
    'Team 4'
  );
  assert.equal(payloadTeamANoShow.rows.length, 3);
  assert.equal(payloadTeamANoShow.rows[0].teamName, 'Team 1');
  assert.equal(payloadTeamANoShow.rows[0].team, 'A');
  assert.equal(payloadTeamANoShow.rows[0].playerName, 'No-Show');
  assert.equal(
    payloadTeamANoShow.rows[0].matchPoints,
    payloadTeamANoShow.teamMatchPoints.teamA.points
  );
  assert.equal(payloadTeamANoShow.rows[1].playerName, 'Tony F');
  assert.equal(payloadTeamANoShow.rows[2].playerName, 'Bruce C');
});

test('normalizeSheetUrl and parseConfigCsv resolve scheme-less URLs from Config CSV', () => {
  assert.equal(normalizeSheetUrl('docs.google.com/spreadsheets/test'), 'https://docs.google.com/spreadsheets/test');
  assert.equal(normalizeSheetUrl('https://script.google.com/macros/s/abc/exec'), 'https://script.google.com/macros/s/abc/exec');
  assert.equal(normalizeSheetUrl('   '), '');

  const configCsv = [
    '\uFEFFKey,URL',
    'Admin,docs.google.com/spreadsheets/admin',
    'Roster,docs.google.com/spreadsheets/roster',
    'Subs,docs.google.com/spreadsheets/subs',
    'Status,docs.google.com/spreadsheets/status',
    'Schedule,docs.google.com/spreadsheets/schedule',
    'Update,script.google.com/macros/s/abc/exec',
  ].join('\r\n');

  const parsed = parseConfigCsv(configCsv);
  assert.equal(parsed.adminUrl, 'https://docs.google.com/spreadsheets/admin');
  assert.equal(parsed.rosterUrl, 'https://docs.google.com/spreadsheets/roster');
  assert.equal(parsed.subsUrl, 'https://docs.google.com/spreadsheets/subs');
  assert.equal(parsed.statusUrl, 'https://docs.google.com/spreadsheets/status');
  assert.equal(parsed.scheduleUrl, 'https://docs.google.com/spreadsheets/schedule');
  assert.equal(parsed.updateUrl, 'https://script.google.com/macros/s/abc/exec');
});

test('loadLeagueData loads endpoints from CONFIG_CSV_URL, reads week from Admin sheet, and enriches 2-col statuses', async () => {
  assert.equal(
    CONFIG_CSV_URL,
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=444273766&single=true&output=csv'
  );

  const customConfigCsv = [
    'Key,URL',
    'Admin,docs.google.com/custom-admin',
    'Roster,docs.google.com/custom-roster',
    'Subs,docs.google.com/custom-subs',
    'Status,docs.google.com/custom-status',
    'Update,script.google.com/custom-update',
  ].join('\r\n');

  const originalFetch = globalThis.fetch;
  const fetchedOptions: Array<{ url: string; cache?: RequestCache }> = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    fetchedOptions.push({ url: u, cache: init?.cache });
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(customConfigCsv, { status: 200 });
    }
    if (u.startsWith('https://docs.google.com/custom-admin')) {
      return new Response('Password,Week\r\npete,8\r\n', { status: 200 });
    }
    if (u.startsWith('https://docs.google.com/custom-roster')) {
      return new Response(
        'TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,2\nt1,Team 1,Mark T,9',
        { status: 200 }
      );
    }
    if (u.startsWith('https://docs.google.com/custom-subs')) {
      return new Response('Player Name,Handicap\nYvonne,5', { status: 200 });
    }
    if (u.startsWith('https://docs.google.com/custom-status')) {
      return new Response('Player,Status\r\nPete H,Absent\r\nMark T,\r\nYvonne,Absent', {
        status: 200,
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    const loaded = await loadLeagueData();
    assert.equal(loaded.week, 8);
    assert.equal(loaded.source, 'live');
    assert.equal(loaded.statusSource, 'live');
    assert.equal(loaded.teams.length, 1);
    assert.equal(loaded.subs.length, 1);
    assert.equal(getActiveEndpoints().updateUrl, 'https://script.google.com/custom-update');
    assert.equal(getActiveEndpoints().adminUrl, 'https://docs.google.com/custom-admin');
    // Config + Roster + Subs + Admin + Status = 5 fetches
    assert.equal(fetchedOptions.length, 5);
    for (const item of fetchedOptions) {
      assert.equal(item.cache, 'no-store');
      assert.match(item.url, /[?&]_cb=\d+/);
    }

    const pete = loaded.playerStatuses.find((s) => s.playerName === 'Pete H');
    assert.ok(pete);
    assert.equal(pete.week, 8);
    assert.equal(pete.role, 'player');
    assert.equal(pete.teamName, 'Team 1');
    assert.equal(pete.status, 'absent');

    const mark = loaded.playerStatuses.find((s) => s.playerName === 'Mark T');
    assert.ok(mark);
    assert.equal(mark.status, 'present');

    const yvonne = loaded.playerStatuses.find((s) => s.playerName === 'Yvonne');
    assert.ok(yvonne);
    assert.equal(yvonne.role, 'sub');
    assert.equal(yvonne.teamName, 'Sub');
    assert.equal(yvonne.status, 'absent');

    // If Admin has no Week column, week remains null cleanly
    globalThis.fetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.startsWith(CONFIG_CSV_URL)) {
        return new Response(customConfigCsv, { status: 200 });
      }
      if (u.startsWith('https://docs.google.com/custom-admin')) {
        return new Response('Password\r\npete\r\n', { status: 200 });
      }
      if (u.startsWith('https://docs.google.com/custom-roster')) {
        return new Response('TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,2', {
          status: 200,
        });
      }
      return new Response('', { status: 404 });
    }) as typeof fetch;

    resetActiveEndpoints();
    const missingWeekLoaded = await loadLeagueData();
    assert.equal(missingWeekLoaded.week, null);
    assert.deepEqual(missingWeekLoaded.subs, []);

    // When Roster & Subs fetches fail, loadLeagueData returns empty arrays (no hardcoded fallback)
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
    resetActiveEndpoints();
    const unavailableLoaded = await loadLeagueData();
    assert.deepEqual(unavailableLoaded.teams, []);
    assert.deepEqual(unavailableLoaded.subs, []);
    assert.equal(unavailableLoaded.source, 'fallback');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('parsePlayerStatusCsv parses player & sub weekly statuses and keeps latest entry per week+person', () => {
  const csv = [
    '\uFEFFWeek,PlayerName,Role,TeamName,Status,UpdatedAt',
    'Week 5,Pete H,player,Team 1,Absent,2026-12-12T10:00:00Z',
    '5,Yvonne,sub,Sub,absent,2026-12-12T10:05:00Z',
    '5,Pete H,player,Team 1,Playing,2026-12-12T10:15:00Z',
    '6,Mark T,player,Team 1,Out,2026-12-12T10:20:00Z',
    '5,Phil,Playing',
  ].join('\r\n');

  const records = parsePlayerStatusCsv(csv);
  assert.equal(records.length, 4);

  const pete = records.find((r) => r.week === 5 && r.playerName === 'Pete H');
  assert.ok(pete);
  assert.equal(pete.status, 'present');
  assert.equal(pete.role, 'player');
  assert.equal(pete.teamName, 'Team 1');

  const yvonne = records.find((r) => r.week === 5 && r.playerName === 'Yvonne');
  assert.ok(yvonne);
  assert.equal(yvonne.status, 'absent');
  assert.equal(yvonne.role, 'sub');

  const markW6 = records.find((r) => r.week === 6 && r.playerName === 'Mark T');
  assert.ok(markW6);
  assert.equal(markW6.status, 'absent');

  const phil = records.find((r) => r.week === 5 && r.playerName === 'Phil');
  assert.ok(phil);
  assert.equal(phil.status, 'present');
  assert.equal(phil.role, 'player');
});

test('savePlayerStatusToSheet posts setPlayerStatus payload to Config Update endpoint and handles responses', async () => {
  const originalFetch = globalThis.fetch;
  const mockUpdateUrl = 'https://script.google.com/macros/s/status-exec/exec';
  let capturedUrl = '';
  const capturedBodies: Array<Record<string, unknown>> = [];
  let capturedContentType = '';

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL\nUpdate,${mockUpdateUrl}`, { status: 200 });
    }
    capturedUrl = u;
    capturedContentType =
      (init?.headers as Record<string, string> | undefined)?.['Content-Type'] || '';
    capturedBodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
    return new Response(JSON.stringify({ ok: true, status: 'success' }), { status: 200 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    await loadSheetEndpoints();
    const res = await savePlayerStatusToSheet({
      action: 'setPlayerStatus',
      week: 5,
      playerName: 'Pete H',
      role: 'player',
      teamName: 'Team 1',
      status: 'absent',
      updatedAt: '2026-12-12T12:00:00.000Z',
    });
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'remote');
    assert.equal(capturedUrl, mockUpdateUrl);
    assert.equal(capturedContentType, 'text/plain;charset=utf-8');
    assert.equal(capturedBodies[0]?.action, 'setPlayerStatus');
    assert.equal(capturedBodies[0]?.playerName, 'Pete H');
    assert.equal(capturedBodies[0]?.status, 'absent');
    assert.match(res.message, /Pete H/);
    assert.match(res.message, /Absent/);
    assert.match(res.message, /Google Sheets/);

    // Verify error payload handling
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ status: 'error', message: 'Status tab missing' }), {
        status: 200,
      })) as typeof fetch;

    const errRes = await savePlayerStatusToSheet({
      action: 'setPlayerStatus',
      week: 5,
      playerName: 'Pete H',
      role: 'player',
      teamName: 'Team 1',
      status: 'present',
      updatedAt: '2026-12-12T12:01:00.000Z',
    });
    assert.equal(errRes.ok, false);
    assert.match(errRes.message, /Status tab missing/);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('parsePlayerStatusCsv parses 2-column Player,Status Google Sheet CSV with blank cells as present', () => {
  const csv = [
    '\uFEFFPlayer,Status',
    'Pete H,',
    'Mark T,Absent',
    'Yvonne,No Show',
    'Phil,Playing',
  ].join('\r\n');

  const records = parsePlayerStatusCsv(csv, 5);
  assert.equal(records.length, 4);

  const pete = records.find((r) => r.playerName === 'Pete H');
  assert.ok(pete);
  assert.equal(pete.week, 5);
  assert.equal(pete.status, 'present');

  const mark = records.find((r) => r.playerName === 'Mark T');
  assert.ok(mark);
  assert.equal(mark.status, 'absent');

  const yvonne = records.find((r) => r.playerName === 'Yvonne');
  assert.ok(yvonne);
  assert.equal(yvonne.status, 'absent');

  const phil = records.find((r) => r.playerName === 'Phil');
  assert.ok(phil);
  assert.equal(phil.status, 'present');
});

test('applyAbsentPlayersToMatchState checks No-Show for absent players on selected teams without altering others', () => {
  const scores = createEmptyScoresMap();
  scores.A0[0] = 4;
  scores.A1[0] = 5;

  const teamA = {
    teamId: 't1',
    slots: [
      { isNoShow: false, subName: null },
      { isNoShow: false, subName: null },
    ] as [
      { isNoShow: boolean; subName: string | null },
      { isNoShow: boolean; subName: string | null },
    ],
  };
  const teamB = {
    teamId: 't4',
    slots: [
      { isNoShow: false, subName: null },
      { isNoShow: false, subName: null },
    ] as [
      { isNoShow: boolean; subName: string | null },
      { isNoShow: boolean; subName: string | null },
    ],
  };

  const res = applyAbsentPlayersToMatchState(
    teamA,
    teamB,
    TEST_TEAMS,
    new Set(['mark t', 'tony f']),
    scores
  );

  assert.equal(res.changed, true);
  assert.equal(res.teamA.slots[0].isNoShow, false);
  assert.equal(res.teamA.slots[1].isNoShow, true);
  assert.equal(res.teamB.slots[0].isNoShow, true);
  assert.equal(res.teamB.slots[1].isNoShow, false);
  assert.equal(res.scores.A0[0], 4);
  assert.equal(res.scores.A1[0], null);

  // Calling again with same absent set makes no redundant changes
  const res2 = applyAbsentPlayersToMatchState(
    res.teamA,
    res.teamB,
    TEST_TEAMS,
    new Set(['mark t', 'tony f']),
    res.scores
  );
  assert.equal(res2.changed, false);
});

test('parsePlayerStatusCsv parses multi-week matrix format (Player, Week 5, Week 6, Week 7)', () => {
  const csv = [
    '\uFEFFPlayer,Week 5,Week 6,Week 7',
    'Pete H,,Absent,',
    'Mark T,Absent,,Out',
  ].join('\r\n');

  const records = parsePlayerStatusCsv(csv, 5);
  assert.equal(records.length, 6);

  assert.equal(
    records.find((r) => r.week === 5 && r.playerName === 'Pete H')?.status,
    'present'
  );
  assert.equal(
    records.find((r) => r.week === 6 && r.playerName === 'Pete H')?.status,
    'absent'
  );
  assert.equal(
    records.find((r) => r.week === 5 && r.playerName === 'Mark T')?.status,
    'absent'
  );
  assert.equal(
    records.find((r) => r.week === 6 && r.playerName === 'Mark T')?.status,
    'present'
  );
  assert.equal(
    records.find((r) => r.week === 7 && r.playerName === 'Mark T')?.status,
    'absent'
  );
});

test('parseAdminCsv, parseAdminPasswordCsv, and parseAdminWeekCsv parse Password, Week, URL Key Part 1, and URL Key Part 2 columns', () => {
  assert.equal(parseAdminPasswordCsv('\uFEFFPassword\r\npete\r\n'), 'pete');
  assert.equal(parseAdminPasswordCsv('Password\n"secret,123"'), 'secret,123');
  assert.equal(parseAdminPasswordCsv('Password\r\n'), null);
  assert.equal(parseAdminPasswordCsv(''), null);

  assert.deepEqual(parseAdminCsv('\uFEFFPassword,Week\r\npete,6\r\n'), {
    password: 'pete',
    week: 6,
    urlKeyPart1: null,
    urlKeyPart2: null,
  });
  assert.deepEqual(parseAdminCsv('Week,Password\nWeek 12,"secret,123"\n'), {
    password: 'secret,123',
    week: 12,
    urlKeyPart1: null,
    urlKeyPart2: null,
  });
  assert.deepEqual(
    parseAdminCsv(
      'Password,Week,URL Key Part 1,URL Key Part 2\r\npete,6,docs.google.com/spreadsheets/d/e/ABC/pub?gid=,&single=true&output=csv\r\n'
    ),
    {
      password: 'pete',
      week: 6,
      urlKeyPart1: 'docs.google.com/spreadsheets/d/e/ABC/pub?gid=',
      urlKeyPart2: '&single=true&output=csv',
    }
  );
  // Numeric password without a Week column must not be mistaken for Week
  assert.deepEqual(parseAdminCsv('Password\r\n1234\r\n'), {
    password: '1234',
    week: null,
    urlKeyPart1: null,
    urlKeyPart2: null,
  });
  assert.equal(parseAdminWeekCsv('Password,Week\r\npete,0\r\n'), null);
  assert.equal(parseAdminWeekCsv('Password,Week\r\npete,\r\n'), null);
});

test('verifyAdminPassword checks password from Config-loaded Admin sheet URL and fails when missing', async () => {
  const mockAdminUrl = 'https://docs.google.com/spreadsheets/admin-check';
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedCache: RequestCache | undefined;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL\nAdmin,${mockAdminUrl}`, { status: 200 });
    }
    capturedUrl = u;
    capturedCache = init?.cache;
    return new Response('Password\r\npete\r\n', { status: 200 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    assert.equal(getActiveEndpoints().adminUrl, '');

    const okRes = await verifyAdminPassword('pete');
    assert.equal(okRes.ok, true);
    assert.equal(capturedCache, 'no-store');
    assert.ok(capturedUrl.startsWith(mockAdminUrl));

    const wrongRes = await verifyAdminPassword('wrong-pass');
    assert.equal(wrongRes.ok, false);
    assert.match(wrongRes.message ?? '', /incorrect/i);

    const emptyRes = await verifyAdminPassword('   ');
    assert.equal(emptyRes.ok, false);

    // Without Config Admin URL, no default endpoint fallback exists
    resetActiveEndpoints();
    globalThis.fetch = (async () =>
      new Response('Key,URL\nWeek,docs.google.com/week-only', { status: 200 })) as typeof fetch;
    const missingUrlRes = await verifyAdminPassword('pete');
    assert.equal(missingUrlRes.ok, false);
    assert.match(missingUrlRes.message ?? '', /not configured/i);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('admin helpers enforce 2 players per team, handle sub removals, and reconcile match setup', () => {
  const suggestion = getNextTeamSuggestion(TEST_TEAMS);
  assert.deepEqual(suggestion, { teamId: 't9', teamName: 'Team 9' });

  assert.equal(hasDuplicatePersonName('pete h', TEST_TEAMS, TEST_SUBS), true);
  assert.equal(hasDuplicatePersonName('Yvonne', TEST_TEAMS, TEST_SUBS), true);
  assert.equal(hasDuplicatePersonName('Alex P', TEST_TEAMS, TEST_SUBS), false);

  // Max 2 players per team removal calculation
  assert.equal(getRequiredRemovalCount(0), 0);
  assert.equal(getRequiredRemovalCount(1), 0);
  assert.equal(getRequiredRemovalCount(2), 1);
  assert.equal(getRequiredRemovalCount(3), 2);

  const updatedNewTeam = applyRosterAddition(TEST_TEAMS, 't9', 'Team 9', 'Alex P', 11);
  assert.equal(updatedNewTeam.length, 9);
  assert.equal(updatedNewTeam[8].players.length, 1);
  assert.equal(updatedNewTeam[8].players[0].name, 'Alex P');

  // Adding a player while removing an existing teammate keeps Team 1 at 2 players
  const replacedTeam = applyRosterAddition(
    TEST_TEAMS,
    't1',
    'Team 1',
    'Alex P',
    11,
    ['Mark T']
  );
  assert.equal(replacedTeam.length, 8);
  assert.equal(replacedTeam[0].players.length, 2);
  assert.deepEqual(
    replacedTeam[0].players.map((p) => p.name),
    ['Pete H', 'Alex P']
  );

  const updatedSubs = applySubAddition(TEST_SUBS, 'Sammy R', 12);
  assert.equal(updatedSubs.length, TEST_SUBS.length + 1);
  assert.equal(updatedSubs[updatedSubs.length - 1].name, 'Sammy R');

  const trimmedSubs = applySubRemoval(updatedSubs, 'sammy r');
  assert.equal(trimmedSubs.length, TEST_SUBS.length);
  assert.equal(
    trimmedSubs.some((s) => s.name === 'Sammy R'),
    false
  );

  // Reconcile clears deleted sub from Match Setup slot and resets that slot's scores
  const scores = createEmptyScoresMap();
  scores.A0[0] = 4;
  scores.A1[0] = 5;
  const reconciled = reconcileMatchSetupWithRoster(
    {
      teamId: 't1',
      slots: [
        { isNoShow: true, subName: 'Yvonne' },
        { isNoShow: false, subName: null },
      ],
    },
    {
      teamId: 't4',
      slots: [
        { isNoShow: false, subName: null },
        { isNoShow: false, subName: null },
      ],
    },
    TEST_TEAMS,
    applySubRemoval(TEST_SUBS, 'Yvonne'),
    scores
  );
  assert.equal(reconciled.changed, true);
  assert.equal(reconciled.teamA.slots[0].subName, null);
  assert.equal(reconciled.scores.A0[0], null);
  assert.equal(reconciled.scores.A1[0], 5);
});

test('admin sheet actions post setCurrentWeek, addRosterPlayer with removals, addSubPlayer, and removeSubPlayer', async () => {
  const originalFetch = globalThis.fetch;
  const mockUpdateUrl = 'https://script.google.com/macros/s/admin-exec/exec';
  let capturedUrl = '';
  const bodies: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL\nUpdate,${mockUpdateUrl}`, { status: 200 });
    }
    capturedUrl = u;
    bodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
    return new Response(JSON.stringify({ status: 'success' }), { status: 200 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const wkRes = await saveCurrentWeekToSheet(6);
    assert.equal(wkRes.ok, true);
    assert.equal(capturedUrl, mockUpdateUrl);
    assert.equal(bodies[0]?.action, 'setCurrentWeek');
    assert.equal(bodies[0]?.week, 6);

    const playerRes = await addRosterPlayerToSheet({
      teamId: 't1',
      teamName: 'Team 1',
      playerName: 'Alex P',
      handicap: 11,
      removePlayerNames: ['Mark T'],
    });
    assert.equal(playerRes.ok, true);
    assert.equal(bodies[1]?.action, 'addRosterPlayer');
    assert.equal(bodies[1]?.teamName, 'Team 1');
    assert.equal(bodies[1]?.playerName, 'Alex P');
    assert.equal(bodies[1]?.handicap, 11);
    assert.deepEqual(bodies[1]?.removePlayerNames, ['Mark T']);

    const subRes = await addSubPlayerToSheet({
      playerName: 'Sammy R',
      handicap: 12,
    });
    assert.equal(subRes.ok, true);
    assert.equal(bodies[2]?.action, 'addSubPlayer');
    assert.equal(bodies[2]?.playerName, 'Sammy R');
    assert.equal(bodies[2]?.handicap, 12);

    const delSubRes = await removeSubPlayerFromSheet('Sammy R');
    assert.equal(delSubRes.ok, true);
    assert.equal(bodies[3]?.action, 'removeSubPlayer');
    assert.equal(bodies[3]?.playerName, 'Sammy R');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('gross hole scores support 1 through 12 for entry, completion, adjusted totals, export, and storage', () => {
  assert.equal(MIN_HOLE_SCORE, 1);
  assert.equal(MAX_HOLE_SCORE, 12);
  assert.deepEqual([...SCORE_OPTIONS], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  const course = COURSES[0]; // Hole 0 par 3 (SI 5), Hole 1 par 5 (SI 3), Hole 2 par 4 (SI 1)
  const metrics12 = computeHolePlayerMetrics(12, 4, 1, 2);
  assert.equal(metrics12.gross, 12);
  assert.equal(metrics12.grossDiffText, '+8');
  assert.equal(metrics12.net, 11);
  assert.equal(metrics12.adj, 7);
  assert.equal(metrics12.isCapped, true);

  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );

  const scores = createEmptyScoresMap();
  for (let i = 0; i < 9; i++) {
    scores.A0[i] = i === 0 ? 10 : i === 1 ? 11 : i === 2 ? 12 : course.pars[i];
    scores.A1[i] = course.pars[i];
    scores.B0[i] = course.pars[i];
    scores.B1[i] = course.pars[i];
  }

  assert.equal(areAllNineHolesCompleted([...teamA, ...teamB], scores), true);

  // Out-of-range scores (0 or 13) should fail completion check
  const invalidScores = createEmptyScoresMap();
  for (let i = 0; i < 9; i++) {
    invalidScores.A0[i] = 12;
    invalidScores.A1[i] = 4;
    invalidScores.B0[i] = 4;
    invalidScores.B1[i] = 4;
  }
  invalidScores.A0[4] = 13;
  assert.equal(areAllNineHolesCompleted([...teamA, ...teamB], invalidScores), false);
  invalidScores.A0[4] = 0;
  assert.equal(areAllNineHolesCompleted([...teamA, ...teamB], invalidScores), false);

  const payload = buildExportPayload(3, course, teamA, teamB, scores, 'Pete H', 'Team 1', 'Team 4');
  assert.equal(payload.rows[0].scores[0], 10);
  assert.equal(payload.rows[0].scores[1], 11);
  assert.equal(payload.rows[0].scores[2], 12);

  // Verify localStorage persistence retains 10, 11, 12 and discards 13
  const store = new Map<string, string>();
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };

  try {
    const state = createDefaultState();
    state.courseId = course.id;
    state.scores.A0 = [10, 11, 12, 13, 0, 5, 4, 4, 4];
    savePersistedState(state);
    const loaded = loadPersistedState();
    assert.deepEqual(loaded.scores.A0, [10, 11, 12, null, null, 5, 4, 4, 4]);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('clearStoredAppCache clears cached match selections and statuses, and upsertPlayerStatusRecord removes absent status', () => {
  const initialRecords = [
    { week: 5, playerName: 'Pete H', role: 'player' as const, teamName: 'Team 1', status: 'absent' as const },
    { week: null, playerName: 'Mark T', role: 'player' as const, teamName: 'Team 1', status: 'absent' as const },
    { week: 6, playerName: 'Tony F', role: 'player' as const, teamName: 'Team 4', status: 'absent' as const },
  ];

  const initialAbsent = buildAbsentNameSet(initialRecords, 5);
  assert.equal(initialAbsent.has('pete h'), true);
  assert.equal(initialAbsent.has('mark t'), true);
  assert.equal(initialAbsent.has('tony f'), false);

  // Unchecking No-Show for Pete H replaces absent record with present
  const afterPetePresent = upsertPlayerStatusRecord(
    initialRecords,
    { week: 5, playerName: 'Pete H', role: 'player', teamName: 'Team 1', status: 'present' },
    5
  );
  const absentAfterPete = buildAbsentNameSet(afterPetePresent, 5);
  assert.equal(absentAfterPete.has('pete h'), false);
  assert.equal(absentAfterPete.has('mark t'), true);

  // Unchecking No-Show for Mark T (whose absent entry had week: null) also clears it
  const afterMarkPresent = upsertPlayerStatusRecord(
    afterPetePresent,
    { week: 5, playerName: 'Mark T', role: 'player', teamName: 'Team 1', status: 'present' },
    5
  );
  const absentAfterMark = buildAbsentNameSet(afterMarkPresent, 5);
  assert.equal(absentAfterMark.has('mark t'), false);

  // Verify clearStoredAppCache wipes stored match selections and player statuses on a new visit
  const store = new Map<string, string>();
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    const state = createDefaultState();
    state.courseId = COURSES[0].id;
    state.teamA.teamId = 't1';
    state.page = 'card';
    savePersistedState(state);
    saveStoredPlayerStatuses(initialRecords);
    assert.equal(loadPersistedState().teamA.teamId, 't1');
    assert.equal(loadStoredPlayerStatuses().length, 3);

    clearStoredAppCache();
    const fresh = loadPersistedState();
    assert.equal(fresh.page, 'match');
    assert.equal(fresh.courseId, '');
    assert.equal(fresh.teamA.teamId, '');
    assert.equal(loadStoredPlayerStatuses().length, 0);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('admin weekly score and team points helpers manage current/previous weeks and merges', () => {
  assert.deepEqual(getAllowedScoreWeeks(5), [5, 4, 3, 2, 1]);
  assert.deepEqual(getAllowedScoreWeeks(null), [1]);
  assert.deepEqual(getAllowedScoreWeeks(0), [1]);

  let scores = mergeAdminScoreEntry([], {
    week: 3,
    teamName: 'Team 4',
    playerName: 'Tony F',
    adjGrossTotal: 45,
    totalPoints: 20,
    teamPoints: 2,
  });
  scores = mergeAdminScoreEntry(scores, {
    week: 3,
    teamName: 'Team 1',
    playerName: 'Pete H',
    adjGrossTotal: 37,
    totalPoints: 16,
    teamPoints: 0,
  });
  // Sorted by week desc then team number asc
  assert.equal(scores[0].teamName, 'Team 1');
  assert.equal(scores[1].teamName, 'Team 4');

  // Updating existing player preserves points if incoming points are null
  scores = mergeAdminScoreEntry(scores, {
    week: 3,
    teamName: 'Team 1',
    playerName: 'pete h',
    adjGrossTotal: 39,
    totalPoints: null,
    teamPoints: null,
  });
  assert.equal(scores.length, 2);
  assert.equal(scores[0].adjGrossTotal, 39);
  assert.equal(scores[0].totalPoints, 16);
  assert.equal(scores[0].teamPoints, 0);

  // Team points merge & propagation into score entries
  let teamPts = mergeAdminTeamPointsEntry([], {
    week: 3,
    teamName: 'Team 4',
    teamPoints: 2,
    totalPoints: 20,
  });
  teamPts = mergeAdminTeamPointsEntry(teamPts, {
    week: 3,
    teamName: 'Team 1',
    teamPoints: 1.5,
    totalPoints: 18,
  });
  assert.equal(teamPts[0].teamName, 'Team 1');
  assert.equal(teamPts[0].teamPoints, 1.5);

  const syncedScores = applyTeamPointsToScoreEntries(scores, 3, 'Team 1', 1.5, 18);
  assert.equal(syncedScores[0].teamPoints, 1.5);
  assert.equal(syncedScores[0].totalPoints, 18);
  assert.equal(syncedScores[1].teamPoints, 2);
});

test('loadAdminWeekData, saveAdminPlayerScoreToSheet, and saveAdminTeamPointsToSheet handle payloads and legacy Code.gs guard', async () => {
  const originalFetch = globalThis.fetch;
  const mockUpdateUrl = 'https://script.google.com/macros/s/admin-scores/exec';
  const bodies: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL\nUpdate,${mockUpdateUrl}`, { status: 200 });
    }
    const parsedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    bodies.push(parsedBody);

    if (parsedBody.action === 'getWeekData') {
      return new Response(
        JSON.stringify({
          status: 'success',
          action: 'getWeekData',
          week: 3,
          scores: [
            {
              week: 3,
              teamName: 'Team 1',
              playerName: 'Pete H',
              adjGrossTotal: 38,
              totalPoints: 20,
              teamPoints: 2,
            },
          ],
        }),
        { status: 200 }
      );
    }

    return new Response(
      JSON.stringify({
        status: 'success',
        action: parsedBody.action,
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const weekRes = await loadAdminWeekData(3);
    assert.equal(weekRes.ok, true);
    assert.equal(weekRes.playerScores.length, 1);
    assert.equal(weekRes.playerScores[0].adjGrossTotal, 38);
    // Derives teamPoints entry when server omits separate teamPoints array
    assert.equal(weekRes.teamPoints.length, 1);
    assert.equal(weekRes.teamPoints[0].teamPoints, 2);
    assert.equal(weekRes.teamPoints[0].totalPoints, 20);
    assert.equal(bodies[0]?.action, 'getWeekData');
    assert.equal(bodies[0]?.week, 3);

    const scoreRes = await saveAdminPlayerScoreToSheet({
      week: 3,
      teamId: 't1',
      teamName: 'Team 1',
      playerName: 'Pete H',
      adjGrossTotal: 41,
    });
    assert.equal(scoreRes.ok, true);
    assert.equal(bodies[1]?.action, 'upsertPlayerScore');
    assert.equal(bodies[1]?.adjGrossTotal, 41);

    const ptsRes = await saveAdminTeamPointsToSheet({
      week: 3,
      teamId: 't1',
      teamName: 'Team 1',
      teamPoints: 1,
      totalPoints: 18,
    });
    assert.equal(ptsRes.ok, true);
    assert.equal(bodies[2]?.action, 'updateTeamPoints');
    assert.equal(bodies[2]?.teamPoints, 1);
    assert.equal(bodies[2]?.totalPoints, 18);

    // Guard against legacy Code.gs default branch returning { status: 'success', rowsAdded: 0 }
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          rowsAdded: 0,
          weekRowsTotal: 0,
        }),
        { status: 200 }
      )) as typeof fetch;

    const unsupportedRes = await loadAdminWeekData(3);
    assert.equal(unsupportedRes.ok, false);
    assert.match(unsupportedRes.message ?? '', /does not support "getWeekData"/i);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('Schedule CSV parsing, Config lookup, course/opponent resolution, and Admin matchup updates work end to end', async () => {
  const scheduleCsv = [
    '\uFEFFWeek,Date,Course,Match 1,Match 2,Match 3,Match 4',
    'Week 1,27-Apr-2027,Lake Front,1 vs 2,3 vs 8,4 vs 7,5 vs 6',
    'Week 2,04-May-2027,River Back,Team 1 vs Team 3,2 vs 2',
  ].join('\r\n');

  const parsed = parseScheduleCsv(scheduleCsv);
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], {
    week: 1,
    date: '27-Apr-2027',
    course: 'Lake Front',
    matchups: [
      { teamA: '1', teamB: '2' },
      { teamA: '3', teamB: '8' },
      { teamA: '4', teamB: '7' },
      { teamA: '5', teamB: '6' },
    ],
  });
  assert.deepEqual(parsed[1], {
    week: 2,
    date: '04-May-2027',
    course: 'River Back',
    matchups: [{ teamA: 'Team 1', teamB: 'Team 3' }],
  });

  // Course and date resolution from WeekSchedule
  const wk1Entry = getWeekScheduleEntry(parsed, 1);
  assert.equal(wk1Entry?.date, '27-Apr-2027');
  assert.equal(resolveCourseFromSchedule(wk1Entry?.course ?? '', COURSES)?.id, 'lake-front');
  assert.equal(resolveCourseFromSchedule('river back', COURSES)?.id, 'river-back');

  // Bidirectional opponent lookup across Match 1..4
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't1', TEST_TEAMS), 't2');
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't2', TEST_TEAMS), 't1');
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't3', TEST_TEAMS), 't8');
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't8', TEST_TEAMS), 't3');
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't7', TEST_TEAMS), 't4');
  assert.equal(findScheduledOpponentTeamId(parsed, 1, 't6', TEST_TEAMS), 't5');
  assert.equal(findScheduledOpponentTeamId(parsed, 2, 't1', TEST_TEAMS), 't3');
  assert.equal(findScheduledOpponentTeamId(parsed, 3, 't1', TEST_TEAMS), null);

  assert.deepEqual(getWeekSchedulePairs(parsed, 1, TEST_TEAMS), [
    { teamAId: 't1', teamBId: 't2' },
    { teamAId: 't3', teamBId: 't8' },
    { teamAId: 't4', teamBId: 't7' },
    { teamAId: 't5', teamBId: 't6' },
  ]);
  assert.equal(formatScheduleTeamValue(TEST_TEAMS[0]), '1');

  // Legacy 3-column CSV fallback still parses cleanly
  const legacyParsed = parseScheduleCsv('Week,Team A,Team B\n1,1,4\n1,2,3');
  assert.equal(legacyParsed.length, 1);
  assert.equal(findScheduledOpponentTeamId(legacyParsed, 1, 't1', TEST_TEAMS), 't4');

  // Matchup validation
  assert.match(validateWeekMatchups([]) ?? '', /at least one/i);
  assert.match(
    validateWeekMatchups([{ teamAId: 't1', teamBId: '' }]) ?? '',
    /both Team A and Team B/i
  );
  assert.match(
    validateWeekMatchups([{ teamAId: 't1', teamBId: 't1' }]) ?? '',
    /against itself/i
  );
  assert.match(
    validateWeekMatchups([
      { teamAId: 't1', teamBId: 't2' },
      { teamAId: 't2', teamBId: 't3' },
    ]) ?? '',
    /only appear in one matchup/i
  );
  assert.equal(
    validateWeekMatchups([
      { teamAId: 't1', teamBId: 't3' },
      { teamAId: 't2', teamBId: 't4' },
    ]),
    null
  );

  const updatedSchedule = applyWeekScheduleUpdate(
    parsed,
    1,
    [
      { teamA: '1', teamB: '4' },
      { teamA: '2', teamB: '3' },
    ],
    '28-Apr-2027',
    'River Front'
  );
  assert.equal(findScheduledOpponentTeamId(updatedSchedule, 1, 't1', TEST_TEAMS), 't4');
  assert.equal(findScheduledOpponentTeamId(updatedSchedule, 1, 't2', TEST_TEAMS), 't3');
  assert.equal(getWeekScheduleEntry(updatedSchedule, 1)?.date, '28-Apr-2027');
  assert.equal(getWeekScheduleEntry(updatedSchedule, 1)?.course, 'River Front');

  // Config CSV Schedule key + loadLeagueData + saveWeekScheduleToSheet
  const configParsed = parseConfigCsv(
    'Key,URL\nSchedule,docs.google.com/spreadsheets/schedule'
  );
  assert.equal(
    configParsed.scheduleUrl,
    'https://docs.google.com/spreadsheets/schedule'
  );

  const originalFetch = globalThis.fetch;
  const mockUpdateUrl = 'https://script.google.com/macros/s/schedule-exec/exec';
  const bodies: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(
        `Key,URL\nSchedule,docs.google.com/mock-schedule\nAdmin,docs.google.com/mock-admin\nUpdate,${mockUpdateUrl}`,
        { status: 200 }
      );
    }
    if (u.startsWith('https://docs.google.com/mock-schedule')) {
      return new Response(
        'Week,Date,Course,Match 1,Match 2,Match 3,Match 4\nWeek 5,25-May-2027,Lake Back,1 vs 4,2 vs 3,5 vs 8,6 vs 7',
        { status: 200 }
      );
    }
    if (u.startsWith('https://docs.google.com/mock-admin')) {
      return new Response('Password,Week\npete,5', { status: 200 });
    }
    if (u.startsWith(mockUpdateUrl)) {
      bodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
      return new Response(
        JSON.stringify({ status: 'success', action: 'updateWeekSchedule' }),
        { status: 200 }
      );
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.week, 5);
    assert.equal(loaded.schedule.length, 1);
    assert.equal(loaded.schedule[0]?.date, '25-May-2027');
    assert.equal(loaded.schedule[0]?.course, 'Lake Back');
    assert.equal(
      findScheduledOpponentTeamId(loaded.schedule, loaded.week, 't1', TEST_TEAMS),
      't4'
    );
    assert.equal(
      findScheduledOpponentTeamId(loaded.schedule, loaded.week, 't7', TEST_TEAMS),
      't6'
    );

    const saveRes = await saveWeekScheduleToSheet(
      5,
      [
        { teamA: '1', teamB: '2' },
        { teamA: '3', teamB: '4' },
      ],
      { date: '25-May-2027', course: 'Lake Back' }
    );
    assert.equal(saveRes.ok, true);
    assert.equal(bodies[0]?.action, 'updateWeekSchedule');
    assert.equal(bodies[0]?.week, 5);
    assert.equal(bodies[0]?.date, '25-May-2027');
    assert.equal(bodies[0]?.course, 'Lake Back');
    assert.deepEqual(bodies[0]?.matchups, [
      { teamA: '1', teamB: '2' },
      { teamA: '3', teamB: '4' },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('URLs sheet with Key + URL Gid resolves full sheet URLs from Admin URL Key Part 1 and URL Key Part 2', async () => {
  const urlsCsv = [
    '\uFEFFKey,URL Gid',
    'Admin,2033522403',
    'Roster,0',
    'Subs,111222',
    'Status,333444',
    'Schedule,555666',
    'Update,script.google.com/macros/s/gid-exec/exec',
  ].join('\r\n');

  const rawEntries = parseConfigCsvEntries(urlsCsv);
  assert.deepEqual(rawEntries.admin, { kind: 'gid', gid: '2033522403' });
  assert.deepEqual(rawEntries.roster, { kind: 'gid', gid: '0' });
  assert.deepEqual(rawEntries.update, {
    kind: 'url',
    url: 'https://script.google.com/macros/s/gid-exec/exec',
  });

  const assembledRoster = buildSheetCsvUrlFromGid(
    '0',
    'docs.google.com/spreadsheets/d/e/CUSTOM_SHEET_ID/pub?gid=',
    '&single=true&output=csv'
  );
  assert.equal(
    assembledRoster,
    'https://docs.google.com/spreadsheets/d/e/CUSTOM_SHEET_ID/pub?gid=0&single=true&output=csv'
  );

  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];

  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    fetchedUrls.push(u);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(urlsCsv, { status: 200 });
    }
    // Bootstrap Admin fetch (uses CONFIG_CSV_URL pub?gid= base with gid=2033522403)
    if (u.includes('gid=2033522403')) {
      return new Response(
        'Password,Week,URL Key Part 1,URL Key Part 2\r\npete,6,docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=,&single=true&output=csv\r\n',
        { status: 200 }
      );
    }
    if (
      u.startsWith(
        'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=0&single=true&output=csv'
      )
    ) {
      return new Response('TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,2\nt1,Team 1,Mark T,9', {
        status: 200,
      });
    }
    if (
      u.startsWith(
        'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=111222&single=true&output=csv'
      )
    ) {
      return new Response('Player Name,Handicap\nYvonne,5', { status: 200 });
    }
    if (
      u.startsWith(
        'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=333444&single=true&output=csv'
      )
    ) {
      return new Response('Player,Week 6\nPete H,Absent', { status: 200 });
    }
    if (
      u.startsWith(
        'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=555666&single=true&output=csv'
      )
    ) {
      return new Response('Week,Date,Course,Match 1\nWeek 6,01-Jun-2027,Lake Back,1 vs 2', {
        status: 200,
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.week, 6);
    assert.equal(loaded.source, 'live');
    assert.equal(loaded.teams.length, 1);
    assert.equal(loaded.subs[0]?.name, 'Yvonne');
    assert.equal(loaded.schedule[0]?.course, 'Lake Back');
    assert.equal(loaded.playerStatuses[0]?.status, 'absent');

    const endpoints = getActiveEndpoints();
    assert.equal(
      endpoints.adminUrl,
      'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=2033522403&single=true&output=csv'
    );
    assert.equal(
      endpoints.rosterUrl,
      'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=0&single=true&output=csv'
    );
    assert.equal(
      endpoints.updateUrl,
      'https://script.google.com/macros/s/gid-exec/exec'
    );

    const authOk = await verifyAdminPassword('pete');
    assert.equal(authOk.ok, true);
    assert.ok(
      fetchedUrls.some((u) =>
        u.startsWith(
          'https://docs.google.com/spreadsheets/d/e/CUSTOM_PART1/pub?gid=2033522403&single=true&output=csv'
        )
      )
    );
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('URLs sheet with Key + URL/Gid extracts prefix/suffix directly from full Admin URL for GID rows', async () => {
  const adminFullUrlNoScheme =
    'docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=2033522403&single=true&output=csv';
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';

  const urlsCsv = [
    '\uFEFFKey,URL/Gid',
    `Admin,${adminFullUrlNoScheme}`,
    'Roster,0',
    'Subs,125678983',
    'Status,333444',
    'Schedule,555666',
    'Update,script.google.com/macros/s/full-admin-exec/exec',
  ].join('\r\n');

  const syncEndpoints = parseConfigCsv(urlsCsv);
  assert.equal(
    syncEndpoints.adminUrl,
    `${expectedBase}?gid=2033522403&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.rosterUrl,
    `${expectedBase}?gid=0&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.subsUrl,
    `${expectedBase}?gid=125678983&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.statusUrl,
    `${expectedBase}?gid=333444&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.scheduleUrl,
    `${expectedBase}?gid=555666&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.updateUrl,
    'https://script.google.com/macros/s/full-admin-exec/exec'
  );

  const originalFetch = globalThis.fetch;
  const fetchedUrls: string[] = [];

  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    fetchedUrls.push(u);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(urlsCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=2033522403&single=true&output=csv`)) {
      return new Response('Password,Week\r\npete,7\r\n', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=0&single=true&output=csv`)) {
      return new Response('TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,2\nt1,Team 1,Mark T,9', {
        status: 200,
      });
    }
    if (u.startsWith(`${expectedBase}?gid=125678983&single=true&output=csv`)) {
      return new Response('Player Name,Handicap\nYvonne,5', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=333444&single=true&output=csv`)) {
      return new Response('Player,Week 7\nPete H,Absent', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=555666&single=true&output=csv`)) {
      return new Response('Week,Date,Course,Match 1\n7,08-Jun-2027,Lake Front,1 vs 2', {
        status: 200,
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.week, 7);
    assert.equal(loaded.source, 'live');
    assert.equal(loaded.teams.length, 1);
    assert.equal(loaded.subs[0]?.name, 'Yvonne');
    assert.equal(loaded.schedule[0]?.course, 'Lake Front');
    assert.equal(loaded.playerStatuses[0]?.status, 'absent');

    // Only Config + 5 parallel fetches (Roster, Subs, Admin, Status, Schedule) — no extra Admin pre-fetch
    assert.equal(fetchedUrls.length, 6);

    const authOk = await verifyAdminPassword('pete');
    assert.equal(authOk.ok, true);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('CONFIG_CSV_URL supplies full key template when all URLs sheet rows (including Admin) are GIDs', async () => {
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';

  const urlsCsv = [
    '\uFEFFKey,URL/Gid',
    'Admin,2033522403',
    'Roster,0',
    'Subs,125678983',
    'Status,333444',
    'Schedule,555666',
    'Update,script.google.com/macros/s/config-key-exec/exec',
  ].join('\r\n');

  const syncEndpoints = parseConfigCsv(urlsCsv);
  assert.equal(
    syncEndpoints.adminUrl,
    `${expectedBase}?gid=2033522403&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.rosterUrl,
    `${expectedBase}?gid=0&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.subsUrl,
    `${expectedBase}?gid=125678983&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.updateUrl,
    'https://script.google.com/macros/s/config-key-exec/exec'
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(urlsCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=2033522403&single=true&output=csv`)) {
      return new Response('Password,Week\r\npete,8\r\n', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=0&single=true&output=csv`)) {
      return new Response('TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,2\nt1,Team 1,Mark T,9', {
        status: 200,
      });
    }
    if (u.startsWith(`${expectedBase}?gid=125678983&single=true&output=csv`)) {
      return new Response('Player Name,Handicap\nYvonne,5', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=333444&single=true&output=csv`)) {
      return new Response('Player,Week 8\nPete H,Absent', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=555666&single=true&output=csv`)) {
      return new Response('Week,Date,Course,Match 1\n8,15-Jun-2027,River Front,1 vs 2', {
        status: 200,
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.week, 8);
    assert.equal(loaded.source, 'live');
    assert.equal(loaded.teams.length, 1);
    assert.equal(loaded.subs[0]?.name, 'Yvonne');
    assert.equal(loaded.schedule[0]?.course, 'River Front');
    assert.equal(loaded.playerStatuses[0]?.status, 'absent');

    const endpoints = getActiveEndpoints();
    assert.equal(
      endpoints.adminUrl,
      `${expectedBase}?gid=2033522403&single=true&output=csv`
    );
    assert.equal(
      endpoints.subsUrl,
      `${expectedBase}?gid=125678983&single=true&output=csv`
    );
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('Points and Handicaps CSV parsers, URL config keys, loadLeagueData, and standings helpers work end to end', async () => {
  const pointsCsv = [
    '\uFEFFTeam,Points,Total Points',
    'Team 1,3.5,48',
    'Team 2,5,54',
    'Team 3,3.5,48',
    'Team 4,1,40',
  ].join('\r\n');

  const parsedPoints = parsePointsCsv(pointsCsv);
  assert.equal(parsedPoints.length, 4);
  assert.deepEqual(parsedPoints[0], { teamName: 'Team 1', matchPoints: 3.5, totalPoints: 48 });
  assert.deepEqual(parsedPoints[1], { teamName: 'Team 2', matchPoints: 5, totalPoints: 54 });

  // Competitive ranking (1, T2, T2, 4) + roster enrichment + sorting
  const rankedDefault = buildRankedTeamStandings(parsedPoints, TEST_TEAMS);
  assert.deepEqual(
    rankedDefault.map((r) => ({ team: r.teamName, rank: r.rank, tied: r.isTied })),
    [
      { team: 'Team 2', rank: 1, tied: false },
      { team: 'Team 1', rank: 2, tied: true },
      { team: 'Team 3', rank: 2, tied: true },
      { team: 'Team 4', rank: 4, tied: false },
    ]
  );
  assert.equal(rankedDefault[0].rosterNames, 'John S & Tom W');
  assert.equal(rankedDefault[1].rosterNames, 'Pete H & Mark T');

  const sortedByTotalAsc = buildRankedTeamStandings(
    parsedPoints,
    TEST_TEAMS,
    'totalPoints',
    'asc'
  );
  assert.equal(sortedByTotalAsc[0].teamName, 'Team 4');
  assert.equal(sortedByTotalAsc[0].rank, 4);

  // Handicaps CSV with blanks across weeks -> takes last 3 played scores
  const handicapsCsv = [
    '\uFEFFPlayer,Handicap,Week 1,Week 2,Week 3,Week 4,Week 5',
    'Pete H,2,39,,40,38,41',
    'Yvonne,5,44,43,,,',
    'New Sub,,',
  ].join('\r\n');

  const parsedHandicaps = parseHandicapsCsv(handicapsCsv);
  assert.equal(parsedHandicaps.length, 3);
  assert.deepEqual(parsedHandicaps[0], {
    playerName: 'Pete H',
    handicap: 2,
    recentScores: [
      { weekLabel: 'W3', score: 40 },
      { weekLabel: 'W4', score: 38 },
      { weekLabel: 'W5', score: 41 },
    ],
    sheetOrder: 0,
  });
  assert.deepEqual(parsedHandicaps[1].recentScores, [
    { weekLabel: 'W1', score: 44 },
    { weekLabel: 'W2', score: 43 },
  ]);
  assert.equal(parsedHandicaps[2].handicap, null);
  assert.deepEqual(parsedHandicaps[2].recentScores, []);

  // Affiliation enrichment, filtering, search, and null-last handicap sort
  const subsOnly = enrichAndFilterHandicaps(parsedHandicaps, TEST_TEAMS, TEST_SUBS, {
    roleFilter: 'sub',
  });
  assert.equal(subsOnly.length, 1);
  assert.equal(subsOnly[0].playerName, 'Yvonne');
  assert.equal(subsOnly[0].affiliation, 'Sub');

  const searchedTeam = enrichAndFilterHandicaps(parsedHandicaps, TEST_TEAMS, TEST_SUBS, {
    searchQuery: 'team 1',
  });
  assert.equal(searchedTeam.length, 1);
  assert.equal(searchedTeam[0].playerName, 'Pete H');
  assert.equal(searchedTeam[0].affiliation, 'Team 1');

  const sortedHcpAsc = enrichAndFilterHandicaps(parsedHandicaps, TEST_TEAMS, TEST_SUBS, {
    sortBy: 'handicap',
    sortDir: 'asc',
  });
  assert.deepEqual(
    sortedHcpAsc.map((h) => h.playerName),
    ['Pete H', 'Yvonne', 'New Sub']
  );

  // URL config resolution + parallel loadLeagueData fetch
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';
  const urlsCsv = [
    '\uFEFFKey,URL/Gid',
    'Admin,2033522403',
    'Roster,214943482',
    'Subs,125678983',
    'Points,777888',
    'Handicaps,999000',
  ].join('\r\n');

  const parsedUrls = parseConfigCsv(urlsCsv);
  assert.equal(parsedUrls.rosterUrl, `${expectedBase}?gid=214943482&single=true&output=csv`);
  assert.equal(parsedUrls.pointsUrl, `${expectedBase}?gid=777888&single=true&output=csv`);
  assert.equal(parsedUrls.handicapsUrl, `${expectedBase}?gid=999000&single=true&output=csv`);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(urlsCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=2033522403&single=true&output=csv`)) {
      return new Response('Password,Week\r\npete,5\r\n', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=214943482&single=true&output=csv`)) {
      return new Response('TeamId,Team Name,Player Name,Handicap\nt1,Team 1,Pete H,5', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=125678983&single=true&output=csv`)) {
      return new Response('Player Name,Handicap\nYvonne,5', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=777888&single=true&output=csv`)) {
      return new Response(pointsCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=999000&single=true&output=csv`)) {
      return new Response(handicapsCsv, { status: 200 });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.pointsSource, 'live');
    assert.equal(loaded.handicapsSource, 'live');
    assert.equal(loaded.standings.length, 4);
    assert.equal(loaded.handicaps.length, 3);
    assert.equal(loaded.teams[0]?.players[0]?.handicap, 5);
    assert.equal(loaded.subs[0]?.name, 'Yvonne');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});





