import type {
  AdminAddPlayerPayload,
  AdminAddSubPayload,
  AdminGetWeekDataPayload,
  AdminPlayerScoreEntry,
  AdminRemoveSubPayload,
  AdminTeamPointsEntry,
  AdminUpdateSchedulePayload,
  AdminUpdateTeamPointsPayload,
  AdminUpsertScorePayload,
  AdminWeekExportPayload,
  Course,
  ExportPayload,
  Player,
  PlayerAttendanceStatus,
  PlayerHandicapEntry,
  PlayerRecentScore,
  PlayerStatusExportPayload,
  PlayerStatusRecord,
  ScheduleMatchup,
  Team,
  TeamStanding,
  WeekSchedule,
} from '../types/league';

/**
 * Toggle live Google Sheets CSV fetching vs empty state when offline/disabled.
 * Set to false for purely offline/local testing.
 */
export const USE_LIVE_SHEETS = true;

const env =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
    : {};

export const CONFIG_CSV_URL =
  env.VITE_CONFIG_CSV_URL ||
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=444273766&single=true&output=csv';

export interface SheetEndpoints {
  rosterUrl: string;
  subsUrl: string;
  statusUrl: string;
  scheduleUrl: string;
  pointsUrl: string;
  handicapsUrl: string;
  adminUrl: string;
  updateUrl: string;
}

function createEmptyEndpoints(): SheetEndpoints {
  return {
    rosterUrl: '',
    subsUrl: '',
    statusUrl: '',
    scheduleUrl: '',
    pointsUrl: '',
    handicapsUrl: '',
    adminUrl: '',
    updateUrl: '',
  };
}

let activeEndpoints: SheetEndpoints = createEmptyEndpoints();

export function getActiveEndpoints(): SheetEndpoints {
  return activeEndpoints;
}

export function resetActiveEndpoints(): void {
  activeEndpoints = createEmptyEndpoints();
}

export const COURSES: Course[] = [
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

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parses Roster CSV rows with columns: TeamId, Team Name, Player Name, Handicap
 */
export function parseRosterCsv(csvText: string): Team[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const hasHeader = firstCols.some(
    (c) =>
      c === 'teamid' ||
      c === 'team id' ||
      c === 'team name' ||
      c === 'teamname' ||
      c === 'player name' ||
      c === 'playername' ||
      c === 'handicap' ||
      c === 'hcp'
  );

  let teamIdCol = 0;
  let teamNameCol = 1;
  let playerNameCol = 2;
  let hcpCol = 3;

  if (hasHeader) {
    const foundId = firstCols.findIndex((c) => c === 'teamid' || c === 'team id');
    if (foundId !== -1) teamIdCol = foundId;

    const foundTeamName = firstCols.findIndex(
      (c) => c === 'team name' || c === 'teamname'
    );
    if (foundTeamName !== -1) teamNameCol = foundTeamName;

    const foundPlayerName = firstCols.findIndex(
      (c) => c === 'player name' || c === 'playername' || c === 'player'
    );
    if (foundPlayerName !== -1) playerNameCol = foundPlayerName;

    const foundHcp = firstCols.findIndex(
      (c) => c === 'handicap' || c === 'hcp' || c === 'hdcp'
    );
    if (foundHcp !== -1) hcpCol = foundHcp;
  }

  const startIndex = hasHeader ? 1 : 0;
  const grouped = new Map<string, { id: string; name: string; players: Player[] }>();

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 4) continue;
    const teamId = (cols[teamIdCol] ?? '').trim();
    const teamName = (cols[teamNameCol] ?? '').trim();
    const playerName = (cols[playerNameCol] ?? '').trim();
    const hcpRaw = (cols[hcpCol] ?? '').trim();

    const handicap = Number.parseInt(hcpRaw, 10);
    if (!teamId || !playerName || Number.isNaN(handicap)) continue;

    const existing = grouped.get(teamId) ?? {
      id: teamId,
      name: teamName || teamId,
      players: [],
    };
    existing.players.push({ name: playerName, handicap });
    grouped.set(teamId, existing);
  }

  const teams: Team[] = [];
  for (const entry of grouped.values()) {
    if (entry.players.length >= 1) {
      teams.push({
        id: entry.id,
        name: entry.name,
        players: entry.players,
      });
    }
  }
  return teams;
}

/**
 * Parses Substitutes CSV rows with columns: Player Name, Handicap
 */
export function parseSubsCsv(csvText: string): Player[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const hasHeader = firstCols.some(
    (c) =>
      c === 'player name' ||
      c === 'playername' ||
      c === 'player' ||
      c === 'handicap' ||
      c === 'hcp'
  );

  let playerNameCol = 0;
  let hcpCol = 1;

  if (hasHeader) {
    const foundPlayer = firstCols.findIndex(
      (c) => c === 'player name' || c === 'playername' || c === 'player'
    );
    if (foundPlayer !== -1) playerNameCol = foundPlayer;

    const foundHcp = firstCols.findIndex(
      (c) => c === 'handicap' || c === 'hcp' || c === 'hdcp'
    );
    if (foundHcp !== -1) hcpCol = foundHcp;
  }

  const startIndex = hasHeader ? 1 : 0;
  const subs: Player[] = [];
  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;
    const playerName = (cols[playerNameCol] ?? '').trim();
    const hcpRaw = (cols[hcpCol] ?? '').trim();

    const handicap = Number.parseInt(hcpRaw, 10);
    if (!playerName || Number.isNaN(handicap)) continue;
    subs.push({ name: playerName, handicap });
  }

  return subs;
}

function normalizeAttendanceStatus(
  raw: string,
  allowEmptyAsPresent = false
): PlayerAttendanceStatus | null {
  const val = raw.trim().toLowerCase();
  if (!val) {
    return allowEmptyAsPresent ? 'present' : null;
  }
  if (
    val === 'absent' ||
    val === 'no-show' ||
    val === 'noshow' ||
    val === 'no show' ||
    val === 'out' ||
    val === 'away' ||
    val === 'off' ||
    val === 'a' ||
    val === 'x' ||
    val === 'true' ||
    val === 'yes'
  ) {
    return 'absent';
  }
  if (
    val === 'present' ||
    val === 'playing' ||
    val === 'available' ||
    val === 'in' ||
    val === 'ok' ||
    val === 'p' ||
    val === 'false' ||
    val === 'no'
  ) {
    return 'present';
  }
  return null;
}

/**
 * Parses Player Status CSV rows in any of these formats:
 *   - Multi-week matrix: Player, Week 5, Week 6, ... (blank cell counts as 'present')
 *   - 2-column sheet:    Player, Status (blank status counts as 'present')
 *   - Row log format:    Week, PlayerName, Role, TeamName, Status[, UpdatedAt]
 *                        or 3-column Week, PlayerName, Status
 * Later entries for the same (week, playerName) override earlier entries.
 */
