import type {
  AdminAddPlayerPayload,
  AdminAddSubPayload,
  AdminDarkModeExportPayload,
  AdminGetWeekDataPayload,
  AdminPlayerScoreEntry,
  AdminRemoveSubPayload,
  AdminSendWeeklyEmailPayload,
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
  UpdateContactInfoPayload,
  UpdatePreferencesPayload,
  UserContactEntry,
  UserPreferenceEntry,
  UserRoleEntry,
  WeekSchedule,
} from '../types/league';
import {
  DEFAULT_USER_PREFERENCES,
  formatDarkModeForSheet,
  formatEntryPageForSheet,
  parseCommunicationMethod,
  parseDarkModeValue,
  parseEntryPage,
  type CommunicationMethod,
  type DefaultEntryPage,
} from '../utils/preferences';
import { formatTeamLabel } from '../utils/uiHelpers';

export const CONFIG_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTXJJTNRWFaGVvx9tXVwagTVoMDfkbjboKwkPm-zMqxl8DsROa8EEXcIIv9ZpIyKgV3EDFDD3Jnsyqa/pub?gid=444273766&single=true&output=csv';

export interface SheetEndpoints {
  absencesUrl: string;
  scheduleUrl: string;
  coursesUrl: string;
  pointsUrl: string;
  handicapsUrl: string;
  adminUrl: string;
  playersUrl: string;
  updateUrl: string;
}

function createEmptyEndpoints(): SheetEndpoints {
  return {
    absencesUrl: '',
    scheduleUrl: '',
    coursesUrl: '',
    pointsUrl: '',
    handicapsUrl: '',
    adminUrl: '',
    playersUrl: '',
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

function slugifyCourseId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function deriveStrokeIndexFromDisplay(strokeIndexDisp: number[]): number[] {
  const ranked = strokeIndexDisp
    .map((val, idx) => ({ val, idx }))
    .sort((a, b) => (a.val !== b.val ? a.val - b.val : a.idx - b.idx));
  const result = new Array<number>(strokeIndexDisp.length);
  ranked.forEach((entry, rankIdx) => {
    result[entry.idx] = rankIdx + 1;
  });
  return result;
}

/**
 * Parses Courses CSV rows in matrix format:
 * Course, Type, 1, 2, 3, 4, 5, 6, 7, 8, 9
 * Supports 2 rows per course (`Par` and `SI Disp`, computing 1-9 `strokeIndex` automatically)
 * as well as an optional explicit `SI` row.
 */
export function parseCoursesCsv(csvText: string): Course[] {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const firstTypeCandidate = firstCols[1] ?? '';
  const looksLikeDataRow =
    firstTypeCandidate === 'par' ||
    firstTypeCandidate === 'pars' ||
    firstTypeCandidate === 'si' ||
    firstTypeCandidate === 'si disp' ||
    firstTypeCandidate === 'si display' ||
    firstTypeCandidate === 'stroke index' ||
    firstTypeCandidate === 'stroke index disp';

  const hasHeader = !looksLikeDataRow;
  let courseCol = 0;
  let typeCol = 1;
  let holeCols: number[] = [2, 3, 4, 5, 6, 7, 8, 9, 10];

  if (hasHeader) {
    const foundCourse = firstCols.findIndex(
      (c) => c === 'course' || c === 'course name' || c === 'name'
    );
    if (foundCourse !== -1) courseCol = foundCourse;

    const foundType = firstCols.findIndex(
      (c) => c === 'type' || c === 'row' || c === 'row type' || c === 'metric'
    );
    if (foundType !== -1) typeCol = foundType;

    const matchedHoleCols: number[] = [];
    for (let hole = 1; hole <= 9; hole++) {
      const idx = firstCols.findIndex((c) => {
        const m = c.match(/^(?:hole\s*|h\s*)?([1-9])$/i);
        return m !== null && Number.parseInt(m[1], 10) === hole;
      });
      if (idx !== -1) {
        matchedHoleCols.push(idx);
      }
    }
    if (matchedHoleCols.length === 9) {
      holeCols = matchedHoleCols;
    }
  }

  interface CourseBuilder {
    name: string;
    pars?: number[];
    strokeIndex?: number[];
    strokeIndexDisp?: number[];
  }

  const byCourse = new Map<string, CourseBuilder>();
  const startIndex = hasHeader ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[courseCol] ?? '').trim();
    const rawType = (cols[typeCol] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!name || !rawType) continue;

    const values: number[] = [];
    let valid = true;
    for (const colIdx of holeCols) {
      const parsed = parseNumericCell(cols[colIdx] ?? '');
      if (parsed === null || parsed <= 0) {
        valid = false;
        break;
      }
      values.push(parsed);
    }
    if (!valid || values.length !== 9) continue;

    const key = name.toLowerCase().replace(/\s+/g, ' ');
    const builder = byCourse.get(key) ?? { name };

    if (rawType === 'par' || rawType === 'pars') {
      builder.pars = values;
    } else if (
      rawType === 'si disp' ||
      rawType === 'si display' ||
      rawType === 'stroke index disp' ||
      rawType === 'stroke index display' ||
      rawType === 'strokeindexdisp' ||
      rawType === 'disp' ||
      rawType === 'display'
    ) {
      builder.strokeIndexDisp = values;
    } else if (
      rawType === 'si' ||
      rawType === 'stroke index' ||
      rawType === 'strokeindex' ||
      rawType === 'hcp' ||
      rawType === 'handicap'
    ) {
      builder.strokeIndex = values;
    } else {
      continue;
    }

    byCourse.set(key, builder);
  }

  const courses: Course[] = [];
  for (const builder of byCourse.values()) {
    if (!builder.pars) continue;
    const strokeIndexDisp =
      builder.strokeIndexDisp ?? (builder.strokeIndex ? [...builder.strokeIndex] : undefined);
    const strokeIndex =
      builder.strokeIndex ??
      (builder.strokeIndexDisp ? deriveStrokeIndexFromDisplay(builder.strokeIndexDisp) : undefined);

    if (!strokeIndex || !strokeIndexDisp) continue;
    const id = slugifyCourseId(builder.name);
    if (!id) continue;

    courses.push({
      id,
      name: builder.name,
      pars: builder.pars,
      strokeIndex,
      strokeIndexDisp,
    });
  }

  return courses;
}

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
 * Parses Roles CSV rows with columns: Name, Type (e.g. Admin, Player, Sub)
 */
