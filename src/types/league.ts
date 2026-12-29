export type PageId =
  | 'match'
  | 'card'
  | 'hole'
  | 'summary'
  | 'matchups'
  | 'schedule'
  | 'standings'
  | 'handicaps'
  | 'absence'
  | 'contacts'
  | 'preferences'
  | 'admin';

export interface UserRoleEntry {
  name: string;
  type: string;
}

export interface UserContactEntry {
  name: string;
  email: string;
  textNumber: string;
  textCarrier: string;
}

export type SlotKey = 'A0' | 'A1' | 'B0' | 'B1';

export type TeamSide = 'A' | 'B';

export interface Course {
  id: string;
  name: string;
  pars: number[];
  strokeIndex: number[];
  strokeIndexDisp: number[];
}

export interface Player {
  name: string;
  handicap: number;
}

export interface Team {
  name: string;
  players: Player[];
}

export interface TeamSlotConfig {
  isNoShow: boolean;
  subName: string | null;
}

export interface TeamSetup {
  teamName: string;
  slots: [TeamSlotConfig, TeamSlotConfig];
}

export interface ActivePlayer {
  slotKey: SlotKey;
  side: TeamSide;
  teamName: string;
  name: string;
  handicap: number;
  isSub: boolean;
}

/** Nine hole gross scores (1-12 or null when unentered) per slot key. */
export type HoleScoresArray = (number | null)[];
export type ScoresMap = Record<SlotKey, HoleScoresArray>;

export interface PersistedLeagueState {
  version: number;
  page: PageId;
  week: number | null;
  courseId: string;
  teamA: TeamSetup;
  teamB: TeamSetup;
  scores: ScoresMap;
  activeHole: number; // 0-8
}

export type ParRelationTone = 'over' | 'under' | 'even';

export interface HolePlayerMetrics {
  gross: number | null;
  dots: number;
  grossDiff: number | null;
  grossDiffText: string | null;
  grossTone: ParRelationTone | null;
  net: number | null;
  netDiff: number | null;
  netDiffText: string | null;
  netTone: ParRelationTone | null;
  adj: number | null;
  isCapped: boolean;
}

export interface PlayerRoundTotals {
  holesCompleted: number;
  parCompleted: number;
  grossTotal: number | null;
  grossDiff: number | null;
  grossDiffText: string | null;
  grossTone: ParRelationTone | null;
  netTotal: number | null;
  netDiff: number | null;
  netDiffText: string | null;
  netTone: ParRelationTone | null;
  adjTotal: number | null;
  adjDiff: number | null;
  adjDiffText: string | null;
  adjTone: ParRelationTone | null;
}

export interface HoleMatchPoints {
  holeIndex: number;
  par: number;
  strokeIndexDisp: number;
  completed: boolean;
  teamABestNet: number | null;
  teamBBestNet: number | null;
  teamACombinedNet: number | null;
  teamBCombinedNet: number | null;
  bestNetPtsA: number;
  bestNetPtsB: number;
  combinedNetPtsA: number;
  combinedNetPtsB: number;
  totalPtsA: number;
  totalPtsB: number;
  teamAGhost: boolean;
  teamBGhost: boolean;
}

export interface MatchSummaryResult {
  holes: HoleMatchPoints[];
  completedHolesCount: number;
  totalPointsA: number;
  totalPointsB: number;
}

export interface ExportRow {
  teamName: string;
  team: TeamSide;
  playerName: string;
  isSub: boolean;
  handicap: number;
  scores: (number | '')[];
  adjGrossTotal: number | '';
  matchPoints: number;
}

export interface ExportTeamMatchPoints {
  teamA: {
    teamName: string;
    points: number;
  };
  teamB: {
    teamName: string;
    points: number;
  };
}

export interface ExportPayload {
  week: number | null;
  course: string;
  submittedBy: string;
  teamMatchPoints: ExportTeamMatchPoints;
  rows: ExportRow[];
}