export function parsePlayerStatusCsv(
  csvText: string,
  defaultWeek: number | null = null
): PlayerStatusRecord[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const latestByKey = new Map<string, PlayerStatusRecord>();
  let matrixCols: Array<{ colIndex: number; week: number | null }> | null = null;

  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length < 2) return;

    const firstLower = cols[0].toLowerCase();
    const secondLower = cols[1].toLowerCase();

    if (index === 0) {
      const isPlayerFirstHeader =
        firstLower === 'player' || firstLower.includes('player') || firstLower === 'name';
      if (isPlayerFirstHeader) {
        const parsedCols: Array<{ colIndex: number; week: number | null }> = [];
        for (let c = 1; c < cols.length; c++) {
          const headerVal = cols[c].trim();
          const wkMatch = headerVal.match(/(\d+)/);
          if (wkMatch) {
            const wk = Number.parseInt(wkMatch[1], 10);
            if (Number.isInteger(wk) && wk > 0) {
              parsedCols.push({ colIndex: c, week: wk });
              continue;
            }
          }
          if (headerVal.toLowerCase().includes('status')) {
            parsedCols.push({ colIndex: c, week: defaultWeek });
          }
        }
        if (parsedCols.length > 0) {
          matrixCols = parsedCols;
          return;
        }
      }

      if (
        cols.length >= 3 &&
        (firstLower.includes('week') ||
          secondLower.includes('player') ||
          secondLower.includes('name'))
      ) {
        return;
      }
    }

    if (matrixCols !== null) {
      const playerName = cols[0].trim();
      if (!playerName) return;

      for (const colMeta of matrixCols) {
        const status = normalizeAttendanceStatus(cols[colMeta.colIndex] ?? '', true);
        if (!status) continue;
        const weekKey = colMeta.week !== null ? String(colMeta.week) : 'current';
        const key = `${weekKey}::${playerName.toLowerCase()}`;
        latestByKey.set(key, {
          week: colMeta.week,
          playerName,
          role: 'player',
          teamName: '',
          status,
        });
      }
      return;
    }

    if (cols.length === 2) {
      const playerName = cols[0].trim();
      if (!playerName) return;

      const status = normalizeAttendanceStatus(cols[1] ?? '', true);
      if (!status) return;

      const weekKey = defaultWeek !== null ? String(defaultWeek) : 'current';
      const key = `${weekKey}::${playerName.toLowerCase()}`;
      latestByKey.set(key, {
        week: defaultWeek,
        playerName,
        role: 'player',
        teamName: '',
        status,
      });
      return;
    }

    const weekMatch = cols[0].match(/(\d+)/);
    const week = weekMatch ? Number.parseInt(weekMatch[1], 10) : Number.NaN;
    if (!Number.isInteger(week) || week <= 0) return;

    const playerName = cols[1].trim();
    if (!playerName) return;

    let role: 'player' | 'sub' = 'player';
    let teamName = '';
    let statusRaw = '';
    let updatedAt: string | undefined;

    if (cols.length >= 5) {
      role = cols[2].trim().toLowerCase() === 'sub' ? 'sub' : 'player';
      teamName = cols[3].trim();
      statusRaw = cols[4];
      updatedAt = cols[5]?.trim() || undefined;
    } else if (cols.length === 4) {
      role = cols[2].trim().toLowerCase() === 'sub' ? 'sub' : 'player';
      statusRaw = cols[3];
    } else {
      statusRaw = cols[2];
    }

    const status = normalizeAttendanceStatus(statusRaw);
    if (!status) return;

    const key = `${week}::${playerName.toLowerCase()}`;
    latestByKey.set(key, {
      week,
      playerName,
      role,
      teamName: teamName || (role === 'sub' ? 'Sub' : ''),
      status,
      updatedAt,
    });
  });

  return Array.from(latestByKey.values());
}

function parseScheduleMatchCell(raw: string): ScheduleMatchup | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const vsMatch =
    trimmed.match(/^(.+?)\s+(?:vs\.?|v)\s+(.+)$/i) ??
    trimmed.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (!vsMatch) return null;

  const teamA = vsMatch[1].trim();
  const teamB = vsMatch[2].trim();
  if (!teamA || !teamB || teamA.toLowerCase() === teamB.toLowerCase()) {
    return null;
  }

  return { teamA, teamB };
}

/**
 * Parses Schedule CSV rows in either:
 *   - Wide weekly format: Week, Date, Course, Match 1, Match 2, Match 3, Match 4
 *     (e.g. "Week 1, 27-Apr-2027, Lake Front, 1 vs 2, 3 vs 8, 4 vs 7, 5 vs 6")
 *   - Legacy 3-col format: Week, Team A, Team B
 */
export function parseScheduleCsv(csvText: string): WeekSchedule[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) => c.trim().toLowerCase());
  const hasMatchHeader = firstCols.some((c) => /^match\b|^game\b/.test(c));
  const hasDateOrCourseHeader =
    firstCols.includes('date') || firstCols.includes('course');
  const hasTeamABHeader =
    firstCols.some((c) => c.includes('team a')) ||
    firstCols.some((c) => c.includes('team b'));
  const hasHeader =
    hasMatchHeader ||
    hasDateOrCourseHeader ||
    hasTeamABHeader ||
    firstCols.some((c) => c === 'week');

  const startIndex = hasHeader ? 1 : 0;

  let weekCol = 0;
  let dateCol = -1;
  let courseCol = -1;
  let matchCols: number[] = [];
  let isLegacyTeamAB = false;
  let teamACol = 1;
  let teamBCol = 2;

  if (hasHeader) {
    const foundWeek = firstCols.findIndex((c) => c.includes('week'));
    if (foundWeek !== -1) weekCol = foundWeek;

    if (hasTeamABHeader && !hasMatchHeader) {
      isLegacyTeamAB = true;
      const foundA = firstCols.findIndex((c) => c.includes('team a'));
      const foundB = firstCols.findIndex((c) => c.includes('team b'));
      if (foundA !== -1) teamACol = foundA;
      if (foundB !== -1) teamBCol = foundB;
    } else {
      dateCol = firstCols.findIndex((c) => c === 'date');
      courseCol = firstCols.findIndex((c) => c === 'course');
      matchCols = firstCols
        .map((c, idx) => ({ c, idx }))
        .filter(({ c }) => /^match\b|^game\b/.test(c))
        .map(({ idx }) => idx);

      if (matchCols.length === 0) {
        const afterMeta = Math.max(weekCol, dateCol, courseCol) + 1;
        for (let idx = afterMeta; idx < firstCols.length; idx++) {
          matchCols.push(idx);
        }
      }
    }
  } else {
    const sample = splitCsvLine(lines[0]);
    const looksWide =
      sample.length >= 4 || sample.slice(1).some((cell) => /\bvs\.?\b/i.test(cell));
    if (looksWide) {
      weekCol = 0;
      dateCol = sample.length >= 4 ? 1 : -1;
      courseCol = sample.length >= 4 ? 2 : -1;
      const firstMatchCol = sample.length >= 4 ? 3 : 1;
      for (let idx = firstMatchCol; idx < sample.length; idx++) {
        matchCols.push(idx);
      }
    } else {
      isLegacyTeamAB = true;
    }
  }

  const byWeek = new Map<number, WeekSchedule>();

  for (let index = startIndex; index < lines.length; index++) {
    const cols = splitCsvLine(lines[index]);
    if (cols.length < 2) continue;

    const weekRaw = cols[weekCol] ?? '';
    const weekMatch = weekRaw.match(/(\d+)/);
    const week = weekMatch ? Number.parseInt(weekMatch[1], 10) : Number.NaN;
    if (!Number.isInteger(week) || week <= 0) continue;

    if (isLegacyTeamAB) {
      const teamA = (cols[teamACol] ?? '').trim();
      const teamB = (cols[teamBCol] ?? '').trim();
      if (!teamA || !teamB || teamA.toLowerCase() === teamB.toLowerCase()) {
        continue;
      }
      const existing = byWeek.get(week) ?? {
        week,
        date: '',
        course: '',
        matchups: [],
      };
      existing.matchups.push({ teamA, teamB });
      byWeek.set(week, existing);
      continue;
    }

    const date = dateCol !== -1 ? (cols[dateCol] ?? '').trim() : '';
    const course = courseCol !== -1 ? (cols[courseCol] ?? '').trim() : '';
    const colIndices =
      matchCols.length > 0
        ? matchCols
        : Array.from({ length: Math.max(0, cols.length - 3) }, (_, i) => i + 3);

    const rowMatchups: ScheduleMatchup[] = [];
    for (const colIdx of colIndices) {
      if (colIdx >= cols.length) continue;
      const pair = parseScheduleMatchCell(cols[colIdx] ?? '');
      if (pair) {
        rowMatchups.push(pair);
      }
    }

    if (rowMatchups.length === 0 && !date && !course) {
      continue;
    }

    const existing = byWeek.get(week) ?? {
      week,
      date: '',
      course: '',
      matchups: [],
    };
    byWeek.set(week, {
      week,
      date: date || existing.date,
      course: course || existing.course,
      matchups: rowMatchups.length > 0 ? rowMatchups : existing.matchups,
    });
  }

  return Array.from(byWeek.values()).sort((a, b) => a.week - b.week);
}

