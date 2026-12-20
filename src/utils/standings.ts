import type {
  Player,
  PlayerHandicapEntry,
  Team,
  TeamStanding,
} from '../types/league';
import { formatTeamLabel } from './uiHelpers';

export type StandingsSortField = 'rank' | 'team' | 'matchPoints' | 'totalPoints';
export type HandicapsSortField = 'sheet' | 'player' | 'handicap';
export type SortDirection = 'asc' | 'desc';
export type HandicapRoleFilter = 'all' | 'player' | 'sub';

export interface RankedTeamStanding extends TeamStanding {
  rank: number;
  isTied: boolean;
  rosterNames: string;
}

export interface EnrichedPlayerHandicap extends PlayerHandicapEntry {
  affiliation: string;
  role: 'player' | 'sub' | 'unknown';
}

function extractTeamNumberForSort(label: string): number {
  const match = label.match(/(\d+)/);
  return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function compareTeamLabels(a: string, b: string): number {
  const numA = extractTeamNumberForSort(a);
  const numB = extractTeamNumberForSort(b);
  if (numA !== numB) return numA - numB;
  return a.localeCompare(b);
}

/**
 * Computes competitive ranks (1, 1, 3...) based on Match Points desc, then Total Points desc,
 * enriches each row with roster player names, and sorts for display.
 */
export function buildRankedTeamStandings(
  standings: TeamStanding[],
  teams: Team[],
  sortBy: StandingsSortField = 'rank',
  sortDir: SortDirection = 'asc'
): RankedTeamStanding[] {
  if (standings.length === 0) return [];

  const rosterByName = new Map<string, string>();
  const rosterByNumber = new Map<number, string>();
  for (const team of teams) {
    const names = team.players.map((p) => p.name).join(' & ');
    rosterByName.set(team.name.trim().toLowerCase(), names);
    const num = extractTeamNumberForSort(team.name);
    if (num !== Number.MAX_SAFE_INTEGER) {
      rosterByNumber.set(num, names);
    }
  }

  // Canonical performance order determines rank
  const perfSorted = standings.slice().sort((a, b) => {
    if (b.matchPoints !== a.matchPoints) return b.matchPoints - a.matchPoints;
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return compareTeamLabels(a.teamName, b.teamName);
  });

  // Count occurrences of exact (matchPoints, totalPoints) pairs for tie flag
  const scorePairCounts = new Map<string, number>();
  for (const row of perfSorted) {
    const key = `${row.matchPoints}::${row.totalPoints}`;
    scorePairCounts.set(key, (scorePairCounts.get(key) ?? 0) + 1);
  }

  const ranked: RankedTeamStanding[] = [];
  for (let i = 0; i < perfSorted.length; i++) {
    const row = perfSorted[i];
    const prev = i > 0 ? perfSorted[i - 1] : null;
    const sameAsPrev =
      prev !== null &&
      prev.matchPoints === row.matchPoints &&
      prev.totalPoints === row.totalPoints;
    const rank = sameAsPrev ? ranked[i - 1].rank : i + 1;
    const pairKey = `${row.matchPoints}::${row.totalPoints}`;
    const isTied = (scorePairCounts.get(pairKey) ?? 0) > 1;

    const lower = row.teamName.trim().toLowerCase();
    const num = extractTeamNumberForSort(row.teamName);
    const rosterNames =
      rosterByName.get(lower) ??
      (num !== Number.MAX_SAFE_INTEGER ? rosterByNumber.get(num) : undefined) ??
      '';

    ranked.push({
      ...row,
      rank,
      isTied,
      rosterNames,
    });
  }

  if (sortBy === 'rank' && sortDir === 'asc') {
    return ranked;
  }

  const mult = sortDir === 'asc' ? 1 : -1;
  return ranked.slice().sort((a, b) => {
    let diff = 0;
    if (sortBy === 'rank') {
      diff = a.rank - b.rank;
    } else if (sortBy === 'team') {
      diff = compareTeamLabels(a.teamName, b.teamName);
    } else if (sortBy === 'matchPoints') {
      diff = a.matchPoints - b.matchPoints;
      if (diff === 0) diff = a.totalPoints - b.totalPoints;
    } else if (sortBy === 'totalPoints') {
      diff = a.totalPoints - b.totalPoints;
      if (diff === 0) diff = a.matchPoints - b.matchPoints;
    }
    if (diff !== 0) return diff * mult;
    return compareTeamLabels(a.teamName, b.teamName);
  });
}

/**
 * Enriches Handicaps sheet rows with team/sub affiliation, filters by role/search,
 * and sorts by sheet order, player name, or handicap.
 */
export function enrichAndFilterHandicaps(
  entries: PlayerHandicapEntry[],
  teams: Team[],
  subs: Player[],
  options: {
    roleFilter?: HandicapRoleFilter;
    searchQuery?: string;
    sortBy?: HandicapsSortField;
    sortDir?: SortDirection;
  } = {}
): EnrichedPlayerHandicap[] {
  const {
    roleFilter = 'all',
    searchQuery = '',
    sortBy = 'sheet',
    sortDir = 'asc',
  } = options;

  const teamByPlayer = new Map<string, string>();
  for (const team of teams) {
    for (const p of team.players) {
      teamByPlayer.set(p.name.trim().toLowerCase(), team.name);
    }
  }
  const subNames = new Set(subs.map((s) => s.name.trim().toLowerCase()));

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const enriched: EnrichedPlayerHandicap[] = entries
    .map((entry) => {
      const lower = entry.playerName.trim().toLowerCase();
      const matchedTeam = teamByPlayer.get(lower);
      if (matchedTeam) {
        return {
          ...entry,
          affiliation: formatTeamLabel(matchedTeam),
          role: 'player' as const,
        };
      }
      if (subNames.has(lower)) {
        return {
          ...entry,
          affiliation: 'Sub',
          role: 'sub' as const,
        };
      }
      return {
        ...entry,
        affiliation: '',
        role: 'unknown' as const,
      };
    })
    .filter((entry) => {
      if (roleFilter === 'player' && entry.role !== 'player') return false;
      if (roleFilter === 'sub' && entry.role !== 'sub') return false;
      if (normalizedQuery) {
        const hay = `${entry.playerName} ${entry.affiliation}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });

  const mult = sortDir === 'asc' ? 1 : -1;
  return enriched.slice().sort((a, b) => {
    if (sortBy === 'sheet') {
      return (a.sheetOrder - b.sheetOrder) * mult;
    }
    if (sortBy === 'player') {
      return a.playerName.localeCompare(b.playerName) * mult;
    }
    // sortBy === 'handicap'
    if (a.handicap === null && b.handicap === null) {
      return a.playerName.localeCompare(b.playerName);
    }
    if (a.handicap === null) return 1;
    if (b.handicap === null) return -1;
    if (a.handicap !== b.handicap) {
      return (a.handicap - b.handicap) * mult;
    }
    return a.playerName.localeCompare(b.playerName);
  });
}
