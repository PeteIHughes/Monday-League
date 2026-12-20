import type {
  AdminPlayerScoreEntry,
  AdminTeamPointsEntry,
  Course,
  Player,
  ScheduleMatchup,
  ScoresMap,
  SlotKey,
  Team,
  TeamSetup,
  WeekSchedule,
} from '../types/league';

export const MAX_PLAYERS_PER_TEAM = 2;

export interface NextTeamSuggestion {
  teamName: string;
}

export function getNextTeamSuggestion(teams: Team[]): NextTeamSuggestion {
  let maxNum = 0;
  for (const team of teams) {
    const nameMatch = team.name.match(/(\d+)/);
    if (nameMatch) {
      const n = Number.parseInt(nameMatch[1], 10);
      if (Number.isInteger(n) && n > maxNum) maxNum = n;
    }
  }
  const nextNum = maxNum + 1;
  return {
    teamName: String(nextNum),
  };
}

export function hasDuplicatePersonName(
  playerName: string,
  teams: Team[],
  subs: Player[]
): boolean {
  const target = playerName.trim().toLowerCase();
  if (!target) return false;
  for (const team of teams) {
    for (const p of team.players) {
      if (p.name.trim().toLowerCase() === target) {
        return true;
      }
    }
  }
  for (const sub of subs) {
    if (sub.name.trim().toLowerCase() === target) {
      return true;
    }
  }
  return false;
}

export function getRequiredRemovalCount(existingPlayersCount: number): number {
  if (existingPlayersCount < MAX_PLAYERS_PER_TEAM) return 0;
  return existingPlayersCount - (MAX_PLAYERS_PER_TEAM - 1);
}