function parseNumericCell(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatCompactWeekLabel(rawHeader: string, fallbackIndex: number): string {
  const trimmed = rawHeader.trim();
  if (!trimmed) return `W${fallbackIndex}`;
  const weekMatch = trimmed.match(/^(?:week|wk)\s*(\d+)$/i);
  if (weekMatch) return `W${weekMatch[1]}`;
  if (/^\d+$/.test(trimmed)) return `W${trimmed}`;
  return trimmed;
}

/**
 * Parses Points CSV rows with columns: Team, Points (Match Points), Total Points.
 */
export function parsePointsCsv(csvText: string): TeamStanding[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const hasHeader = firstCols.some(
    (c) =>
      c === 'team' ||
      c.includes('team') ||
      c === 'points' ||
      c.includes('point') ||
      c.includes('pts')
  );

  let teamCol = 0;
  let matchPtsCol = 1;
  let totalPtsCol = 2;

  if (hasHeader) {
    const foundTeam = firstCols.findIndex((c) => c === 'team' || c === 'team name');
    if (foundTeam !== -1) teamCol = foundTeam;

    const foundTotal = firstCols.findIndex(
      (c) => c.includes('total') && (c.includes('point') || c.includes('pts') || c === 'total')
    );
    const foundMatch = firstCols.findIndex(
      (c, idx) =>
        idx !== foundTotal &&
        (c === 'points' ||
          c === 'pts' ||
          c === 'match points' ||
          c === 'match pts' ||
          c === 'team points')
    );
    if (foundMatch !== -1) matchPtsCol = foundMatch;
    if (foundTotal !== -1) totalPtsCol = foundTotal;
  }

  const startIndex = hasHeader ? 1 : 0;
  const rows: TeamStanding[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const teamName = (cols[teamCol] ?? '').trim();
    if (!teamName) continue;

    const matchPts = parseNumericCell(cols[matchPtsCol] ?? '') ?? 0;
    const totalPts = parseNumericCell(cols[totalPtsCol] ?? '') ?? 0;

    rows.push({
      teamName,
      matchPoints: matchPts,
      totalPoints: totalPts,
    });
  }

  return rows;
}

/**
 * Parses Handicaps CSV rows:
 *   Col 1 = Player, Col 2 = Handicap, Col 3+ = weekly scores (e.g. Week 1, Week 2, ...)
 * Returns all players with their current handicap and last 3 recorded numeric scores.
 */
export function parseHandicapsCsv(csvText: string): PlayerHandicapEntry[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]);
  const firstColsLower = firstCols.map((c) => c.trim().toLowerCase().replace(/\s+/g, ' '));
  const hasHeader = firstColsLower.some(
    (c) =>
      c.includes('player') ||
      c === 'name' ||
      c.includes('handicap') ||
      c === 'hcp' ||
      c === 'hdcp' ||
      /^week\b|^wk\b/.test(c)
  );

  let playerCol = 0;
  let hcpCol = 1;

  if (hasHeader) {
    const foundPlayer = firstColsLower.findIndex(
      (c) => c === 'player' || c.includes('player') || c === 'name'
    );
    if (foundPlayer !== -1) playerCol = foundPlayer;

    const foundHcp = firstColsLower.findIndex(
      (c) => c.includes('handicap') || c === 'hcp' || c === 'hdcp'
    );
    if (foundHcp !== -1) hcpCol = foundHcp;
  }

  const maxColIndex = Math.max(
    firstCols.length,
    ...lines.map((l) => splitCsvLine(l).length)
  );
  const weekCols: Array<{ colIndex: number; weekLabel: string }> = [];
  for (let c = 0; c < maxColIndex; c++) {
    if (c === playerCol || c === hcpCol) continue;
    if (c < Math.max(playerCol, hcpCol)) continue;
    const rawHeader = hasHeader ? (firstCols[c] ?? '') : '';
    const fallbackNum = weekCols.length + 1;
    weekCols.push({
      colIndex: c,
      weekLabel: formatCompactWeekLabel(rawHeader, fallbackNum),
    });
  }

  const startIndex = hasHeader ? 1 : 0;
  const entries: PlayerHandicapEntry[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const playerName = (cols[playerCol] ?? '').trim();
    if (!playerName) continue;

    const handicap = parseNumericCell(cols[hcpCol] ?? '');
    const allScores: PlayerRecentScore[] = [];

    for (const wk of weekCols) {
      if (wk.colIndex >= cols.length) continue;
      const val = parseNumericCell(cols[wk.colIndex] ?? '');
      if (val !== null && val > 0) {
        allScores.push({
          weekLabel: wk.weekLabel,
          score: val,
        });
      }
    }

    entries.push({
      playerName,
      handicap,
      recentScores: allScores.slice(-3),
      sheetOrder: entries.length,
    });
  }

  return entries;
}

