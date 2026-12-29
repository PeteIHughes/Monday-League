import { useMemo, useState } from 'react';
import type {
  Course,
  PlayerStatusRecord,
  Team,
  WeekSchedule,
} from '../types/league';
import {
  buildScheduleView,
  countPastScheduleWeeks,
  formatAbsentRecordMeta,
  getAbsentRecordsForWeek,
  sortTeamsForScheduleFilter,
  type ScheduleScope,
} from '../utils/schedule';
import { findRosterTeamNameForPlayer } from '../utils/scoring';
import { formatTeamLabel } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './SchedulePage.module.css';

interface SchedulePageProps {
  week: number | null;
  isLoading: boolean;
  schedule: WeekSchedule[];
  scheduleSource: 'live' | 'unavailable';
  teams: Team[];
  courses: Course[];
  playerStatuses: PlayerStatusRecord[];
  currentUser: string | null;
}

function renderTeamPlayers(names: string[], absentNameSet: Set<string>) {
  return names.map((name, idx) => {
    const isAbsent = absentNameSet.has(name.trim().toLowerCase());
    return (
      <span key={`${name}-${idx}`}>
        {idx > 0 && <span className={styles.teamPlayerSep}> &amp; </span>}
        <span
          className={isAbsent ? styles.teamPlayerAbsent : undefined}
          aria-label={isAbsent ? `${name}, absent` : undefined}
        >
          {name}
        </span>
      </span>
    );
  });
}

