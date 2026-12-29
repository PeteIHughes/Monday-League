import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRosterPlayerToSheet,
  addSubPlayerToSheet,
  buildSheetCsvUrlFromGid,
  CONFIG_CSV_URL,
  exportCompletedRounds,
  getActiveEndpoints,
  loadAdminWeekData,
  loadLeagueData,
  loadSheetEndpoints,
  normalizeSheetUrl,
  parseAdminCsv,
  parseAdminDarkModeCsv,
  parseAdminPasswordCsv,
  parseAdminWeekCsv,
  parseConfigCsv,
  parseConfigCsvEntries,
  parseContactsCsv,
  parseCoursesCsv,
  parseHandicapsCsv,
  parsePlayersCsv,
  parsePlayerStatusCsv,
  parsePointsCsv,
  parseRolesCsv,
  parseScheduleCsv,
  removeSubPlayerFromSheet,
  resetActiveEndpoints,
  saveAdminPlayerScoreToSheet,
  saveAdminTeamPointsToSheet,
  saveContactInfoToSheet,
  saveCurrentWeekToSheet,
  saveDarkModeEnabledToSheet,
  savePlayerStatusToSheet,
  saveWeekScheduleToSheet,
  verifyAdminPassword,
} from '../data/leagueData';
import type { Course, Player, Team } from '../types/league';
import {
  findContactForUser,
  isPresetCarrierValue,
  normalizeCarrierDomain,
  normalizePhoneNumber,
  upsertContactEntry,
  validateContactInput,
} from './contacts';
import {
  applyRosterAddition,
  applySubAddition,
  applySubRemoval,
  applyTeamPointsToScoreEntries,
  applyWeekScheduleUpdate,
  findScheduledOpponentTeamName,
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
  findRosterTeamNameForPlayer,
  formatRelativeToPar,
  getAdjustedScore,
  getGhostScratchScore,
  getLowestMatchHandicap,
  getRelativeHandicap,
  getLoginNames,
  getSubmitterNames,
  isAdminUser,
  isPageAllowedForRole,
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
} from './storage';
import {
  formatTeamLabel,
  MAX_HOLE_SCORE,
  MIN_HOLE_SCORE,
  SCORE_OPTIONS,
} from './uiHelpers';

const TEST_TEAMS: Team[] = [
  { name: '1', players: [{ name: 'Pete H', handicap: 2 }, { name: 'Mark T', handicap: 9 }] },
  { name: '2', players: [{ name: 'John S', handicap: 11 }, { name: 'Tom W', handicap: 10 }] },
  { name: '3', players: [{ name: 'Jim B', handicap: 10 }, { name: 'James L', handicap: 17 }] },
  { name: '4', players: [{ name: 'Tony F', handicap: 14 }, { name: 'Bruce C', handicap: 3 }] },
  { name: '5', players: [{ name: 'Colin', handicap: 8 }, { name: 'Gene', handicap: 14 }] },
  { name: '6', players: [{ name: 'Tom K', handicap: 8 }, { name: 'Matt G', handicap: 15 }] },
  { name: '7', players: [{ name: 'Bob', handicap: 14 }, { name: 'Doug', handicap: 14 }] },
  { name: '8', players: [{ name: 'Dick', handicap: 11 }, { name: 'Penny', handicap: 11 }] },
];

const TEST_SUBS: Player[] = [
  { name: 'Yvonne', handicap: 5 },
  { name: 'Phil', handicap: 6 },
  { name: 'Matt K', handicap: 16 },
  { name: 'Ed Held', handicap: 8 },
  { name: 'Mark W', handicap: 18 },
  { name: 'Chris', handicap: 36 },
];

const TEST_COURSES: Course[] = [
  {
    id: 'lake-front',
    name: 'Lake Front',
    pars: [3, 5, 4, 4, 3, 4, 5, 3, 4],
    strokeIndex: [5, 3, 6, 1, 7, 4, 2, 8, 9],
    strokeIndexDisp: [10, 6, 12, 2, 14, 8, 4, 16, 18],
  },
  {
    id: 'lake-back',
    name: 'Lake Back',
    pars: [4, 4, 4, 4, 3, 5, 4, 5, 3],
    strokeIndex: [5, 8, 9, 4, 1, 6, 3, 2, 7],
    strokeIndexDisp: [9, 15, 17, 7, 1, 11, 5, 3, 13],
  },
  {
    id: 'river-front',
    name: 'River Front',
    pars: [4, 4, 5, 4, 3, 4, 3, 4, 4],
    strokeIndex: [2, 3, 1, 4, 6, 8, 9, 5, 7],
    strokeIndexDisp: [4, 6, 2, 8, 12, 16, 18, 10, 14],
  },
  {
    id: 'river-back',
    name: 'River Back',
    pars: [5, 4, 4, 4, 4, 3, 4, 3, 5],
    strokeIndex: [2, 3, 4, 7, 8, 9, 5, 1, 6],
    strokeIndexDisp: [3, 5, 7, 13, 15, 17, 9, 1, 11],
  },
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
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Pete H (2), Mark T (9)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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
  const course = TEST_COURSES[0]; // Lake Front, Hole 0: par 3, SI 5
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  ); // Pete H (Hcp 2 -> rel 0 -> 0 dots on SI 5), Mark T (Hcp 9 -> rel 7 -> 1 dot on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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
  const course = TEST_COURSES[0]; // Hole 0: Par 3, SI 5
  // Team A has only Pete H (Hcp 2 -> rel 0 -> 0 dots on SI 5)
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  // Team B has Tony F (Hcp 14 -> rel 12 -> 1 dot on SI 5) & Bruce C (Hcp 3 -> rel 1 -> 0 dots on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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
  const course = TEST_COURSES[0]; // Lake Front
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
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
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
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: true, subName: 'Yvonne' }] },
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
  const course = TEST_COURSES[0]; // Hole 0 par 3 (SI 5), Hole 1 par 5 (SI 3)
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