export interface LoadedLeagueData {
  teams: Team[];
  subs: Player[];
  week: number | null;
  playerStatuses: PlayerStatusRecord[];
  schedule: WeekSchedule[];
  standings: TeamStanding[];
  handicaps: PlayerHandicapEntry[];
  pointsSource: 'live' | 'unavailable';
  handicapsSource: 'live' | 'unavailable';
  statusSource: 'live' | 'local';
  source: 'live' | 'fallback';
}

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_cb=${Date.now()}`;
}

export function normalizeSheetUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export type ConfigSheetEntry =
  | { kind: 'gid'; gid: string }
  | { kind: 'url'; url: string };

export interface ParsedConfigEntries {
  admin?: ConfigSheetEntry;
  roster?: ConfigSheetEntry;
  subs?: ConfigSheetEntry;
  status?: ConfigSheetEntry;
  schedule?: ConfigSheetEntry;
  points?: ConfigSheetEntry;
  handicaps?: ConfigSheetEntry;
  update?: ConfigSheetEntry;
}

function extractGidValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) return trimmed;
  const gidParam = trimmed.match(/^gid=(\d+)$/i);
  if (gidParam) return gidParam[1];
  return null;
}

function tryExtractTemplateFromPubUrl(
  url: string
): { part1: string; part2: string } | null {
  const normalized = normalizeSheetUrl(url);
  const match = normalized.match(/^(.*?(?:\?|&)gid=)\d+(&.*)?$/i);
  if (match) {
    return {
      part1: match[1],
      part2: match[2] ?? '',
    };
  }
  return null;
}

function getDefaultConfigUrlTemplate(): { part1: string; part2: string } {
  return (
    tryExtractTemplateFromPubUrl(CONFIG_CSV_URL) ?? {
      part1: '',
      part2: '',
    }
  );
}

function extractTemplateFromPubUrl(url: string): { part1: string; part2: string } {
  return tryExtractTemplateFromPubUrl(url) ?? getDefaultConfigUrlTemplate();
}

export function buildSheetCsvUrlFromGid(
  gid: string,
  part1?: string,
  part2?: string
): string {
  const defaults = getDefaultConfigUrlTemplate();
  const resolvedPart1 = part1 ?? defaults.part1;
  const resolvedPart2 = part2 ?? defaults.part2;
  const cleanGid = gid.trim().replace(/^gid=/i, '');
  const normalizedPart1 = normalizeSheetUrl(resolvedPart1);
  if (!cleanGid || !normalizedPart1) return '';
  return `${normalizedPart1}${cleanGid}${resolvedPart2.trim()}`;
}

function resolveConfigEntryUrl(
  entry: ConfigSheetEntry | undefined,
  part1: string,
  part2: string
): string | undefined {
  if (!entry) return undefined;
  if (entry.kind === 'url') {
    return normalizeSheetUrl(entry.url) || undefined;
  }
  return buildSheetCsvUrlFromGid(entry.gid, part1, part2) || undefined;
}

/**
 * Parses URLs/Config CSV rows with columns: Key, URL/Gid (or URL Gid / URL)
 */
export function parseConfigCsvEntries(csvText: string): ParsedConfigEntries {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return {};

  const parsed: ParsedConfigEntries = {};
  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length < 2) return;

    const rawKey = cols[0].trim().toLowerCase();
    const rawVal = cols[1].trim();
    const rawValLower = rawVal.toLowerCase().replace(/\s+/g, ' ');
    if (
      index === 0 &&
      (rawKey === 'key' ||
        rawValLower === 'url' ||
        rawValLower === 'url gid' ||
        rawValLower === 'url/gid' ||
        rawValLower === 'url / gid' ||
        rawValLower === 'gid')
    ) {
      return;
    }

    if (!rawVal) return;

    const gid = extractGidValue(rawVal);
    const entry: ConfigSheetEntry = gid
      ? { kind: 'gid', gid }
      : { kind: 'url', url: normalizeSheetUrl(rawVal) };

    if (entry.kind === 'url' && !entry.url) return;

    if (rawKey === 'roster') parsed.roster = entry;
    else if (rawKey === 'subs' || rawKey === 'sub' || rawKey === 'substitutes') {
      parsed.subs = entry;
    } else if (rawKey === 'status' || rawKey === 'playerstatus') {
      parsed.status = entry;
    } else if (rawKey === 'schedule') parsed.schedule = entry;
    else if (rawKey === 'points' || rawKey === 'standings' || rawKey === 'teampoints') {
      parsed.points = entry;
    } else if (rawKey === 'handicaps' || rawKey === 'handicap' || rawKey === 'hcp') {
      parsed.handicaps = entry;
    } else if (rawKey === 'admin') parsed.admin = entry;
    else if (rawKey === 'update' || rawKey === 'script' || rawKey === 'export') {
      parsed.update = entry;
    }
  });

  return parsed;
}

/**
 * Parses Config CSV rows with columns: Key, URL/Gid (deriving part1 & part2 from the Admin URL when present, or CONFIG_CSV_URL otherwise).
 */
export function parseConfigCsv(
  csvText: string,
  urlTemplate?: { part1?: string | null; part2?: string | null }
): Partial<SheetEndpoints> {
  const entries = parseConfigCsvEntries(csvText);
  const adminUrlTemplate =
    !urlTemplate && entries.admin?.kind === 'url'
      ? tryExtractTemplateFromPubUrl(entries.admin.url)
      : null;
  const defaults = getDefaultConfigUrlTemplate();

  const part1 = urlTemplate?.part1
    ? normalizeSheetUrl(urlTemplate.part1)
    : adminUrlTemplate?.part1 ?? defaults.part1;
  const part2 =
    urlTemplate?.part2 !== undefined && urlTemplate?.part2 !== null
      ? urlTemplate.part2
      : urlTemplate?.part1
        ? ''
        : adminUrlTemplate?.part2 ?? defaults.part2;

  const resolved: Partial<SheetEndpoints> = {};
  const adminUrl = resolveConfigEntryUrl(entries.admin, part1, part2);
  const rosterUrl = resolveConfigEntryUrl(entries.roster, part1, part2);
  const subsUrl = resolveConfigEntryUrl(entries.subs, part1, part2);
  const statusUrl = resolveConfigEntryUrl(entries.status, part1, part2);
  const scheduleUrl = resolveConfigEntryUrl(entries.schedule, part1, part2);
  const pointsUrl = resolveConfigEntryUrl(entries.points, part1, part2);
  const handicapsUrl = resolveConfigEntryUrl(entries.handicaps, part1, part2);
  const updateUrl = resolveConfigEntryUrl(entries.update, part1, part2);

  if (adminUrl) resolved.adminUrl = adminUrl;
  if (rosterUrl) resolved.rosterUrl = rosterUrl;
  if (subsUrl) resolved.subsUrl = subsUrl;
  if (statusUrl) resolved.statusUrl = statusUrl;
  if (scheduleUrl) resolved.scheduleUrl = scheduleUrl;
  if (pointsUrl) resolved.pointsUrl = pointsUrl;
  if (handicapsUrl) resolved.handicapsUrl = handicapsUrl;
  if (updateUrl) resolved.updateUrl = updateUrl;

  return resolved;
}

async function loadSheetEndpointsAndAdminMeta(
  configCsvUrl: string = CONFIG_CSV_URL
): Promise<{
  endpoints: SheetEndpoints;
  adminMeta: ParsedAdminCsv | null;
  adminLive: boolean;
}> {
  if (!USE_LIVE_SHEETS || !configCsvUrl) {
    return { endpoints: activeEndpoints, adminMeta: null, adminLive: false };
  }

  let adminMeta: ParsedAdminCsv | null = null;
  let adminLive = false;

  try {
    const res = await fetch(withCacheBust(configCsvUrl), { cache: 'no-store' });
    if (res.ok) {
      const entries = parseConfigCsvEntries(await res.text());
      const adminUrlTemplate =
        entries.admin?.kind === 'url'
          ? tryExtractTemplateFromPubUrl(entries.admin.url)
          : null;
      const bootstrapTemplate =
        adminUrlTemplate ?? extractTemplateFromPubUrl(configCsvUrl);
      const needsAdminSheetTemplate =
        !adminUrlTemplate &&
        Object.values(entries).some((entry) => entry?.kind === 'gid');

      if (needsAdminSheetTemplate && entries.admin) {
        const bootstrapAdminUrl = resolveConfigEntryUrl(
          entries.admin,
          bootstrapTemplate.part1,
          bootstrapTemplate.part2
        );
        if (bootstrapAdminUrl) {
          try {
            const adminRes = await fetch(withCacheBust(bootstrapAdminUrl), {
              cache: 'no-store',
            });
            if (adminRes.ok) {
              adminMeta = parseAdminCsv(await adminRes.text());
              adminLive = true;
            }
          } catch {
            // keep fallback template
          }
        }
      }

      const part1 = adminUrlTemplate
        ? adminUrlTemplate.part1
        : adminMeta?.urlKeyPart1
          ? normalizeSheetUrl(adminMeta.urlKeyPart1)
          : bootstrapTemplate.part1;
      const part2 = adminUrlTemplate
        ? adminUrlTemplate.part2
        : adminMeta?.urlKeyPart2 !== null && adminMeta?.urlKeyPart2 !== undefined
          ? adminMeta.urlKeyPart2
          : adminMeta?.urlKeyPart1
            ? ''
            : bootstrapTemplate.part2;

      const overrides: Partial<SheetEndpoints> = {};
      const adminUrl = resolveConfigEntryUrl(entries.admin, part1, part2);
      const rosterUrl = resolveConfigEntryUrl(entries.roster, part1, part2);
      const subsUrl = resolveConfigEntryUrl(entries.subs, part1, part2);
      const statusUrl = resolveConfigEntryUrl(entries.status, part1, part2);
      const scheduleUrl = resolveConfigEntryUrl(entries.schedule, part1, part2);
      const pointsUrl = resolveConfigEntryUrl(entries.points, part1, part2);
      const handicapsUrl = resolveConfigEntryUrl(entries.handicaps, part1, part2);
      const updateUrl = resolveConfigEntryUrl(entries.update, part1, part2);

      if (adminUrl) overrides.adminUrl = adminUrl;
      if (rosterUrl) overrides.rosterUrl = rosterUrl;
      if (subsUrl) overrides.subsUrl = subsUrl;
      if (statusUrl) overrides.statusUrl = statusUrl;
      if (scheduleUrl) overrides.scheduleUrl = scheduleUrl;
      if (pointsUrl) overrides.pointsUrl = pointsUrl;
      if (handicapsUrl) overrides.handicapsUrl = handicapsUrl;
      if (updateUrl) overrides.updateUrl = updateUrl;

      if (Object.keys(overrides).length > 0) {
        activeEndpoints = {
          ...createEmptyEndpoints(),
          ...overrides,
        };
      }
    }
  } catch {
    // keep current activeEndpoints
  }

  return { endpoints: activeEndpoints, adminMeta, adminLive };
}

export async function loadSheetEndpoints(
  configCsvUrl: string = CONFIG_CSV_URL
): Promise<SheetEndpoints> {
  const { endpoints } = await loadSheetEndpointsAndAdminMeta(configCsvUrl);
  return endpoints;
}

export async function loadLeagueData(): Promise<LoadedLeagueData> {
  if (!USE_LIVE_SHEETS || !CONFIG_CSV_URL) {
    return {
      teams: [],
      subs: [],
      week: null,
      playerStatuses: [],
      schedule: [],
      standings: [],
      handicaps: [],
      pointsSource: 'unavailable',
      handicapsSource: 'unavailable',
      statusSource: 'local',
      source: 'fallback',
    };
  }

  const {
    endpoints,
    adminMeta: preloadedAdminMeta,
    adminLive: preloadedAdminLive,
  } = await loadSheetEndpointsAndAdminMeta(CONFIG_CSV_URL);

  const fetchRoster = async (): Promise<{ teams: Team[]; live: boolean }> => {
    try {
      if (endpoints.rosterUrl) {
        const res = await fetch(withCacheBust(endpoints.rosterUrl), { cache: 'no-store' });
        if (res.ok) {
          const parsed = parseRosterCsv(await res.text());
          if (parsed.length > 0) {
            return { teams: parsed, live: true };
          }
        }
      }
    } catch {
      // keep empty
    }
    return { teams: [], live: false };
  };

  const fetchSubs = async (): Promise<{ subs: Player[]; live: boolean }> => {
    try {
      if (endpoints.subsUrl) {
        const res = await fetch(withCacheBust(endpoints.subsUrl), { cache: 'no-store' });
        if (res.ok) {
          const parsed = parseSubsCsv(await res.text());
          if (parsed.length > 0) {
            return { subs: parsed, live: true };
          }
        }
      }
    } catch {
      // keep empty
    }
    return { subs: [], live: false };
  };

  const fetchPlayerStatusCsv = async (): Promise<{
    csvText: string | null;
    live: boolean;
  }> => {
    try {
      if (endpoints.statusUrl) {
        const res = await fetch(withCacheBust(endpoints.statusUrl), { cache: 'no-store' });
        if (res.ok) {
          return { csvText: await res.text(), live: true };
        }
      }
    } catch {
      // keep empty
    }
    return { csvText: null, live: false };
  };

  const fetchSchedule = async (): Promise<{
    schedule: WeekSchedule[];
    live: boolean;
  }> => {
    try {
      if (endpoints.scheduleUrl) {
        const res = await fetch(withCacheBust(endpoints.scheduleUrl), {
          cache: 'no-store',
        });
        if (res.ok) {
          return { schedule: parseScheduleCsv(await res.text()), live: true };
        }
      }
    } catch {
      // keep empty
    }
    return { schedule: [], live: false };
  };

  const fetchAdminMeta = async (): Promise<{
    meta: ParsedAdminCsv | null;
    live: boolean;
  }> => {
    if (preloadedAdminLive) {
      return { meta: preloadedAdminMeta, live: true };
    }
    try {
      if (endpoints.adminUrl) {
        const res = await fetch(withCacheBust(endpoints.adminUrl), { cache: 'no-store' });
        if (res.ok) {
          return { meta: parseAdminCsv(await res.text()), live: true };
        }
      }
    } catch {
      // keep null
    }
    return { meta: null, live: false };
  };

  const fetchPoints = async (): Promise<{
    standings: TeamStanding[];
    live: boolean;
  }> => {
    try {
      if (endpoints.pointsUrl) {
        const res = await fetch(withCacheBust(endpoints.pointsUrl), { cache: 'no-store' });
        if (res.ok) {
          return { standings: parsePointsCsv(await res.text()), live: true };
        }
      }
    } catch {
      // keep empty
    }
    return { standings: [], live: false };
  };

  const fetchHandicaps = async (): Promise<{
    handicaps: PlayerHandicapEntry[];
    live: boolean;
  }> => {
    try {
      if (endpoints.handicapsUrl) {
        const res = await fetch(withCacheBust(endpoints.handicapsUrl), {
          cache: 'no-store',
        });
        if (res.ok) {
          return { handicaps: parseHandicapsCsv(await res.text()), live: true };
        }
      }
    } catch {
      // keep empty
    }
    return { handicaps: [], live: false };
  };

  const [
    rosterRes,
    subsRes,
    adminRes,
    statusRes,
    scheduleRes,
    pointsRes,
    handicapsRes,
  ] = await Promise.all([
    fetchRoster(),
    fetchSubs(),
    fetchAdminMeta(),
    fetchPlayerStatusCsv(),
    fetchSchedule(),
    fetchPoints(),
    fetchHandicaps(),
  ]);

  const currentWeek = adminRes.meta?.week ?? null;
  const weekLive = adminRes.live && currentWeek !== null;

  const teamByPlayerName = new Map<string, string>();
  for (const team of rosterRes.teams) {
    for (const p of team.players) {
      teamByPlayerName.set(p.name.toLowerCase(), team.name);
    }
  }
  const subNameSet = new Set(subsRes.subs.map((s) => s.name.toLowerCase()));

  const playerStatuses = statusRes.csvText
    ? parsePlayerStatusCsv(statusRes.csvText, currentWeek).map((rec) => {
        if (rec.teamName) return rec;
        const lower = rec.playerName.toLowerCase();
        const matchedTeam = teamByPlayerName.get(lower);
        if (matchedTeam) {
          return { ...rec, role: 'player' as const, teamName: matchedTeam };
        }
        if (subNameSet.has(lower)) {
          return { ...rec, role: 'sub' as const, teamName: 'Sub' };
        }
        return rec;
      })
    : [];

  return {
    teams: rosterRes.teams,
    subs: subsRes.subs,
    week: currentWeek,
    playerStatuses,
    schedule: scheduleRes.schedule,
    standings: pointsRes.standings,
    handicaps: handicapsRes.handicaps,
    pointsSource: pointsRes.live ? 'live' : 'unavailable',
    handicapsSource: handicapsRes.live ? 'live' : 'unavailable',
    statusSource: statusRes.live ? 'live' : 'local',
    source:
      rosterRes.live ||
      subsRes.live ||
      weekLive ||
      scheduleRes.live ||
      pointsRes.live ||
      handicapsRes.live
        ? 'live'
        : 'fallback',
  };
}

export function buildExportCsv(payload: ExportPayload): string {
  const header =
    'Week,Course,SubmittedBy,TeamName,Team,Player,IsSub,Handicap,H1,H2,H3,H4,H5,H6,H7,H8,H9,AdjGrossTotal,MatchPoints';
  const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const body = payload.rows.map((row) =>
    [
      payload.week ?? '',
      esc(payload.course),
      esc(payload.submittedBy),
      esc(row.teamName),
      row.team,
      esc(row.playerName),
      row.isSub ? 'true' : 'false',
      row.handicap,
      ...row.scores,
      row.adjGrossTotal,
      row.matchPoints,
    ].join(',')
  );
  return [header, ...body].join('\n');
}

export interface ExportResult {
  ok: boolean;
  mode: 'remote' | 'csv';
  message: string;
}

export async function exportCompletedRounds(payload: ExportPayload): Promise<ExportResult> {
  const { rows } = payload;
  if (rows.length === 0) {
    return {
      ok: false,
      mode: 'csv',
      message: 'No completed player rounds to export.',
    };
  }

  let updateUrl = activeEndpoints.updateUrl;
  if (USE_LIVE_SHEETS && !updateUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    updateUrl = activeEndpoints.updateUrl;
  }

  if (USE_LIVE_SHEETS && updateUrl) {
    try {
      await postAppsScriptJson(updateUrl, payload, 'Export service');
      return {
        ok: true,
        mode: 'remote',
        message: `Exported ${rows.length} player round${rows.length === 1 ? '' : 's'}.`,
      };
    } catch (error) {
      return {
        ok: false,
        mode: 'remote',
        message:
          error instanceof Error
            ? `Live export failed: ${error.message}`
            : 'Live export failed.',
      };
    }
  }

  // Fallback CSV export download when updateUrl is unset or USE_LIVE_SHEETS is false
  const csv = buildExportCsv(payload);
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `monday-league-week-${payload.week ?? 'round'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return {
    ok: true,
    mode: 'csv',
    message: `Downloaded CSV export for ${rows.length} player round${rows.length === 1 ? '' : 's'}.`,
  };
}

