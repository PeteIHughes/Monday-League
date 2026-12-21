import type {
  ActivePlayer,
  Course,
  ExportPayload,
  ExportRow,
  HoleMatchPoints,
  HolePlayerMetrics,
  HoleScoresArray,
  MatchSummaryResult,
  PageId,
  ParRelationTone,
  Player,
  PlayerRoundTotals,
  PlayerStatusRecord,
  ScoresMap,
  SlotKey,
  Team,
  TeamSetup,
  TeamSide,
  UserRoleEntry,
} from '../types/league';
import { MAX_HOLE_SCORE, MIN_HOLE_SCORE } from './uiHelpers';

/**
 * Determine the lowest handicap in the match so the lowest-handicap player gets 0 dots
 * and all other players receive dots relative to that lowest handicap.
 * When one team is a full-team no-show, the fictitious scratch ghost has Hcp 0.
 */
export function getLowestMatchHandicap(
  teamAPlayers: ActivePlayer[],
  teamBPlayers: ActivePlayer[]
): number {
  const allPlayers = [...teamAPlayers, ...teamBPlayers];
  if (allPlayers.length === 0) return 0;

  const minPlayerHcp = Math.min(...allPlayers.map((p) => p.handicap));
  if (teamAPlayers.length === 0 || teamBPlayers.length === 0) {
    return Math.min(0, minPlayerHcp);
  }
  return minPlayerHcp;
}

export function getRelativeHandicap(playerHcp: number, lowestMatchHcp: number): number {
  return Math.max(0, playerHcp - lowestMatchHcp);
}

/**
 * Calculate 9-hole handicap stroke dots for a single hole.
 * Formula: Math.floor(hcp / 9) + (strokeIndex <= (hcp % 9) ? 1 : 0)
 */
export function calculateDots(hcp: number, strokeIndex: number): number {
  if (hcp <= 0) return 0;
  return Math.floor(hcp / 9) + (strokeIndex <= hcp % 9 ? 1 : 0);
}

/**
 * Format relative-to-par difference: E, +1, -2, etc.
 */