export function parseRolesCsv(csvText: string): UserRoleEntry[] {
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
      c === 'name' ||
      c === 'player' ||
      c === 'player name' ||
      c === 'user' ||
      c === 'type' ||
      c === 'role'
  );

  let nameCol = 0;
  let typeCol = 1;

  if (hasHeader) {
    const foundName = firstCols.findIndex(
      (c) => c === 'name' || c === 'player' || c === 'player name' || c === 'user'
    );
    if (foundName !== -1) nameCol = foundName;

    const foundType = firstCols.findIndex((c) => c === 'type' || c === 'role');
    if (foundType !== -1) typeCol = foundType;
  }

  const startIndex = hasHeader ? 1 : 0;
  const byName = new Map<string, UserRoleEntry>();
  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameCol] ?? '').trim();
    if (!name) continue;
    const type = (cols[typeCol] ?? '').trim();
    byName.set(name.toLowerCase(), { name, type });
  }

  return Array.from(byName.values());
}

/**
 * Parses contact columns (from the "Players" sheet):
 *   Name, Email, Text Number, Text Carrier
 */
export function parseContactsCsv(csvText: string): UserContactEntry[] {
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
      c === 'name' ||
      c === 'player' ||
      c === 'player name' ||
      c === 'email' ||
      c === 'e-mail' ||
      c === 'text number' ||
      c === 'text carrier'
  );

  let nameCol = 0;
  let emailCol = 1;
  let numberCol = 2;
  let carrierCol = 3;

  if (hasHeader) {
    const foundName = firstCols.findIndex(
      (c) => c === 'name' || c === 'player' || c === 'player name' || c === 'user'
    );
    if (foundName !== -1) nameCol = foundName;

    const foundEmail = firstCols.findIndex(
      (c) => c === 'email' || c === 'e-mail' || c === 'email address' || c === 'e-mail address'
    );
    if (foundEmail !== -1) emailCol = foundEmail;

    const foundNumber = firstCols.findIndex(
      (c) => c === 'text number' || c === 'phone' || c === 'phone number' || c === 'sms number'
    );
    if (foundNumber !== -1) numberCol = foundNumber;

    const foundCarrier = firstCols.findIndex(
      (c) => c === 'text carrier' || c === 'carrier' || c === 'sms carrier'
    );
    if (foundCarrier !== -1) carrierCol = foundCarrier;
  }

  const startIndex = hasHeader ? 1 : 0;
  const byName = new Map<string, UserContactEntry>();

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameCol] ?? '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const email = (cols[emailCol] ?? '').trim();
    const rawNum = (cols[numberCol] ?? '').trim();
    let digits = rawNum.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('1')) {
      digits = digits.slice(1);
    }
    const textNumber = digits || rawNum;
    const textCarrier = (cols[carrierCol] ?? '').trim().replace(/^@+/, '').toLowerCase();
    byName.set(name.toLowerCase(), {
      name,
      email,
      textNumber,
      textCarrier,
    });
  }

  return Array.from(byName.values());
}

