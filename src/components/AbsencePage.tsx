import { type SubmitEvent, useMemo, useState } from 'react';
import type {
  Player,
  PlayerAttendanceStatus,
  PlayerStatusRecord,
  Team,
} from '../types/league';
import { formatTeamLabel } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './AbsencePage.module.css';

const AVAILABLE_WEEKS_COUNT = 20;

interface AbsencePageProps {
  week: number | null;
  currentUser: string | null;
  isAdmin: boolean;
  isLoading: boolean;
  teams: Team[];
  subs: Player[];
  allStatuses: PlayerStatusRecord[];
  isSaving: boolean;
  saveFeedback: { ok: boolean; message: string } | null;
  onSaveStatus: (
    targetWeek: number,
    playerName: string,
    role: 'player' | 'sub',
    teamName: string,
    status: PlayerAttendanceStatus
  ) => Promise<boolean>;
  onRefresh: () => void;
}

interface RosterPersonOption {
  key: string;
  name: string;
  role: 'player' | 'sub';
  teamName: string;
  label: string;
}

export function AbsencePage({
  week,
  currentUser,
  isAdmin,
  isLoading,
  teams,
  subs,
  allStatuses,
  isSaving,
  saveFeedback,
  onSaveStatus,
  onRefresh,
}: AbsencePageProps) {
  const [selectedWeekState, setSelectedWeekState] = useState<number | null>(null);
  const [selectedPersonKey, setSelectedPersonKey] = useState('');
  const [statusChoiceOverride, setStatusChoiceOverride] = useState<{
    key: string;
    status: PlayerAttendanceStatus;
  } | null>(null);

  const weekOptions = useMemo(() => {
    if (week === null) return [];
    const list: number[] = [];
    for (let i = 0; i < AVAILABLE_WEEKS_COUNT; i++) {
      list.push(week + i);
    }
    return list;
  }, [week]);

  const activeWeek = useMemo(() => {
    if (week === null) return null;
    if (selectedWeekState !== null && selectedWeekState >= week) {
      return selectedWeekState;
    }
    return week;
  }, [week, selectedWeekState]);

  const statusesForSelectedWeek = useMemo(() => {
    if (activeWeek === null) return [];
    return allStatuses.filter(
      (s) => s.week === activeWeek || (s.week === null && activeWeek === week)
    );
  }, [allStatuses, activeWeek, week]);

  const { playerOptions, subOptions, allOptions } = useMemo(() => {
    const playersList: RosterPersonOption[] = [];
    for (const team of teams) {
      for (const p of team.players) {
        playersList.push({
          key: `player::${p.name}`,
          name: p.name,
          role: 'player',
          teamName: team.name,
          label: `${p.name} (${formatTeamLabel(team.name)})`,
        });
      }
    }
    playersList.sort((a, b) => a.name.localeCompare(b.name));

    const subsList: RosterPersonOption[] = subs
      .map((s) => ({
        key: `sub::${s.name}`,
        name: s.name,
        role: 'sub' as const,
        teamName: 'Sub',
        label: `${s.name} (Sub)`,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      playerOptions: playersList,
      subOptions: subsList,
      allOptions: [...playersList, ...subsList],
    };
  }, [teams, subs]);

  const statusByName = useMemo(() => {
    const map = new Map<string, PlayerStatusRecord>();
    for (const rec of statusesForSelectedWeek) {
      map.set(rec.playerName.toLowerCase(), rec);
    }
    return map;
  }, [statusesForSelectedWeek]);

  const currentUserLower = (currentUser ?? '').trim().toLowerCase();

  const currentUserOption = useMemo(
    () =>
      currentUserLower
        ? (allOptions.find(
            (opt) => opt.name.trim().toLowerCase() === currentUserLower
          ) ?? null)
        : null,
    [allOptions, currentUserLower]
  );

  const effectivePersonKey = isAdmin
    ? selectedPersonKey
    : (currentUserOption?.key ?? '');

  const selectedPerson = useMemo(
    () => allOptions.find((opt) => opt.key === effectivePersonKey) ?? null,
    [allOptions, effectivePersonKey]
  );

  const selectedCurrentStatus: PlayerAttendanceStatus | null = selectedPerson
    ? (statusByName.get(selectedPerson.name.toLowerCase())?.status ?? 'present')
    : null;

  const choiceContextKey = `${activeWeek ?? 'none'}::${effectivePersonKey}`;
  const chosenStatus: PlayerAttendanceStatus =
    statusChoiceOverride?.key === choiceContextKey
      ? statusChoiceOverride.status
      : (selectedCurrentStatus ?? 'absent');

  const absentRecords = useMemo(() => {
    return statusesForSelectedWeek
      .filter((r) => r.status === 'absent')
      .slice()
      .sort((a, b) => a.playerName.localeCompare(b.playerName));
  }, [statusesForSelectedWeek]);

  const handleWeekChange = (nextWeekRaw: string) => {
    const parsed = Number.parseInt(nextWeekRaw, 10);
    if (Number.isNaN(parsed) || week === null || parsed < week) return;
    setSelectedWeekState(parsed);
    setStatusChoiceOverride(null);
  };

  const handlePersonChange = (nextKey: string) => {
    if (!isAdmin) return;
    setSelectedPersonKey(nextKey);
    setStatusChoiceOverride(null);
  };

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedPerson || activeWeek === null || isSaving) return;
    const saved = await onSaveStatus(
      activeWeek,
      selectedPerson.name,
      selectedPerson.role,
      selectedPerson.teamName,
      chosenStatus
    );
    if (saved) {
      setStatusChoiceOverride(null);
      if (activeWeek !== week) {
        setSelectedWeekState(null);
      }
    }
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Absences</h1>
        <div className={shared.headerMetaGroup}>
          <span className={shared.weekMeta}>
            {isLoading
              ? 'Loading...'
              : week !== null
                ? `Current: Week ${week}`
                : 'Week Unavailable'}
          </span>
          <button
            id="absence-refresh-btn"
            type="button"
            className={shared.headerBtn}
            disabled={isLoading || isSaving}
            onClick={onRefresh}
          >
            Refresh
          </button>
        </div>
      </div>

      <section className={styles.card} aria-label="Update Weekly Status">
        <h2 className={shared.cardHeading}>
          {activeWeek !== null ? `Attendance` : 'Weekly Attendance'}
        </h2>

        <form onSubmit={handleSubmit} className={styles.field}>
          <div className={styles.formTopGrid}>
            <div className={styles.field}>
              <label htmlFor="absence-week-select" className={styles.label}>
                Week
              </label>
              <select
                id="absence-week-select"
                className={styles.select}
                value={activeWeek ?? ''}
                disabled={activeWeek === null || isSaving}
                onChange={(e) => handleWeekChange(e.target.value)}
              >
                {activeWeek === null ? (
                  <option value="">Loading...</option>
                ) : (
                  weekOptions.map((w) => (
                    <option key={w} value={w}>
                      {w === week ? `Week ${w} (Current)` : `Week ${w}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="absence-person-select" className={styles.label}>
                Player or Sub
              </label>
              <select
                id="absence-person-select"
                className={styles.select}
                value={effectivePersonKey}
                disabled={isSaving || !isAdmin}
                onChange={(e) => handlePersonChange(e.target.value)}
              >
                {!isAdmin && !currentUserOption ? (
                  <option value="">
                    {currentUser ? `${currentUser}` : '-- Select Name --'}
                  </option>
                ) : (
                  <option value="">-- Select Name --</option>
                )}
                <optgroup label="Team Players">
                  {playerOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Substitutes">
                  {subOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          {selectedPerson && selectedCurrentStatus && (
            <p className={styles.currentHint}>
              Current status for {activeWeek !== null ? `Week ${activeWeek}` : 'this week'}:{' '}
              <span
                className={
                  selectedCurrentStatus === 'absent'
                    ? styles.currentHintAbsent
                    : styles.currentHintPresent
                }
              >
                {selectedCurrentStatus === 'absent' ? 'Absent' : 'Playing'}
              </span>
            </p>
          )}

          <div className={styles.field}>
            <span className={styles.label}>Status for Week {activeWeek ?? ''}</span>
            <div
              className={styles.statusToggleGrid}
              role="radiogroup"
              aria-label="Weekly attendance status"
            >
              <button
                id="status-btn-present"
                type="button"
                role="radio"
                aria-checked={chosenStatus === 'present'}
                disabled={isSaving}
                className={`${styles.statusChoiceBtn} ${
                  chosenStatus === 'present' ? styles.statusChoicePresentActive : ''
                }`}
                onClick={() =>
                  setStatusChoiceOverride({
                    key: choiceContextKey,
                    status: 'present',
                  })
                }
              >
                Playing
              </button>
              <button
                id="status-btn-absent"
                type="button"
                role="radio"
                aria-checked={chosenStatus === 'absent'}
                disabled={isSaving}
                className={`${styles.statusChoiceBtn} ${
                  chosenStatus === 'absent' ? styles.statusChoiceAbsentActive : ''
                }`}
                onClick={() =>
                  setStatusChoiceOverride({
                    key: choiceContextKey,
                    status: 'absent',
                  })
                }
              >
                Absent
              </button>
            </div>
          </div>

          {saveFeedback && (
            <p
              role={saveFeedback.ok ? 'status' : 'alert'}
              className={saveFeedback.ok ? styles.feedbackOk : styles.feedbackErr}
            >
              {saveFeedback.message}
            </p>
          )}

          <div className={styles.submitRow}>
            <button
              id="save-status-btn"
              type="submit"
              className={`${shared.primaryBtn} ${styles.saveBtn}`}
              disabled={!selectedPerson || activeWeek === null || isSaving}
            >
              {isSaving ? 'Saving...' : 'Save Status'}
            </button>
          </div>
        </form>
      </section>

      <section className={styles.card} aria-label="Absent Players and Subs">
        <div className={shared.cardHeadingRow}>
          <h2 className={shared.cardHeading}>
            {activeWeek !== null ? `Absent for Week ${activeWeek}` : 'Absent This Week'}
          </h2>
          <span className={styles.countText}>
            {absentRecords.length} {absentRecords.length === 1 ? 'person' : 'people'}
          </span>
        </div>

        {absentRecords.length === 0 ? (
          <p className={styles.emptyText}>
            {activeWeek !== null
              ? `No players or subs are marked absent for Week ${activeWeek}.`
              : 'No players or subs are marked absent.'}
          </p>
        ) : (
          <ul className={styles.absentList}>
            {absentRecords.map((rec) => {
              const canToggleBack =
                isAdmin ||
                (Boolean(currentUserLower) &&
                  rec.playerName.trim().toLowerCase() === currentUserLower);
              return (
                <li key={rec.playerName} className={styles.absentRow}>
                  <div className={styles.absentIdentity}>
                    <span className={styles.absentName}>{rec.playerName}</span>
                    <span className={styles.absentMeta}>
                      {rec.role === 'sub'
                        ? 'Sub'
                        : rec.teamName
                          ? formatTeamLabel(rec.teamName)
                          : 'Player'}
                    </span>
                  </div>
                  {canToggleBack && (
                    <button
                      type="button"
                      className={styles.markPlayingBtn}
                      disabled={isSaving || activeWeek === null}
                      onClick={() => {
                        if (activeWeek === null) return;
                        void onSaveStatus(
                          activeWeek,
                          rec.playerName,
                          rec.role,
                          rec.teamName || (rec.role === 'sub' ? 'Sub' : ''),
                          'present'
                        );
                      }}
                    >
                      Playing
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
