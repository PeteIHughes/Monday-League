import { type SubmitEvent, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdminFeedback,
  AdminFeedbackSection,
  AdminPlayerScoreEntry,
  AdminTeamPointsEntry,
  Course,
  Player,
  ScheduleMatchup,
  Team,
  WeekSchedule,
} from '../types/league';
import {
  formatScheduleTeamValue,
  getAllowedScoreWeeks,
  getNextTeamSuggestion,
  getRequiredRemovalCount,
  getWeekScheduleEntry,
  getWeekSchedulePairs,
  hasDuplicatePersonName,
  resolveCourseFromSchedule,
  validateWeekMatchups,
} from '../utils/admin';
import { formatTeamLabel } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './AdminPage.module.css';
import { AdminReplacePlayerDialog } from './AdminReplacePlayerDialog';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminPageProps {
  week: number | null;
  isLoading: boolean;
  courses: Course[];
  teams: Team[];
  subs: Player[];
  schedule: WeekSchedule[];
  adminScores: AdminPlayerScoreEntry[];
  adminTeamPoints: AdminTeamPointsEntry[];
  isSavingWeek: boolean;
  darkModeEnabled: boolean;
  isSavingDarkMode: boolean;
  isSavingPlayer: boolean;
  isSavingSub: boolean;
  isDeletingSub: boolean;
  isLoadingWeekData: boolean;
  isSavingScore: boolean;
  isSavingTeamPoints: boolean;
  isSavingSchedule: boolean;
  isSendingWeeklyEmail: boolean;
  feedback: AdminFeedback | null;
  onUpdateWeek: (nextWeek: number) => Promise<boolean>;
  onUpdateDarkMode: (enabled: boolean) => Promise<boolean>;
  onAddPlayer: (
    teamName: string,
    playerName: string,
    handicap: number,
    removePlayerNames?: string[]
  ) => Promise<boolean>;
  onAddSub: (playerName: string, handicap: number) => Promise<boolean>;
  onDeleteSub: (playerName: string) => Promise<boolean>;
  onLoadWeekData: (week: number) => Promise<boolean>;
  onSavePlayerScore: (
    week: number,
    teamName: string,
    playerName: string,
    adjGrossTotal: number
  ) => Promise<boolean>;
  onSaveTeamPoints: (
    week: number,
    teamName: string,
    teamPoints: number,
    totalPoints: number
  ) => Promise<boolean>;
  onSaveWeekSchedule: (
    week: number,
    matchups: ScheduleMatchup[],
    options: { date: string; course: string }
  ) => Promise<boolean>;
  onSendWeeklyEmail: () => Promise<boolean>;
  onRefresh: () => void;
  onLockAdmin: () => void;
}

interface PendingRosterReplacement {
  teamName: string;
  existingPlayers: Player[];
  newPlayerName: string;
  newPlayerHandicap: number;
  requiredRemovalCount: number;
  isNewTeam: boolean;
}

const NEW_TEAM_VALUE = '__new__';
const CUSTOM_PLAYER_VALUE = '__custom__';