export interface SheetUpdateResult {
  ok: boolean;
  mode: 'remote' | 'local';
  message: string;
}

async function postSheetUpdateAction(
  payload: unknown,
  successMessage: string,
  errorPrefix: string,
  serviceLabel: string
): Promise<SheetUpdateResult> {
  let updateUrl = activeEndpoints.updateUrl;
  if (USE_LIVE_SHEETS && !updateUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    updateUrl = activeEndpoints.updateUrl;
  }

  if (USE_LIVE_SHEETS) {
    if (!updateUrl) {
      return {
        ok: false,
        mode: 'remote',
        message: `${errorPrefix}: Update URL is not configured in the Config sheet.`,
      };
    }

    try {
      await postAppsScriptJson(updateUrl, payload, serviceLabel);
      return {
        ok: true,
        mode: 'remote',
        message: successMessage,
      };
    } catch (error) {
      return {
        ok: false,
        mode: 'remote',
        message:
          error instanceof Error ? `${errorPrefix}: ${error.message}` : `${errorPrefix}.`,
      };
    }
  }

  return {
    ok: true,
    mode: 'local',
    message: successMessage,
  };
}

export async function savePlayerStatusToSheet(
  payload: PlayerStatusExportPayload
): Promise<SheetUpdateResult> {
  const statusWord = payload.status === 'absent' ? 'Absent' : 'Playing';
  const weekText = payload.week !== null ? `Week ${payload.week}` : 'current week';
  return postSheetUpdateAction(
    payload,
    `Saved ${payload.playerName} as ${statusWord} for ${weekText} to Google Sheets.`,
    'Failed to update Google Sheets status',
    'Status service'
  );
}

