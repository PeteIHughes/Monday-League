import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, parseRosterCsv, parseSubsCsv, SUBSFIXED, TMSFIXED } from '../data/leagueData';
import {
  areAllNineHolesCompleted,
  calculateDots,
  computeHoleMatchPoints,
  computeHolePlayerMetrics,
  computeMatchSummary,
  computePlayerTotals,
  formatRelativeToPar,
  getAdjustedScore,
  getGhostScratchScore,
  resolveTeamActivePlayers,
} from './scoring';
import { createEmptyScoresMap } from './storage';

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

test('hole match-play points allocate 4 pts per hole (Best Net 2 + Combined Net 2)', () => {
  const course = COURSES[0]; // Lake Front, Hole 0: par 3, SI 5
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TMSFIXED,
    SUBSFIXED
  ); // Pete H (Hcp 2 -> 0 dots on SI 5), Mark T (Hcp 9 -> 1 dot on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TMSFIXED,
    SUBSFIXED
  ); // Tony F (Hcp 14 -> 2 dots on SI 5), Bruce C (Hcp 3 -> 0 dots on SI 5)

  const scores = createEmptyScoresMap();
  // Hole 0 (Par 3, SI 5):
  // Team A: Pete H shoots 3 (net 3), Mark T shoots 4 (net 3) -> bestNet = 3, combined = 6
  // Team B: Tony F shoots 5 (net 3), Bruce C shoots 4 (net 4) -> bestNet = 3, combined = 7
  scores.A0[0] = 3;
  scores.A1[0] = 4;
  scores.B0[0] = 5;
  scores.B1[0] = 4;

  const res = computeHoleMatchPoints(course, 0, teamA, teamB, scores);
  assert.equal(res.completed, true);
  assert.equal(res.teamABestNet, 3);
  assert.equal(res.teamBBestNet, 3);
  assert.equal(res.bestNetPtsA, 1);
  assert.equal(res.bestNetPtsB, 1);
  assert.equal(res.teamACombinedNet, 6);
  assert.equal(res.teamBCombinedNet, 7);
  assert.equal(res.combinedNetPtsA, 2);
  assert.equal(res.combinedNetPtsB, 0);
  assert.equal(res.totalPtsA, 3);
  assert.equal(res.totalPtsB, 1);
});

test('single-player no-show doubles single player net for Combined Team Net', () => {
  const course = COURSES[0]; // Hole 0: Par 3, SI 5
  // Team A has only Pete H (Hcp 2, 0 dots on SI 5)
  const teamA = resolveTeamActivePlayers(
    'A',
    { teamId: 't1', slots: [{ isNoShow: false, subName: null }, { isNoShow: true, subName: null }] },
    TMSFIXED,
    SUBSFIXED
  );
  // Team B has Tony F (Hcp 14, 2 dots on SI 5) & Bruce C (Hcp 3, 0 dots on SI 5)
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: false, subName: null }, { isNoShow: false, subName: null }] },
    TMSFIXED,
    SUBSFIXED
  );

  const scores = createEmptyScoresMap();
  scores.A0[0] = 3; // net 3 -> bestNet 3, combinedNet 6
  scores.B0[0] = 5; // net 3
  scores.B1[0] = 4; // net 4 -> bestNet 3, combinedNet 7

  const res = computeHoleMatchPoints(course, 0, teamA, teamB, scores);
  assert.equal(res.completed, true);
  assert.equal(res.teamABestNet, 3);
  assert.equal(res.teamACombinedNet, 6);
  assert.equal(res.bestNetPtsA, 1);
  assert.equal(res.combinedNetPtsA, 2);
  assert.equal(res.totalPtsA, 3);
  assert.equal(res.totalPtsB, 1);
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
    TMSFIXED,
    SUBSFIXED
  );
  const teamB = resolveTeamActivePlayers(
    'B',
    { teamId: 't4', slots: [{ isNoShow: true, subName: null }, { isNoShow: true, subName: null }] },
    TMSFIXED,
    SUBSFIXED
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
    TMSFIXED,
    SUBSFIXED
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

test('CSV parsers handle Roster CSV and Subs CSV formats', () => {
  const rosterCsv = [
    'TeamId,TeamName,PlayerName,Handicap',
    't1,Team 1,Pete H,2',
    't1,Team 1,Mark T,9',
  ].join('\n');
  const parsedTeams = parseRosterCsv(rosterCsv);
  assert.equal(parsedTeams.length, 1);
  assert.equal(parsedTeams[0].players[0].name, 'Pete H');
  assert.equal(parsedTeams[0].players[1].handicap, 9);

  const subsCsv = ['PlayerName,Handicap', 'Yvonne,4', 'Phil,6'].join('\n');
  const parsedSubs = parseSubsCsv(subsCsv);
  assert.equal(parsedSubs.length, 2);
  assert.equal(parsedSubs[0].name, 'Yvonne');
  assert.equal(parsedSubs[0].handicap, 4);
});
