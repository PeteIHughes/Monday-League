import type { Course, ExportRow, Player, Team } from '../types/league';

/**
 * Toggle live Google Sheets CSV fetching vs local mock fallback data.
 * Set to false for purely offline/local testing.
 */
export const USE_LIVE_SHEETS = true;

const env =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
    : {};

export const ROSTER_CSV_URL = env.VITE_ROSTER_CSV_URL ?? '';
export const SUBS_CSV_URL = env.VITE_SUBS_CSV_URL ?? '';
export const SCORES_EXPORT_URL = env.VITE_SCORES_EXPORT_URL ?? '';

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

export const TMSFIXED: Team[] = [
  { id: 't1', name: 'Team 1', players: [{ name: 'Pete H', handicap: 2 }, { name: 'Mark T', handicap: 9 }] },
  { id: 't2', name: 'Team 2', players: [{ name: 'John S', handicap: 11 }, { name: 'Tom W', handicap: 10 }] },
  { id: 't3', name: 'Team 3', players: [{ name: 'Jim B', handicap: 10 }, { name: 'James L', handicap: 17 }] },
  { id: 't4', name: 'Team 4', players: [{ name: 'Tony F', handicap: 14 }, { name: 'Bruce C', handicap: 3 }] },
  { id: 't5', name: 'Team 5', players: [{ name: 'Colin', handicap: 8 }, { name: 'Gene', handicap: 14 }] },
  { id: 't6', name: 'Team 6', players: [{ name: 'Tom K', handicap: 8 }, { name: 'Matt G', handicap: 15 }] },
  { id: 't7', name: 'Team 7', players: [{ name: 'Bob', handicap: 14 }, { name: 'Doug', handicap: 14 }] },
  { id: 't8', name: 'Team 8', players: [{ name: 'Dick', handicap: 11 }, { name: 'Penny', handicap: 11 }] },
];

export const SUBSFIXED: Player[] = [
  { name: 'Yvonne', handicap: 5 },
  { name: 'Phil', handicap: 6 },
  { name: 'Matt K', handicap: 16 },
  { name: 'Ed Held', handicap: 8 },
  { name: 'Mark W', handicap: 18 },
  { name: 'Chris', handicap: 36 },
];

export const WEEKS = Array.from({ length: 16 }, (_, i) => i + 1);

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
 * Parses Roster CSV rows with columns: TeamId, TeamName, PlayerName, Handicap
 */
export function parseRosterCsv(csvText: string): Team[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const grouped = new Map<string, { id: string; name: string; players: Player[] }>();

  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length < 4) return;
    const [teamId, teamName, playerName, hcpRaw] = cols;

    // Skip header row
    if (
      index === 0 &&
      (teamId.toLowerCase().includes('teamid') || hcpRaw.toLowerCase().includes('handicap'))
    ) {
      return;
    }

    const handicap = Number.parseInt(hcpRaw, 10);
    if (!teamId || !playerName || Number.isNaN(handicap)) return;

    const existing = grouped.get(teamId) ?? {
      id: teamId,
      name: teamName || teamId,
      players: [],
    };
    existing.players.push({ name: playerName, handicap });
    grouped.set(teamId, existing);
  });

  const teams: Team[] = [];
  for (const entry of grouped.values()) {
    if (entry.players.length >= 2) {
      teams.push({
        id: entry.id,
        name: entry.name,
        players: [entry.players[0], entry.players[1]],
      });
    }
  }
  return teams;
}

/**
 * Parses Substitutes CSV rows with columns: PlayerName, Handicap
 */
export function parseSubsCsv(csvText: string): Player[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const subs: Player[] = [];
  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length < 2) return;
    const [playerName, hcpRaw] = cols;

    if (
      index === 0 &&
      (playerName.toLowerCase().includes('player') || hcpRaw.toLowerCase().includes('handicap'))
    ) {
      return;
    }

    const handicap = Number.parseInt(hcpRaw, 10);
    if (!playerName || Number.isNaN(handicap)) return;
    subs.push({ name: playerName, handicap });
  });

  return subs;
}

export interface LoadedLeagueData {
  teams: Team[];
  subs: Player[];
  source: 'live' | 'fallback';
}

export async function loadLeagueData(): Promise<LoadedLeagueData> {
  if (!USE_LIVE_SHEETS || (!ROSTER_CSV_URL && !SUBS_CSV_URL)) {
    return {
      teams: TMSFIXED,
      subs: SUBSFIXED,
      source: 'fallback',
    };
  }

  let teams = TMSFIXED;
  let subs = SUBSFIXED;
  let usedLive = false;

  try {
    if (ROSTER_CSV_URL) {
      const res = await fetch(ROSTER_CSV_URL);
      if (res.ok) {
        const parsed = parseRosterCsv(await res.text());
        if (parsed.length > 0) {
          teams = parsed;
          usedLive = true;
        }
      }
    }
  } catch {
    teams = TMSFIXED;
  }

  try {
    if (SUBS_CSV_URL) {
      const res = await fetch(SUBS_CSV_URL);
      if (res.ok) {
        const parsed = parseSubsCsv(await res.text());
        if (parsed.length > 0) {
          subs = parsed;
          usedLive = true;
        }
      }
    }
  } catch {
    subs = SUBSFIXED;
  }

  return {
    teams,
    subs,
    source: usedLive ? 'live' : 'fallback',
  };
}

export function buildExportCsv(rows: ExportRow[]): string {
  const header = 'Date/Time,Week,Player,Score (Gross),Adj (Adjusted)';
  const body = rows.map((row) => {
    const safePlayer = `"${row.player.replace(/"/g, '""')}"`;
    return `${row.dateTime},${row.week},${safePlayer},${row.scoreGross},${row.adj}`;
  });
  return [header, ...body].join('\n');
}

export interface ExportResult {
  ok: boolean;
  mode: 'remote' | 'csv';
  message: string;
}

export async function exportCompletedRounds(rows: ExportRow[]): Promise<ExportResult> {
  if (rows.length === 0) {
    return {
      ok: false,
      mode: 'csv',
      message: 'No completed player rounds to export.',
    };
  }

  if (USE_LIVE_SHEETS && SCORES_EXPORT_URL) {
    try {
      const response = await fetch(SCORES_EXPORT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          records: rows.map((r) => ({
            'Date/Time': r.dateTime,
            Week: r.week,
            Player: r.player,
            'Score (Gross)': r.scoreGross,
            'Adj (Adjusted)': r.adj,
          })),
        }),
      });

      if (!response.ok) {
        throw new Error(`Export service responded with status ${response.status}`);
      }

      return {
        ok: true,
        mode: 'remote',
        message: `Exported ${rows.length} player round${rows.length === 1 ? '' : 's'} to league scores service.`,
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

  // Fallback CSV export download when SCORES_EXPORT_URL is unset or USE_LIVE_SHEETS is false
  const csv = buildExportCsv(rows);
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `monday-league-week-${rows[0].week}.csv`;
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
