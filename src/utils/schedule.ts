import type {
  Course,
  PlayerHandicapEntry,
  PlayerStatusRecord,
  Team,
  TeamStanding,
  WeekSchedule,
} from '../types/league';
import {
  extractTeamNumber,
  resolveCourseFromSchedule,
  resolveTeamFromScheduleRef,
} from './admin';
import { formatTeamLabel } from './uiHelpers';

export type ScheduleScope = 'upcoming' | 'all';

export interface ResolvedScheduleMatchup {
  id: string;
  teamAName: string;
  teamALabel: string;
  teamAPlayers: string;
  teamAPlayerNames: string[];
  teamBName: string;
  teamBLabel: string;
  teamBPlayers: string;
  teamBPlayerNames: string[];
  isUserMatch: boolean;
}

export interface ResolvedWeekSchedule {
  week: number;
  date: string;
  courseName: string;
  isCurrentWeek: boolean;
  isPastWeek: boolean;
  matchups: ResolvedScheduleMatchup[];
}

export interface BuildScheduleViewOptions {
  currentWeek: number | null;
  scope: ScheduleScope;
  teamFilter: string;
  teams: Team[];
  courses: Course[];
  userTeamName?: string | null;
}

export interface ResolvedMatchupPlayer {
  name: string;
  handicap: number | null;
}

export interface ResolvedCurrentWeekMatchup {
  id: string;
  teamAName: string;
  teamALabel: string;
  teamAPoints: number | null;
  teamAPlayers: ResolvedMatchupPlayer[];
  teamBName: string;
  teamBLabel: string;
  teamBPoints: number | null;
  teamBPlayers: ResolvedMatchupPlayer[];
  isUserMatch: boolean;
}

export interface ResolvedCurrentWeekView {
  week: number;
  date: string;
  courseName: string;
  matchups: ResolvedCurrentWeekMatchup[];
}

export interface BuildCurrentWeekMatchupsOptions {
  currentWeek: number | null;
  teams: Team[];
  courses: Course[];
  standings: TeamStanding[];
  handicaps: PlayerHandicapEntry[];
  userTeamName?: string | null;
}

export function formatMatchupNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function getRosterPlayerNames(team: Team | null): string[] {
  if (!team || team.players.length === 0) return [];
  return team.players.map((p) => p.name.trim()).filter(Boolean);
}

function matchesTeamFilter(
  resolvedName: string,
  rawRef: string,
  filterTeam: Team | null,
  normalizedFilter: string
): boolean {
  if (!normalizedFilter) return true;
  if (resolvedName.trim().toLowerCase() === normalizedFilter) return true;
  if (rawRef.trim().toLowerCase() === normalizedFilter) return true;
  if (filterTeam) {
    const filterNum = extractTeamNumber(filterTeam.name);
    const refNum = extractTeamNumber(resolvedName || rawRef);
    if (filterNum !== null && refNum !== null && filterNum === refNum) {
      return true;
    }
  }
  return false;
}

export function sortTeamsForScheduleFilter(teams: Team[]): Team[] {
  return teams.slice().sort((a, b) => {
    const aNum = extractTeamNumber(a.name);
    const bNum = extractTeamNumber(b.name);
    if (aNum !== null && bNum !== null && aNum !== bNum) {
      return aNum - bNum;
    }
    return a.name.localeCompare(b.name);
  });
}

export function countPastScheduleWeeks(
  schedule: WeekSchedule[],
  currentWeek: number | null
): number {
  if (currentWeek === null) return 0;
  return schedule.filter((entry) => entry.week < currentWeek).length;
}