export function formatRelativeToPar(diff: number): string {
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function getParTone(diff: number): ParRelationTone {
  if (diff > 0) return 'over';
  if (diff < 0) return 'under';
  return 'even';
}

/**
 * Adjusted gross score is capped at 3 over par (Par + 3).
 */
export function getAdjustedScore(gross: number, par: number): { adj: number; isCapped: boolean } {
  const maxAllowed = par + 3;
  if (gross > maxAllowed) {
    return { adj: maxAllowed, isCapped: true };
  }
  return { adj: gross, isCapped: false };
}

/**
 * Full-team no-show fictitious scratch player (Hcp 0) shoots 6 over par across 9 holes,
 * distributing 6 extra strokes across the hardest stroke index holes (SI 1..6).
 */
export function getGhostScratchScore(par: number, strokeIndex: number): number {
  return par + (strokeIndex <= 6 ? 1 : 0);
}

export function computeHolePlayerMetrics(
  gross: number | null,
  par: number,
  strokeIndex: number,
  hcp: number
): HolePlayerMetrics {
  const dots = calculateDots(hcp, strokeIndex);
  if (gross === null || Number.isNaN(gross)) {
    return {
      gross: null,
      dots,
      grossDiff: null,
      grossDiffText: null,
      grossTone: null,
      net: null,
      netDiff: null,
      netDiffText: null,
      netTone: null,
      adj: null,
      isCapped: false,
    };
  }

  const grossDiff = gross - par;
  const net = gross - dots;
  const netDiff = net - par;
  const { adj, isCapped } = getAdjustedScore(gross, par);

  return {
    gross,
    dots,
    grossDiff,
    grossDiffText: formatRelativeToPar(grossDiff),
    grossTone: getParTone(grossDiff),
    net,
    netDiff,
    netDiffText: formatRelativeToPar(netDiff),
    netTone: getParTone(netDiff),
    adj,
    isCapped,
  };
}

export function computePlayerTotals(
  course: Course,
  holeScores: HoleScoresArray,
  hcp: number
): PlayerRoundTotals {
  let holesCompleted = 0;
  let parCompleted = 0;
  let grossTotal = 0;
  let netTotal = 0;
  let adjTotal = 0;

  for (let i = 0; i < 9; i++) {
    const gross = holeScores[i];
    if (gross === null || Number.isNaN(gross)) continue;
    const par = course.pars[i];
    const dots = calculateDots(hcp, course.strokeIndex[i]);
    const { adj } = getAdjustedScore(gross, par);

    holesCompleted += 1;
    parCompleted += par;
    grossTotal += gross;
    netTotal += gross - dots;
    adjTotal += adj;
  }

  if (holesCompleted === 0) {
    return {
      holesCompleted: 0,
      parCompleted: 0,
      grossTotal: null,
      grossDiff: null,
      grossDiffText: null,
      grossTone: null,
      netTotal: null,
      netDiff: null,
      netDiffText: null,
      netTone: null,
      adjTotal: null,
      adjDiff: null,
      adjDiffText: null,
      adjTone: null,
    };
  }

  const grossDiff = grossTotal - parCompleted;
  const netDiff = netTotal - parCompleted;
  const adjDiff = adjTotal - parCompleted;

  return {
    holesCompleted,
    parCompleted,
    grossTotal,
    grossDiff,
    grossDiffText: formatRelativeToPar(grossDiff),
    grossTone: getParTone(grossDiff),
    netTotal,
    netDiff,
    netDiffText: formatRelativeToPar(netDiff),
    netTone: getParTone(netDiff),
    adjTotal,
    adjDiff,
    adjDiffText: formatRelativeToPar(adjDiff),
    adjTone: getParTone(adjDiff),
  };
}

export function resolveTeamActivePlayers(
  side: TeamSide,
  teamSetup: TeamSetup,
  teams: Team[],
  subs: Player[]
): ActivePlayer[] {
  const team = teams.find((t) => t.name === teamSetup.teamName);
  if (!team) return [];

  const result: ActivePlayer[] = [];
  for (let idx = 0; idx < 2; idx++) {
    const slotKey = `${side}${idx}` as SlotKey;
    const slotConfig = teamSetup.slots[idx];
    if (!slotConfig.isNoShow) {
      const regular = team.players[idx];
      if (regular) {
        result.push({
          slotKey,
          side,
          teamName: team.name,
          name: regular.name,
          handicap: regular.handicap,
          isSub: false,
        });
      }
    } else if (slotConfig.subName) {
      const sub = subs.find((s) => s.name === slotConfig.subName);
      if (sub) {
        result.push({
          slotKey,
          side,
          teamName: team.name,
          name: sub.name,
          handicap: sub.handicap,
          isSub: true,
        });
      }
    }
  }
  return result;
}

function resolveTeamHoleNet(
  players: ActivePlayer[],
  scores: ScoresMap,
  holeIndex: number,
  par: number,
  strokeIndex: number,
  lowestMatchHcp: number
): { completed: boolean; bestNet: number | null; combinedNet: number | null; isGhost: boolean } {
  if (players.length === 0) {
    // Full team no-show -> fictitious scratch player (Hcp 0) shooting +6 across 9 holes
    const ghostNet = getGhostScratchScore(par, strokeIndex);
    return {
      completed: true,
      bestNet: ghostNet,
      combinedNet: ghostNet * 2,
      isGhost: true,
    };
  }

  const nets: number[] = [];
  for (const player of players) {
    const gross = scores[player.slotKey][holeIndex];
    if (gross === null || Number.isNaN(gross)) {
      return { completed: false, bestNet: null, combinedNet: null, isGhost: false };
    }
    const playingHcp = getRelativeHandicap(player.handicap, lowestMatchHcp);
    const dots = calculateDots(playingHcp, strokeIndex);
    nets.push(gross - dots);
  }

  if (nets.length === 1) {
    // Single player no-show (no sub): net counts for Best Net Individual and doubled for Combined Team Net
    return {
      completed: true,
      bestNet: nets[0],
      combinedNet: nets[0] * 2,
      isGhost: false,
    };
  }

  return {
    completed: true,
    bestNet: Math.min(nets[0], nets[1]),
    combinedNet: nets[0] + nets[1],
    isGhost: false,
  };
}

export function computeHoleMatchPoints(
  course: Course,
  holeIndex: number,
  teamAPlayers: ActivePlayer[],
  teamBPlayers: ActivePlayer[],
  scores: ScoresMap
): HoleMatchPoints {
  const par = course.pars[holeIndex];
  const strokeIndex = course.strokeIndex[holeIndex];
  const strokeIndexDisp = course.strokeIndexDisp[holeIndex];

  // If neither team has any active players, no real match is underway
  if (teamAPlayers.length === 0 && teamBPlayers.length === 0) {
    return {
      holeIndex,
      par,
      strokeIndexDisp,
      completed: false,
      teamABestNet: null,
      teamBBestNet: null,
      teamACombinedNet: null,
      teamBCombinedNet: null,
      bestNetPtsA: 0,
      bestNetPtsB: 0,
      combinedNetPtsA: 0,
      combinedNetPtsB: 0,
      totalPtsA: 0,
      totalPtsB: 0,
      teamAGhost: true,
      teamBGhost: true,
    };
  }

  const lowestMatchHcp = getLowestMatchHandicap(teamAPlayers, teamBPlayers);
  const sideA = resolveTeamHoleNet(
    teamAPlayers,
    scores,
    holeIndex,
    par,
    strokeIndex,
    lowestMatchHcp
  );
  const sideB = resolveTeamHoleNet(
    teamBPlayers,
    scores,
    holeIndex,
    par,
    strokeIndex,
    lowestMatchHcp
  );

  if (!sideA.completed || !sideB.completed || sideA.bestNet === null || sideB.bestNet === null || sideA.combinedNet === null || sideB.combinedNet === null) {
    return {
      holeIndex,
      par,
      strokeIndexDisp,
      completed: false,
      teamABestNet: sideA.bestNet,
      teamBBestNet: sideB.bestNet,
      teamACombinedNet: sideA.combinedNet,
      teamBCombinedNet: sideB.combinedNet,
      bestNetPtsA: 0,
      bestNetPtsB: 0,
      combinedNetPtsA: 0,
      combinedNetPtsB: 0,
      totalPtsA: 0,
      totalPtsB: 0,
      teamAGhost: sideA.isGhost,
      teamBGhost: sideB.isGhost,
    };
  }

  let bestNetPtsA = 1;
  let bestNetPtsB = 1;
  if (sideA.bestNet < sideB.bestNet) {
    bestNetPtsA = 2;
    bestNetPtsB = 0;
  } else if (sideB.bestNet < sideA.bestNet) {
    bestNetPtsA = 0;
    bestNetPtsB = 2;
  }

  let combinedNetPtsA = 1;
  let combinedNetPtsB = 1;
  if (sideA.combinedNet < sideB.combinedNet) {
    combinedNetPtsA = 2;
    combinedNetPtsB = 0;
  } else if (sideB.combinedNet < sideA.combinedNet) {
    combinedNetPtsA = 0;
    combinedNetPtsB = 2;
  }

  return {
    holeIndex,
    par,
    strokeIndexDisp,
    completed: true,
    teamABestNet: sideA.bestNet,
    teamBBestNet: sideB.bestNet,
    teamACombinedNet: sideA.combinedNet,
    teamBCombinedNet: sideB.combinedNet,
    bestNetPtsA,
    bestNetPtsB,
    combinedNetPtsA,
    combinedNetPtsB,
    totalPtsA: bestNetPtsA + combinedNetPtsA,
    totalPtsB: bestNetPtsB + combinedNetPtsB,
    teamAGhost: sideA.isGhost,
    teamBGhost: sideB.isGhost,
  };
}

export function computeMatchSummary(
  course: Course,
  teamAPlayers: ActivePlayer[],
  teamBPlayers: ActivePlayer[],
  scores: ScoresMap
): MatchSummaryResult {
  const holes: HoleMatchPoints[] = [];
  let completedHolesCount = 0;
  let totalPointsA = 0;
  let totalPointsB = 0;

  for (let i = 0; i < 9; i++) {
    const holeResult = computeHoleMatchPoints(course, i, teamAPlayers, teamBPlayers, scores);
    holes.push(holeResult);
    if (holeResult.completed) {
      completedHolesCount += 1;
      totalPointsA += holeResult.totalPtsA;
      totalPointsB += holeResult.totalPtsB;
    }
  }

  return {
    holes,
    completedHolesCount,
    totalPointsA,
    totalPointsB,
  };
}

/**
 * Returns true only when at least 1 active player exists and EVERY active player
 * has valid scores (1-12) entered for all 9 holes.
 */
export function areAllNineHolesCompleted(
  activePlayers: ActivePlayer[],
  scores: ScoresMap
): boolean {
  if (activePlayers.length === 0) return false;
  return activePlayers.every((player) =>
    scores[player.slotKey].every(
      (val) => val !== null && val >= MIN_HOLE_SCORE && val <= MAX_HOLE_SCORE
    )
  );
}

export function getSubmitterNames(teams: Team[], subs: Player[]): string[] {
  const nameSet = new Set<string>();
  for (const team of teams) {
    for (const player of team.players) {
      const trimmed = player.name.trim();
      if (trimmed) nameSet.add(trimmed);
    }
  }

  for (const sub of subs) {
    const trimmed = sub.name.trim();
    if (trimmed) nameSet.add(trimmed);
  }

  return Array.from(nameSet).sort((a, b) => a.localeCompare(b));
}

export function isPageAllowedForRole(page: PageId, isAdmin: boolean): boolean {
  return page !== 'admin' || isAdmin;
}

export function getLoginNames(
  teams: Team[],
  subs: Player[],
  roles: UserRoleEntry[]
): string[] {
  const byLower = new Map<string, string>();
  const addName = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!byLower.has(key)) {
      byLower.set(key, trimmed);
    }
  };

  for (const team of teams) {
    for (const player of team.players) {
      addName(player.name);
    }
  }
  for (const sub of subs) {
    addName(sub.name);
  }
  for (const entry of roles) {
    addName(entry.name);
  }

  return Array.from(byLower.values()).sort((a, b) => a.localeCompare(b));
}

