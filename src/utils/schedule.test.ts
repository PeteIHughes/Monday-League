import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Course,
  PlayerHandicapEntry,
  PlayerStatusRecord,
  Team,
  TeamStanding,
  WeekSchedule,
} from '../types/league';
import {
  buildCurrentWeekMatchups,
  buildScheduleView,
  countPastScheduleWeeks,
  formatAbsentRecordMeta,
  formatMatchupNumber,
  getAbsentRecordsForWeek,
  sortTeamsForScheduleFilter,
} from './schedule';

const TEAMS: Team[] = [
  {
    name: 'Team 10',
    players: [
      { name: 'Ivy', handicap: 8 },
      { name: 'Jack', handicap: 12 },
    ],
  },
  {
    name: '1',
    players: [
      { name: 'Alice', handicap: 5 },
      { name: 'Bob', handicap: 9 },
    ],
  },
  {
    name: '4',
    players: [
      { name: 'Carol', handicap: 7 },
      { name: 'Dan', handicap: 11 },
    ],
  },
  {
    name: '2',
    players: [
      { name: 'Eve', handicap: 6 },
      { name: 'Frank', handicap: 10 },
    ],
  },
];

const COURSES: Course[] = [
  {
    id: 'front-9',
    name: 'Pine Hills Front 9',
    pars: [4, 4, 3, 5, 4, 3, 4, 4, 5],
    strokeIndex: [1, 3, 9, 5, 2, 8, 4, 7, 6],
    strokeIndexDisp: [1, 3, 9, 5, 2, 8, 4, 7, 6],
  },
];

const SCHEDULE: WeekSchedule[] = [
  {
    week: 3,
    date: 'May 18',
    course: 'Pine Hills Back 9',
    matchups: [
      { teamA: '1', teamB: '2' },
      { teamA: '4', teamB: '10' },
    ],
  },
  {
    week: 1,
    date: 'May 4',
    course: 'front-9',
    matchups: [
      { teamA: '1', teamB: '4' },
      { teamA: '2', teamB: '10' },
    ],
  },
  {
    week: 2,
    date: 'May 11',
    course: 'Pine Hills Front 9',
    matchups: [
      { teamA: 'Team 1', teamB: 'Team 4' },
      { teamA: '2', teamB: '10' },
    ],
  },
];

test('countPastScheduleWeeks counts weeks strictly before current week', () => {
  assert.equal(countPastScheduleWeeks(SCHEDULE, 1), 0);
  assert.equal(countPastScheduleWeeks(SCHEDULE, 2), 1);
  assert.equal(countPastScheduleWeeks(SCHEDULE, 4), 3);
  assert.equal(countPastScheduleWeeks(SCHEDULE, null), 0);
});

test('sortTeamsForScheduleFilter orders teams numerically', () => {
  const ordered = sortTeamsForScheduleFilter(TEAMS).map((t) => t.name);
  assert.deepEqual(ordered, ['1', '2', '4', 'Team 10']);
});

test('buildScheduleView returns upcoming weeks sorted with resolved labels, courses, and user highlights', () => {
  const view = buildScheduleView(SCHEDULE, {
    currentWeek: 2,
    scope: 'upcoming',
    teamFilter: '',
    teams: TEAMS,
    courses: COURSES,
    userTeamName: '1',
  });

  assert.deepEqual(
    view.map((w) => w.week),
    [2, 3]
  );
  assert.equal(view[0].isCurrentWeek, true);
  assert.equal(view[0].isPastWeek, false);
  assert.equal(view[0].courseName, 'Pine Hills Front 9');
  assert.equal(view[0].matchups[0].teamALabel, 'Team 1');
  assert.equal(view[0].matchups[0].teamAPlayers, 'Alice & Bob');
  assert.deepEqual(view[0].matchups[0].teamAPlayerNames, ['Alice', 'Bob']);
  assert.equal(view[0].matchups[0].teamBLabel, 'Team 4');
  assert.equal(view[0].matchups[0].teamBPlayers, 'Carol & Dan');
  assert.deepEqual(view[0].matchups[0].teamBPlayerNames, ['Carol', 'Dan']);
  assert.equal(view[0].matchups[0].isUserMatch, true);
  assert.equal(view[0].matchups[1].isUserMatch, false);

  assert.equal(view[1].isCurrentWeek, false);
  assert.equal(view[1].courseName, 'Pine Hills Back 9');
});