export function buildScheduleView(
  schedule: WeekSchedule[],
  options: BuildScheduleViewOptions
): ResolvedWeekSchedule[] {
  const { currentWeek, scope, teamFilter, teams, courses, userTeamName } = options;
  const trimmedFilter = teamFilter.trim();
  const normalizedFilter = trimmedFilter.toLowerCase();
  const filterTeam = trimmedFilter
    ? resolveTeamFromScheduleRef(trimmedFilter, teams)
    : null;
  const normalizedUserTeam = (userTeamName ?? '').trim().toLowerCase();

  const sorted = schedule.slice().sort((a, b) => a.week - b.week);
  const filteredWeeks =
    scope === 'upcoming' && currentWeek !== null
      ? sorted.filter((entry) => entry.week >= currentWeek)
      : sorted;

  const result: ResolvedWeekSchedule[] = [];

  for (const entry of filteredWeeks) {
    const resolvedCourse = resolveCourseFromSchedule(entry.course, courses);
    const courseName = resolvedCourse?.name ?? entry.course.trim();

    const matchups: ResolvedScheduleMatchup[] = [];
    entry.matchups.forEach((m, idx) => {
      const teamA = resolveTeamFromScheduleRef(m.teamA, teams);
      const teamB = resolveTeamFromScheduleRef(m.teamB, teams);
      const teamAName = teamA?.name ?? m.teamA.trim();
      const teamBName = teamB?.name ?? m.teamB.trim();
      if (!teamAName && !teamBName) return;

      if (normalizedFilter) {
        const matchA = matchesTeamFilter(
          teamAName,
          m.teamA,
          filterTeam,
          normalizedFilter
        );
        const matchB = matchesTeamFilter(
          teamBName,
          m.teamB,
          filterTeam,
          normalizedFilter
        );
        if (!matchA && !matchB) return;
      }

      const isUserMatch = Boolean(
        normalizedUserTeam &&
          (teamAName.trim().toLowerCase() === normalizedUserTeam ||
            teamBName.trim().toLowerCase() === normalizedUserTeam)
      );

      const teamAPlayerNames = getRosterPlayerNames(teamA);
      const teamBPlayerNames = getRosterPlayerNames(teamB);

      matchups.push({
        id: `w${entry.week}-m${idx}-${teamAName}-${teamBName}`,
        teamAName,
        teamALabel: formatTeamLabel(teamAName) || 'TBD',
        teamAPlayers: teamAPlayerNames.join(' & '),
        teamAPlayerNames,
        teamBName,
        teamBLabel: formatTeamLabel(teamBName) || 'TBD',
        teamBPlayers: teamBPlayerNames.join(' & '),
        teamBPlayerNames,
        isUserMatch,
      });
    });

    if (normalizedFilter && matchups.length === 0) {
      continue;
    }

    result.push({
      week: entry.week,
      date: entry.date.trim(),
      courseName,
      isCurrentWeek: currentWeek !== null && entry.week === currentWeek,
      isPastWeek: currentWeek !== null && entry.week < currentWeek,
      matchups,
    });
  }

  return result;
}

