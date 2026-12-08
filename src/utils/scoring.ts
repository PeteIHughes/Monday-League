import type {
  ActivePlayer,
  Course,
  ExportRow,
  HoleMatchPoints,
  HolePlayerMetrics,
  HoleScoresArray,
  MatchSummaryResult,
  ParRelationTone,
  Player,
  PlayerRoundTotals,
  ScoresMap,
  SlotKey,
  Team,
  TeamSetup,
  TeamSide,
} from '../types/league';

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
  const team = teams.find((t) => t.id === teamSetup.teamId);
  if (!team) return [];

  const result: ActivePlayer[] = [];
  for (let idx = 0; idx < 2; idx++) {
    const slotKey = `${side}${idx}` as SlotKey;
    const slotConfig = teamSetup.slots[idx];
    if (!slotConfig.isNoShow) {
      const regular = team.players[idx];
      result.push({
        slotKey,
        side,
        teamId: team.id,
        teamName: team.name,
        name: regular.name,
        handicap: regular.handicap,
        isSub: false,
      });
    } else if (slotConfig.subName) {
      const sub = subs.find((s) => s.name === slotConfig.subName);
      if (sub) {
        result.push({
          slotKey,
          side,
          teamId: team.id,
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
  strokeIndex: number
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
    const dots = calculateDots(player.handicap, strokeIndex);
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

  const sideA = resolveTeamHoleNet(teamAPlayers, scores, holeIndex, par, strokeIndex);
  const sideB = resolveTeamHoleNet(teamBPlayers, scores, holeIndex, par, strokeIndex);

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
 * has valid scores (1-9) entered for all 9 holes.
 */
export function areAllNineHolesCompleted(
  activePlayers: ActivePlayer[],
  scores: ScoresMap
): boolean {
  if (activePlayers.length === 0) return false;
  return activePlayers.every((player) =>
    scores[player.slotKey].every((val) => val !== null && val >= 1 && val <= 9)
  );
}

export function buildExportRows(
  week: number,
  course: Course,
  activePlayers: ActivePlayer[],
  scores: ScoresMap,
  dateTime = new Date().toISOString()
): ExportRow[] {
  return activePlayers.map((player) => {
    const totals = computePlayerTotals(course, scores[player.slotKey], player.handicap);
    return {
      dateTime,
      week,
      player: player.name,
      scoreGross: totals.grossTotal ?? 0,
      adj: totals.adjTotal ?? 0,
    };
  });
}