test('buildScheduleView shows all weeks when scope is all and marks past weeks', () => {
  const view = buildScheduleView(SCHEDULE, {
    currentWeek: 2,
    scope: 'all',
    teamFilter: '',
    teams: TEAMS,
    courses: COURSES,
  });

  assert.deepEqual(
    view.map((w) => ({ week: w.week, isPast: w.isPastWeek, isCurrent: w.isCurrentWeek })),
    [
      { week: 1, isPast: true, isCurrent: false },
      { week: 2, isPast: false, isCurrent: true },
      { week: 3, isPast: false, isCurrent: false },
    ]
  );
  assert.equal(view[0].courseName, 'Pine Hills Front 9');
});

test('buildScheduleView filters matchups by team reference across weeks', () => {
  const view = buildScheduleView(SCHEDULE, {
    currentWeek: 2,
    scope: 'all',
    teamFilter: '4',
    teams: TEAMS,
    courses: COURSES,
  });

  assert.equal(view.length, 3);
  assert.deepEqual(
    view.map((w) => w.matchups.map((m) => `${m.teamALabel} vs ${m.teamBLabel}`)),
    [['Team 1 vs Team 4'], ['Team 1 vs Team 4'], ['Team 4 vs Team 10']]
  );
});

test('buildScheduleView omits weeks without matching teams and handles empty schedule', () => {
  const view = buildScheduleView(
    [
      { week: 1, date: 'May 4', course: 'Front', matchups: [{ teamA: '1', teamB: '2' }] },
      { week: 2, date: 'May 11', course: 'Back', matchups: [{ teamA: '4', teamB: '10' }] },
    ],
    {
      currentWeek: 1,
      scope: 'upcoming',
      teamFilter: '10',
      teams: TEAMS,
      courses: COURSES,
    }
  );
  assert.deepEqual(
    view.map((w) => w.week),
    [2]
  );

  const empty = buildScheduleView([], {
    currentWeek: 1,
    scope: 'upcoming',
    teamFilter: '',
    teams: TEAMS,
    courses: COURSES,
  });
  assert.deepEqual(empty, []);
});

test('buildScheduleView returns all weeks when currentWeek is null even in upcoming mode', () => {
  const view = buildScheduleView(SCHEDULE, {
    currentWeek: null,
    scope: 'upcoming',
    teamFilter: '',
    teams: TEAMS,
    courses: COURSES,
  });
  assert.deepEqual(
    view.map((w) => w.week),
    [1, 2, 3]
  );
});

test('buildCurrentWeekMatchups enriches current week matchups with team points and live player handicaps', () => {
  const standings: TeamStanding[] = [
    { teamName: 'Team 1', matchPoints: 12, totalPoints: 193 },
    { teamName: '4', matchPoints: 22.5, totalPoints: 275 },
  ];
  const handicaps: PlayerHandicapEntry[] = [
    { playerName: 'alice', handicap: 4, recentScores: [], sheetOrder: 0 },
    { playerName: 'Carol', handicap: 6.5, recentScores: [], sheetOrder: 1 },
  ];

  const current = buildCurrentWeekMatchups(SCHEDULE, {
    currentWeek: 2,
    teams: TEAMS,
    courses: COURSES,
    standings,
    handicaps,
    userTeamName: '1',
  });

  assert.ok(current);
  assert.equal(current.week, 2);
  assert.equal(current.date, 'May 11');
  assert.equal(current.courseName, 'Pine Hills Front 9');
  assert.equal(current.matchups.length, 2);

  const first = current.matchups[0];
  assert.equal(first.teamALabel, 'Team 1');
  assert.equal(first.teamAPoints, 12);
  assert.deepEqual(first.teamAPlayers, [
    { name: 'Alice', handicap: 4 },
    { name: 'Bob', handicap: 9 },
  ]);
  assert.equal(first.teamBLabel, 'Team 4');
  assert.equal(first.teamBPoints, 22.5);
  assert.deepEqual(first.teamBPlayers, [
    { name: 'Carol', handicap: 6.5 },
    { name: 'Dan', handicap: 11 },
  ]);
  assert.equal(first.isUserMatch, true);

  const second = current.matchups[1];
  assert.equal(second.teamAPoints, null);
  assert.equal(second.teamBPoints, null);
  assert.equal(second.isUserMatch, false);
});