export type PlayerAttendanceStatus = 'present' | 'absent';

export interface PlayerStatusRecord {
  week: number | null;
  playerName: string;
  role: 'player' | 'sub';
  teamName: string;
  status: PlayerAttendanceStatus;
  updatedAt?: string;
}

export interface PlayerStatusExportPayload {
  action: 'setPlayerStatus';
  week: number | null;
  playerName: string;
  role: 'player' | 'sub';
  teamName: string;
  status: PlayerAttendanceStatus;
  updatedAt: string;
}

export interface AdminWeekExportPayload {
  action: 'setCurrentWeek';
  week: number;
  updatedAt: string;
}

export interface AdminDarkModeExportPayload {
  action: 'setDarkModeEnabled';
  enabled: boolean;
  updatedAt: string;
}

export interface UpdateContactInfoPayload {
  action: 'updateContactInfo';
  name: string;
  email: string;
  textNumber: string;
  textCarrier: string;
  updatedAt: string;
}

export interface UserPreferenceEntry {
  name: string;
  darkMode: boolean;
  communicationMethod: 'email' | 'text' | 'both';
  defaultEntryPage: 'card' | 'hole';
}

export interface UpdatePreferencesPayload {
  action: 'updatePreferences';
  name: string;
  darkMode: 'yes' | 'no';
  communicationMethod: 'email' | 'text' | 'both';
  defaultEntryPage: 'scorecard' | 'hole';
  updatedAt: string;
}

export interface AdminAddPlayerPayload {
  action: 'addRosterPlayer';
  teamName: string;
  playerName: string;
  handicap: number;
  removePlayerNames?: string[];
  updatedAt: string;
}

export interface AdminAddSubPayload {
  action: 'addSubPlayer';
  playerName: string;
  handicap: number;
  updatedAt: string;
}

export interface AdminRemoveSubPayload {
  action: 'removeSubPlayer';
  playerName: string;
  updatedAt: string;
}

export interface AdminPlayerScoreEntry {
  week: number;
  teamName: string;
  playerName: string;
  adjGrossTotal: number;
  totalPoints: number | null;
  teamPoints: number | null;
}

export interface AdminTeamPointsEntry {
  week: number;
  teamName: string;
  teamPoints: number;
  totalPoints: number;
}

export interface AdminGetWeekDataPayload {
  action: 'getWeekData';
  week: number;
}

export interface AdminUpsertScorePayload {
  action: 'upsertPlayerScore';
  week: number;
  teamName: string;
  playerName: string;
  adjGrossTotal: number;
  updatedAt: string;
}

export interface AdminUpdateTeamPointsPayload {
  action: 'updateTeamPoints';
  week: number;
  teamName: string;
  teamPoints: number;
  totalPoints: number;
  updatedAt: string;
}

export interface ScheduleMatchup {
  teamA: string;
  teamB: string;
}

export interface WeekSchedule {
  week: number;
  date: string;
  course: string;
  matchups: ScheduleMatchup[];
}

export interface AdminUpdateSchedulePayload {
  action: 'updateWeekSchedule';
  week: number;
  date: string;
  course: string;
  matchups: ScheduleMatchup[];
  updatedAt: string;
}

export interface AdminSendWeeklyEmailPayload {
  action: 'sendWeeklyEmail';
  week: number | null;
  updatedAt: string;
}

export interface TeamStanding {
  teamName: string;
  matchPoints: number;
  totalPoints: number;
}

export interface PlayerRecentScore {
  weekLabel: string;
  score: number;
}

export interface PlayerHandicapEntry {
  playerName: string;
  handicap: number | null;
  recentScores: PlayerRecentScore[];
  sheetOrder: number;
}

export type AdminFeedbackSection =
  | 'email'
  | 'subs'
  | 'players'
  | 'week'
  | 'darkMode'
  | 'schedule'
  | 'scores';

export interface AdminFeedback {
  section: AdminFeedbackSection;
  ok: boolean;
  message: string;
}