export function SchedulePage({
  week,
  isLoading,
  schedule,
  scheduleSource,
  teams,
  courses,
  playerStatuses,
  currentUser,
}: SchedulePageProps) {
  const [scope, setScope] = useState<ScheduleScope>('upcoming');
  const [teamFilter, setTeamFilter] = useState<string>('');

  const sortedTeams = useMemo(() => sortTeamsForScheduleFilter(teams), [teams]);

  const userTeamName = useMemo(
    () => (currentUser ? findRosterTeamNameForPlayer(currentUser, teams) : null),
    [currentUser, teams]
  );

  const pastWeeksCount = useMemo(
    () => countPastScheduleWeeks(schedule, week),
    [schedule, week]
  );

  const effectiveScope: ScheduleScope =
    week !== null && pastWeeksCount > 0 ? scope : 'all';

  const visibleWeeks = useMemo(
    () =>
      buildScheduleView(schedule, {
        currentWeek: week,
        scope: effectiveScope,
        teamFilter,
        teams,
        courses,
        userTeamName,
      }),
    [schedule, week, effectiveScope, teamFilter, teams, courses, userTeamName]
  );

  const isMyTeamFiltered = Boolean(
    userTeamName && teamFilter.trim().toLowerCase() === userTeamName.trim().toLowerCase()
  );

  const hasFiltersActive = Boolean(teamFilter) || (effectiveScope === 'upcoming' && pastWeeksCount > 0);

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Schedule</h1>
        <span className={shared.weekMeta}>
          {isLoading && week === null
            ? 'Loading week…'
            : week !== null
              ? `Current: Week ${week}`
              : 'Season Schedule'}
        </span>
      </div>

      <section className={styles.card} aria-labelledby="schedule-heading">
        <div className={shared.cardHeadingRow}>
          <h2 id="schedule-heading" className={shared.cardHeading}>
            {effectiveScope === 'upcoming' ? 'Upcoming Matches' : 'All Matches'}
          </h2>
          {schedule.length > 0 && (
            <span className={styles.cardSubMeta}>
              {visibleWeeks.length} {visibleWeeks.length === 1 ? 'week' : 'weeks'}
              {teamFilter ? ` · ${formatTeamLabel(teamFilter)}` : ''}
            </span>
          )}
        </div>

        {schedule.length > 0 && (
          <div className={styles.filterToolbar}>
            {week !== null && pastWeeksCount > 0 && (
              <div
                className={styles.segmentedGroup}
                role="group"
                aria-label="Schedule week filter"
              >
                <button
                  type="button"
                  aria-pressed={effectiveScope === 'upcoming'}
                  className={`${styles.segmentBtn} ${
                    effectiveScope === 'upcoming' ? styles.segmentBtnActive : ''
                  }`}
                  onClick={() => setScope('upcoming')}
                >
                  Upcoming
                </button>
                <button
                  type="button"
                  aria-pressed={effectiveScope === 'all'}
                  className={`${styles.segmentBtn} ${
                    effectiveScope === 'all' ? styles.segmentBtnActive : ''
                  }`}
                  onClick={() => setScope('all')}
                >
                  All Weeks ({schedule.length})
                </button>
              </div>
            )}

            <div className={styles.teamFilterGroup}>
              <label htmlFor="schedule-team-filter" className={styles.teamFilterLabel}>
                Team
              </label>
              <select
                id="schedule-team-filter"
                className={styles.teamSelect}
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
              >
                <option value="">All Teams</option>
                {sortedTeams.map((team) => (
                  <option key={team.name} value={team.name}>
                    {formatTeamLabel(team.name)}
                  </option>
                ))}
              </select>

              {userTeamName && (
                <button
                  type="button"
                  aria-pressed={isMyTeamFiltered}
                  className={`${styles.quickMyTeamBtn} ${
                    isMyTeamFiltered ? styles.quickMyTeamBtnActive : ''
                  }`}
                  onClick={() => setTeamFilter(isMyTeamFiltered ? '' : userTeamName)}
                >
                  My Team
                </button>
              )}
            </div>
          </div>
        )}

        {isLoading && schedule.length === 0 ? (
          <p className={styles.noticeBox}>Loading schedule…</p>
        ) : scheduleSource === 'unavailable' && schedule.length === 0 ? (
          <p className={styles.noticeBox}>
            Schedule is not configured yet. Publish your Schedule sheet and add a
            &ldquo;Schedule&rdquo; key to the URLs sheet, then refresh.
          </p>
        ) : schedule.length === 0 ? (
          <p className={styles.noticeBox}>No matches have been added to the Schedule sheet yet.</p>
        ) : visibleWeeks.length === 0 ? (
          <div className={styles.noticeBox}>
            <span>
              {teamFilter
                ? `No ${effectiveScope === 'upcoming' ? 'upcoming ' : ''}matches found for ${formatTeamLabel(teamFilter)}.`
                : 'No upcoming matches remain on the schedule.'}
            </span>
            {hasFiltersActive && (
              <button
                type="button"
                className={styles.resetFilterBtn}
                onClick={() => {
                  setTeamFilter('');
                  if (pastWeeksCount > 0) setScope('all');
                }}
              >
                Show All Weeks
              </button>
            )}
          </div>
        ) : (
          <div className={styles.weeksList}>
            {visibleWeeks.map((wk) => {
              const absentRecords = getAbsentRecordsForWeek(
                playerStatuses,
                wk.week,
                week
              );
              const absentNameSet = new Set(
                absentRecords.map((r) => r.playerName.trim().toLowerCase())
              );
              return (
                <article
                  key={wk.week}
                  className={`${styles.weekSection} ${
                    wk.isCurrentWeek ? styles.weekSectionCurrent : ''
                  } ${wk.isPastWeek ? styles.weekSectionPast : ''}`}
                  aria-label={`Week ${wk.week} schedule`}
                >
                  <header className={styles.weekHeader}>
                    <div className={styles.weekTitleGroup}>
                      <h3 className={styles.weekTitle}>Week {wk.week}</h3>
                      {wk.isCurrentWeek && (
                        <span className={styles.currentTag}>This Week</span>
                      )}
                      {wk.isPastWeek && (
                        <span className={styles.pastTag}>Completed</span>
                      )}
                    </div>
                    {(wk.date || wk.courseName) && (
                      <div className={styles.weekMeta}>
                        {wk.date && <span>{wk.date}</span>}
                        {wk.courseName && (
                          <span className={styles.weekCourse}>{wk.courseName}</span>
                        )}
                      </div>
                    )}
                  </header>

                  {wk.matchups.length === 0 ? (
                    <p className={styles.emptyWeekText}>Matchups to be announced.</p>
                  ) : (
                    <div className={styles.matchupsGrid}>
                      {wk.matchups.map((matchup) => (
                        <div
                          key={matchup.id}
                          className={`${styles.matchupCard} ${
                            matchup.isUserMatch ? styles.matchupCardUser : ''
                          }`}
                        >
                          <div className={styles.teamSide}>
                            <span className={styles.teamName}>{matchup.teamALabel}</span>
                            {matchup.teamAPlayerNames.length > 0 && (
                              <span className={styles.teamPlayers}>
                                {renderTeamPlayers(
                                  matchup.teamAPlayerNames,
                                  absentNameSet
                                )}
                              </span>
                            )}
                          </div>

                          <span className={styles.vsDivider} aria-hidden="true">
                            vs
                          </span>

                          <div className={`${styles.teamSide} ${styles.teamSideRight}`}>
                            <span className={styles.teamName}>{matchup.teamBLabel}</span>
                            {matchup.teamBPlayerNames.length > 0 && (
                              <span className={styles.teamPlayers}>
                                {renderTeamPlayers(
                                  matchup.teamBPlayerNames,
                                  absentNameSet
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {absentRecords.length > 0 && (
                    <div className={styles.weekAbsences}>
                      <div className={styles.weekAbsencesHeader}>
                        <span className={styles.weekAbsencesTitle}>Absences</span>
                        <span className={styles.weekAbsencesCount}>
                          {absentRecords.length}{' '}
                          {absentRecords.length === 1 ? 'person' : 'people'}
                        </span>
                      </div>
                      <ul className={styles.weekAbsencesList}>
                        {absentRecords.map((rec) => (
                          <li key={rec.playerName} className={styles.weekAbsentItem}>
                            <span className={styles.weekAbsentName}>
                              {rec.playerName}
                            </span>
                            <span className={styles.weekAbsentMeta}>
                              {formatAbsentRecordMeta(rec)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