export function AdminPage({
  week,
  isLoading,
  courses,
  teams,
  subs,
  schedule,
  adminScores,
  adminTeamPoints,
  isSavingWeek,
  darkModeEnabled,
  isSavingDarkMode,
  isSavingPlayer,
  isSavingSub,
  isDeletingSub,
  isLoadingWeekData,
  isSavingScore,
  isSavingTeamPoints,
  isSavingSchedule,
  isSendingWeeklyEmail,
  feedback,
  onUpdateWeek,
  onUpdateDarkMode,
  onAddPlayer,
  onAddSub,
  onDeleteSub,
  onLoadWeekData,
  onSavePlayerScore,
  onSaveTeamPoints,
  onSaveWeekSchedule,
  onSendWeeklyEmail,
  onRefresh,
  onLockAdmin,
}: AdminPageProps) {
  const [selectedWeek, setSelectedWeek] = useState<number>(week ?? 1);
  const [selectedTeamName, setSelectedTeamName] = useState<string>(
    teams[0]?.name ?? NEW_TEAM_VALUE
  );
  const [newTeamName, setNewTeamName] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerHandicap, setPlayerHandicap] = useState('');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [pendingReplacement, setPendingReplacement] =
    useState<PendingRosterReplacement | null>(null);

  const [subName, setSubName] = useState('');
  const [subHandicap, setSubHandicap] = useState('');
  const [subError, setSubError] = useState<string | null>(null);
  const [pendingSubDelete, setPendingSubDelete] = useState<Player | null>(null);
  const [confirmEmailOpen, setConfirmEmailOpen] = useState(false);

  const [selectedScoreWeek, setSelectedScoreWeek] = useState<number>(week ?? 1);
  const [loadedScoreWeeks, setLoadedScoreWeeks] = useState<number[]>([]);
  const [scoreTeamName, setScoreTeamName] = useState<string>(teams[0]?.name ?? '');
  const [scorePlayerSelection, setScorePlayerSelection] = useState<string>(
    teams[0]?.players[0]?.name ?? CUSTOM_PLAYER_VALUE
  );
  const [customScorePlayerName, setCustomScorePlayerName] = useState('');
  const [scoreValue, setScoreValue] = useState('');
  const [scoreFormError, setScoreFormError] = useState<string | null>(null);

  const [pointsTeamName, setPointsTeamName] = useState<string>(teams[0]?.name ?? '');
  const [teamPointsValue, setTeamPointsValue] = useState('');
  const [totalPointsValue, setTotalPointsValue] = useState('');
  const [pointsFormError, setPointsFormError] = useState<string | null>(null);

  const [selectedScheduleWeek, setSelectedScheduleWeek] = useState<number>(week ?? 1);
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    return getWeekScheduleEntry(schedule, week ?? 1)?.date ?? '';
  });
  const [scheduleCourse, setScheduleCourse] = useState<string>(() => {
    const raw = getWeekScheduleEntry(schedule, week ?? 1)?.course ?? '';
    return resolveCourseFromSchedule(raw, courses)?.name ?? raw;
  });
  const [matchupDrafts, setMatchupDrafts] = useState<
    Array<{ teamAName: string; teamBName: string }>
  >(() => {
    const pairs = getWeekSchedulePairs(schedule, week ?? 1, teams);
    if (pairs.length > 0) return pairs;
    const defaultRows = Math.max(1, Math.floor(teams.length / 2));
    return Array.from({ length: defaultRows }, () => ({
      teamAName: '',
      teamBName: '',
    }));
  });
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const prevCurrentWeekRef = useRef<number | null>(week);

  useEffect(() => {
    if (week !== null) {
      setSelectedWeek(week);
      setSelectedScoreWeek((prev) =>
        prevCurrentWeekRef.current === null || prev > week ? week : prev
      );
      if (prevCurrentWeekRef.current === null) {
        setSelectedScheduleWeek(week);
      }
    }
    prevCurrentWeekRef.current = week;
  }, [week]);

  useEffect(() => {
    const entry = getWeekScheduleEntry(schedule, selectedScheduleWeek);
    setScheduleDate(entry?.date ?? '');
    const rawCourse = entry?.course ?? '';
    setScheduleCourse(resolveCourseFromSchedule(rawCourse, courses)?.name ?? rawCourse);

    const pairs = getWeekSchedulePairs(schedule, selectedScheduleWeek, teams);
    if (pairs.length > 0) {
      setMatchupDrafts(pairs);
    } else {
      const defaultRows = Math.max(1, Math.floor(teams.length / 2));
      setMatchupDrafts(
        Array.from({ length: defaultRows }, () => ({ teamAName: '', teamBName: '' }))
      );
    }
    setScheduleError(null);
  }, [schedule, selectedScheduleWeek, teams, courses]);

  useEffect(() => {
    if (
      selectedTeamName !== NEW_TEAM_VALUE &&
      !teams.some((t) => t.name === selectedTeamName)
    ) {
      setSelectedTeamName(teams[0]?.name ?? NEW_TEAM_VALUE);
    }
  }, [teams, selectedTeamName]);

  useEffect(() => {
    if (teams.length > 0 && !teams.some((t) => t.name === scoreTeamName)) {
      setScoreTeamName(teams[0].name);
    }
    if (teams.length > 0 && !teams.some((t) => t.name === pointsTeamName)) {
      setPointsTeamName(teams[0].name);
    }
  }, [teams, scoreTeamName, pointsTeamName]);

  const nextTeamSuggestion = useMemo(() => getNextTeamSuggestion(teams), [teams]);

  const weekOptions = useMemo(() => {
    const maxScheduleWeek = schedule.reduce(
      (max, item) => (item.week > max ? item.week : max),
      0
    );
    const maxWeek = Math.max(25, (week ?? 1) + 5, maxScheduleWeek);
    return Array.from({ length: maxWeek }, (_, idx) => idx + 1);
  }, [week, schedule]);

  const allowedScoreWeeks = useMemo(() => getAllowedScoreWeeks(week), [week]);

  const totalPlayersCount = useMemo(
    () => teams.reduce((sum, t) => sum + t.players.length, 0),
    [teams]
  );

  const scoreTeam = useMemo(
    () => teams.find((t) => t.name === scoreTeamName) ?? null,
    [teams, scoreTeamName]
  );

  const pointsTeam = useMemo(
    () => teams.find((t) => t.name === pointsTeamName) ?? null,
    [teams, pointsTeamName]
  );

  const weekScoresList = useMemo(
    () => adminScores.filter((item) => item.week === selectedScoreWeek),
    [adminScores, selectedScoreWeek]
  );

  const weekTeamPointsList = useMemo(
    () => adminTeamPoints.filter((item) => item.week === selectedScoreWeek),
    [adminTeamPoints, selectedScoreWeek]
  );

  const playerOptionsForScoreTeam = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string }> = [];

    if (scoreTeam) {
      for (const p of scoreTeam.players) {
        const lower = p.name.trim().toLowerCase();
        if (lower && !seen.has(lower)) {
          seen.add(lower);
          opts.push({ value: p.name, label: p.name });
        }
      }
      const teamNameLower = scoreTeam.name.trim().toLowerCase();
      for (const entry of weekScoresList) {
        if (entry.teamName.trim().toLowerCase() === teamNameLower) {
          const lower = entry.playerName.trim().toLowerCase();
          if (lower && !seen.has(lower)) {
            seen.add(lower);
            opts.push({
              value: entry.playerName,
              label: `${entry.playerName} (Recorded)`,
            });
          }
        }
      }
    }

    for (const sub of subs) {
      const lower = sub.name.trim().toLowerCase();
      if (lower && !seen.has(lower)) {
        seen.add(lower);
        opts.push({ value: sub.name, label: `${sub.name} (Sub)` });
      }
    }

    return opts;
  }, [scoreTeam, weekScoresList, subs]);

  useEffect(() => {
    if (scorePlayerSelection === CUSTOM_PLAYER_VALUE) return;
    const valid = playerOptionsForScoreTeam.some(
      (opt) => opt.value.toLowerCase() === scorePlayerSelection.trim().toLowerCase()
    );
    if (!valid) {
      setScorePlayerSelection(
        playerOptionsForScoreTeam[0]?.value ?? CUSTOM_PLAYER_VALUE
      );
    }
  }, [playerOptionsForScoreTeam, scorePlayerSelection]);

  useEffect(() => {
    if (!scoreTeam || scorePlayerSelection === CUSTOM_PLAYER_VALUE) return;
    const matched = weekScoresList.find(
      (entry) =>
        entry.teamName.trim().toLowerCase() === scoreTeam.name.trim().toLowerCase() &&
        entry.playerName.trim().toLowerCase() === scorePlayerSelection.trim().toLowerCase()
    );
    setScoreValue(matched ? String(matched.adjGrossTotal) : '');
  }, [weekScoresList, scoreTeam, scorePlayerSelection]);

  useEffect(() => {
    if (!pointsTeam) {
      setTeamPointsValue('');
      setTotalPointsValue('');
      return;
    }
    const teamLower = pointsTeam.name.trim().toLowerCase();
    const matchedTp = weekTeamPointsList.find(
      (entry) => entry.teamName.trim().toLowerCase() === teamLower
    );
    if (matchedTp) {
      setTeamPointsValue(String(matchedTp.teamPoints));
      setTotalPointsValue(String(matchedTp.totalPoints));
      return;
    }
    const fallbackScoreRow = weekScoresList.find(
      (entry) =>
        entry.teamName.trim().toLowerCase() === teamLower &&
        (entry.teamPoints !== null || entry.totalPoints !== null)
    );
    if (fallbackScoreRow) {
      setTeamPointsValue(
        fallbackScoreRow.teamPoints !== null ? String(fallbackScoreRow.teamPoints) : ''
      );
      setTotalPointsValue(
        fallbackScoreRow.totalPoints !== null ? String(fallbackScoreRow.totalPoints) : ''
      );
      return;
    }
    setTeamPointsValue('');
    setTotalPointsValue('');
  }, [pointsTeam, weekTeamPointsList, weekScoresList]);

  const isBusy =
    isSavingWeek ||
    isSavingDarkMode ||
    isSavingPlayer ||
    isSavingSub ||
    isDeletingSub ||
    isLoadingWeekData ||
    isSavingScore ||
    isSavingTeamPoints ||
    isSavingSchedule ||
    isSendingWeeklyEmail;

  const handleConfirmSendWeeklyEmail = async () => {
    if (isBusy) return;
    setConfirmEmailOpen(false);
    await onSendWeeklyEmail();
  };

  const handleWeekSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;
    await onUpdateWeek(selectedWeek);
  };

  const handleAddPlayerSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanName = playerName.trim();
    if (!cleanName) {
      setPlayerError('Please enter a player name.');
      return;
    }

    const parsedHcp = Number.parseInt(playerHandicap.trim(), 10);
    if (
      !playerHandicap.trim() ||
      Number.isNaN(parsedHcp) ||
      parsedHcp < 0 ||
      parsedHcp > 24
    ) {
      setPlayerError('Please enter a valid handicap (0 to 24).');
      return;
    }

    if (hasDuplicatePersonName(cleanName, teams, subs)) {
      setPlayerError(`"${cleanName}" is already on the roster or subs list.`);
      return;
    }

    let resolvedTeamName = '';
    let existingPlayers: Player[] = [];
    const isNewTeam = selectedTeamName === NEW_TEAM_VALUE;

    if (isNewTeam) {
      resolvedTeamName = newTeamName.trim() || nextTeamSuggestion.teamName;
    } else {
      const matched = teams.find((t) => t.name === selectedTeamName);
      if (!matched) {
        setPlayerError('Please select a valid team.');
        return;
      }
      resolvedTeamName = matched.name;
      existingPlayers = matched.players;
    }

    setPlayerError(null);
    const requiredRemovalCount = getRequiredRemovalCount(existingPlayers.length);
    if (requiredRemovalCount > 0) {
      setPendingReplacement({
        teamName: resolvedTeamName,
        existingPlayers,
        newPlayerName: cleanName,
        newPlayerHandicap: parsedHcp,
        requiredRemovalCount,
        isNewTeam,
      });
      return;
    }

    const saved = await onAddPlayer(
      resolvedTeamName,
      cleanName,
      parsedHcp
    );
    if (saved) {
      setPlayerName('');
      setPlayerHandicap('');
      if (isNewTeam) {
        setNewTeamName('');
        setSelectedTeamName(resolvedTeamName);
      }
    }
  };

  const handleConfirmRosterReplacement = async (removePlayerNames: string[]) => {
    if (!pendingReplacement || isBusy) return;
    const saved = await onAddPlayer(
      pendingReplacement.teamName,
      pendingReplacement.newPlayerName,
      pendingReplacement.newPlayerHandicap,
      removePlayerNames
    );
    setPendingReplacement(null);
    if (saved) {
      setPlayerName('');
      setPlayerHandicap('');
    }
  };

  const handleConfirmDeleteSub = async () => {
    if (!pendingSubDelete || isBusy) return;
    const targetName = pendingSubDelete.name;
    await onDeleteSub(targetName);
    setPendingSubDelete(null);
  };

  const handleAddSubSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanName = subName.trim();
    if (!cleanName) {
      setSubError('Please enter a substitute name.');
      return;
    }

    const parsedHcp = Number.parseInt(subHandicap.trim(), 10);
    if (
      !subHandicap.trim() ||
      Number.isNaN(parsedHcp) ||
      parsedHcp < 0 ||
      parsedHcp > 24
    ) {
      setSubError('Please enter a valid handicap (0 to 24).');
      return;
    }

    if (hasDuplicatePersonName(cleanName, teams, subs)) {
      setSubError(`"${cleanName}" is already on the roster or subs list.`);
      return;
    }

    setSubError(null);
    const saved = await onAddSub(cleanName, parsedHcp);
    if (saved) {
      setSubName('');
      setSubHandicap('');
    }
  };

  const handleLoadSelectedWeek = async () => {
    if (isBusy) return;
    setScoreFormError(null);
    setPointsFormError(null);
    const ok = await onLoadWeekData(selectedScoreWeek);
    if (ok) {
      setLoadedScoreWeeks((prev) =>
        prev.includes(selectedScoreWeek) ? prev : [...prev, selectedScoreWeek]
      );
    }
  };

  const handleSaveScoreSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    if (!scoreTeam) {
      setScoreFormError('Please select a team.');
      return;
    }

    const resolvedPlayerName =
      scorePlayerSelection === CUSTOM_PLAYER_VALUE
        ? customScorePlayerName.trim()
        : scorePlayerSelection.trim();

    if (!resolvedPlayerName) {
      setScoreFormError('Please select or enter a player name.');
      return;
    }

    const trimmedScore = scoreValue.trim();
    const parsedScore = Number.parseInt(trimmedScore, 10);
    if (
      !/^\d+$/.test(trimmedScore) ||
      Number.isNaN(parsedScore) ||
      parsedScore < 1 ||
      parsedScore > 150
    ) {
      setScoreFormError('Please enter a valid adjusted gross score (1 to 150).');
      return;
    }

    setScoreFormError(null);
    const saved = await onSavePlayerScore(
      selectedScoreWeek,
      scoreTeam.name,
      resolvedPlayerName,
      parsedScore
    );
    if (saved && scorePlayerSelection === CUSTOM_PLAYER_VALUE) {
      setCustomScorePlayerName('');
      setScorePlayerSelection(resolvedPlayerName);
    }
  };

  const handleSaveTeamPointsSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    if (!pointsTeam) {
      setPointsFormError('Please select a team.');
      return;
    }

    const trimmedTeamPts = teamPointsValue.trim();
    const parsedTeamPts = Number(trimmedTeamPts);
    if (
      !trimmedTeamPts ||
      !Number.isFinite(parsedTeamPts) ||
      parsedTeamPts < 0 ||
      parsedTeamPts > 100
    ) {
      setPointsFormError('Please enter valid team points (0 to 100).');
      return;
    }

    const trimmedTotalPts = totalPointsValue.trim();
    const parsedTotalPts = Number(trimmedTotalPts);
    if (
      !trimmedTotalPts ||
      !Number.isFinite(parsedTotalPts) ||
      parsedTotalPts < 0 ||
      parsedTotalPts > 100
    ) {
      setPointsFormError('Please enter valid total points (0 to 100).');
      return;
    }

    setPointsFormError(null);
    await onSaveTeamPoints(
      selectedScoreWeek,
      pointsTeam.name,
      parsedTeamPts,
      parsedTotalPts
    );
  };

  const handleEditRecordedScore = (entry: AdminPlayerScoreEntry) => {
    setScoreFormError(null);
    const matchedTeam = teams.find(
      (t) => t.name.trim().toLowerCase() === entry.teamName.trim().toLowerCase()
    );
    if (matchedTeam) {
      setScoreTeamName(matchedTeam.name);
    }
    setCustomScorePlayerName('');
    setScorePlayerSelection(entry.playerName);
    setScoreValue(String(entry.adjGrossTotal));
  };

  const handleEditRecordedTeamPoints = (entry: AdminTeamPointsEntry) => {
    setPointsFormError(null);
    const matchedTeam = teams.find(
      (t) => t.name.trim().toLowerCase() === entry.teamName.trim().toLowerCase()
    );
    if (matchedTeam) {
      setPointsTeamName(matchedTeam.name);
    }
    setTeamPointsValue(String(entry.teamPoints));
    setTotalPointsValue(String(entry.totalPoints));
  };

  const handleSaveScheduleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isBusy) return;

    const validationError = validateWeekMatchups(matchupDrafts);
    if (validationError) {
      setScheduleError(validationError);
      return;
    }

    const formattedMatchups: ScheduleMatchup[] = [];
    for (const pair of matchupDrafts) {
      if (!pair.teamAName && !pair.teamBName) continue;
      const teamA = teams.find((t) => t.name === pair.teamAName);
      const teamB = teams.find((t) => t.name === pair.teamBName);
      if (!teamA || !teamB) {
        setScheduleError('Each matchup must have valid teams selected.');
        return;
      }
      formattedMatchups.push({
        teamA: formatScheduleTeamValue(teamA),
        teamB: formatScheduleTeamValue(teamB),
      });
    }

    setScheduleError(null);
    await onSaveWeekSchedule(selectedScheduleWeek, formattedMatchups, {
      date: scheduleDate.trim(),
      course: scheduleCourse.trim(),
    });
  };

  const isSelectedWeekLoaded = loadedScoreWeeks.includes(selectedScoreWeek);
  const configuredMatchupCount = matchupDrafts.filter(
    (m) => m.teamAName && m.teamBName
  ).length;
  const hasCustomScheduleCourse = Boolean(
    scheduleCourse.trim() &&
      !courses.some(
        (c) => c.name.toLowerCase() === scheduleCourse.trim().toLowerCase()
      )
  );

  const renderSectionFeedback = (section: AdminFeedbackSection) => {
    if (!feedback || feedback.section !== section) return null;
    return (
      <p
        role={feedback.ok ? 'status' : 'alert'}
        className={feedback.ok ? styles.feedbackOk : styles.feedbackErr}
      >
        {feedback.message}
      </p>
    );
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Admin</h1>
        <div className={shared.headerMetaGroup}>
          <span className={shared.weekMeta}>
            {isLoading
              ? 'Loading...'
              : week !== null
                ? `Current: Week ${week}`
                : 'Week Unavailable'}
          </span>
          <button
            id="admin-refresh-btn"
            type="button"
            className={shared.headerBtn}
            disabled={isLoading || isBusy}
            onClick={onRefresh}
          >
            Refresh
          </button>
          <button
            id="admin-lock-btn"
            type="button"
            className={shared.headerBtn}
            disabled={isBusy}
            onClick={onLockAdmin}
          >
            Lock
          </button>
        </div>
      </div>

      <section className={styles.card} aria-label="Send Weekly eMail">
        <div className={shared.cardHeadingRow}>
          <h2 className={shared.cardHeading}>Send Weekly eMail</h2>
          <span className={styles.metaText}>
            {week !== null ? `Week ${week}` : 'Week Unavailable'}
          </span>
        </div>

        {renderSectionFeedback('email')}

        <p className={styles.sectionDescription}>
          This will generate and send the weekly eMail to all players containing the
          matchups for the current week, any reported absences, the list of players
          with current handicaps, and the team points.
        </p>

        <div className={styles.weeklyEmailActions}>
          <button
            id="admin-send-weekly-email-btn"
            type="button"
            className={`${shared.primaryBtn} ${styles.formActionBtn}`}
            disabled={isBusy || week === null}
            onClick={() => setConfirmEmailOpen(true)}
          >
            {isSendingWeeklyEmail ? 'Sending eMail...' : 'Send Weekly eMail'}
          </button>
        </div>
      </section>

      <div className={styles.formsGrid}>
        <section className={styles.card} aria-label="Substitutes">
          <div className={shared.cardHeadingRow}>
            <h2 className={shared.cardHeading}>Substitutes</h2>
            <span className={styles.metaText}>{subs.length} subs</span>
          </div>

          {renderSectionFeedback('subs')}

          <form onSubmit={handleAddSubSubmit} className={styles.stackForm}>
            <div className={styles.nameHcpRow}>
              <div className={styles.field}>
                <label htmlFor="admin-sub-name" className={styles.label}>
                  Substitute Name
                </label>
                <input
                  id="admin-sub-name"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. Rory M"
                  value={subName}
                  disabled={isBusy}
                  onChange={(e) => {
                    setSubError(null);
                    setSubName(e.target.value);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-sub-handicap" className={styles.label}>
                  Handicap
                </label>
                <input
                  id="admin-sub-handicap"
                  type="number"
                  min={0}
                  max={24}
                  step={1}
                  inputMode="numeric"
                  className={styles.input}
                  placeholder="0–24"
                  value={subHandicap}
                  disabled={isBusy}
                  onChange={(e) => {
                    setSubError(null);
                    setSubHandicap(e.target.value);
                  }}
                />
              </div>
            </div>

            {subError && (
              <p className={styles.inlineError} role="alert">
                {subError}
              </p>
            )}

            <div className={styles.submitRow}>
              <button
                id="admin-add-sub-btn"
                type="submit"
                className={`${shared.primaryBtn} ${styles.formActionBtn}`}
                disabled={isBusy}
              >
                {isSavingSub ? 'Adding Sub...' : 'Add Sub'}
              </button>
            </div>
          </form>

          <div className={styles.directoryBlock}>
            <h3 className={styles.directoryTitle}>Current Substitutes</h3>
            {subs.length === 0 ? (
              <p className={styles.emptyText}>No substitutes listed yet.</p>
            ) : (
              <ul className={styles.directoryList}>
                {subs.map((sub) => (
                  <li key={sub.name} className={styles.directoryRow}>
                    <span className={styles.directoryKey}>{sub.name}</span>
                    <div className={styles.subRowActions}>
                      <span className={styles.directoryValue}>
                        Hcp {sub.handicap}
                      </span>
                      <button
                        type="button"
                        className={styles.deleteRowBtn}
                        aria-label={`Delete substitute ${sub.name}`}
                        disabled={isBusy}
                        onClick={() => setPendingSubDelete(sub)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className={styles.card} aria-label="Team Players">
          <div className={shared.cardHeadingRow}>
            <h2 className={shared.cardHeading}>Team Players</h2>
            <span className={styles.metaText}>
              {teams.length} teams · {totalPlayersCount} players
            </span>
          </div>

          {renderSectionFeedback('players')}

          <form onSubmit={handleAddPlayerSubmit} className={styles.stackForm}>
            <div className={styles.field}>
              <label htmlFor="admin-player-team" className={styles.label}>
                Team
              </label>
              <select
                id="admin-player-team"
                className={styles.select}
                value={selectedTeamName}
                disabled={isBusy}
                onChange={(e) => {
                  setPlayerError(null);
                  setSelectedTeamName(e.target.value);
                }}
              >
                {teams.map((team) => (
                  <option key={team.name} value={team.name}>
                    {formatTeamLabel(team.name)} (
                    {team.players.map((p) => p.name).join(' & ') || 'Empty'})
                  </option>
                ))}
                <option value={NEW_TEAM_VALUE}>
                  + New Team ({formatTeamLabel(nextTeamSuggestion.teamName)})
                </option>
              </select>
            </div>

            {selectedTeamName === NEW_TEAM_VALUE && (
              <div className={styles.field}>
                <label htmlFor="admin-new-team-name" className={styles.label}>
                  New Team Name
                </label>
                <input
                  id="admin-new-team-name"
                  type="text"
                  className={styles.input}
                  placeholder={nextTeamSuggestion.teamName}
                  value={newTeamName}
                  disabled={isBusy}
                  onChange={(e) => {
                    setPlayerError(null);
                    setNewTeamName(e.target.value);
                  }}
                />
              </div>
            )}

            <div className={styles.nameHcpRow}>
              <div className={styles.field}>
                <label htmlFor="admin-player-name" className={styles.label}>
                  Player Name
                </label>
                <input
                  id="admin-player-name"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. Tiger W"
                  value={playerName}
                  disabled={isBusy}
                  onChange={(e) => {
                    setPlayerError(null);
                    setPlayerName(e.target.value);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-player-handicap" className={styles.label}>
                  Handicap
                </label>
                <input
                  id="admin-player-handicap"
                  type="number"
                  min={0}
                  max={24}
                  step={1}
                  inputMode="numeric"
                  className={styles.input}
                  placeholder="0–24"
                  value={playerHandicap}
                  disabled={isBusy}
                  onChange={(e) => {
                    setPlayerError(null);
                    setPlayerHandicap(e.target.value);
                  }}
                />
              </div>
            </div>

            {playerError && (
              <p className={styles.inlineError} role="alert">
                {playerError}
              </p>
            )}

            <div className={styles.submitRow}>
              <button
                id="admin-add-player-btn"
                type="submit"
                className={`${shared.primaryBtn} ${styles.formActionBtn}`}
                disabled={isBusy}
              >
                {isSavingPlayer ? 'Adding Player...' : 'Add Player'}
              </button>
            </div>
          </form>

          <div className={styles.directoryBlock}>
            <h3 className={styles.directoryTitle}>Current Roster</h3>
            <ul className={styles.directoryList}>
              {teams.map((team) => (
                <li key={team.name} className={styles.directoryRow}>
                  <span className={styles.directoryKey}>{formatTeamLabel(team.name)}</span>
                  <span className={styles.directoryValue}>
                    {team.players
                      .map((p) => `${p.name} (Hcp ${p.handicap})`)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <div className={styles.formsGrid}>
        <section className={styles.card} aria-label="Change Current Week">
          <div className={shared.cardHeadingRow}>
            <h2 className={shared.cardHeading}>Current Week</h2>
            <span className={styles.metaText}>
              {week !== null ? `Deployed: Week ${week}` : 'Not set'}
            </span>
          </div>

          {renderSectionFeedback('week')}

          <form onSubmit={handleWeekSubmit} className={styles.weekForm}>
            <div className={styles.field}>
              <select
                id="admin-week-select"
                className={styles.select}
                value={selectedWeek}
                disabled={isBusy}
                onChange={(e) => setSelectedWeek(Number.parseInt(e.target.value, 10))}
              >
                {weekOptions.map((wk) => (
                  <option key={wk} value={wk}>
                    Week {wk}
                    {wk === week ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              id="admin-save-week-btn"
              type="submit"
              className={`${shared.exportBtn} ${styles.formActionBtn}`}
              disabled={isBusy || selectedWeek === week}
            >
              {isSavingWeek ? 'Updating...' : 'Update Week'}
            </button>
          </form>
        </section>

        <section className={styles.card} aria-label="Dark Mode Button">
          <div className={shared.cardHeadingRow}>
            <h2 className={shared.cardHeading}>Dark Mode Button</h2>
            <span className={styles.metaText}>
              {darkModeEnabled ? 'Shown' : 'Hidden'}
            </span>
          </div>

          {renderSectionFeedback('darkMode')}

          <p className={styles.sectionDescription}>
            Controls whether the Dark Mode / Light Mode button appears in the top menu
            based on the &ldquo;Dark Mode&rdquo; column on the Admin sheet.
          </p>

          <div className={styles.weeklyEmailActions}>
            <button
              id="admin-toggle-dark-mode-btn"
              type="button"
              className={`${darkModeEnabled ? shared.secondaryBtn : shared.primaryBtn} ${styles.formActionBtn}`}
              disabled={isBusy}
              onClick={() => void onUpdateDarkMode(!darkModeEnabled)}
            >
              {isSavingDarkMode
                ? 'Updating...'
                : darkModeEnabled
                  ? 'Hide Dark Mode Button'
                  : 'Show Dark Mode Button'}
            </button>
          </div>
        </section>
      </div>

      <section className={styles.card} aria-label="Edit Weekly Matchups">
        <div className={shared.cardHeadingRow}>
          <h2 className={shared.cardHeading}>Weekly Matchups</h2>
          <span className={styles.metaText}>
            Week {selectedScheduleWeek} · {configuredMatchupCount} matchup
            {configuredMatchupCount === 1 ? '' : 's'}
          </span>
        </div>

        {renderSectionFeedback('schedule')}

        <form onSubmit={handleSaveScheduleSubmit} className={styles.stackForm}>
          <div className={styles.scheduleHeaderControls}>
            <div className={styles.scheduleMetaGrid}>
              <div className={styles.field}>
                <label htmlFor="admin-schedule-week" className={styles.label}>
                  Schedule Week
                </label>
                <select
                  id="admin-schedule-week"
                  className={styles.select}
                  value={selectedScheduleWeek}
                  disabled={isBusy}
                  onChange={(e) =>
                    setSelectedScheduleWeek(Number.parseInt(e.target.value, 10))
                  }
                >
                  {weekOptions.map((wk) => (
                    <option key={wk} value={wk}>
                      Week {wk}
                      {wk === week ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-schedule-date" className={styles.label}>
                  Date
                </label>
                <input
                  id="admin-schedule-date"
                  type="text"
                  className={styles.input}
                  placeholder="e.g. 27-Apr-2027"
                  value={scheduleDate}
                  disabled={isBusy}
                  onChange={(e) => {
                    setScheduleError(null);
                    setScheduleDate(e.target.value);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-schedule-course" className={styles.label}>
                  Course
                </label>
                <select
                  id="admin-schedule-course"
                  className={styles.select}
                  value={scheduleCourse}
                  disabled={isBusy}
                  onChange={(e) => {
                    setScheduleError(null);
                    setScheduleCourse(e.target.value);
                  }}
                >
                  <option value="">-- Select Course --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {hasCustomScheduleCourse && (
                    <option value={scheduleCourse.trim()}>
                      {scheduleCourse.trim()}
                    </option>
                  )}
                </select>
              </div>
            </div>

            <div className={styles.scheduleAddRow}>
              <button
                id="admin-add-matchup-btn"
                type="button"
                className={shared.headerBtn}
                disabled={isBusy}
                onClick={() => {
                  setScheduleError(null);
                  setMatchupDrafts((prev) => [...prev, { teamAName: '', teamBName: '' }]);
                }}
              >
                + Add Matchup
              </button>
            </div>
          </div>

          <div className={styles.matchupsList}>
            {matchupDrafts.map((pair, idx) => (
              <div key={idx} className={styles.matchupRow}>
                <span className={styles.matchupLabel}>Match {idx + 1}</span>
                <select
                  id={`admin-schedule-row-${idx}-a`}
                  aria-label={`Match ${idx + 1} Team A`}
                  className={styles.select}
                  value={pair.teamAName}
                  disabled={isBusy}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setScheduleError(null);
                    setMatchupDrafts((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, teamAName: nextVal } : item
                      )
                    );
                  }}
                >
                  <option value="">-- Team A --</option>
                  {teams.map((t) => (
                    <option key={t.name} value={t.name}>
                      {formatTeamLabel(t.name)} ({t.players.map((p) => p.name).join(' & ')})
                    </option>
                  ))}
                </select>

                <span className={styles.vsLabel}>vs</span>

                <select
                  id={`admin-schedule-row-${idx}-b`}
                  aria-label={`Match ${idx + 1} Team B`}
                  className={styles.select}
                  value={pair.teamBName}
                  disabled={isBusy}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setScheduleError(null);
                    setMatchupDrafts((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, teamBName: nextVal } : item
                      )
                    );
                  }}
                >
                  <option value="">-- Team B --</option>
                  {teams.map((t) => (
                    <option key={t.name} value={t.name}>
                      {formatTeamLabel(t.name)} ({t.players.map((p) => p.name).join(' & ')})
                    </option>
                  ))}
                </select>

                {matchupDrafts.length > 1 && (
                  <button
                    type="button"
                    className={styles.deleteRowBtn}
                    aria-label={`Remove Match ${idx + 1}`}
                    disabled={isBusy}
                    onClick={() => {
                      setScheduleError(null);
                      setMatchupDrafts((prev) => prev.filter((_, i) => i !== idx));
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          {scheduleError && (
            <p className={styles.inlineError} role="alert">
              {scheduleError}
            </p>
          )}

          <div className={styles.submitRow}>
            <button
              id="admin-save-schedule-btn"
              type="submit"
              className={`${shared.primaryBtn} ${styles.formActionBtn}`}
              disabled={isBusy || teams.length < 2}
            >
              {isSavingSchedule ? 'Saving Matchups...' : 'Save Matchups'}
            </button>
          </div>
        </form>
      </section>

      <section className={styles.card} aria-label="Modify Weekly Scores and Points">
        <div className={shared.cardHeadingRow}>
          <h2 className={shared.cardHeading}>Weekly Scores &amp; Points</h2>
          <span className={styles.metaText}>
            {isSelectedWeekLoaded
              ? `Week ${selectedScoreWeek} loaded · ${weekScoresList.length} scores`
              : `Week ${selectedScoreWeek} (Current or previous weeks)`}
          </span>
        </div>

        {renderSectionFeedback('scores')}

        <div className={styles.weekActionBar}>
          <div className={styles.field}>
            <label htmlFor="admin-score-week" className={styles.label}>
              Target Week
            </label>
            <select
              id="admin-score-week"
              className={styles.select}
              value={selectedScoreWeek}
              disabled={isBusy}
              onChange={(e) => {
                setScoreFormError(null);
                setPointsFormError(null);
                setSelectedScoreWeek(Number.parseInt(e.target.value, 10));
              }}
            >
              {allowedScoreWeeks.map((wk) => (
                <option key={wk} value={wk}>
                  Week {wk}
                  {wk === week ? ' (Current)' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            id="admin-load-week-btn"
            type="button"
            className={`${shared.exportBtn} ${styles.formActionBtn}`}
            disabled={isBusy}
            onClick={() => {
              void handleLoadSelectedWeek();
            }}
          >
            {isLoadingWeekData ? 'Loading Week...' : 'Load Week'}
          </button>
        </div>

        <div className={styles.formsGrid}>
          <form onSubmit={handleSaveScoreSubmit} className={styles.subPanel}>
            <h3 className={styles.subPanelHeading}>Modify / Add Player Score</h3>

            <div className={styles.field}>
              <label htmlFor="admin-score-team" className={styles.label}>
                Team
              </label>
              <select
                id="admin-score-team"
                className={styles.select}
                value={scoreTeamName}
                disabled={isBusy || teams.length === 0}
                onChange={(e) => {
                  setScoreFormError(null);
                  setScoreTeamName(e.target.value);
                }}
              >
                {teams.map((team) => (
                  <option key={team.name} value={team.name}>
                    {formatTeamLabel(team.name)}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="admin-score-player" className={styles.label}>
                Player
              </label>
              <select
                id="admin-score-player"
                className={styles.select}
                value={scorePlayerSelection}
                disabled={isBusy}
                onChange={(e) => {
                  setScoreFormError(null);
                  setScorePlayerSelection(e.target.value);
                }}
              >
                {playerOptionsForScoreTeam.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                <option value={CUSTOM_PLAYER_VALUE}>
                  Other / Former Player...
                </option>
              </select>
            </div>

            {scorePlayerSelection === CUSTOM_PLAYER_VALUE && (
              <div className={styles.field}>
                <label htmlFor="admin-score-custom-player" className={styles.label}>
                  Player Name
                </label>
                <input
                  id="admin-score-custom-player"
                  type="text"
                  className={styles.input}
                  placeholder="Enter player name"
                  value={customScorePlayerName}
                  disabled={isBusy}
                  onChange={(e) => {
                    setScoreFormError(null);
                    setCustomScorePlayerName(e.target.value);
                  }}
                />
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="admin-score-value" className={styles.label}>
                Adj Gross Score (9 Holes)
              </label>
              <input
                id="admin-score-value"
                type="number"
                min={1}
                max={150}
                step={1}
                inputMode="numeric"
                className={styles.input}
                placeholder="e.g. 42"
                value={scoreValue}
                disabled={isBusy}
                onChange={(e) => {
                  setScoreFormError(null);
                  setScoreValue(e.target.value);
                }}
              />
            </div>

            {scoreFormError && (
              <p className={styles.inlineError} role="alert">
                {scoreFormError}
              </p>
            )}

            <div className={styles.submitRow}>
              <button
                id="admin-save-score-btn"
                type="submit"
                className={`${shared.primaryBtn} ${styles.formActionBtn}`}
                disabled={isBusy || teams.length === 0}
              >
                {isSavingScore ? 'Saving Score...' : 'Save Score'}
              </button>
            </div>
          </form>

          <form onSubmit={handleSaveTeamPointsSubmit} className={styles.subPanel}>
            <h3 className={styles.subPanelHeading}>Modify Match &amp; Total Points</h3>

            <div className={styles.field}>
              <label htmlFor="admin-points-team" className={styles.label}>
                Team
              </label>
              <select
                id="admin-points-team"
                className={styles.select}
                value={pointsTeamName}
                disabled={isBusy || teams.length === 0}
                onChange={(e) => {
                  setPointsFormError(null);
                  setPointsTeamName(e.target.value);
                }}
              >
                {teams.map((team) => (
                  <option key={team.name} value={team.name}>
                    {formatTeamLabel(team.name)}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.twoInputsRow}>
              <div className={styles.field}>
                <label htmlFor="admin-team-points-input" className={styles.label}>
                  Team Points
                </label>
                <input
                  id="admin-team-points-input"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  inputMode="decimal"
                  className={styles.input}
                  placeholder="e.g. 2"
                  value={teamPointsValue}
                  disabled={isBusy}
                  onChange={(e) => {
                    setPointsFormError(null);
                    setTeamPointsValue(e.target.value);
                  }}
                />
              </div>

              <div className={styles.field}>
                <label htmlFor="admin-total-points-input" className={styles.label}>
                  Total Points
                </label>
                <input
                  id="admin-total-points-input"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  inputMode="decimal"
                  className={styles.input}
                  placeholder="e.g. 21.5"
                  value={totalPointsValue}
                  disabled={isBusy}
                  onChange={(e) => {
                    setPointsFormError(null);
                    setTotalPointsValue(e.target.value);
                  }}
                />
              </div>
            </div>

            {pointsFormError && (
              <p className={styles.inlineError} role="alert">
                {pointsFormError}
              </p>
            )}

            <div className={styles.submitRow}>
              <button
                id="admin-save-points-btn"
                type="submit"
                className={`${shared.primaryBtn} ${styles.formActionBtn}`}
                disabled={isBusy || teams.length === 0}
              >
                {isSavingTeamPoints ? 'Saving Points...' : 'Save Points'}
              </button>
            </div>
          </form>
        </div>

        {(weekTeamPointsList.length > 0 ||
          weekScoresList.length > 0 ||
          isSelectedWeekLoaded) && (
          <div className={styles.directoryBlock}>
            <div className={styles.formsGrid}>
              <div>
                <h3 className={styles.directoryTitle}>
                  Week {selectedScoreWeek} Team Points
                </h3>
                {weekTeamPointsList.length === 0 ? (
                  <p className={styles.emptyText}>
                    No team points recorded for Week {selectedScoreWeek}.
                  </p>
                ) : (
                  <ul className={styles.directoryList}>
                    {weekTeamPointsList.map((entry) => (
                      <li
                        key={`${entry.week}-${entry.teamName}`}
                        className={styles.directoryRow}
                      >
                        <span className={styles.directoryKey}>{formatTeamLabel(entry.teamName)}</span>
                        <div className={styles.subRowActions}>
                          <span className={styles.directoryValue}>
                            Team {entry.teamPoints} · Total {entry.totalPoints}
                          </span>
                          <button
                            type="button"
                            className={styles.editRowBtn}
                            aria-label={`Edit points for ${formatTeamLabel(entry.teamName)}`}
                            disabled={isBusy}
                            onClick={() => handleEditRecordedTeamPoints(entry)}
                          >
                            Edit
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className={styles.directoryTitle}>
                  Week {selectedScoreWeek} Player Scores
                </h3>
                {weekScoresList.length === 0 ? (
                  <p className={styles.emptyText}>
                    No player scores recorded for Week {selectedScoreWeek}.
                  </p>
                ) : (
                  <ul className={styles.directoryList}>
                    {weekScoresList.map((entry) => (
                      <li
                        key={`${entry.week}-${entry.teamName}-${entry.playerName}`}
                        className={styles.directoryRow}
                      >
                        <span className={styles.directoryKey}>
                          {entry.playerName} ({formatTeamLabel(entry.teamName)})
                        </span>
                        <div className={styles.subRowActions}>
                          <span className={styles.directoryValue}>
                            Adj {entry.adjGrossTotal}
                          </span>
                          <button
                            type="button"
                            className={styles.editRowBtn}
                            aria-label={`Edit score for ${entry.playerName} on ${formatTeamLabel(entry.teamName)}`}
                            disabled={isBusy}
                            onClick={() => handleEditRecordedScore(entry)}
                          >
                            Edit
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <AdminReplacePlayerDialog
        open={pendingReplacement !== null}
        teamName={formatTeamLabel(pendingReplacement?.teamName ?? '')}
        existingPlayers={pendingReplacement?.existingPlayers ?? []}
        newPlayerName={pendingReplacement?.newPlayerName ?? ''}
        newPlayerHandicap={pendingReplacement?.newPlayerHandicap ?? 0}
        requiredRemovalCount={pendingReplacement?.requiredRemovalCount ?? 1}
        isSaving={isSavingPlayer}
        onConfirm={handleConfirmRosterReplacement}
        onCancel={() => {
          if (!isSavingPlayer) setPendingReplacement(null);
        }}
      />

      <ConfirmDialog
        open={pendingSubDelete !== null}
        title="Remove Substitute?"
        message={
          pendingSubDelete
            ? `Remove ${pendingSubDelete.name} (Hcp ${pendingSubDelete.handicap}) from the substitutes list?`
            : ''
        }
        confirmLabel={isDeletingSub ? 'Deleting...' : 'Delete Sub'}
        onConfirm={() => {
          void handleConfirmDeleteSub();
        }}
        onCancel={() => {
          if (!isDeletingSub) setPendingSubDelete(null);
        }}
      />

      <ConfirmDialog
        open={confirmEmailOpen}
        title={week !== null ? `Send Week ${week} Weekly eMail?` : 'Send Weekly eMail?'}
        message="This will send the weekly summary email (matchups, absences, players with current handicaps, and team points) to all players on the eMails sheet."
        confirmLabel={isSendingWeeklyEmail ? 'Sending...' : 'Send eMail'}
        onConfirm={() => {
          void handleConfirmSendWeeklyEmail();
        }}
        onCancel={() => {
          if (!isSendingWeeklyEmail) setConfirmEmailOpen(false);
        }}
      />
    </div>
  );
}