export interface ParsedAdminCsv {
  password: string | null;
  week: number | null;
  urlKeyPart1: string | null;
  urlKeyPart2: string | null;
}

/**
 * Parses Admin CSV rows containing columns such as "Password", "Week", "URL Key Part 1", and "URL Key Part 2".
 */
export function parseAdminCsv(csvText: string): ParsedAdminCsv {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { password: null, week: null, urlKeyPart1: null, urlKeyPart2: null };
  }

  const firstCols = splitCsvLine(lines[0]).map((col) =>
    col.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const matchedPasswordCol = firstCols.findIndex((col) => col === 'password');
  let matchedWeekCol = firstCols.findIndex((col) => col === 'week');
  if (matchedWeekCol === -1) {
    matchedWeekCol = firstCols.findIndex(
      (col) => col === 'current week' || /\bweek\b/.test(col)
    );
  }
  let matchedPart1Col = firstCols.findIndex((col) => col === 'url key part 1');
  if (matchedPart1Col === -1) {
    matchedPart1Col = firstCols.findIndex(
      (col) =>
        col === 'url part 1' ||
        col === 'key part 1' ||
        (col.includes('part 1') && (col.includes('url') || col.includes('key')))
    );
  }
  let matchedPart2Col = firstCols.findIndex((col) => col === 'url key part 2');
  if (matchedPart2Col === -1) {
    matchedPart2Col = firstCols.findIndex(
      (col) =>
        col === 'url part 2' ||
        col === 'key part 2' ||
        (col.includes('part 2') && (col.includes('url') || col.includes('key')))
    );
  }

  const hasHeader =
    matchedPasswordCol !== -1 ||
    matchedWeekCol !== -1 ||
    matchedPart1Col !== -1 ||
    matchedPart2Col !== -1;
  const passwordColIdx = matchedPasswordCol !== -1 ? matchedPasswordCol : hasHeader ? -1 : 0;
  const startRow = hasHeader ? 1 : 0;

  let password: string | null = null;
  let week: number | null = null;
  let urlKeyPart1: string | null = null;
  let urlKeyPart2: string | null = null;

  for (let i = startRow; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);

    if (password === null && passwordColIdx !== -1) {
      const val = (cols[passwordColIdx] ?? '').trim();
      if (val) {
        password = val;
      }
    }

    if (week === null && matchedWeekCol !== -1) {
      const rawWeek = (cols[matchedWeekCol] ?? '').trim();
      if (rawWeek) {
        const match = rawWeek.match(/(\d+)/);
        if (match) {
          const parsed = Number.parseInt(match[1], 10);
          if (Number.isInteger(parsed) && parsed > 0) {
            week = parsed;
          }
        }
      }
    }

    if (urlKeyPart1 === null && matchedPart1Col !== -1) {
      const val = (cols[matchedPart1Col] ?? '').trim();
      if (val) {
        urlKeyPart1 = val;
      }
    }

    if (urlKeyPart2 === null && matchedPart2Col !== -1) {
      const val = (cols[matchedPart2Col] ?? '').trim();
      if (val) {
        urlKeyPart2 = val;
      }
    }

    if (
      (passwordColIdx === -1 || password !== null) &&
      (matchedWeekCol === -1 || week !== null) &&
      (matchedPart1Col === -1 || urlKeyPart1 !== null) &&
      (matchedPart2Col === -1 || urlKeyPart2 !== null)
    ) {
      break;
    }
  }

  return { password, week, urlKeyPart1, urlKeyPart2 };
}