export function isAdminUser(
  userName: string | null | undefined,
  roles: UserRoleEntry[]
): boolean {
  const normalized = (userName ?? '').trim().toLowerCase();
  if (!normalized) return false;
  return roles.some(
    (entry) =>
      entry.name.trim().toLowerCase() === normalized &&
      entry.type.trim().toLowerCase() === 'admin'
  );
}

export function findRosterTeamNameForPlayer(
  userName: string | null | undefined,
  teams: Team[]
): string | null {
  const normalized = (userName ?? '').trim().toLowerCase();
  if (!normalized) return null;
  for (const team of teams) {
    if (team.players.some((player) => player.name.trim().toLowerCase() === normalized)) {
      return team.name;
    }
  }
  return null;
}

function buildPlayerExportRow(
  player: ActivePlayer,
  course: Course,
  scores: ScoresMap,
  teamMatchPoints: number
): ExportRow {
  const totals = computePlayerTotals(course, scores[player.slotKey], player.handicap);
  const holeScores = Array.from({ length: 9 }, (_, hIdx) => {
    const val = scores[player.slotKey]?.[hIdx];
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : '';
  });

  return {
    teamName: player.teamName,
    team: player.side,
    playerName: player.name,
    isSub: player.isSub,
    handicap: player.handicap,
    scores: holeScores,
    adjGrossTotal:
      totals.holesCompleted > 0 && totals.adjTotal !== null ? totals.adjTotal : '',
    matchPoints: teamMatchPoints,
  };
}