/**
 * Parses preference columns (from the "Players" sheet):
 *   Name, Dark Mode (yes/no/blank), Communication Method (email/text/both), Default Hole Entry (scorecard/hole/blank)
 */
export function parsePreferencesCsv(csvText: string): UserPreferenceEntry[] {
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
      c === 'name' ||
      c === 'player' ||
      c === 'player name' ||
      c === 'dark mode' ||
      c === 'communication method' ||
      c === 'default hole entry'
  );

  let nameCol = 0;
  let darkModeCol = 1;
  let commCol = 2;
  let entryCol = 3;

  if (hasHeader) {
    const foundName = firstCols.findIndex(
      (c) => c === 'name' || c === 'player' || c === 'player name' || c === 'user'
    );
    if (foundName !== -1) nameCol = foundName;

    const foundDark = firstCols.findIndex(
      (c) => c === 'dark mode' || c === 'darkmode' || c === 'dark' || c === 'theme'
    );
    if (foundDark !== -1) darkModeCol = foundDark;

    const foundComm = firstCols.findIndex(
      (c) =>
        c === 'communication method' ||
        c === 'communication' ||
        c === 'comm method' ||
        c === 'contact method'
    );
    if (foundComm !== -1) commCol = foundComm;

    const foundEntry = firstCols.findIndex(
      (c) =>
        c === 'default hole entry' ||
        c === 'default entry' ||
        c === 'hole entry' ||
        c === 'default hole entry page'
    );
    if (foundEntry !== -1) entryCol = foundEntry;
  }

  const startIndex = hasHeader ? 1 : 0;
  const byName = new Map<string, UserPreferenceEntry>();

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameCol] ?? '').replace(/\s+/g, ' ').trim();
    if (!name) continue;

    const darkMode = parseDarkModeValue(cols[darkModeCol] ?? '');
    const communicationMethod =
      parseCommunicationMethod(cols[commCol] ?? '') ??
      DEFAULT_USER_PREFERENCES.communicationMethod;
    const defaultEntryPage =
      parseEntryPage(cols[entryCol] ?? '') ??
      DEFAULT_USER_PREFERENCES.defaultEntryPage;

    byName.set(name.toLowerCase(), {
      name,
      darkMode,
      communicationMethod,
      defaultEntryPage,
    });
  }

  return Array.from(byName.values());
}

function extractTeamOrderNumber(teamName: string): number {
  const match = teamName.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : Number.MAX_SAFE_INTEGER;
}

/**
 * Parses the consolidated "Players" sheet with columns:
 *   Name, Team, Type, Email, Text Number, Text Carrier, Dark Mode, Communication Method, Default Hole Entry
 * Rows with Type === "Sub" (case-insensitive) become subs; all other rows are team players.
 * Handicaps are left as NaN here and populated exclusively from the "Handicaps" sheet in loadLeagueData.
 */
