import { COURSES } from '../data/leagueData';
import type {
  HoleScoresArray,
  PersistedLeagueState,
  ScoresMap,
  TeamSetup,
} from '../types/league';

const STORAGE_KEY = 'monday_league_state_v2';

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

export function createDefaultTeamSetup(teamId = ''): TeamSetup {
  return {
    teamId,
    slots: [
      { isNoShow: false, subName: null },
      { isNoShow: false, subName: null },
    ],
  };
}

export function createDefaultState(): PersistedLeagueState {
  return {
    version: 2,
    page: 'match',
    week: null,
    courseId: '',
    teamA: createDefaultTeamSetup(''),
    teamB: createDefaultTeamSetup(''),
    scores: createEmptyScoresMap(),
    activeHole: 0,
  };
}

function sanitizeHoleArray(raw: unknown): HoleScoresArray {
  if (!Array.isArray(raw) || raw.length !== 9) {
    return createEmptyHoleScores();
  }
  return raw.map((item) => {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 9) {
      return item;
    }
    return null;
  });
}

function sanitizeTeamSetup(raw: unknown): TeamSetup {
  if (!raw || typeof raw !== 'object') {
    return createDefaultTeamSetup('');
  }
  const obj = raw as Partial<TeamSetup>;
  const teamId = typeof obj.teamId === 'string' ? obj.teamId : '';
  const rawSlots = Array.isArray(obj.slots) ? obj.slots : [];
  const slot0 = rawSlots[0];
  const slot1 = rawSlots[1];

  return {
    teamId,
    slots: [
      {
        isNoShow: Boolean(slot0?.isNoShow),
        subName: typeof slot0?.subName === 'string' ? slot0.subName : null,
      },
      {
        isNoShow: Boolean(slot1?.isNoShow),
        subName: typeof slot1?.subName === 'string' ? slot1.subName : null,
      },
    ],
  };
}

export function loadPersistedState(): PersistedLeagueState {
  const defaults = createDefaultState();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedLeagueState>;

    const validPages = new Set(['match', 'hole', 'card', 'summary']);
    const page = parsed.page && validPages.has(parsed.page) ? parsed.page : defaults.page;
    const week =
      typeof parsed.week === 'number' && parsed.week >= 1 && parsed.week <= 16
        ? parsed.week
        : null;
    const courseId =
      typeof parsed.courseId === 'string' && COURSES.some((c) => c.id === parsed.courseId)
        ? parsed.courseId
        : '';

    const teamA = sanitizeTeamSetup(parsed.teamA);
    const teamB = sanitizeTeamSetup(parsed.teamB);
    if (teamA.teamId && teamA.teamId === teamB.teamId) {
      teamB.teamId = '';
    }

    const rawScores = parsed.scores ?? ({} as Partial<ScoresMap>);
    const scores: ScoresMap = {
      A0: sanitizeHoleArray(rawScores.A0),
      A1: sanitizeHoleArray(rawScores.A1),
      B0: sanitizeHoleArray(rawScores.B0),
      B1: sanitizeHoleArray(rawScores.B1),
    };

    const activeHole =
      typeof parsed.activeHole === 'number' && parsed.activeHole >= 0 && parsed.activeHole <= 8
        ? parsed.activeHole
        : 0;

    return {
      version: 2,
      page,
      week,
      courseId,
      teamA,
      teamB,
      scores,
      activeHole,
    };
  } catch {
    return defaults;
  }
}

export function savePersistedState(state: PersistedLeagueState): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
