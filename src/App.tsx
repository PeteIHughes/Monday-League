import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HoleEntryPage } from './components/HoleEntryPage';
import { MatchSetupPage } from './components/MatchSetupPage';
import { ScorecardPage } from './components/ScorecardPage';
import { SummaryPage } from './components/SummaryPage';
import { TopNav } from './components/TopNav';
import {
  COURSES,
  exportCompletedRounds,
  loadLeagueData,
  SUBSFIXED,
  TMSFIXED,
} from './data/leagueData';
import type {
  PageId,
  PersistedLeagueState,
  Player,
  SlotKey,
  Team,
  TeamSide,
} from './types/league';
import { buildExportRows, resolveTeamActivePlayers } from './utils/scoring';
import {
  createDefaultState,
  createDefaultTeamSetup,
  createEmptyHoleScores,
  createEmptyScoresMap,
  loadPersistedState,
  savePersistedState,
} from './utils/storage';

type ConfirmMode = 'all' | 'scores' | null;

export default function App() {
  const [teams, setTeams] = useState<Team[]>(TMSFIXED);
  const [subs, setSubs] = useState<Player[]>(SUBSFIXED);
  const [state, setState] = useState<PersistedLeagueState>(() => loadPersistedState());
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Load live Google Sheets data if configured; smoothly keep mock fallback otherwise
  useEffect(() => {
    let active = true;
    loadLeagueData().then((loaded) => {
      if (!active) return;
      setTeams(loaded.teams);
      setSubs(loaded.subs);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist every state change to localStorage
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const selectedCourse = useMemo(
    () => COURSES.find((c) => c.id === state.courseId) ?? null,
    [state.courseId]
  );

  const teamAInfo = useMemo(
    () => teams.find((t) => t.id === state.teamA.teamId) ?? null,
    [teams, state.teamA.teamId]
  );

  const teamBInfo = useMemo(
    () => teams.find((t) => t.id === state.teamB.teamId) ?? null,
    [teams, state.teamB.teamId]
  );

  const teamAPlayers = useMemo(
    () => resolveTeamActivePlayers('A', state.teamA, teams, subs),
    [state.teamA, teams, subs]
  );

  const teamBPlayers = useMemo(
    () => resolveTeamActivePlayers('B', state.teamB, teams, subs),
    [state.teamB, teams, subs]
  );

  const activePlayers = useMemo(
    () => [...teamAPlayers, ...teamBPlayers],
    [teamAPlayers, teamBPlayers]
  );

  const handleNavigate = (page: PageId) => {
    setExportStatus(null);
    setState((prev) => ({ ...prev, page }));
  };

  const handleWeekChange = (week: number | null) => {
    setState((prev) => ({ ...prev, week }));
  };

  // Course Change: wipe all entered hole scores and reset active hole to Hole 1 (index 0)
  const handleCourseChange = (courseId: string) => {
    setState((prev) => ({
      ...prev,
      courseId,
      scores: createEmptyScoresMap(),
      activeHole: 0,
    }));
  };

  // Team Change: wipe all hole scores for both player slots on the changed team
  const handleTeamChange = (side: TeamSide, teamId: string) => {
    setState((prev) => {
      if (side === 'A') {
        if (teamId && teamId === prev.teamB.teamId) return prev;
        return {
          ...prev,
          teamA: createDefaultTeamSetup(teamId),
          scores: {
            ...prev.scores,
            A0: createEmptyHoleScores(),
            A1: createEmptyHoleScores(),
          },
        };
      } else {
        if (teamId && teamId === prev.teamA.teamId) return prev;
        return {
          ...prev,
          teamB: createDefaultTeamSetup(teamId),
          scores: {
            ...prev.scores,
            B0: createEmptyHoleScores(),
            B1: createEmptyHoleScores(),
          },
        };
      }
    });
  };

  // Individual Player/Sub Attendance Change: wipe hole scores ONLY for that slot
  const handleSlotAttendanceChange = (
    side: TeamSide,
    slotIndex: 0 | 1,
    isNoShow: boolean
  ) => {
    const slotKey = `${side}${slotIndex}` as SlotKey;
    setState((prev) => {
      const targetTeam = side === 'A' ? prev.teamA : prev.teamB;
      const updatedSlots: [
        { isNoShow: boolean; subName: string | null },
        { isNoShow: boolean; subName: string | null },
      ] = [
        { ...targetTeam.slots[0] },
        { ...targetTeam.slots[1] },
      ];
      updatedSlots[slotIndex] = {
        isNoShow,
        subName: isNoShow ? targetTeam.slots[slotIndex].subName : null,
      };
      return {
        ...prev,
        [side === 'A' ? 'teamA' : 'teamB']: {
          ...targetTeam,
          slots: updatedSlots,
        },
        scores: {
          ...prev.scores,
          [slotKey]: createEmptyHoleScores(),
        },
      };
    });
  };

  // Individual Sub Change: wipe hole scores ONLY for that slot
  const handleSlotSubChange = (
    side: TeamSide,
    slotIndex: 0 | 1,
    subName: string | null
  ) => {
    const slotKey = `${side}${slotIndex}` as SlotKey;
    setState((prev) => {
      const targetTeam = side === 'A' ? prev.teamA : prev.teamB;
      const updatedSlots: [
        { isNoShow: boolean; subName: string | null },
        { isNoShow: boolean; subName: string | null },
      ] = [
        { ...targetTeam.slots[0] },
        { ...targetTeam.slots[1] },
      ];
      updatedSlots[slotIndex] = {
        ...updatedSlots[slotIndex],
        subName,
      };
      return {
        ...prev,
        [side === 'A' ? 'teamA' : 'teamB']: {
          ...targetTeam,
          slots: updatedSlots,
        },
        scores: {
          ...prev.scores,
          [slotKey]: createEmptyHoleScores(),
        },
      };
    });
  };

  const handleScoreChange = (
    slotKey: SlotKey,
    holeIndex: number,
    gross: number | null
  ) => {
    setState((prev) => {
      const nextArr = [...prev.scores[slotKey]];
      nextArr[holeIndex] = gross;
      return {
        ...prev,
        scores: {
          ...prev.scores,
          [slotKey]: nextArr,
        },
      };
    });
  };

  const handleConfirmClear = () => {
    if (confirmMode === 'all') {
      const fresh = createDefaultState();
      setState(fresh);
    } else if (confirmMode === 'scores') {
      setState((prev) => ({
        ...prev,
        scores: createEmptyScoresMap(),
        activeHole: 0,
      }));
    }
    setExportStatus(null);
    setConfirmMode(null);
  };

  const handleExport = async () => {
    if (!selectedCourse) return;
    setIsExporting(true);
    setExportStatus(null);
    try {
      const rows = buildExportRows(
        state.week ?? 1,
        selectedCourse,
        activePlayers,
        state.scores
      );
      const result = await exportCompletedRounds(rows);
      setExportStatus({ ok: result.ok, message: result.message });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="app-shell">
      <TopNav activePage={state.page} onNavigate={handleNavigate} />

      <main className="app-main">
        {exportStatus && (
          <div
            role="status"
            className={`export-banner ${
              exportStatus.ok ? 'export-banner-ok' : 'export-banner-err'
            }`}
          >
            <span>{exportStatus.message}</span>
            <button
              type="button"
              className="export-banner-close"
              aria-label="Dismiss export notice"
              onClick={() => setExportStatus(null)}
            >
              ×
            </button>
          </div>
        )}

        {state.page === 'match' && (
          <MatchSetupPage
            week={state.week}
            courses={COURSES}
            selectedCourse={selectedCourse}
            teams={teams}
            subs={subs}
            teamA={state.teamA}
            teamB={state.teamB}
            onWeekChange={handleWeekChange}
            onCourseChange={handleCourseChange}
            onTeamChange={handleTeamChange}
            onSlotAttendanceChange={handleSlotAttendanceChange}
            onSlotSubChange={handleSlotSubChange}
            onClearRequest={() => setConfirmMode('all')}
            onEnterScores={() => handleNavigate('hole')}
          />
        )}

        {state.page === 'hole' && (
          <HoleEntryPage
            course={selectedCourse}
            activeHole={state.activeHole}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            scores={state.scores}
            onSelectHole={(holeIndex) =>
              setState((prev) => ({ ...prev, activeHole: holeIndex }))
            }
            onScoreChange={handleScoreChange}
            onClearRequest={() => setConfirmMode('scores')}
            onGoSetup={() => handleNavigate('match')}
            onGoScorecard={() => handleNavigate('card')}
            onExport={handleExport}
            isExporting={isExporting}
          />
        )}

        {state.page === 'card' && (
          <ScorecardPage
            week={state.week}
            course={selectedCourse}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            activePlayers={activePlayers}
            scores={state.scores}
            onScoreChange={handleScoreChange}
            onGoSetup={() => handleNavigate('match')}
            onBackToHoleEntry={() => handleNavigate('hole')}
            onClearRequest={() => setConfirmMode('scores')}
            onExport={handleExport}
            isExporting={isExporting}
          />
        )}

        {state.page === 'summary' && (
          <SummaryPage
            week={state.week}
            course={selectedCourse}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            scores={state.scores}
            onClearRequest={() => setConfirmMode('scores')}
            onGoSetup={() => handleNavigate('match')}
          />
        )}
      </main>

      <ConfirmDialog
        open={confirmMode !== null}
        title={confirmMode === 'all' ? 'Reset Match Setup?' : 'Clear Entered Scores?'}
        message={
          confirmMode === 'all'
            ? 'This will reset Week, Course, Team selections, attendance, and all entered scores.'
            : 'This will wipe all entered hole scores across all 9 holes and reset the active hole to Hole 1.'
        }
        confirmLabel={confirmMode === 'all' ? 'Reset All' : 'Clear Scores'}
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  );
}