export function buildCurrentWeekMatchups(
  schedule: WeekSchedule[],
  options: BuildCurrentWeekMatchupsOptions
): ResolvedCurrentWeekView | null {
  if (schedule.length === 0) return null;

  const { currentWeek, teams, courses, standings, handicaps, userTeamName } = options;
  const sorted = schedule.slice().sort((a, b) => a.week - b.week);

  const entry =
    currentWeek !== null
      ? (sorted.find((w) => w.week === currentWeek) ?? null)
      : sorted[0];

  if (!entry) return null;

  const pointsByName = new Map<string, number>();
  const pointsByNumber = new Map<number, number>();
  for (const row of standings) {
    const key = row.teamName.trim().toLowerCase();
    if (key) {
      pointsByName.set(key, row.matchPoints);
    }
    const num = extractTeamNumber(row.teamName);
    if (num !== null) {
      pointsByNumber.set(num, row.matchPoints);
    }
  }

  const lookupTeamPoints = (resolvedName: string, rawRef: string): number | null => {
    const nameKey = resolvedName.trim().toLowerCase();
    if (nameKey && pointsByName.has(nameKey)) {
      return pointsByName.get(nameKey) ?? null;
    }
    const refKey = rawRef.trim().toLowerCase();
    if (refKey && pointsByName.has(refKey)) {
      return pointsByName.get(refKey) ?? null;
    }
    const resolvedNum = extractTeamNumber(resolvedName || rawRef);
    if (resolvedNum !== null && pointsByNumber.has(resolvedNum)) {
      return pointsByNumber.get(resolvedNum) ?? null;
    }
    return null;
  };

  const handicapByPlayer = new Map<string, number>();
  for (const hcpEntry of handicaps) {
    const key = hcpEntry.playerName.trim().toLowerCase();
    if (key && hcpEntry.handicap !== null && Number.isFinite(hcpEntry.handicap)) {
      handicapByPlayer.set(key, hcpEntry.handicap);
    }
  }

  const resolveTeamPlayers = (team: Team | null): ResolvedMatchupPlayer[] => {
    if (!team) return [];
    return team.players
      .map((player) => {
        const name = player.name.trim();
        if (!name) return null;
        const liveHcp = handicapByPlayer.get(name.toLowerCase());
        const handicap =
          liveHcp !== undefined
            ? liveHcp
            : Number.isFinite(player.handicap)
              ? player.handicap
              : null;
        return { name, handicap };
      })
      .filter((p): p is ResolvedMatchupPlayer => p !== null);
  };

  const resolvedCourse = resolveCourseFromSchedule(entry.course, courses);
  const courseName = resolvedCourse?.name ?? entry.course.trim();
  const normalizedUserTeam = (userTeamName ?? '').trim().toLowerCase();

  const matchups: ResolvedCurrentWeekMatchup[] = [];
  entry.matchups.forEach((m, idx) => {
    const teamA = resolveTeamFromScheduleRef(m.teamA, teams);
    const teamB = resolveTeamFromScheduleRef(m.teamB, teams);
    const teamAName = teamA?.name ?? m.teamA.trim();
    const teamBName = teamB?.name ?? m.teamB.trim();
    if (!teamAName && !teamBName) return;

    const isUserMatch = Boolean(
      normalizedUserTeam &&
        (teamAName.trim().toLowerCase() === normalizedUserTeam ||
          teamBName.trim().toLowerCase() === normalizedUserTeam)
    );

    matchups.push({
      id: `w${entry.week}-m${idx}-${teamAName}-${teamBName}`,
      teamAName,
      teamALabel: formatTeamLabel(teamAName) || 'TBD',
      teamAPoints: lookupTeamPoints(teamAName, m.teamA),
      teamAPlayers: resolveTeamPlayers(teamA),
      teamBName,
      teamBLabel: formatTeamLabel(teamBName) || 'TBD',
      teamBPoints: lookupTeamPoints(teamBName, m.teamB),
      teamBPlayers: resolveTeamPlayers(teamB),
      isUserMatch,
    });
  });

  return {
    week: entry.week,
    date: entry.date.trim(),
    courseName,
    matchups,
  };
}

export function getAbsentRecordsForWeek(
  allStatuses: PlayerStatusRecord[],
  targetWeek: number,
  currentWeek: number | null
): PlayerStatusRecord[] {
  const byPlayer = new Map<string, PlayerStatusRecord>();

  for (const rec of allStatuses) {
    const matchesExactWeek = rec.week === targetWeek;
    const matchesCurrentFallback =
      rec.week === null && currentWeek !== null && targetWeek === currentWeek;
    if (!matchesExactWeek && !matchesCurrentFallback) continue;

    const key = rec.playerName.trim().toLowerCase();
    if (!key) continue;

    const existing = byPlayer.get(key);
    if (!existing || (matchesExactWeek && existing.week === null)) {
      byPlayer.set(key, rec);
    }
  }

  return Array.from(byPlayer.values())
    .filter((rec) => rec.status === 'absent')
    .sort((a, b) => a.playerName.localeCompare(b.playerName));
}

export function formatAbsentRecordMeta(rec: PlayerStatusRecord): string {
  if (rec.role === 'sub') return 'Sub';
  return rec.teamName ? formatTeamLabel(rec.teamName) : 'Player';
}