export function parsePlayersCsv(csvText: string): {
  teams: Team[];
  subs: Player[];
  roles: UserRoleEntry[];
  contacts: UserContactEntry[];
  preferences: UserPreferenceEntry[];
  hasTeamColumn: boolean;
} {
  const roles = parseRolesCsv(csvText);
  const contacts = parseContactsCsv(csvText);
  const preferences = parsePreferencesCsv(csvText);

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      teams: [],
      subs: [],
      roles,
      contacts,
      preferences,
      hasTeamColumn: false,
    };
  }

  const firstCols = splitCsvLine(lines[0]).map((c) =>
    c.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  const foundName = firstCols.findIndex(
    (c) => c === 'name' || c === 'player' || c === 'player name' || c === 'user'
  );
  const foundTeam = firstCols.findIndex(
    (c) => c === 'team' || c === 'team name'
  );
  const foundType = firstCols.findIndex((c) => c === 'type' || c === 'role');
  const hasHeader = foundName !== -1 || foundTeam !== -1 || foundType !== -1;

  const hasTeamColumn = hasHeader && foundTeam !== -1;
  const nameCol = foundName !== -1 ? foundName : 0;
  const typeCol = foundType !== -1 ? foundType : hasTeamColumn ? 2 : 1;
  const startIndex = hasHeader ? 1 : 0;

  const groupedTeams = new Map<string, Team>();
  const subsByKey = new Map<string, Player>();

  for (let i = startIndex; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const name = (cols[nameCol] ?? '').replace(/\s+/g, ' ').trim();
    if (!name) continue;

    const rawType = (cols[typeCol] ?? '').trim().toLowerCase();
    const rawTeam = hasTeamColumn ? (cols[foundTeam] ?? '').trim() : '';

    if (rawType === 'sub') {
      subsByKey.set(name.toLowerCase(), { name, handicap: Number.NaN });
      continue;
    }

    if (rawTeam) {
      const teamLabel = formatTeamLabel(rawTeam);
      const teamKey = teamLabel.toLowerCase();
      const existing = groupedTeams.get(teamKey) ?? {
        name: teamLabel,
        players: [],
      };
      existing.players.push({ name, handicap: Number.NaN });
      groupedTeams.set(teamKey, existing);
    }
  }

  const teams = Array.from(groupedTeams.values()).sort((a, b) => {
    const numDiff = extractTeamOrderNumber(a.name) - extractTeamOrderNumber(b.name);
    return numDiff !== 0 ? numDiff : a.name.localeCompare(b.name);
  });

  return {
    teams,
    subs: Array.from(subsByKey.values()),
    roles,
    contacts,
    preferences,
    hasTeamColumn,
  };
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

function parseAbsenceWeekHeader(header: string): number | null {
  const match = header.trim().match(/^(?:week|wk|w)\s*(\d+)$/i);
  if (!match) return null;
  const weekNum = Number.parseInt(match[1], 10);
  return Number.isInteger(weekNum) && weekNum > 0 ? weekNum : null;
}

/**
 * Parses Absences CSV rows. Supports both:
 * - Multi-week matrix format: Name, Week 1, Week 2, ..., Week N
 * - Legacy 2-column format: Name, Status (blank counts as 'present')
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

  const firstCols = splitCsvLine(lines[0]);
  const firstColsLower = firstCols.map((c) => c.trim().toLowerCase().replace(/\s+/g, ' '));
  const foundNameCol = firstColsLower.findIndex(
    (c) => c === 'name' || c === 'player' || c === 'player name' || c.includes('player')
  );
  const nameCol = foundNameCol !== -1 ? foundNameCol : 0;

  const weekCols: Array<{ colIndex: number; week: number }> = [];
  for (let c = 0; c < firstCols.length; c++) {
    if (c === nameCol) continue;
    const weekNum = parseAbsenceWeekHeader(firstCols[c] ?? '');
    if (weekNum !== null) {
      weekCols.push({ colIndex: c, week: weekNum });
    }
  }

  const latestByKey = new Map<string, PlayerStatusRecord>();

  if (weekCols.length > 0) {
    for (let index = 1; index < lines.length; index++) {
      const cols = splitCsvLine(lines[index]);
      const playerName = (cols[nameCol] ?? '').trim();
      if (!playerName) continue;

      const lowerName = playerName.toLowerCase();
      for (const { colIndex, week } of weekCols) {
        const status = normalizeAttendanceStatus(cols[colIndex] ?? '', true);
        if (!status) continue;

        latestByKey.set(`${week}::${lowerName}`, {
          week,
          playerName,
          role: 'player',
          teamName: '',
          status,
        });
      }
    }

    return Array.from(latestByKey.values());
  }

  lines.forEach((line, index) => {
    const cols = splitCsvLine(line);
    if (cols.length < 2) return;

    const firstLower = cols[0].toLowerCase();
    const secondLower = cols[1].toLowerCase();
    if (
      index === 0 &&
      (firstLower === 'name' || firstLower.includes('player')) &&
      (secondLower.includes('status') || /^week\b|^wk\b/.test(secondLower))
    ) {
      return;
    }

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
 * Parses Schedule CSV rows in wide weekly format:
 * Week, Date, Course, Match 1, Match 2, Match 3, Match 4
 * (e.g. "1, 27-Apr-2027, Lake Front, 1 vs 2, 3 vs 8, 4 vs 7, 5 vs 6")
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
  const hasHeader =
    hasMatchHeader ||
    hasDateOrCourseHeader ||
    firstCols.some((c) => c === 'week');

  const startIndex = hasHeader ? 1 : 0;

  let weekCol = 0;
  let dateCol = -1;
  let courseCol = -1;
  let matchCols: number[] = [];

  if (hasHeader) {
    const foundWeek = firstCols.findIndex((c) => c.includes('week'));
    if (foundWeek !== -1) weekCol = foundWeek;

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
  } else {
    const sample = splitCsvLine(lines[0]);
    dateCol = sample.length >= 4 ? 1 : -1;
    courseCol = sample.length >= 4 ? 2 : -1;
    const firstMatchCol = sample.length >= 4 ? 3 : 1;
    for (let idx = firstMatchCol; idx < sample.length; idx++) {
      matchCols.push(idx);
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
 *   Col 1 = Name, Col 2 = Handicap, Col 3+ = weekly scores (e.g. Week 1, Week 2, ...)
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
      c === 'name' ||
      c.includes('player') ||
      c.includes('handicap') ||
      c === 'hcp' ||
      c === 'hdcp' ||
      /^week\b|^wk\b/.test(c)
  );

  let playerCol = 0;
  let hcpCol = 1;

  if (hasHeader) {
    const foundPlayer = firstColsLower.findIndex(
      (c) => c === 'name' || c === 'player' || c.includes('player')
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
  roles: UserRoleEntry[];
  contacts: UserContactEntry[];
  preferences: UserPreferenceEntry[];
  week: number | null;
  darkModeEnabled: boolean;
  playerStatuses: PlayerStatusRecord[];
  schedule: WeekSchedule[];
  scheduleSource: 'live' | 'unavailable';
  courses: Course[];
  standings: TeamStanding[];
  handicaps: PlayerHandicapEntry[];
  pointsSource: 'live' | 'unavailable';
  handicapsSource: 'live' | 'unavailable';
  contactsSource: 'live' | 'unavailable';
  preferencesSource: 'live' | 'unavailable';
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
  players?: ConfigSheetEntry;
  absences?: ConfigSheetEntry;
  schedule?: ConfigSheetEntry;
  courses?: ConfigSheetEntry;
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

    if (rawKey === 'absences' || rawKey === 'absence' || rawKey === 'status') {
      parsed.absences = entry;
    } else if (rawKey === 'schedule') parsed.schedule = entry;
    else if (rawKey === 'courses' || rawKey === 'course') parsed.courses = entry;
    else if (rawKey === 'points') parsed.points = entry;
    else if (rawKey === 'handicaps') parsed.handicaps = entry;
    else if (rawKey === 'admin') parsed.admin = entry;
    else if (rawKey === 'players' || rawKey === 'player') parsed.players = entry;
    else if (rawKey === 'update') parsed.update = entry;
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
  const playersUrl = resolveConfigEntryUrl(entries.players, part1, part2);
  const absencesUrl = resolveConfigEntryUrl(entries.absences, part1, part2);
  const scheduleUrl = resolveConfigEntryUrl(entries.schedule, part1, part2);
  const coursesUrl = resolveConfigEntryUrl(entries.courses, part1, part2);
  const pointsUrl = resolveConfigEntryUrl(entries.points, part1, part2);
  const handicapsUrl = resolveConfigEntryUrl(entries.handicaps, part1, part2);
  const updateUrl = resolveConfigEntryUrl(entries.update, part1, part2);

  if (adminUrl) resolved.adminUrl = adminUrl;
  if (playersUrl) resolved.playersUrl = playersUrl;
  if (absencesUrl) resolved.absencesUrl = absencesUrl;
  if (scheduleUrl) resolved.scheduleUrl = scheduleUrl;
  if (coursesUrl) resolved.coursesUrl = coursesUrl;
  if (pointsUrl) resolved.pointsUrl = pointsUrl;
  if (handicapsUrl) resolved.handicapsUrl = handicapsUrl;
  if (updateUrl) resolved.updateUrl = updateUrl;

  return resolved;
}

export async function loadSheetEndpoints(
  configCsvUrl: string = CONFIG_CSV_URL
): Promise<SheetEndpoints> {
  if (!configCsvUrl) {
    return activeEndpoints;
  }

  try {
    const res = await fetch(withCacheBust(configCsvUrl), { cache: 'no-store' });
    if (res.ok) {
      const entries = parseConfigCsvEntries(await res.text());
      const adminUrlTemplate =
        entries.admin?.kind === 'url'
          ? tryExtractTemplateFromPubUrl(entries.admin.url)
          : null;
      const template =
        adminUrlTemplate ??
        tryExtractTemplateFromPubUrl(configCsvUrl) ??
        getDefaultConfigUrlTemplate();

      const overrides: Partial<SheetEndpoints> = {};
      const adminUrl = resolveConfigEntryUrl(entries.admin, template.part1, template.part2);
      const playersUrl = resolveConfigEntryUrl(entries.players, template.part1, template.part2);
      const absencesUrl = resolveConfigEntryUrl(entries.absences, template.part1, template.part2);
      const scheduleUrl = resolveConfigEntryUrl(entries.schedule, template.part1, template.part2);
      const coursesUrl = resolveConfigEntryUrl(entries.courses, template.part1, template.part2);
      const pointsUrl = resolveConfigEntryUrl(entries.points, template.part1, template.part2);
      const handicapsUrl = resolveConfigEntryUrl(entries.handicaps, template.part1, template.part2);
      const updateUrl = resolveConfigEntryUrl(entries.update, template.part1, template.part2);

      if (adminUrl) overrides.adminUrl = adminUrl;
      if (playersUrl) overrides.playersUrl = playersUrl;
      if (absencesUrl) overrides.absencesUrl = absencesUrl;
      if (scheduleUrl) overrides.scheduleUrl = scheduleUrl;
      if (coursesUrl) overrides.coursesUrl = coursesUrl;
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

  return activeEndpoints;
}

export async function loadLeagueData(): Promise<LoadedLeagueData> {
  const endpoints = await loadSheetEndpoints(CONFIG_CSV_URL);

  const fetchPlayerStatusCsv = async (): Promise<{
    csvText: string | null;
    live: boolean;
  }> => {
    try {
      if (endpoints.absencesUrl) {
        const res = await fetch(withCacheBust(endpoints.absencesUrl), { cache: 'no-store' });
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

  const fetchPlayers = async (): Promise<{
    teams: Team[];
    subs: Player[];
    roles: UserRoleEntry[];
    contacts: UserContactEntry[];
    preferences: UserPreferenceEntry[];
    hasTeamColumn: boolean;
    live: boolean;
  }> => {
    try {
      if (endpoints.playersUrl) {
        const res = await fetch(withCacheBust(endpoints.playersUrl), { cache: 'no-store' });
        if (res.ok) {
          const parsed = parsePlayersCsv(await res.text());
          return { ...parsed, live: true };
        }
      }
    } catch {
      // keep empty
    }
    return {
      teams: [],
      subs: [],
      roles: [],
      contacts: [],
      preferences: [],
      hasTeamColumn: false,
      live: false,
    };
  };

  const fetchCourses = async (): Promise<{
    courses: Course[];
    live: boolean;
  }> => {
    try {
      if (endpoints.coursesUrl) {
        const res = await fetch(withCacheBust(endpoints.coursesUrl), {
          cache: 'no-store',
        });
        if (res.ok) {
          const parsed = parseCoursesCsv(await res.text());
          if (parsed.length > 0) {
            return { courses: parsed, live: true };
          }
        }
      }
    } catch {
      // keep empty
    }
    return { courses: [], live: false };
  };

  const [
    playersRes,
    adminRes,
    statusRes,
    scheduleRes,
    coursesRes,
    pointsRes,
    handicapsRes,
  ] = await Promise.all([
    fetchPlayers(),
    fetchAdminMeta(),
    fetchPlayerStatusCsv(),
    fetchSchedule(),
    fetchCourses(),
    fetchPoints(),
    fetchHandicaps(),
  ]);

  // Team players, subs, roles, contacts, and preferences come exclusively from the Players sheet
  const resolvedTeams = playersRes.teams;
  const resolvedSubs = playersRes.subs;

  const currentWeek = adminRes.meta?.week ?? null;
  const darkModeEnabled = adminRes.meta?.darkModeEnabled ?? false;
  const weekLive = adminRes.live && currentWeek !== null;

  const teamByPlayerName = new Map<string, string>();
  for (const team of resolvedTeams) {
    for (const p of team.players) {
      teamByPlayerName.set(p.name.toLowerCase(), team.name);
    }
  }
  const subNameSet = new Set(resolvedSubs.map((s) => s.name.toLowerCase()));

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

  // All handicaps come exclusively from the Handicaps sheet
  const liveHandicapByName = new Map<string, number>();
  for (const entry of handicapsRes.handicaps) {
    const key = entry.playerName.replace(/\s+/g, ' ').trim().toLowerCase();
    if (key && entry.handicap !== null && Number.isFinite(entry.handicap)) {
      liveHandicapByName.set(key, entry.handicap);
    }
  }
  const resolveSheetHandicap = (name: string): number => {
    const key = name.replace(/\s+/g, ' ').trim().toLowerCase();
    return liveHandicapByName.get(key) ?? 0;
  };

  const teamsWithHandicaps: Team[] = resolvedTeams.map((team) => ({
    ...team,
    players: team.players.map((p) => ({
      ...p,
      handicap: resolveSheetHandicap(p.name),
    })),
  }));
  const subsWithHandicaps: Player[] = resolvedSubs.map((s) => ({
    ...s,
    handicap: resolveSheetHandicap(s.name),
  }));

  return {
    teams: teamsWithHandicaps,
    subs: subsWithHandicaps,
    roles: playersRes.roles,
    contacts: playersRes.contacts,
    preferences: playersRes.preferences,
    week: currentWeek,
    darkModeEnabled,
    playerStatuses,
    schedule: scheduleRes.schedule,
    scheduleSource: scheduleRes.live ? 'live' : 'unavailable',
    courses: coursesRes.courses,
    standings: pointsRes.standings,
    handicaps: handicapsRes.handicaps,
    pointsSource: pointsRes.live ? 'live' : 'unavailable',
    handicapsSource: handicapsRes.live ? 'live' : 'unavailable',
    contactsSource: playersRes.live ? 'live' : 'unavailable',
    preferencesSource: playersRes.live ? 'live' : 'unavailable',
    statusSource: statusRes.live ? 'live' : 'local',
    source:
      playersRes.live ||
      weekLive ||
      scheduleRes.live ||
      coursesRes.live ||
      pointsRes.live ||
      handicapsRes.live
        ? 'live'
        : 'fallback',
  };
}

export interface ExportResult {
  ok: boolean;
  mode: 'remote';
  message: string;
}

export async function exportCompletedRounds(payload: ExportPayload): Promise<ExportResult> {
  const { rows } = payload;
  if (rows.length === 0) {
    return {
      ok: false,
      mode: 'remote',
      message: 'No completed player rounds to export.',
    };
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
      message: 'Live export failed: Update URL is not configured in the Config sheet.',
    };
  }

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

export interface SheetUpdateResult {
  ok: boolean;
  mode: 'remote';
  message: string;
}

async function postSheetUpdateAction(
  payload: unknown,
  successMessage: string,
  errorPrefix: string,
  serviceLabel: string
): Promise<SheetUpdateResult> {
  let updateUrl = activeEndpoints.updateUrl;
  if (!updateUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    updateUrl = activeEndpoints.updateUrl;
  }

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

export async function savePlayerStatusToSheet(
  payload: PlayerStatusExportPayload
): Promise<SheetUpdateResult> {
  const statusWord = payload.status === 'absent' ? 'Absent' : 'Playing';
  const weekText = payload.week !== null ? `Week ${payload.week}` : 'current week';
  return postSheetUpdateAction(
    payload,
    `Saved ${payload.playerName} as ${statusWord} for ${weekText} to Google Sheets.`,
    'Failed to update Google Sheets status',
    'Absences service'
  );
}

export interface ParsedAdminCsv {
  password: string | null;
  week: number | null;
  darkModeEnabled: boolean;
}

/**
 * Parses Admin CSV rows containing columns "Password", "Week", and "Dark Mode".
 */
export function parseAdminCsv(csvText: string): ParsedAdminCsv {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { password: null, week: null, darkModeEnabled: false };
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
  const matchedDarkModeCol = firstCols.findIndex(
    (col) => col === 'dark mode' || col === 'darkmode'
  );

  const hasHeader =
    matchedPasswordCol !== -1 || matchedWeekCol !== -1 || matchedDarkModeCol !== -1;
  const passwordColIdx = matchedPasswordCol !== -1 ? matchedPasswordCol : hasHeader ? -1 : 0;
  const startRow = hasHeader ? 1 : 0;

  let password: string | null = null;
  let week: number | null = null;
  let darkModeParsed: boolean | null = null;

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

    if (darkModeParsed === null && matchedDarkModeCol !== -1) {
      const rawDarkMode = (cols[matchedDarkModeCol] ?? '').trim().toLowerCase();
      if (rawDarkMode) {
        darkModeParsed = rawDarkMode === 'yes';
      }
    }

    if (
      (passwordColIdx === -1 || password !== null) &&
      (matchedWeekCol === -1 || week !== null) &&
      (matchedDarkModeCol === -1 || darkModeParsed !== null)
    ) {
      break;
    }
  }

  return { password, week, darkModeEnabled: darkModeParsed === true };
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

/**
 * Parses Dark Mode button visibility from Admin CSV "Dark Mode" column ("yes" -> true).
 */
export function parseAdminDarkModeCsv(csvText: string): boolean {
  return parseAdminCsv(csvText).darkModeEnabled;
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
  if (!resolvedUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    resolvedUrl = activeEndpoints.adminUrl;
  }

  if (!resolvedUrl) {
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

export async function saveDarkModeEnabledToSheet(
  enabled: boolean
): Promise<SheetUpdateResult> {
  const payload: AdminDarkModeExportPayload = {
    action: 'setDarkModeEnabled',
    enabled,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    enabled
      ? 'Dark Mode button enabled ("yes" saved to Admin sheet).'
      : 'Dark Mode button hidden ("no" saved to Admin sheet).',
    'Failed to update Dark Mode setting',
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
  const teamLabel = formatTeamLabel(payload.teamName);
  const removedList = input.removePlayerNames?.filter(Boolean) ?? [];
  const successMessage =
    removedList.length > 0
      ? `Added ${payload.playerName} (Hcp ${payload.handicap}) to ${teamLabel} and removed ${removedList.join(', ')}.`
      : `Added ${payload.playerName} (Hcp ${payload.handicap}) to ${teamLabel}.`;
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
  mode: 'remote';
  week: number;
  playerScores: AdminPlayerScoreEntry[];
  teamPoints: AdminTeamPointsEntry[];
  message?: string;
}

export async function loadAdminWeekData(week: number): Promise<AdminWeekDataResult> {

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
    `Saved score ${payload.adjGrossTotal} for ${payload.playerName} (${formatTeamLabel(payload.teamName)}) in Week ${payload.week}.`,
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
    `Updated ${formatTeamLabel(payload.teamName)} for Week ${payload.week} (Team Points: ${payload.teamPoints}, Total Points: ${payload.totalPoints}).`,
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

export async function sendWeeklyEmailToSheet(
  week: number | null
): Promise<SheetUpdateResult> {
  let updateUrl = activeEndpoints.updateUrl;
  if (!updateUrl && CONFIG_CSV_URL) {
    await loadSheetEndpoints();
    updateUrl = activeEndpoints.updateUrl;
  }

  if (!updateUrl) {
    return {
      ok: false,
      mode: 'remote',
      message: 'Failed to send weekly email: Update URL is not configured in the Config sheet.',
    };
  }

  const payload: AdminSendWeeklyEmailPayload = {
    action: 'sendWeeklyEmail',
    week,
    updatedAt: new Date().toISOString(),
  };

  try {
    const parsed = await postAppsScriptJson<{
      week?: number;
      recipientCount?: number;
    }>(updateUrl, payload, 'Email service');

    const sentWeek = typeof parsed?.week === 'number' && parsed.week > 0 ? parsed.week : week;
    const recipientCount =
      typeof parsed?.recipientCount === 'number' && parsed.recipientCount > 0
        ? parsed.recipientCount
        : null;
    const weekLabel = sentWeek !== null ? `Week ${sentWeek} ` : '';
    const recipientLabel =
      recipientCount !== null
        ? ` to ${recipientCount} recipient${recipientCount === 1 ? '' : 's'}`
        : '';

    return {
      ok: true,
      mode: 'remote',
      message: `Sent ${weekLabel}weekly email${recipientLabel}.`,
    };
  } catch (error) {
    return {
      ok: false,
      mode: 'remote',
      message:
        error instanceof Error
          ? `Failed to send weekly email: ${error.message}`
          : 'Failed to send weekly email.',
    };
  }
}

export async function saveContactInfoToSheet(
  input: Omit<UpdateContactInfoPayload, 'action' | 'updatedAt'>
): Promise<SheetUpdateResult> {
  const payload: UpdateContactInfoPayload = {
    action: 'updateContactInfo',
    ...input,
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Updated contact info for ${payload.name}.`,
    'Failed to update contact info',
    'Contact service'
  );
}

export async function savePreferencesToSheet(input: {
  name: string;
  darkMode: boolean;
  communicationMethod: CommunicationMethod;
  defaultEntryPage: DefaultEntryPage;
}): Promise<SheetUpdateResult> {
  const payload: UpdatePreferencesPayload = {
    action: 'updatePreferences',
    name: input.name,
    darkMode: formatDarkModeForSheet(input.darkMode),
    communicationMethod: input.communicationMethod,
    defaultEntryPage: formatEntryPageForSheet(input.defaultEntryPage),
    updatedAt: new Date().toISOString(),
  };
  return postSheetUpdateAction(
    payload,
    `Saved preferences for ${payload.name}.`,
    'Failed to save preferences',
    'Preferences service'
  );
}