function buildDummyTeamNoShowRow(
  teamName: string,
  side: TeamSide,
  teamMatchPoints: number
): ExportRow {
  return {
    teamName,
    team: side,
    playerName: 'No-Show',
    isSub: false,
    handicap: 0,
    scores: Array.from({ length: 9 }, () => ''),
    adjGrossTotal: '',
    matchPoints: teamMatchPoints,
  };
}

export function buildExportPayload(
  week: number | null,
  course: Course,
  teamAPlayers: ActivePlayer[],
  teamBPlayers: ActivePlayer[],
  scores: ScoresMap,
  submittedBy = '',
  teamAName?: string,
  teamBName?: string
): ExportPayload {
  const summary = computeMatchSummary(course, teamAPlayers, teamBPlayers, scores);
  const resolvedTeamAName = teamAName ?? teamAPlayers[0]?.teamName ?? 'Team A';
  const resolvedTeamBName = teamBName ?? teamBPlayers[0]?.teamName ?? 'Team B';

  const rows: ExportRow[] = [];

  if (teamAPlayers.length > 0) {
    for (const player of teamAPlayers) {
      rows.push(buildPlayerExportRow(player, course, scores, summary.totalPointsA));
    }
  } else if (teamAName) {
    rows.push(buildDummyTeamNoShowRow(resolvedTeamAName, 'A', summary.totalPointsA));
  }

  if (teamBPlayers.length > 0) {
    for (const player of teamBPlayers) {
      rows.push(buildPlayerExportRow(player, course, scores, summary.totalPointsB));
    }
  } else if (teamBName) {
    rows.push(buildDummyTeamNoShowRow(resolvedTeamBName, 'B', summary.totalPointsB));
  }

  return {
    week,
    course: course.name,
    submittedBy,
    teamMatchPoints: {
      teamA: {
        teamName: resolvedTeamAName,
        points: summary.totalPointsA,
      },
      teamB: {
        teamName: resolvedTeamBName,
        points: summary.totalPointsB,
      },
    },
    rows,
  };
}