test('parsePlayersCsv splits team players and subs by Type === "Sub" and leaves handicaps NaN for the Handicaps sheet', () => {
  const playersCsv = [
    '\uFEFFName,Team,Type,Email,Text Number,Text Carrier,Dark Mode,Communication Method,Default Hole Entry',
    'Pete H,1,Admin,,,,,,',
    'Mark T,1,Player,,,,,,',
    'John S,Team 2,Player,,,,,,',
    'Tom W,2,,,,,,,',
    'Yvonne,,Sub,,,,,,',
    'Chris,Sub,Sub,,,,,,',
    'Odd Player,Sub,Player,,,,,,',
  ].join('\r\n');
  const parsed = parsePlayersCsv(playersCsv);
  assert.equal(parsed.teams.length, 3);
  assert.equal(parsed.teams[0].name, 'Team 1');
  assert.deepEqual(
    parsed.teams[0].players.map((p) => p.name),
    ['Pete H', 'Mark T']
  );
  assert.equal(Number.isNaN(parsed.teams[0].players[0].handicap), true);
  assert.equal(Number.isNaN(parsed.teams[0].players[1].handicap), true);
  assert.equal(parsed.teams[1].name, 'Team 2');
  assert.deepEqual(
    parsed.teams[1].players.map((p) => p.name),
    ['John S', 'Tom W']
  );
  // Only rows with Type === "Sub" are treated as subs (not Team === "Sub" with Type !== "Sub")
  assert.equal(parsed.teams[2].name, 'Sub');
  assert.deepEqual(
    parsed.teams[2].players.map((p) => p.name),
    ['Odd Player']
  );
  assert.deepEqual(
    parsed.subs.map((s) => s.name),
    ['Yvonne', 'Chris']
  );
  assert.equal(Number.isNaN(parsed.subs[0].handicap), true);
  assert.equal(Number.isNaN(parsed.subs[1].handicap), true);

  // formatTeamLabel formats numeric teams cleanly while preserving prefixed/custom names
  assert.equal(formatTeamLabel('1'), 'Team 1');
  assert.equal(formatTeamLabel('Team 1'), 'Team 1');
  assert.equal(formatTeamLabel('  8 '), 'Team 8');
  assert.equal(formatTeamLabel(''), '');
});

test('CONFIG_CSV_URL resolves update endpoint and exportCompletedRounds sends expected { week, course, rows } payload', async () => {
  assert.ok(CONFIG_CSV_URL.startsWith('https://docs.google.com/spreadsheets/'));

  const course = TEST_COURSES[0];
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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
    '1',
    '4'
  );
  assert.equal(payload.week, 11);
  assert.equal(payload.course, 'Lake Front');
  assert.equal(payload.submittedBy, 'Pete H');
  assert.equal(payload.teamMatchPoints.teamA.teamName, '1');
  assert.equal(payload.teamMatchPoints.teamB.teamName, '4');
  assert.equal(
    payload.teamMatchPoints.teamA.points + payload.teamMatchPoints.teamB.points,
    36
  );
  assert.equal(payload.rows.length, 4);
  assert.equal(payload.rows[0].teamName, '1');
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
    assert.equal(parsedBody.teamMatchPoints.teamA.teamName, '1');
    assert.equal(parsedBody.teamMatchPoints.teamB.teamName, '4');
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
    teamName: '1',
    slots: [
      { isNoShow: true, subName: null },
      { isNoShow: true, subName: null },
    ] as [{ isNoShow: boolean; subName: string | null }, { isNoShow: boolean; subName: string | null }],
  };
  const teamBNoShow = {
    teamName: '4',
    slots: [
      { isNoShow: true, subName: null },
      { isNoShow: true, subName: null },
    ] as [{ isNoShow: boolean; subName: string | null }, { isNoShow: boolean; subName: string | null }],
  };

  assert.equal(areAllPlayersNoShow(allNoShow, teamBNoShow, TEST_TEAMS), true);

  // Missing a team
  assert.equal(
    areAllPlayersNoShow({ ...allNoShow, teamName: '' }, teamBNoShow, TEST_TEAMS),
    false
  );

  // One player showed up
  assert.equal(
    areAllPlayersNoShow(
      allNoShow,
      {
        teamName: '4',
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
        teamName: '4',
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
    teamA: { teamName: '1', points: 0 },
    teamB: { teamName: '4', points: 0 },
  });
  assert.equal(payload.rows.length, 2);
  assert.equal(payload.rows[0].teamName, '1');
  assert.equal(payload.rows[0].team, 'A');
  assert.equal(payload.rows[0].playerName, 'No-Show');
  assert.equal(payload.rows[0].adjGrossTotal, '');
  assert.equal(payload.rows[0].matchPoints, 0);
  assert.equal('grossTotal' in payload.rows[0], false);
  assert.equal(payload.rows[1].teamName, '4');
  assert.equal(payload.rows[1].team, 'B');
  assert.equal(payload.rows[1].playerName, 'No-Show');
  assert.equal(payload.rows[1].matchPoints, 0);
});

test('buildExportPayload includes one dummy No-Show row when an entire opposing team is absent', () => {
  const course = TEST_COURSES[0];
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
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
    '1',
    '4'
  );
  assert.equal(payloadTeamBNoShow.rows.length, 3);
  assert.equal(payloadTeamBNoShow.rows[0].playerName, 'Pete H');
  assert.equal(payloadTeamBNoShow.rows[1].playerName, 'Mark T');
  assert.equal(payloadTeamBNoShow.rows[2].teamName, '4');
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
    { teamName: '1', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamBActive = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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
    '1',
    '4'
  );
  assert.equal(payloadTeamANoShow.rows.length, 3);
  assert.equal(payloadTeamANoShow.rows[0].teamName, '1');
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
    'Players,docs.google.com/spreadsheets/players',
    'Roster,docs.google.com/spreadsheets/roster',
    'Subs,docs.google.com/spreadsheets/subs',
    'Absences,docs.google.com/spreadsheets/absences',
    'Schedule,docs.google.com/spreadsheets/schedule',
    'Update,script.google.com/macros/s/abc/exec',
  ].join('\r\n');

  const parsed = parseConfigCsv(configCsv);
  assert.equal(parsed.adminUrl, 'https://docs.google.com/spreadsheets/admin');
  assert.equal(parsed.playersUrl, 'https://docs.google.com/spreadsheets/players');
  assert.equal('rosterUrl' in parsed, false);
  assert.equal('subsUrl' in parsed, false);
  assert.equal(parsed.absencesUrl, 'https://docs.google.com/spreadsheets/absences');
  assert.equal(parsed.scheduleUrl, 'https://docs.google.com/spreadsheets/schedule');
  assert.equal(parsed.updateUrl, 'https://script.google.com/macros/s/abc/exec');

  const legacyStatusConfig = parseConfigCsv('Key,URL\nStatus,docs.google.com/spreadsheets/status');
  assert.equal(legacyStatusConfig.absencesUrl, 'https://docs.google.com/spreadsheets/status');
});

