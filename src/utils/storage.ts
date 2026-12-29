import type {
  HoleScoresArray,
  PersistedLeagueState,
  ScoresMap,
  TeamSetup,
} from '../types/league';

const STORAGE_KEY = 'monday_league_state_v1';
const STATUS_STORAGE_KEY = 'monday_league_player_statuses_v1';

export function createEmptyHoleScores(): HoleScoresArray {
  return Array.from({ length: 9 }, () => null);
}

export function createEmptyScoresMap(): ScoresMap {
  return {
    A0: createEmptyHoleScores(),
    A1: createEmptyHoleScores(),
    B0: createEmptyHoleScores(),
    B1: createEmptyHoleScores(),
  };
}

export function createDefaultTeamSetup(teamName = ''): TeamSetup {
  return {
    teamName,
    slots: [
      { isNoShow: false, subName: null },
      { isNoShow: false, subName: null },
    ],
  };
}

export function createDefaultState(): PersistedLeagueState {
  return {
    version: 2,
    page: 'matchups',
    week: null,
    courseId: '',
    teamA: createDefaultTeamSetup(''),
    teamB: createDefaultTeamSetup(''),
    scores: createEmptyScoresMap(),
    activeHole: 0,
  };
}

export function clearStoredAppCache(): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(STATUS_STORAGE_KEY);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