test('buildCurrentWeekMatchups falls back to earliest week when currentWeek is null and returns null when missing', () => {
  const fallback = buildCurrentWeekMatchups(SCHEDULE, {
    currentWeek: null,
    teams: TEAMS,
    courses: COURSES,
    standings: [],
    handicaps: [],
  });
  assert.equal(fallback?.week, 1);

  assert.equal(
    buildCurrentWeekMatchups(SCHEDULE, {
      currentWeek: 99,
      teams: TEAMS,
      courses: COURSES,
      standings: [],
      handicaps: [],
    }),
    null
  );
  assert.equal(
    buildCurrentWeekMatchups([], {
      currentWeek: 1,
      teams: TEAMS,
      courses: COURSES,
      standings: [],
      handicaps: [],
    }),
    null
  );
});

test('formatMatchupNumber formats integers and decimals cleanly', () => {
  assert.equal(formatMatchupNumber(12), '12');
  assert.equal(formatMatchupNumber(22.0), '22');
  assert.equal(formatMatchupNumber(6.5), '6.5');
});

test('getAbsentRecordsForWeek filters, deduplicates, respects exact-week overrides, and sorts alphabetically', () => {
  const records: PlayerStatusRecord[] = [
    { week: 2, playerName: 'Zoe', role: 'sub', teamName: 'Sub', status: 'absent' },
    { week: 2, playerName: 'Bob', role: 'player', teamName: '1', status: 'absent' },
    { week: null, playerName: 'Alice', role: 'player', teamName: '1', status: 'absent' },
    { week: 2, playerName: 'Alice', role: 'player', teamName: '1', status: 'present' },
    { week: null, playerName: 'Carol', role: 'player', teamName: '4', status: 'absent' },
    { week: 3, playerName: 'Dan', role: 'player', teamName: '4', status: 'absent' },
  ];

  const week2 = getAbsentRecordsForWeek(records, 2, 2);
  assert.deepEqual(
    week2.map((r) => `${r.playerName} (${formatAbsentRecordMeta(r)})`),
    ['Bob (Team 1)', 'Carol (Team 4)', 'Zoe (Sub)']
  );

  const week3 = getAbsentRecordsForWeek(records, 3, 2);
  assert.deepEqual(
    week3.map((r) => `${r.playerName} (${formatAbsentRecordMeta(r)})`),
    ['Dan (Team 4)']
  );

  assert.deepEqual(getAbsentRecordsForWeek(records, 4, 2), []);
});

test('formatAbsentRecordMeta handles subs, teams, and missing team names', () => {
  assert.equal(
    formatAbsentRecordMeta({ week: 1, playerName: 'Sam', role: 'sub', teamName: 'Sub', status: 'absent' }),
    'Sub'
  );
  assert.equal(
    formatAbsentRecordMeta({ week: 1, playerName: 'Pat', role: 'player', teamName: '3', status: 'absent' }),
    'Team 3'
  );
  assert.equal(
    formatAbsentRecordMeta({ week: 1, playerName: 'Lee', role: 'player', teamName: '', status: 'absent' }),
    'Player'
  );
});