test('loadLeagueData loads endpoints from CONFIG_CSV_URL, reads week from Admin sheet, and enriches 2-col statuses', async () => {
  assert.equal(
    CONFIG_CSV_URL,
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=444273766&single=true&output=csv'
  );

  const customConfigCsv = [
    'Key,URL',
    'Admin,docs.google.com/custom-admin',
    'Players,docs.google.com/custom-players',
    'Absences,docs.google.com/custom-absences',
    'Handicaps,docs.google.com/custom-handicaps',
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
    if (u.startsWith('https://docs.google.com/custom-players')) {
      return new Response(
        'Name,Team,Type,Handicap\nPete H,1,Player,99\nMark T,1,Player,88\nYvonne,,Sub,77',
        { status: 200 }
      );
    }
    if (u.startsWith('https://docs.google.com/custom-handicaps')) {
      return new Response('Name,Handicap\nPete H,2\nMark T,9\nYvonne,5', {
        status: 200,
      });
    }
    if (u.startsWith('https://docs.google.com/custom-absences')) {
      return new Response('Name,Status\r\nPete H,Absent\r\nMark T,\r\nYvonne,Absent', {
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
    // Handicaps come exclusively from the Handicaps sheet (ignoring any Players Handicap column)
    assert.equal(loaded.teams[0]?.players[0]?.handicap, 2);
    assert.equal(loaded.teams[0]?.players[1]?.handicap, 9);
    assert.equal(loaded.subs[0]?.handicap, 5);
    assert.equal(getActiveEndpoints().updateUrl, 'https://script.google.com/custom-update');
    assert.equal(getActiveEndpoints().adminUrl, 'https://docs.google.com/custom-admin');
    // Config + Players + Admin + Absences + Handicaps = 5 fetches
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
      if (u.startsWith('https://docs.google.com/custom-players')) {
        return new Response('Name,Team,Type\nPete H,1,Player', {
          status: 200,
        });
      }
      return new Response('', { status: 404 });
    }) as typeof fetch;

    resetActiveEndpoints();
    const missingWeekLoaded = await loadLeagueData();
    assert.equal(missingWeekLoaded.week, null);
    assert.deepEqual(missingWeekLoaded.subs, []);

    // When Players fetch fails, loadLeagueData returns empty arrays (no hardcoded fallback)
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
      teamName: '1',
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
      new Response(JSON.stringify({ status: 'error', message: 'Absences tab missing' }), {
        status: 200,
      })) as typeof fetch;

    const errRes = await savePlayerStatusToSheet({
      action: 'setPlayerStatus',
      week: 5,
      playerName: 'Pete H',
      role: 'player',
      teamName: '1',
      status: 'present',
      updatedAt: '2026-12-12T12:01:00.000Z',
    });
    assert.equal(errRes.ok, false);
    assert.match(errRes.message, /Absences tab missing/);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('parsePlayerStatusCsv parses 2-column Name,Status Google Sheet CSV with blank cells as present', () => {
  const csv = [
    '\uFEFFName,Status',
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

test('parsePlayerStatusCsv parses multi-week matrix CSV (Week 1..Week N) and matches exact week absences', () => {
  const csv = [
    '\uFEFFName,Week 1,Week 2,Week 3,Week 7,Week 8,Week 9,Week 10',
    'Pete H,,,,,,,',
    'Mark T,,,,,,Absent,',
    'John,,,,Absent,,,',
    'Bob,,,,,Absent,,',
    'Tom W,,,,,,No Show,',
    'Doug,,,,,,X,',
  ].join('\r\n');

  const records = parsePlayerStatusCsv(csv, 9);
  const week9Absent = buildAbsentNameSet(records, 9);
  assert.deepEqual(
    Array.from(week9Absent).sort(),
    ['doug', 'mark t', 'tom w']
  );

  const week7Absent = buildAbsentNameSet(records, 7);
  assert.deepEqual(Array.from(week7Absent), ['john']);

  const week8Absent = buildAbsentNameSet(records, 8);
  assert.deepEqual(Array.from(week8Absent), ['bob']);

  const week10Absent = buildAbsentNameSet(records, 10);
  assert.equal(week10Absent.size, 0);
});

test('applyAbsentPlayersToMatchState checks No-Show for absent players on selected teams without altering others', () => {
  const scores = createEmptyScoresMap();
  scores.A0[0] = 4;
  scores.A1[0] = 5;

  const teamA = {
    teamName: '1',
    slots: [
      { isNoShow: false, subName: null },
      { isNoShow: false, subName: null },
    ] as [
      { isNoShow: boolean; subName: string | null },
      { isNoShow: boolean; subName: string | null },
    ],
  };
  const teamB = {
    teamName: '4',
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

test('parseAdminCsv, parseAdminPasswordCsv, and parseAdminWeekCsv parse Password and Week columns', () => {
  assert.equal(parseAdminPasswordCsv('\uFEFFPassword\r\npete\r\n'), 'pete');
  assert.equal(parseAdminPasswordCsv('Password\n"secret,123"'), 'secret,123');
  assert.equal(parseAdminPasswordCsv('Password\r\n'), null);
  assert.equal(parseAdminPasswordCsv(''), null);

  assert.deepEqual(parseAdminCsv('\uFEFFPassword,Week\r\npete,6\r\n'), {
    password: 'pete',
    week: 6,
    darkModeEnabled: false,
  });
  assert.deepEqual(parseAdminCsv('Week,Password\nWeek 12,"secret,123"\n'), {
    password: 'secret,123',
    week: 12,
    darkModeEnabled: false,
  });
  // Numeric password without a Week column must not be mistaken for Week
  assert.deepEqual(parseAdminCsv('Password\r\n1234\r\n'), {
    password: '1234',
    week: null,
    darkModeEnabled: false,
  });
  assert.equal(parseAdminWeekCsv('Password,Week\r\npete,0\r\n'), null);
  assert.equal(parseAdminWeekCsv('Password,Week\r\npete,\r\n'), null);

  // Dark Mode column parsing ("yes" -> true, anything else -> false)
  assert.deepEqual(parseAdminCsv('\uFEFFPassword,Week,Dark Mode\r\npete,9,yes\r\n'), {
    password: 'pete',
    week: 9,
    darkModeEnabled: true,
  });
  assert.equal(parseAdminDarkModeCsv('Password,Week,Dark Mode\npete,9,Yes'), true);
  assert.equal(parseAdminDarkModeCsv('Password,Week,Dark Mode\npete,9,no'), false);
  assert.equal(parseAdminDarkModeCsv('Password,Week,Dark Mode\npete,9,'), false);
  assert.equal(parseAdminDarkModeCsv('Password,Week\npete,9'), false);
});

test('loadLeagueData exposes darkModeEnabled and saveDarkModeEnabledToSheet posts setDarkModeEnabled', async () => {
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';
  const mockUpdateUrl = 'https://script.google.com/macros/s/dark-mode-test/exec';
  const postedPayloads: Array<Record<string, unknown>> = [];

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(`Key,URL/Gid\nAdmin,2033522403\nUpdate,${mockUpdateUrl}\n`, {
        status: 200,
      });
    }
    if (u.startsWith(`${expectedBase}?gid=2033522403&single=true&output=csv`)) {
      return new Response('Password,Week,Dark Mode\r\npete,9,yes\r\n', { status: 200 });
    }
    if (u === mockUpdateUrl && init?.method === 'POST') {
      postedPayloads.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ status: 'success' }), { status: 200 });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.darkModeEnabled, true);

    const hideRes = await saveDarkModeEnabledToSheet(false);
    assert.equal(hideRes.ok, true);
    assert.equal(postedPayloads[0]?.action, 'setDarkModeEnabled');
    assert.equal(postedPayloads[0]?.enabled, false);

    const showRes = await saveDarkModeEnabledToSheet(true);
    assert.equal(showRes.ok, true);
    assert.equal(postedPayloads[1]?.action, 'setDarkModeEnabled');
    assert.equal(postedPayloads[1]?.enabled, true);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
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
  assert.deepEqual(suggestion, { teamName: '9' });

  assert.equal(hasDuplicatePersonName('pete h', TEST_TEAMS, TEST_SUBS), true);
  assert.equal(hasDuplicatePersonName('Yvonne', TEST_TEAMS, TEST_SUBS), true);
  assert.equal(hasDuplicatePersonName('Tiger W', TEST_TEAMS, TEST_SUBS), false);

  // Max 2 players per team removal calculation
  assert.equal(getRequiredRemovalCount(0), 0);
  assert.equal(getRequiredRemovalCount(1), 0);
  assert.equal(getRequiredRemovalCount(2), 1);
  assert.equal(getRequiredRemovalCount(3), 2);

  const updatedNewTeam = applyRosterAddition(TEST_TEAMS, '9', 'Tiger W', 11);
  assert.equal(updatedNewTeam.length, 9);
  assert.equal(updatedNewTeam[8].name, '9');
  assert.equal(updatedNewTeam[8].players.length, 1);
  assert.equal(updatedNewTeam[8].players[0].name, 'Tiger W');

  // Adding a player while removing an existing teammate keeps Team 1 at 2 players
  const replacedTeam = applyRosterAddition(
    TEST_TEAMS,
    '1',
    'Tiger W',
    11,
    ['Mark T']
  );
  assert.equal(replacedTeam.length, 8);
  assert.equal(replacedTeam[0].players.length, 2);
  assert.deepEqual(
    replacedTeam[0].players.map((p) => p.name),
    ['Pete H', 'Tiger W']
  );

  const updatedSubs = applySubAddition(TEST_SUBS, 'Rory M', 12);
  assert.equal(updatedSubs.length, TEST_SUBS.length + 1);
  assert.equal(updatedSubs[updatedSubs.length - 1].name, 'Rory M');

  const trimmedSubs = applySubRemoval(updatedSubs, 'rory m');
  assert.equal(trimmedSubs.length, TEST_SUBS.length);
  assert.equal(
    trimmedSubs.some((s) => s.name === 'Rory M'),
    false
  );

  // Reconcile clears deleted sub from Match Setup slot and resets that slot's scores
  const scores = createEmptyScoresMap();
  scores.A0[0] = 4;
  scores.A1[0] = 5;
  const reconciled = reconcileMatchSetupWithRoster(
    {
      teamName: '1',
      slots: [
        { isNoShow: true, subName: 'Yvonne' },
        { isNoShow: false, subName: null },
      ],
    },
    {
      teamName: '4',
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
      teamName: '1',
      playerName: 'Tiger W',
      handicap: 11,
      removePlayerNames: ['Mark T'],
    });
    assert.equal(playerRes.ok, true);
    assert.equal(bodies[1]?.action, 'addRosterPlayer');
    assert.equal(bodies[1]?.teamName, '1');
    assert.equal(bodies[1]?.playerName, 'Tiger W');
    assert.equal(bodies[1]?.handicap, 11);
    assert.deepEqual(bodies[1]?.removePlayerNames, ['Mark T']);
    assert.match(playerRes.message, /Team 1/);

    const subRes = await addSubPlayerToSheet({
      playerName: 'Rory M',
      handicap: 12,
    });
    assert.equal(subRes.ok, true);
    assert.equal(bodies[2]?.action, 'addSubPlayer');
    assert.equal(bodies[2]?.playerName, 'Rory M');
    assert.equal(bodies[2]?.handicap, 12);

    const delSubRes = await removeSubPlayerFromSheet('Rory M');
    assert.equal(delSubRes.ok, true);
    assert.equal(bodies[3]?.action, 'removeSubPlayer');
    assert.equal(bodies[3]?.playerName, 'Rory M');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('gross hole scores support 1 through 12 for entry, completion, adjusted totals, export, and storage', () => {
  assert.equal(MIN_HOLE_SCORE, 1);
  assert.equal(MAX_HOLE_SCORE, 12);
  assert.deepEqual([...SCORE_OPTIONS], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

  const course = TEST_COURSES[0]; // Hole 0 par 3 (SI 5), Hole 1 par 5 (SI 3), Hole 2 par 4 (SI 1)
  const metrics12 = computeHolePlayerMetrics(12, 4, 1, 2);
  assert.equal(metrics12.gross, 12);
  assert.equal(metrics12.grossDiffText, '+8');
  assert.equal(metrics12.net, 11);
  assert.equal(metrics12.adj, 7);
  assert.equal(metrics12.isCapped, true);

  const teamA = resolveTeamActivePlayers(
    'A',
    { teamName: '1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TEST_TEAMS,
    TEST_SUBS
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamName: '4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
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

  const payload = buildExportPayload(3, course, teamA, teamB, scores, 'Pete H', '1', '4');
  assert.equal(payload.rows[0].scores[0], 10);
  assert.equal(payload.rows[0].scores[1], 11);
  assert.equal(payload.rows[0].scores[2], 12);
});

test('clearStoredAppCache clears cached match selections and statuses, and upsertPlayerStatusRecord removes absent status', () => {
  const initialRecords = [
    { week: 5, playerName: 'Pete H', role: 'player' as const, teamName: '1', status: 'absent' as const },
    { week: null, playerName: 'Mark T', role: 'player' as const, teamName: '1', status: 'absent' as const },
    { week: 6, playerName: 'Tony F', role: 'player' as const, teamName: '4', status: 'absent' as const },
  ];

  const initialAbsent = buildAbsentNameSet(initialRecords, 5);
  assert.equal(initialAbsent.has('pete h'), true);
  assert.equal(initialAbsent.has('mark t'), true);
  assert.equal(initialAbsent.has('tony f'), false);

  // Unchecking No-Show for Pete H replaces absent record with present
  const afterPetePresent = upsertPlayerStatusRecord(
    initialRecords,
    { week: 5, playerName: 'Pete H', role: 'player', teamName: '1', status: 'present' },
    5
  );
  const absentAfterPete = buildAbsentNameSet(afterPetePresent, 5);
  assert.equal(absentAfterPete.has('pete h'), false);
  assert.equal(absentAfterPete.has('mark t'), true);

  // Unchecking No-Show for Mark T (whose absent entry had week: null) also clears it
  const afterMarkPresent = upsertPlayerStatusRecord(
    afterPetePresent,
    { week: 5, playerName: 'Mark T', role: 'player', teamName: '1', status: 'present' },
    5
  );
  const absentAfterMark = buildAbsentNameSet(afterMarkPresent, 5);
  assert.equal(absentAfterMark.has('mark t'), false);

  // clearStoredAppCache wipes stored match selections and player statuses on new visit
  const store = new Map<string, string>([
    ['monday_league_state_v1', JSON.stringify(createDefaultState())],
    ['monday_league_player_statuses_v1', JSON.stringify(initialRecords)],
  ]);
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };

  try {
    assert.equal(store.size, 2);
    clearStoredAppCache();
    assert.equal(store.size, 0);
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
    teamName: '4',
    playerName: 'Tony F',
    adjGrossTotal: 45,
    totalPoints: 20,
    teamPoints: 2,
  });
  scores = mergeAdminScoreEntry(scores, {
    week: 3,
    teamName: '1',
    playerName: 'Pete H',
    adjGrossTotal: 37,
    totalPoints: 16,
    teamPoints: 0,
  });
  // Sorted by week desc then team number asc
  assert.equal(scores[0].teamName, '1');
  assert.equal(scores[1].teamName, '4');

  // Updating existing player preserves points if incoming points are null
  scores = mergeAdminScoreEntry(scores, {
    week: 3,
    teamName: '1',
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
    teamName: '4',
    teamPoints: 2,
    totalPoints: 20,
  });
  teamPts = mergeAdminTeamPointsEntry(teamPts, {
    week: 3,
    teamName: '1',
    teamPoints: 1.5,
    totalPoints: 18,
  });
  assert.equal(teamPts[0].teamName, '1');
  assert.equal(teamPts[0].teamPoints, 1.5);

  const syncedScores = applyTeamPointsToScoreEntries(scores, 3, '1', 1.5, 18);
  assert.equal(syncedScores[0].teamPoints, 1.5);
  assert.equal(syncedScores[0].totalPoints, 18);
  assert.equal(syncedScores[1].teamPoints, 2);
});

test('loadAdminWeekData, saveAdminPlayerScoreToSheet, and saveAdminTeamPointsToSheet handle payloads', async () => {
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
              teamName: '1',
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
      teamName: '1',
      playerName: 'Pete H',
      adjGrossTotal: 41,
    });
    assert.equal(scoreRes.ok, true);
    assert.equal(bodies[1]?.action, 'upsertPlayerScore');
    assert.equal(bodies[1]?.teamName, '1');
    assert.equal(bodies[1]?.adjGrossTotal, 41);
    assert.match(scoreRes.message, /Team 1/);

    const ptsRes = await saveAdminTeamPointsToSheet({
      week: 3,
      teamName: '1',
      teamPoints: 1,
      totalPoints: 18,
    });
    assert.equal(ptsRes.ok, true);
    assert.equal(bodies[2]?.action, 'updateTeamPoints');
    assert.equal(bodies[2]?.teamName, '1');
    assert.equal(bodies[2]?.teamPoints, 1);
    assert.equal(bodies[2]?.totalPoints, 18);
    assert.match(ptsRes.message, /Team 1/);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('Schedule CSV parsing, Config lookup, course/opponent resolution, and Admin matchup updates work end to end', async () => {
  const scheduleCsv = [
    '\uFEFFWeek,Date,Course,Match 1,Match 2,Match 3,Match 4',
    '1,27-Apr-2027,Lake Front,1 vs 2,3 vs 8,4 vs 7,5 vs 6',
    '2,04-May-2027,River Back,Team 1 vs Team 3,2 vs 2',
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
  assert.equal(resolveCourseFromSchedule(wk1Entry?.course ?? '', TEST_COURSES)?.id, 'lake-front');
  assert.equal(resolveCourseFromSchedule('river back', TEST_COURSES)?.id, 'river-back');

  // Bidirectional opponent lookup across Match 1..4 (handles both numeric & legacy Team X refs)
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '1', TEST_TEAMS), '2');
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '2', TEST_TEAMS), '1');
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '3', TEST_TEAMS), '8');
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '8', TEST_TEAMS), '3');
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '7', TEST_TEAMS), '4');
  assert.equal(findScheduledOpponentTeamName(parsed, 1, '6', TEST_TEAMS), '5');
  assert.equal(findScheduledOpponentTeamName(parsed, 2, '1', TEST_TEAMS), '3');
  assert.equal(findScheduledOpponentTeamName(parsed, 3, '1', TEST_TEAMS), null);

  assert.deepEqual(getWeekSchedulePairs(parsed, 1, TEST_TEAMS), [
    { teamAName: '1', teamBName: '2' },
    { teamAName: '3', teamBName: '8' },
    { teamAName: '4', teamBName: '7' },
    { teamAName: '5', teamBName: '6' },
  ]);
  assert.equal(formatScheduleTeamValue(TEST_TEAMS[0]), '1');

  // Matchup validation
  assert.match(validateWeekMatchups([]) ?? '', /at least one/i);
  assert.match(
    validateWeekMatchups([{ teamAName: '1', teamBName: '' }]) ?? '',
    /both Team A and Team B/i
  );
  assert.match(
    validateWeekMatchups([{ teamAName: '1', teamBName: '1' }]) ?? '',
    /against itself/i
  );
  assert.match(
    validateWeekMatchups([
      { teamAName: '1', teamBName: '2' },
      { teamAName: '2', teamBName: '3' },
    ]) ?? '',
    /only appear in one matchup/i
  );
  assert.equal(
    validateWeekMatchups([
      { teamAName: '1', teamBName: '3' },
      { teamAName: '2', teamBName: '4' },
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
  assert.equal(findScheduledOpponentTeamName(updatedSchedule, 1, '1', TEST_TEAMS), '4');
  assert.equal(findScheduledOpponentTeamName(updatedSchedule, 1, '2', TEST_TEAMS), '3');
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
        'Week,Date,Course,Match 1,Match 2,Match 3,Match 4\n5,25-May-2027,Lake Back,1 vs 4,2 vs 3,5 vs 8,6 vs 7',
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
      findScheduledOpponentTeamName(loaded.schedule, loaded.week, '1', TEST_TEAMS),
      '4'
    );
    assert.equal(
      findScheduledOpponentTeamName(loaded.schedule, loaded.week, '7', TEST_TEAMS),
      '6'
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

test('URLs sheet with Key + URL/Gid extracts prefix/suffix directly from full Admin URL for GID rows', async () => {
  const assembledPlayers = buildSheetCsvUrlFromGid(
    '0',
    'docs.google.com/spreadsheets/d/e/CUSTOM_SHEET_ID/pub?gid=',
    '&single=true&output=csv'
  );
  assert.equal(
    assembledPlayers,
    'https://docs.google.com/spreadsheets/d/e/CUSTOM_SHEET_ID/pub?gid=0&single=true&output=csv'
  );

  const adminFullUrlNoScheme =
    'docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=2033522403&single=true&output=csv';
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';

  const urlsCsv = [
    '\uFEFFKey,URL/Gid',
    `Admin,${adminFullUrlNoScheme}`,
    'Players,0',
    'Absences,333444',
    'Schedule,555666',
    'Update,script.google.com/macros/s/full-admin-exec/exec',
  ].join('\r\n');

  const syncEndpoints = parseConfigCsv(urlsCsv);
  assert.equal(
    syncEndpoints.adminUrl,
    `${expectedBase}?gid=2033522403&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.playersUrl,
    `${expectedBase}?gid=0&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.absencesUrl,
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
      return new Response('Name,Team,Type\nPete H,1,Player\nMark T,1,Player\nYvonne,,Sub', {
        status: 200,
      });
    }
    if (u.startsWith(`${expectedBase}?gid=333444&single=true&output=csv`)) {
      return new Response('Name,Status\nPete H,Absent', { status: 200 });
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

    // Only Config + 4 parallel fetches (Players, Admin, Absences, Schedule)
    assert.equal(fetchedUrls.length, 5);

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
    'Players,0',
    'Absences,333444',
    'Schedule,555666',
    'Update,script.google.com/macros/s/config-key-exec/exec',
  ].join('\r\n');

  const syncEndpoints = parseConfigCsv(urlsCsv);
  assert.equal(
    syncEndpoints.adminUrl,
    `${expectedBase}?gid=2033522403&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.playersUrl,
    `${expectedBase}?gid=0&single=true&output=csv`
  );
  assert.equal(
    syncEndpoints.absencesUrl,
    `${expectedBase}?gid=333444&single=true&output=csv`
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
      return new Response('Name,Team,Type\nPete H,1,Player\nMark T,1,Player\nYvonne,,Sub', {
        status: 200,
      });
    }
    if (u.startsWith(`${expectedBase}?gid=333444&single=true&output=csv`)) {
      return new Response('Name,Status\nPete H,Absent', { status: 200 });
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
      endpoints.playersUrl,
      `${expectedBase}?gid=0&single=true&output=csv`
    );
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('Points and Handicaps CSV parsers, URL config keys, loadLeagueData, and standings helpers work end to end', async () => {
  const pointsCsv = [
    '\uFEFFTeam,Points,Total Points',
    '1,3.5,48',
    '2,5,54',
    '3,3.5,48',
    '4,1,40',
  ].join('\r\n');

  const parsedPoints = parsePointsCsv(pointsCsv);
  assert.equal(parsedPoints.length, 4);
  assert.deepEqual(parsedPoints[0], { teamName: '1', matchPoints: 3.5, totalPoints: 48 });
  assert.deepEqual(parsedPoints[1], { teamName: '2', matchPoints: 5, totalPoints: 54 });

  // Competitive ranking (1, T2, T2, 4) + roster enrichment + sorting
  const rankedDefault = buildRankedTeamStandings(parsedPoints, TEST_TEAMS);
  assert.deepEqual(
    rankedDefault.map((r) => ({ team: r.teamName, rank: r.rank, tied: r.isTied })),
    [
      { team: '2', rank: 1, tied: false },
      { team: '1', rank: 2, tied: true },
      { team: '3', rank: 2, tied: true },
      { team: '4', rank: 4, tied: false },
    ]
  );
  assert.equal(rankedDefault[0].rosterNames, 'John S & Tom W');
  assert.equal(rankedDefault[1].rosterNames, 'Pete H & Mark T');

  // Legacy "Team 1" Points rows still enrich with numeric "1" Roster teams during transition
  const legacyRanked = buildRankedTeamStandings(
    parsePointsCsv('Team,Points,Total Points\nTeam 1,5,60'),
    TEST_TEAMS
  );
  assert.equal(legacyRanked[0].rosterNames, 'Pete H & Mark T');

  const sortedByTotalAsc = buildRankedTeamStandings(
    parsedPoints,
    TEST_TEAMS,
    'totalPoints',
    'asc'
  );
  assert.equal(sortedByTotalAsc[0].teamName, '4');
  assert.equal(sortedByTotalAsc[0].rank, 4);

  // Handicaps CSV with blanks across weeks -> takes last 3 played scores
  const handicapsCsv = [
    '\uFEFFName,Handicap,Week 1,Week 2,Week 3,Week 4,Week 5',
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
    'Players,214943482',
    'Points,777888',
    'Handicaps,999000',
  ].join('\r\n');

  const parsedUrls = parseConfigCsv(urlsCsv);
  assert.equal(parsedUrls.playersUrl, `${expectedBase}?gid=214943482&single=true&output=csv`);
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
      return new Response('Name,Team,Type\nPete H,1,Player\nYvonne,,Sub', { status: 200 });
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
    // Handicaps come verbatim from the Handicaps sheet
    assert.equal(loaded.handicaps[0]?.handicap, 2);
    assert.equal(loaded.teams[0]?.players[0]?.handicap, 2);
    assert.equal(loaded.subs[0]?.name, 'Yvonne');
    assert.equal(loaded.subs[0]?.handicap, 5);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('parseConfigCsv accepts Player and Players keys (ignoring Role/Roles) and parseRolesCsv/isAdminUser enforce role checks', async () => {
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';

  const cfgSingular = parseConfigCsv('Key,URL/Gid\nPlayer,123456\n');
  assert.equal(cfgSingular.playersUrl, `${expectedBase}?gid=123456&single=true&output=csv`);

  const cfgPlural = parseConfigCsv('Key,URL/Gid\nPlayers,654321\n');
  assert.equal(cfgPlural.playersUrl, `${expectedBase}?gid=654321&single=true&output=csv`);

  const cfgLegacy = parseConfigCsv('Key,URL/Gid\nRoles,999888\nRole,777666\n');
  assert.equal(cfgLegacy.playersUrl, undefined);

  const rolesCsv = [
    '\uFEFFName,Type',
    'Alice A,Admin',
    'Bob B,Player',
    'Carol C,Sub',
    'Extra Admin,admin',
    ',Player',
  ].join('\r\n');
  const parsedRoles = parseRolesCsv(rolesCsv);
  assert.equal(parsedRoles.length, 4);
  assert.equal(isAdminUser('Alice A', parsedRoles), true);
  assert.equal(isAdminUser('  alice a  ', parsedRoles), true);
  assert.equal(isAdminUser('Extra Admin', parsedRoles), true);
  assert.equal(isAdminUser('Bob B', parsedRoles), false);
  assert.equal(isAdminUser('Carol C', parsedRoles), false);
  assert.equal(isAdminUser('Unlisted Player', parsedRoles), false);
  assert.equal(isAdminUser(null, parsedRoles), false);

  // Reversed header order support
  const reversedRoles = parseRolesCsv('Type,Name\nAdmin,Dan D\nPlayer,Eve E\n');
  assert.equal(isAdminUser('Dan D', reversedRoles), true);
  assert.equal(isAdminUser('Eve E', reversedRoles), false);

  // Page access gating: non-admins can access every page EXCEPT admin
  assert.equal(isPageAllowedForRole('match', false), true);
  assert.equal(isPageAllowedForRole('card', false), true);
  assert.equal(isPageAllowedForRole('hole', false), true);
  assert.equal(isPageAllowedForRole('summary', false), true);
  assert.equal(isPageAllowedForRole('standings', false), true);
  assert.equal(isPageAllowedForRole('handicaps', false), true);
  assert.equal(isPageAllowedForRole('absence', false), true);
  assert.equal(isPageAllowedForRole('admin', false), false);
  assert.equal(isPageAllowedForRole('admin', true), true);

  // getLoginNames combines Roster, Subs, and Roles without case-insensitive duplicates
  const loginNames = getLoginNames(
    [{ name: '1', players: [{ name: 'Pete H', handicap: 5 }] }],
    [{ name: 'Yvonne', handicap: 7 }],
    [
      { name: 'pete h', type: 'Admin' },
      { name: 'League Director', type: 'Admin' },
    ]
  );
  assert.deepEqual(loginNames, ['League Director', 'Pete H', 'Yvonne']);

  // findRosterTeamNameForPlayer matches roster players case-insensitively and returns null for subs/non-roster
  assert.equal(findRosterTeamNameForPlayer('Pete H', TEST_TEAMS), '1');
  assert.equal(findRosterTeamNameForPlayer('  mark t ', TEST_TEAMS), '1');
  assert.equal(findRosterTeamNameForPlayer('Tony F', TEST_TEAMS), '4');
  assert.equal(findRosterTeamNameForPlayer('Yvonne', TEST_TEAMS), null);
  assert.equal(findRosterTeamNameForPlayer('League Director', TEST_TEAMS), null);
  assert.equal(findRosterTeamNameForPlayer(null, TEST_TEAMS), null);

  // Verify loadLeagueData fetches Players CSV in parallel
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response('Key,URL/Gid\nPlayers,123456\nRoster,214943482\n', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=123456&single=true&output=csv`)) {
      return new Response(rolesCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=214943482&single=true&output=csv`)) {
      return new Response('Team,Name,Handicap\n1,Bob B,6', { status: 200 });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.roles.length, 4);
    assert.equal(isAdminUser('Alice A', loaded.roles), true);
    assert.equal(isAdminUser('Bob B', loaded.roles), false);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('parseCoursesCsv handles 2-row-per-course layout, derives strokeIndex from SI Disp, supports explicit SI, and loads via Config key Courses', async () => {
  const coursesCsv = [
    '\uFEFFCourse,Type,1,2,3,4,5,6,7,8,9',
    'Lake Front,Par,3,5,4,4,3,4,5,3,4',
    'Lake Front,SI Disp,10,6,12,2,14,8,4,16,18',
    'Lake Back,Par,4,4,4,4,3,5,4,5,3',
    'Lake Back,SI Disp,9,15,17,7,1,11,5,3,13',
    'River Front,Par,4,4,5,4,3,4,3,4,4',
    'River Front,SI Disp,4,6,2,8,12,16,18,10,14',
    'River Back,Par,5,4,4,4,4,3,4,3,5',
    'River Back,SI Disp,3,5,7,13,15,17,9,1,11',
  ].join('\r\n');

  const parsed = parseCoursesCsv(coursesCsv);
  assert.deepEqual(parsed, TEST_COURSES);

  // Supports optional explicit SI row and skips incomplete courses
  const mixedCsv = [
    'Course,Type,1,2,3,4,5,6,7,8,9',
    'Custom Nine,par,4,4,4,4,4,4,4,4,4',
    'Custom Nine,si,9,8,7,6,5,4,3,2,1',
    'Custom Nine,si disp,18,16,14,12,10,8,6,4,2',
    'Incomplete Nine,Par,4,4,4,4,4,4,4,4,4',
    'Bad Row,Par,4,4,4',
  ].join('\n');
  const mixed = parseCoursesCsv(mixedCsv);
  assert.equal(mixed.length, 1);
  assert.deepEqual(mixed[0], {
    id: 'custom-nine',
    name: 'Custom Nine',
    pars: [4, 4, 4, 4, 4, 4, 4, 4, 4],
    strokeIndex: [9, 8, 7, 6, 5, 4, 3, 2, 1],
    strokeIndexDisp: [18, 16, 14, 12, 10, 8, 6, 4, 2],
  });

  // Config CSV resolves both Courses and Course keys
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';
  assert.equal(
    parseConfigCsv('Key,URL/Gid\nCourses,1356331257\n').coursesUrl,
    `${expectedBase}?gid=1356331257&single=true&output=csv`
  );
  assert.equal(
    parseConfigCsv('Key,URL/Gid\nCourse,1356331257\n').coursesUrl,
    `${expectedBase}?gid=1356331257&single=true&output=csv`
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response('Key,URL/Gid\nCourses,1356331257\n', { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=1356331257&single=true&output=csv`)) {
      return new Response(coursesCsv, { status: 200 });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.source, 'live');
    assert.deepEqual(loaded.courses, TEST_COURSES);
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});

test('Players config key, contact CSV parser, validation helpers, loadLeagueData, and saveContactInfoToSheet work end to end', async () => {
  const expectedBase =
    'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub';
  const cfgCsv = [
    'Key,URL/Gid',
    'Players,1375257456',
    'Update,https://script.google.com/macros/s/test/exec',
  ].join('\n');

  const cfg = parseConfigCsv(cfgCsv);
  assert.equal(cfg.playersUrl, `${expectedBase}?gid=1375257456&single=true&output=csv`);

  const contactsCsv = [
    '\uFEFFName,Email,Text Number,Text Carrier',
    'Alex,alex@example.com,(555) 123-4567,@TXT.ATT.NET',
    'Jordan,jordan@example.com,1-555-987-6543,vtext.com',
    ',ignored@example.com,5550001111,tmomail.net',
  ].join('\r\n');

  const parsed = parseContactsCsv(contactsCsv);
  assert.deepEqual(parsed, [
    {
      name: 'Alex',
      email: 'alex@example.com',
      textNumber: '5551234567',
      textCarrier: 'txt.att.net',
    },
    {
      name: 'Jordan',
      email: 'jordan@example.com',
      textNumber: '5559876543',
      textCarrier: 'vtext.com',
    },
  ]);

  // Helper checks
  assert.deepEqual(normalizePhoneNumber('1 (555) 222-3333'), { valid: true, digits: '5552223333' });
  assert.deepEqual(normalizePhoneNumber(''), { valid: true, digits: '' });
  assert.equal(normalizePhoneNumber('12345').valid, false);
  assert.equal(normalizeCarrierDomain(' @TMOMAIL.NET '), 'tmomail.net');
  assert.equal(isPresetCarrierValue('txt.att.net'), true);
  assert.equal(isPresetCarrierValue('custom.gateway.net'), false);

  assert.equal(
    validateContactInput({
      email: 'bad-email',
      textNumber: '',
      textCarrier: '',
    }).ok,
    false
  );
  assert.equal(
    validateContactInput({
      email: 'alex@example.com',
      textNumber: '555-123-4567',
      textCarrier: '@txt.att.net',
    }).ok,
    true
  );
  assert.equal(
    validateContactInput({
      email: 'alex@example.com',
      textNumber: '5551234567',
      textCarrier: 'invalid carrier',
    }).ok,
    false
  );

  assert.equal(findContactForUser(parsed, '  alex  ')?.email, 'alex@example.com');
  assert.equal(findContactForUser(parsed, 'Missing'), null);

  const upserted = upsertContactEntry(parsed, {
    name: 'Morgan',
    email: 'morgan@example.com',
    textNumber: '555-444-5555',
    textCarrier: 'tmomail.net',
  });
  assert.equal(upserted.length, 3);
  assert.equal(upserted[2].textNumber, '5554445555');

  // loadLeagueData + saveContactInfoToSheet
  const originalFetch = globalThis.fetch;
  const capturedBodies: Record<string, unknown>[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith(CONFIG_CSV_URL)) {
      return new Response(cfgCsv, { status: 200 });
    }
    if (u.startsWith(`${expectedBase}?gid=1375257456&single=true&output=csv`)) {
      return new Response(contactsCsv, { status: 200 });
    }
    if (u.includes('script.google.com/macros/s/test/exec')) {
      capturedBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      return new Response(JSON.stringify({ status: 'success', action: 'updateContactInfo' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('', { status: 404 });
  }) as typeof fetch;

  try {
    resetActiveEndpoints();
    const loaded = await loadLeagueData();
    assert.equal(loaded.contactsSource, 'live');
    assert.equal(loaded.contacts.length, 2);
    assert.equal(loaded.contacts[0].email, 'alex@example.com');

    const saveRes = await saveContactInfoToSheet({
      name: 'Alex',
      email: 'alex.new@example.com',
      textNumber: '5553334444',
      textCarrier: 'vtext.com',
    });
    assert.equal(saveRes.ok, true);
    assert.equal(capturedBodies.length, 1);
    assert.equal(capturedBodies[0].action, 'updateContactInfo');
    assert.equal(capturedBodies[0].name, 'Alex');
    assert.equal(capturedBodies[0].email, 'alex.new@example.com');
    assert.equal(capturedBodies[0].textNumber, '5553334444');
    assert.equal(capturedBodies[0].textCarrier, 'vtext.com');
  } finally {
    globalThis.fetch = originalFetch;
    resetActiveEndpoints();
  }
});