export function applyRosterAddition(
  teams: Team[],
  teamName: string,
  playerName: string,
  handicap: number,
  removePlayerNames: string[] = []
): Team[] {
  const cleanTeamName = teamName.trim();
  const cleanPlayerName = playerName.trim();
  if (!cleanTeamName || !cleanPlayerName) return teams;

  const removeSet = new Set(
    removePlayerNames.map((n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const newPlayer: Player = { name: cleanPlayerName, handicap };
  const targetTeamLower = cleanTeamName.toLowerCase();
  const existingIdx = teams.findIndex(
    (t) => t.name.trim().toLowerCase() === targetTeamLower
  );

  if (existingIdx === -1) {
    return [
      ...teams,
      {
        name: cleanTeamName,
        players: [newPlayer],
      },
    ];
  }

  return teams.map((team, idx) => {
    if (idx !== existingIdx) return team;
    const remainingPlayers = team.players.filter(
      (p) => !removeSet.has(p.name.trim().toLowerCase())
    );
    const alreadyExists = remainingPlayers.some(
      (p) => p.name.trim().toLowerCase() === cleanPlayerName.toLowerCase()
    );
    if (alreadyExists) {
      return {
        ...team,
        players: remainingPlayers.map((p) =>
          p.name.trim().toLowerCase() === cleanPlayerName.toLowerCase()
            ? newPlayer
            : p
        ),
      };
    }
    return {
      ...team,
      players: [...remainingPlayers, newPlayer],
    };
  });
}

export function applySubAddition(
  subs: Player[],
  playerName: string,
  handicap: number
): Player[] {
  const cleanName = playerName.trim();
  if (!cleanName) return subs;

  const newSub: Player = { name: cleanName, handicap };
  const existingIdx = subs.findIndex(
    (s) => s.name.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (existingIdx === -1) {
    return [...subs, newSub];
  }
  return subs.map((s, idx) => (idx === existingIdx ? newSub : s));
}

export function applySubRemoval(subs: Player[], playerName: string): Player[] {
  const target = playerName.trim().toLowerCase();
  if (!target) return subs;
  return subs.filter((s) => s.name.trim().toLowerCase() !== target);
}

export function reconcileMatchSetupWithRoster(
  teamA: TeamSetup,
  teamB: TeamSetup,
  teams: Team[],
  subs: Player[],
  scores: ScoresMap
): { teamA: TeamSetup; teamB: TeamSetup; scores: ScoresMap; changed: boolean } {
  const subNameSet = new Set(subs.map((s) => s.name.trim().toLowerCase()));
  let nextScores = scores;
  let changed = false;

  const reconcileSide = (
    side: 'A' | 'B',
    setup: TeamSetup
  ): TeamSetup => {
    if (!setup.teamName) return setup;
    const teamExists = teams.some((t) => t.name === setup.teamName);
    if (!teamExists) {
      changed = true;
      if (nextScores === scores) nextScores = { ...scores };
      nextScores[`${side}0` as SlotKey] = Array(9).fill(null);
      nextScores[`${side}1` as SlotKey] = Array(9).fill(null);
      return {
        teamName: '',
        slots: [
          { isNoShow: false, subName: null },
          { isNoShow: false, subName: null },
        ],
      };
    }

    const nextSlots: [typeof setup.slots[0], typeof setup.slots[1]] = [
      { ...setup.slots[0] },
      { ...setup.slots[1] },
    ];
    let sideChanged = false;
    ([0, 1] as const).forEach((slotIdx) => {
      const subName = nextSlots[slotIdx].subName;
      if (subName && !subNameSet.has(subName.trim().toLowerCase())) {
        nextSlots[slotIdx] = { ...nextSlots[slotIdx], subName: null };
        if (nextScores === scores) nextScores = { ...scores };
        nextScores[`${side}${slotIdx}` as SlotKey] = Array(9).fill(null);
        sideChanged = true;
        changed = true;
      }
    });

    return sideChanged ? { ...setup, slots: nextSlots } : setup;
  };

  const nextTeamA = reconcileSide('A', teamA);
  const nextTeamB = reconcileSide('B', teamB);

  return {
    teamA: nextTeamA,
    teamB: nextTeamB,
    scores: nextScores,
    changed,
  };
}

function getTeamSortOrder(teamName: string): number {
  const m = teamName.match(/(\d+)/);
  return m ? Number.parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

export function getAllowedScoreWeeks(currentWeek: number | null): number[] {
  const maxWeek =
    currentWeek !== null && Number.isInteger(currentWeek) && currentWeek >= 1
      ? currentWeek
      : 1;
  const weeks: number[] = [];
  for (let w = maxWeek; w >= 1; w--) {
    weeks.push(w);
  }
  return weeks;
}

export function mergeAdminScoreEntry(
  entries: AdminPlayerScoreEntry[],
  entry: AdminPlayerScoreEntry
): AdminPlayerScoreEntry[] {
  const targetWeek = entry.week;
  const targetTeam = entry.teamName.trim().toLowerCase();
  const targetPlayer = entry.playerName.trim().toLowerCase();

  const existing = entries.find(
    (item) =>
      item.week === targetWeek &&
      item.teamName.trim().toLowerCase() === targetTeam &&
      item.playerName.trim().toLowerCase() === targetPlayer
  );

  const mergedEntry: AdminPlayerScoreEntry = {
    week: targetWeek,
    teamName: entry.teamName.trim(),
    playerName: entry.playerName.trim(),
    adjGrossTotal: entry.adjGrossTotal,
    totalPoints: entry.totalPoints ?? existing?.totalPoints ?? null,
    teamPoints: entry.teamPoints ?? existing?.teamPoints ?? null,
  };

  const filtered = entries.filter(
    (item) =>
      !(
        item.week === targetWeek &&
        item.teamName.trim().toLowerCase() === targetTeam &&
        item.playerName.trim().toLowerCase() === targetPlayer
      )
  );

  return [...filtered, mergedEntry].sort((a, b) => {
    if (a.week !== b.week) return b.week - a.week;
    const teamDiff = getTeamSortOrder(a.teamName) - getTeamSortOrder(b.teamName);
    if (teamDiff !== 0) return teamDiff;
    const nameDiff = a.teamName.localeCompare(b.teamName);
    if (nameDiff !== 0) return nameDiff;
    return a.playerName.localeCompare(b.playerName);
  });
}

export function mergeAdminTeamPointsEntry(
  entries: AdminTeamPointsEntry[],
  entry: AdminTeamPointsEntry
): AdminTeamPointsEntry[] {
  const targetWeek = entry.week;
  const targetTeam = entry.teamName.trim().toLowerCase();

  const filtered = entries.filter(
    (item) =>
      !(
        item.week === targetWeek &&
        item.teamName.trim().toLowerCase() === targetTeam
      )
  );

  const normalized: AdminTeamPointsEntry = {
    week: targetWeek,
    teamName: entry.teamName.trim(),
    teamPoints: entry.teamPoints,
    totalPoints: entry.totalPoints,
  };

  return [...filtered, normalized].sort((a, b) => {
    if (a.week !== b.week) return b.week - a.week;
    const teamDiff = getTeamSortOrder(a.teamName) - getTeamSortOrder(b.teamName);
    if (teamDiff !== 0) return teamDiff;
    return a.teamName.localeCompare(b.teamName);
  });
}

export function applyTeamPointsToScoreEntries(
  entries: AdminPlayerScoreEntry[],
  week: number,
  teamName: string,
  teamPoints: number,
  totalPoints: number
): AdminPlayerScoreEntry[] {
  const targetTeam = teamName.trim().toLowerCase();
  return entries.map((item) => {
    if (item.week === week && item.teamName.trim().toLowerCase() === targetTeam) {
      return {
        ...item,
        teamPoints,
        totalPoints,
      };
    }
    return item;
  });
}

export function extractTeamNumber(value: string): number | null {
  const match = value.trim().match(/(\d+)/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function resolveTeamFromScheduleRef(ref: string, teams: Team[]): Team | null {
  const trimmed = ref.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  const byName = teams.find((t) => t.name.trim().toLowerCase() === lower);
  if (byName) return byName;

  const refNum = extractTeamNumber(trimmed);
  if (refNum !== null) {
    const byNum = teams.find((t) => extractTeamNumber(t.name) === refNum);
    if (byNum) return byNum;
  }

  return null;
}

export function formatScheduleTeamValue(team: Team): string {
  const num = extractTeamNumber(team.name);
  return num !== null ? String(num) : team.name.trim();
}

export function resolveCourseFromSchedule(
  courseName: string,
  courses: Course[]
): Course | null {
  const clean = courseName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return null;

  const compact = clean.replace(/[\s_-]+/g, '');
  return (
    courses.find((c) => {
      const idNorm = c.id.trim().toLowerCase();
      const nameNorm = c.name.trim().toLowerCase().replace(/\s+/g, ' ');
      return (
        idNorm === clean ||
        nameNorm === clean ||
        idNorm.replace(/[\s_-]+/g, '') === compact ||
        nameNorm.replace(/[\s_-]+/g, '') === compact
      );
    }) ?? null
  );
}

export function getWeekScheduleEntry(
  schedule: WeekSchedule[],
  week: number | null
): WeekSchedule | null {
  if (week === null) return null;
  return schedule.find((item) => item.week === week) ?? null;
}

export function findScheduledOpponentTeamName(
  schedule: WeekSchedule[],
  week: number | null,
  selectedTeamName: string,
  teams: Team[]
): string | null {
  if (week === null || !selectedTeamName) return null;
  const entry = getWeekScheduleEntry(schedule, week);
  if (!entry) return null;

  for (const matchup of entry.matchups) {
    const teamA = resolveTeamFromScheduleRef(matchup.teamA, teams);
    const teamB = resolveTeamFromScheduleRef(matchup.teamB, teams);
    if (!teamA || !teamB || teamA.name === teamB.name) continue;

    if (teamA.name === selectedTeamName) return teamB.name;
    if (teamB.name === selectedTeamName) return teamA.name;
  }

  return null;
}

export function getWeekSchedulePairs(
  schedule: WeekSchedule[],
  week: number,
  teams: Team[]
): Array<{ teamAName: string; teamBName: string }> {
  const entry = getWeekScheduleEntry(schedule, week);
  if (!entry) return [];

  const pairs: Array<{ teamAName: string; teamBName: string }> = [];
  for (const matchup of entry.matchups) {
    const teamA = resolveTeamFromScheduleRef(matchup.teamA, teams);
    const teamB = resolveTeamFromScheduleRef(matchup.teamB, teams);
    if (teamA || teamB) {
      pairs.push({
        teamAName: teamA?.name ?? '',
        teamBName: teamB?.name ?? '',
      });
    }
  }
  return pairs;
}

export function validateWeekMatchups(
  pairs: Array<{ teamAName: string; teamBName: string }>
): string | null {
  const nonEmptyPairs = pairs.filter((p) => p.teamAName || p.teamBName);
  if (nonEmptyPairs.length === 0) {
    return 'Please select at least one matchup for this week.';
  }

  const seenTeams = new Set<string>();
  for (const pair of nonEmptyPairs) {
    if (!pair.teamAName || !pair.teamBName) {
      return 'Each matchup must have both Team A and Team B selected.';
    }
    if (pair.teamAName === pair.teamBName) {
      return 'A team cannot be scheduled to play against itself.';
    }
    if (seenTeams.has(pair.teamAName) || seenTeams.has(pair.teamBName)) {
      return 'Each team can only appear in one matchup for the week.';
    }
    seenTeams.add(pair.teamAName);
    seenTeams.add(pair.teamBName);
  }

  return null;
}

export function applyWeekScheduleUpdate(
  schedule: WeekSchedule[],
  week: number,
  matchups: ScheduleMatchup[],
  date?: string,
  course?: string
): WeekSchedule[] {
  const existing = schedule.find((item) => item.week === week);
  const filtered = schedule.filter((item) => item.week !== week);
  const cleanedMatchups: ScheduleMatchup[] = matchups
    .map((m) => ({
      teamA: m.teamA.trim(),
      teamB: m.teamB.trim(),
    }))
    .filter((m) => m.teamA && m.teamB);

  const nextDate = date !== undefined ? date.trim() : (existing?.date ?? '');
  const nextCourse = course !== undefined ? course.trim() : (existing?.course ?? '');

  if (cleanedMatchups.length === 0 && !nextDate && !nextCourse) {
    return filtered.sort((a, b) => a.week - b.week);
  }

  return [
    ...filtered,
    {
      week,
      date: nextDate,
      course: nextCourse,
      matchups: cleanedMatchups,
    },
  ].sort((a, b) => a.week - b.week);
}