export function areAllPlayersNoShow(
  teamA: TeamSetup,
  teamB: TeamSetup,
  teams: Team[]
): boolean {
  const hasTeamA = teams.some((t) => t.name === teamA.teamName);
  const hasTeamB = teams.some((t) => t.name === teamB.teamName);
  if (!hasTeamA || !hasTeamB) return false;

  const allSlots = [...teamA.slots, ...teamB.slots];
  return allSlots.every((slot) => slot.isNoShow && !slot.subName);
}

export function buildNoShowExportPayload(
  week: number | null,
  course: Course | null,
  teamAInfo: Team,
  teamBInfo: Team,
  submittedBy = ''
): ExportPayload {
  const emptyHoleScores: (number | '')[] = Array.from({ length: 9 }, () => '');

  const rows: ExportRow[] = [
    {
      teamName: teamAInfo.name,
      team: 'A',
      playerName: 'No-Show',
      isSub: false,
      handicap: 0,
      scores: [...emptyHoleScores],
      adjGrossTotal: '',
      matchPoints: 0,
    },
    {
      teamName: teamBInfo.name,
      team: 'B',
      playerName: 'No-Show',
      isSub: false,
      handicap: 0,
      scores: [...emptyHoleScores],
      adjGrossTotal: '',
      matchPoints: 0,
    },
  ];

  return {
    week,
    course: course?.name ?? '',
    submittedBy,
    teamMatchPoints: {
      teamA: {
        teamName: teamAInfo.name,
        points: 0,
      },
      teamB: {
        teamName: teamBInfo.name,
        points: 0,
      },
    },
    rows,
  };
}

export function applyAbsentPlayersToMatchState(
  teamA: TeamSetup,
  teamB: TeamSetup,
  teams: Team[],
  absentNames: Set<string>,
  scores: ScoresMap
): { teamA: TeamSetup; teamB: TeamSetup; scores: ScoresMap; changed: boolean } {
  let changed = false;
  let nextScores = scores;

  const syncSide = (side: TeamSide, setup: TeamSetup): TeamSetup => {
    const team = teams.find((t) => t.name === setup.teamName);
    if (!team) return setup;

    let sideChanged = false;
    const nextSlots: [TeamSetup['slots'][0], TeamSetup['slots'][1]] = [
      { ...setup.slots[0] },
      { ...setup.slots[1] },
    ];

    ([0, 1] as const).forEach((slotIdx) => {
      const playerName = team.players[slotIdx]?.name.toLowerCase();
      if (playerName && absentNames.has(playerName) && !nextSlots[slotIdx].isNoShow) {
        nextSlots[slotIdx] = { ...nextSlots[slotIdx], isNoShow: true };
        const slotKey = `${side}${slotIdx}` as SlotKey;
        if (nextScores === scores) {
          nextScores = { ...scores };
        }
        nextScores[slotKey] = Array.from({ length: 9 }, () => null);
        sideChanged = true;
        changed = true;
      }
    });

    return sideChanged ? { ...setup, slots: nextSlots } : setup;
  };

  const nextTeamA = syncSide('A', teamA);
  const nextTeamB = syncSide('B', teamB);

  return {
    teamA: nextTeamA,
    teamB: nextTeamB,
    scores: nextScores,
    changed,
  };
}

export function upsertPlayerStatusRecord(
  records: PlayerStatusRecord[],
  nextRecord: PlayerStatusRecord,
  currentWeek: number | null
): PlayerStatusRecord[] {
  const lowerTarget = nextRecord.playerName.trim().toLowerCase();
  const filtered = records.filter(
    (r) =>
      !(
        r.playerName.trim().toLowerCase() === lowerTarget &&
        (r.week === nextRecord.week ||
          (r.week === null && (nextRecord.week === currentWeek || nextRecord.week === null)))
      )
  );
  return [...filtered, nextRecord];
}

export function buildAbsentNameSet(
  records: PlayerStatusRecord[],
  week: number | null
): Set<string> {
  const set = new Set<string>();
  for (const rec of records) {
    if (
      rec.status === 'absent' &&
      (rec.week === null || (week !== null && rec.week === week))
    ) {
      set.add(rec.playerName.trim().toLowerCase());
    }
  }
  return set;
}