/**
 * Parses Admin CSV rows with column header "Password" and password in the row below.
 */
export function parseAdminPasswordCsv(csvText: string): string | null {
  return parseAdminCsv(csvText).password;
}

/**
 * Parses current week from Admin CSV "Week" column (e.g. "6" or "Week 6").
 */
export function parseAdminWeekCsv(csvText: string): number | null {
  return parseAdminCsv(csvText).week;
}

export interface AdminVerifyResult {
  ok: boolean;
  message?: string;
}

export async function verifyAdminPassword(
  enteredPassword: string,
  adminCsvUrl?: string
): Promise<AdminVerifyResult> {
  const trimmed = enteredPassword.trim();
  if (!trimmed) {
    return { ok: false, message: 'Please enter the admin password.' };
  }

  let resolvedUrl = adminCsvUrl ?? activeEndpoints.adminUrl;
  if (!resolvedUrl && USE_LIVE_SHEETS && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    resolvedUrl = activeEndpoints.adminUrl;
  }

  if (!USE_LIVE_SHEETS || !resolvedUrl) {
    return { ok: false, message: 'Admin sheet URL is not configured in the Config sheet.' };
  }

  try {
    const res = await fetch(withCacheBust(resolvedUrl), { cache: 'no-store' });
    if (!res.ok) {
      return {
        ok: false,
        message: `Could not reach Admin sheet (status ${res.status}).`,
      };
    }
    const expected = parseAdminPasswordCsv(await res.text());
    if (!expected) {
      return {
        ok: false,
        message: 'No password found in the Admin Google Sheet.',
      };
    }
    if (trimmed !== expected) {
      return {
        ok: false,
        message: 'Incorrect admin password.',
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Unable to verify password: ${err.message}`
          : 'Unable to verify password.',
    };
  }
}

async function postAppsScriptJson<T = Record<string, unknown>>(
  url: string,
  payload: unknown,
  serviceLabel: string
): Promise<T | null> {
  // Google Apps Script Web Apps do not include CORS headers on OPTIONS preflight,
  // so use text/plain (CORS-safelisted) with JSON string payload so e.postData.contents works cleanly.
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`${serviceLabel} responded with status ${response.status}`);
  }

  const responseText = await response.text();
  if (responseText) {
    try {
      const parsed = JSON.parse(responseText) as {
        ok?: boolean;
        status?: string;
        action?: string;
        rowsAdded?: number;
        error?: string;
        message?: string;
      } & T;
      if (parsed && (parsed.ok === false || parsed.status === 'error')) {
        throw new Error(
          parsed.error || parsed.message || `${serviceLabel} returned an error.`
        );
      }
      const sentAction =
        payload && typeof payload === 'object' && 'action' in payload
          ? String((payload as { action?: unknown }).action || '')
          : '';
      if (
        sentAction &&
        parsed &&
        typeof parsed.rowsAdded === 'number' &&
        parsed.rowsAdded === 0 &&
        parsed.action !== sentAction
      ) {
        throw new Error(
          `Your Google Apps Script (Code.gs) does not support "${sentAction}" yet.`
        );
      }
      return parsed;
    } catch (parseErr) {
      if (!(parseErr instanceof SyntaxError)) {
        throw parseErr;
      }
    }
  }
  return null;
}

export async function saveCurrentWeekToSheet(
  week: number
): Promise<SheetUpdateResult> {
  const payload: AdminWeekExportPayload = {
    action: 'setCurrentWeek',
    week,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Updated current week to Week ${week}.`,
    'Failed to update week',
    'Admin service'
  );
}

export async function addRosterPlayerToSheet(
  input: Omit<AdminAddPlayerPayload, 'action' | 'updatedAt'>
): Promise<SheetUpdateResult> {
  const payload: AdminAddPlayerPayload = {
    action: 'addRosterPlayer',
    ...input,
    updatedAt: new Date().toISOString(),
  };
  const removedList = input.removePlayerNames?.filter(Boolean) ?? [];
  const successMessage =
    removedList.length > 0
      ? `Added ${payload.playerName} (Hcp ${payload.handicap}) to ${payload.teamName} and removed ${removedList.join(', ')}.`
      : `Added ${payload.playerName} (Hcp ${payload.handicap}) to ${payload.teamName}.`;
  return postSheetUpdateAction(
    payload,
    successMessage,
    'Failed to update roster',
    'Admin service'
  );
}

export async function addSubPlayerToSheet(
  input: Omit<AdminAddSubPayload, 'action' | 'updatedAt'>
): Promise<SheetUpdateResult> {
  const payload: AdminAddSubPayload = {
    action: 'addSubPlayer',
    ...input,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Added substitute ${payload.playerName} (Hcp ${payload.handicap}).`,
    'Failed to add substitute',
    'Admin service'
  );
}

export async function removeSubPlayerFromSheet(
  playerName: string
): Promise<SheetUpdateResult> {
  const cleanName = playerName.trim();
  const payload: AdminRemoveSubPayload = {
    action: 'removeSubPlayer',
    playerName: cleanName,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Removed substitute ${cleanName}.`,
    'Failed to remove substitute',
    'Admin service'
  );
}

export interface AdminWeekDataResult {
  ok: boolean;
  mode: 'remote' | 'local';
  week: number;
  playerScores: AdminPlayerScoreEntry[];
  teamPoints: AdminTeamPointsEntry[];
  message?: string;
}

export async function loadAdminWeekData(week: number): Promise<AdminWeekDataResult> {
  if (!USE_LIVE_SHEETS) {
    return { ok: true, mode: 'local', week, playerScores: [], teamPoints: [] };
  }

  let updateUrl = activeEndpoints.updateUrl;
  if (!updateUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    updateUrl = activeEndpoints.updateUrl;
  }

  if (!updateUrl) {
    return {
      ok: false,
      mode: 'remote',
      week,
      playerScores: [],
      teamPoints: [],
      message: 'Failed to load week data: Update URL is not configured in the Config sheet.',
    };
  }

  const payload: AdminGetWeekDataPayload = {
    action: 'getWeekData',
    week,
  };

  try {
    const parsed = await postAppsScriptJson<{
      scores?: Array<Partial<AdminPlayerScoreEntry>>;
      teamPoints?: Array<Partial<AdminTeamPointsEntry>>;
    }>(updateUrl, payload, 'Admin service');

    const playerScores: AdminPlayerScoreEntry[] = [];
    if (Array.isArray(parsed?.scores)) {
      for (const row of parsed.scores) {
        const teamName = String(row.teamName || '').trim();
        const playerName = String(row.playerName || '').trim();
        const adjGrossTotal = Number(row.adjGrossTotal);
        if (!teamName || !playerName || !Number.isFinite(adjGrossTotal)) continue;
        playerScores.push({
          week: typeof row.week === 'number' && row.week > 0 ? row.week : week,
          teamName,
          playerName,
          adjGrossTotal,
          totalPoints:
            typeof row.totalPoints === 'number' && Number.isFinite(row.totalPoints)
              ? row.totalPoints
              : null,
          teamPoints:
            typeof row.teamPoints === 'number' && Number.isFinite(row.teamPoints)
              ? row.teamPoints
              : null,
        });
      }
    }

    const teamPoints: AdminTeamPointsEntry[] = [];
    if (Array.isArray(parsed?.teamPoints)) {
      for (const row of parsed.teamPoints) {
        const teamName = String(row.teamName || '').trim();
        const tp = Number(row.teamPoints);
        const tot = Number(row.totalPoints);
        if (!teamName || !Number.isFinite(tp) || !Number.isFinite(tot)) continue;
        teamPoints.push({
          week: typeof row.week === 'number' && row.week > 0 ? row.week : week,
          teamName,
          teamPoints: tp,
          totalPoints: tot,
        });
      }
    } else if (playerScores.length > 0) {
      const seenTeams = new Set<string>();
      for (const row of playerScores) {
        const key = row.teamName.toLowerCase();
        if (seenTeams.has(key)) continue;
        if (row.teamPoints !== null && row.totalPoints !== null) {
          seenTeams.add(key);
          teamPoints.push({
            week: row.week,
            teamName: row.teamName,
            teamPoints: row.teamPoints,
            totalPoints: row.totalPoints,
          });
        }
      }
    }

    return {
      ok: true,
      mode: 'remote',
      week,
      playerScores,
      teamPoints,
    };
  } catch (error) {
    return {
      ok: false,
      mode: 'remote',
      week,
      playerScores: [],
      teamPoints: [],
      message:
        error instanceof Error
          ? `Failed to load Week ${week} data: ${error.message}`
          : `Failed to load Week ${week} data.`,
    };
  }
}

export async function saveAdminPlayerScoreToSheet(
  input: Omit<AdminUpsertScorePayload, 'action' | 'updatedAt'>
): Promise<SheetUpdateResult> {
  const payload: AdminUpsertScorePayload = {
    action: 'upsertPlayerScore',
    ...input,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Saved score ${payload.adjGrossTotal} for ${payload.playerName} (${payload.teamName}) in Week ${payload.week}.`,
    'Failed to save player score',
    'Admin service'
  );
}

export async function saveAdminTeamPointsToSheet(
  input: Omit<AdminUpdateTeamPointsPayload, 'action' | 'updatedAt'>
): Promise<SheetUpdateResult> {
  const payload: AdminUpdateTeamPointsPayload = {
    action: 'updateTeamPoints',
    ...input,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Updated ${payload.teamName} for Week ${payload.week} (Team Points: ${payload.teamPoints}, Total Points: ${payload.totalPoints}).`,
    'Failed to update team points',
    'Admin service'
  );
}

export async function saveWeekScheduleToSheet(
  week: number,
  matchups: ScheduleMatchup[],
  options?: { date?: string; course?: string }
): Promise<SheetUpdateResult> {
  const date = options?.date?.trim() ?? '';
  const course = options?.course?.trim() ?? '';
  const payload: AdminUpdateSchedulePayload = {
    action: 'updateWeekSchedule',
    week,
    date,
    course,
    matchups,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Updated Week ${week} schedule (${matchups.length} match${matchups.length === 1 ? '' : 'es'}).`,
    'Failed to update schedule matchups',
    'Admin service'
  );
}

