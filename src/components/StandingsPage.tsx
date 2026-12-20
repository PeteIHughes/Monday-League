import { useMemo, useState } from 'react';
import type { Team, TeamStanding } from '../types/league';
import {
  buildRankedTeamStandings,
  type SortDirection,
  type StandingsSortField,
} from '../utils/standings';
import { formatTeamLabel } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './StandingsPage.module.css';

interface StandingsPageProps {
  week: number | null;
  isLoading: boolean;
  teams: Team[];
  standings: TeamStanding[];
  pointsSource: 'live' | 'unavailable';
}

function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function StandingsPage({
  week,
  isLoading,
  teams,
  standings,
  pointsSource,
}: StandingsPageProps) {
  const [teamSortBy, setTeamSortBy] = useState<StandingsSortField>('rank');
  const [teamSortDir, setTeamSortDir] = useState<SortDirection>('asc');

  const rankedTeams = useMemo(
    () => buildRankedTeamStandings(standings, teams, teamSortBy, teamSortDir),
    [standings, teams, teamSortBy, teamSortDir]
  );

  const handleTeamSort = (field: StandingsSortField) => {
    if (teamSortBy === field) {
      setTeamSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setTeamSortBy(field);
    setTeamSortDir(field === 'matchPoints' || field === 'totalPoints' ? 'desc' : 'asc');
  };

  const renderTeamSortMark = (field: StandingsSortField) => {
    if (teamSortBy !== field) return null;
    return (
      <span className={styles.sortIndicator} aria-hidden="true">
        {teamSortDir === 'asc' ? '↑' : '↓'}
      </span>
    );
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Standings</h1>
        <span className={shared.weekMeta}>
          {isLoading && week === null
            ? 'Loading week…'
            : week !== null
              ? `Through Week ${week}`
              : 'Current Season'}
        </span>
      </div>

      {/* Team Standings from Points sheet */}
      <section className={styles.card} aria-labelledby="team-standings-heading">
        <div className={shared.cardHeadingRow}>
          <h2 id="team-standings-heading" className={shared.cardHeading}>
            Team Points
          </h2>
          <span className={styles.cardSubMeta}>
            Click the column heading to change the sort order
          </span>
        </div>

        {isLoading && rankedTeams.length === 0 ? (
          <p className={styles.noticeBox}>Loading team standings…</p>
        ) : pointsSource === 'unavailable' && rankedTeams.length === 0 ? (
          <p className={styles.noticeBox}>
            Team standings are not configured yet. Publish your Points sheet and add a
            &ldquo;Points&rdquo; key to the URLs sheet, then refresh.
          </p>
        ) : rankedTeams.length === 0 ? (
          <p className={styles.noticeBox}>No team points recorded yet in the Points sheet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable} aria-label="Team standings">
              <thead>
                <tr>
                  <th
                    className={styles.rankCol}
                    aria-sort={
                      teamSortBy === 'rank'
                        ? teamSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleTeamSort('rank')}
                    >
                      <span>Rank</span>
                      {renderTeamSortMark('rank')}
                    </button>
                  </th>
                  <th
                    aria-sort={
                      teamSortBy === 'team'
                        ? teamSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleTeamSort('team')}
                    >
                      <span>Team</span>
                      {renderTeamSortMark('team')}
                    </button>
                  </th>
                  <th
                    className={styles.colNum}
                    aria-sort={
                      teamSortBy === 'matchPoints'
                        ? teamSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleTeamSort('matchPoints')}
                    >
                      <span>Match Pts</span>
                      {renderTeamSortMark('matchPoints')}
                    </button>
                  </th>
                  <th
                    className={styles.colNum}
                    aria-sort={
                      teamSortBy === 'totalPoints'
                        ? teamSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleTeamSort('totalPoints')}
                    >
                      <span>Total Pts</span>
                      {renderTeamSortMark('totalPoints')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rankedTeams.map((row) => (
                  <tr key={row.teamName}>
                    <td
                      className={`${styles.rankCell} ${
                        row.rank === 1 ? styles.rankLeader : ''
                      }`}
                    >
                      {row.isTied ? `T${row.rank}` : row.rank}
                    </td>
                    <td>
                      <div className={styles.primaryNameCell}>
                        <span className={styles.primaryName}>{formatTeamLabel(row.teamName)}</span>
                        {row.rosterNames && (
                          <span className={styles.secondarySubtext}>{row.rosterNames}</span>
                        )}
                      </div>
                    </td>
                    <td className={styles.numCell}>{formatPoints(row.matchPoints)}</td>
                    <td className={styles.totalPtsCell}>{formatPoints(row.totalPoints)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
