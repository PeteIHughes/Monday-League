import { useMemo } from 'react';
import type {
  Course,
  PlayerHandicapEntry,
  PlayerStatusRecord,
  Team,
  TeamStanding,
  WeekSchedule,
} from '../types/league';
import {
  buildCurrentWeekMatchups,
  formatAbsentRecordMeta,
  formatMatchupNumber,
  getAbsentRecordsForWeek,
  type ResolvedMatchupPlayer,
} from '../utils/schedule';
import { findRosterTeamNameForPlayer } from '../utils/scoring';
import shared from './shared.module.css';
import styles from './MatchupsPage.module.css';

interface MatchupsPageProps {
  week: number | null;
  isLoading: boolean;
  schedule: WeekSchedule[];
  scheduleSource: 'live' | 'unavailable';
  teams: Team[];
  courses: Course[];
  standings: TeamStanding[];
  handicaps: PlayerHandicapEntry[];
  playerStatuses: PlayerStatusRecord[];
  currentUser: string | null;
  onOpenSchedule: () => void;
}

function renderTeamHeading(
  label: string,
  points: number | null,
  alignRight: boolean
) {
  return (
    <div
      className={`${styles.teamHeading} ${
        alignRight ? styles.teamHeadingRight : ''
      }`}
    >
      <span className={styles.teamName}>{label}</span>
      {points !== null && (
        <>
          <span className={styles.teamDot} aria-hidden="true" />
          <span className={styles.teamPoints}>
            {formatMatchupNumber(points)} pts
          </span>
        </>
      )}
    </div>
  );
}

function renderPlayerRow(
  player: ResolvedMatchupPlayer,
  alignRight: boolean,
  isAbsent: boolean
) {
  const hasHcp = player.handicap !== null;
  const labelParts = [player.name];
  if (hasHcp) {
    labelParts.push(`handicap ${formatMatchupNumber(player.handicap as number)}`);
  }
  if (isAbsent) {
    labelParts.push('absent');
  }
  return (
    <li
      key={player.name}
      className={`${styles.playerRow} ${
        alignRight ? styles.playerRowRight : ''
      } ${isAbsent ? styles.playerRowAbsent : ''}`}
      aria-label={labelParts.join(', ')}
    >
      <span className={styles.playerName}>{player.name}</span>
      {hasHcp && (
        <>
          <span className={styles.playerDot} aria-hidden="true" />
          <span className={styles.playerHandicap}>
            {formatMatchupNumber(player.handicap as number)}
          </span>
        </>
      )}
    </li>
  );
}

export function MatchupsPage({
  week,
  isLoading,
  schedule,
  scheduleSource,
  teams,
  courses,
  standings,
  handicaps,
  playerStatuses,
  currentUser,
  onOpenSchedule,
}: MatchupsPageProps) {
  const userTeamName = useMemo(
    () => (currentUser ? findRosterTeamNameForPlayer(currentUser, teams) : null),
    [currentUser, teams]
  );

  const currentView = useMemo(
    () =>
      buildCurrentWeekMatchups(schedule, {
        currentWeek: week,
        teams,
        courses,
        standings,
        handicaps,
        userTeamName,
      }),
    [schedule, week, teams, courses, standings, handicaps, userTeamName]
  );

  const displayWeek = currentView?.week ?? week;

  const absentRecords = useMemo(
    () =>
      displayWeek !== null
        ? getAbsentRecordsForWeek(playerStatuses, displayWeek, week)
        : [],
    [playerStatuses, displayWeek, week]
  );

  const absentNameSet = useMemo(
    () => new Set(absentRecords.map((r) => r.playerName.trim().toLowerCase())),
    [absentRecords]
  );

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>
          {displayWeek !== null ? (
            <>
              Week{' '}
              <span className={styles.pageTitleWeekNumber}>{displayWeek}</span>{' '}
              Matchups
            </>
          ) : isLoading ? (
            'Loading Matchups…'
          ) : (
            'Weekly Matchups'
          )}
        </h1>
      </div>

      <section className={styles.card} aria-labelledby="current-matchups-heading">
        {isLoading && schedule.length === 0 ? (
          <p className={styles.noticeBox}>Loading current week matchups…</p>
        ) : scheduleSource === 'unavailable' && schedule.length === 0 ? (
          <p className={styles.noticeBox}>
            Schedule is not configured yet. Publish your Schedule sheet and add a
            &ldquo;Schedule&rdquo; key to the URLs sheet, then refresh.
          </p>
        ) : schedule.length === 0 ? (
          <p className={styles.noticeBox}>
            No matches have been added to the Schedule sheet yet.
          </p>
        ) : !currentView ? (
          <div className={styles.noticeBox}>
            <span>
              No matchups are scheduled for Week {week ?? '—'} yet.
            </span>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={onOpenSchedule}
            >
              View Full Schedule
            </button>
          </div>
        ) : (
          <div className={styles.weekFrame}>
            <header className={styles.weekHeader}>
              <div className={styles.weekTitleGroup}>
                <h2 id="current-matchups-heading" className={styles.weekTitle}>
                  Week {currentView.week}
                </h2>
                {currentView.date && (
                  <span className={styles.weekDate}>{currentView.date}</span>
                )}
              </div>
              {currentView.courseName && (
                <span className={styles.weekCourse}>
                  {currentView.courseName}
                </span>
              )}
            </header>

            {currentView.matchups.length === 0 ? (
              <p className={styles.emptyWeekText}>Matchups to be announced.</p>
            ) : (
              <div className={styles.matchupsGrid}>
                {currentView.matchups.map((matchup) => (
                  <article
                    key={matchup.id}
                    className={`${styles.matchupCard} ${
                      matchup.isUserMatch ? styles.matchupCardUser : ''
                    }`}
                  >
                    <div className={styles.teamSide}>
                      {renderTeamHeading(
                        matchup.teamALabel,
                        matchup.teamAPoints,
                        false
                      )}
                      {matchup.teamAPlayers.length > 0 && (
                        <ul className={styles.playersList}>
                          {matchup.teamAPlayers.map((player) =>
                            renderPlayerRow(
                              player,
                              false,
                              absentNameSet.has(player.name.trim().toLowerCase())
                            )
                          )}
                        </ul>
                      )}
                    </div>

                    <span className={styles.vsDivider} aria-hidden="true">
                      vs
                    </span>

                    <div
                      className={`${styles.teamSide} ${styles.teamSideRight}`}
                    >
                      {renderTeamHeading(
                        matchup.teamBLabel,
                        matchup.teamBPoints,
                        true
                      )}
                      {matchup.teamBPlayers.length > 0 && (
                        <ul
                          className={`${styles.playersList} ${styles.playersListRight}`}
                        >
                          {matchup.teamBPlayers.map((player) =>
                            renderPlayerRow(
                              player,
                              true,
                              absentNameSet.has(player.name.trim().toLowerCase())
                            )
                          )}
                        </ul>
                      )}
                    </div>
                  </article>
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
          </div>
        )}
      </section>
    </div>
  );
}
