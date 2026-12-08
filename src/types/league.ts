export type PageId = 'match' | 'hole' | 'card' | 'summary';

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
  id: string;
  name: string;
  players: [Player, Player];
}

export interface TeamSlotConfig {
  isNoShow: boolean;
  subName: string | null;
}

export interface TeamSetup {
  teamId: string;
  slots: [TeamSlotConfig, TeamSlotConfig];
}

export interface ActivePlayer {
  slotKey: SlotKey;
  side: TeamSide;
  teamId: string;
  teamName: string;
  name: string;
  handicap: number;
  isSub: boolean;
}

/** Nine hole gross scores (1-9 or null when unentered) per slot key. */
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
  dateTime: string;
  week: number;
  player: string;
  scoreGross: number;
  adj: number;
}
