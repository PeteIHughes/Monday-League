import { useMemo, useState } from 'react';
import type { Player, PlayerHandicapEntry, Team, TeamStanding } from '../types/league';
import {
  buildRankedTeamStandings,
  enrichAndFilterHandicaps,
  type HandicapRoleFilter,
  type HandicapsSortField,
  type SortDirection,
  type StandingsSortField,
} from '../utils/standings';
import styles from './StandingsPage.module.css';

interface StandingsPageProps {
  week: number | null;
  isLoading: boolean;
  teams: Team[];
  subs: Player[];
  standings: TeamStanding[];
  handicaps: PlayerHandicapEntry[];
  pointsSource: 'live' | 'unavailable';
  handicapsSource: 'live' | 'unavailable';
  onRefresh: () => void;
}

function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function formatHandicap(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function StandingsPage({
  week,
  isLoading,
  teams,
  subs,
  standings,
  handicaps,
  pointsSource,
  handicapsSource,
  onRefresh,
}: StandingsPageProps) {
  const [teamSortBy, setTeamSortBy] = useState<StandingsSortField>('rank');
  const [teamSortDir, setTeamSortDir] = useState<SortDirection>('asc');

  const [roleFilter, setRoleFilter] = useState<HandicapRoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hcpSortBy, setHcpSortBy] = useState<HandicapsSortField>('sheet');
  const [hcpSortDir, setHcpSortDir] = useState<SortDirection>('asc');

  const rankedTeams = useMemo(
    () => buildRankedTeamStandings(standings, teams, teamSortBy, teamSortDir),
    [standings, teams, teamSortBy, teamSortDir]
  );

  const filteredHandicaps = useMemo(
    () =>
      enrichAndFilterHandicaps(handicaps, teams, subs, {
        roleFilter,
        searchQuery,
        sortBy: hcpSortBy,
        sortDir: hcpSortDir,
      }),
    [handicaps, teams, subs, roleFilter, searchQuery, hcpSortBy, hcpSortDir]
  );

  const handleTeamSort = (field: StandingsSortField) => {
    if (teamSortBy === field) {
      setTeamSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setTeamSortBy(field);
    setTeamSortDir(field === 'matchPoints' || field === 'totalPoints' ? 'desc' : 'asc');
  };

  const handleHandicapSort = (field: HandicapsSortField) => {
    if (hcpSortBy === field) {
      setHcpSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setHcpSortBy(field);
    setHcpSortDir('asc');
  };

  const renderTeamSortMark = (field: StandingsSortField) => {
    if (teamSortBy !== field) return null;
    return (
      <span className={styles.sortIndicator} aria-hidden="true">
        {teamSortDir === 'asc' ? '↑' : '↓'}
      </span>
    );
  };

  const renderHcpSortMark = (field: HandicapsSortField) => {
    if (hcpSortBy !== field) return null;
    return (
      <span className={styles.sortIndicator} aria-hidden="true">
        {hcpSortDir === 'asc' ? '↑' : '↓'}
      </span>
    );
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <h1 className={styles.pageTitle}>Standings</h1>
        <div className={styles.headerMetaGroup}>
          <span className={styles.weekMeta}>
            {isLoading && week === null
              ? 'Loading week…'
              : week !== null
                ? `Through Week ${week}`
                : 'Current Season'}
          </span>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={onRefresh}
            disabled={isLoading}
          >
            {isLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Team Standings from Points sheet */}
      <section className={styles.card} aria-labelledby="team-standings-heading">
        <div className={styles.cardHeadingRow}>
          <h2 id="team-standings-heading" className={styles.cardHeading}>
            Team Points
          </h2>
          <span className={styles.cardSubMeta}>
            {rankedTeams.length > 0
              ? `${rankedTeams.length} ${rankedTeams.length === 1 ? 'team' : 'teams'} · Ranked by Match Pts, then Total Pts`
              : 'From Points sheet'}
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
                        <span className={styles.primaryName}>{row.teamName}</span>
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

      {/* Player Handicaps & Last 3 Scores from Handicaps sheet */}
      <section className={styles.card} aria-labelledby="handicaps-heading">
        <div className={styles.cardHeadingRow}>
          <h2 id="handicaps-heading" className={styles.cardHeading}>
            Player Handicaps &amp; Last 3 Scores
          </h2>
          <span className={styles.cardSubMeta}>
            {handicaps.length > 0
              ? `${filteredHandicaps.length} of ${handicaps.length} ${
                  handicaps.length === 1 ? 'player' : 'players'
                }`
              : 'From Handicaps sheet'}
          </span>
        </div>

        {handicaps.length > 0 && (
          <div className={styles.filterToolbar}>
            <div className={styles.searchWrap}>
              <input
                type="search"
                className={styles.searchInput}
                placeholder="Search player or team…"
                aria-label="Search player or team"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className={styles.clearSearchBtn}
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  ×
                </button>
              )}
            </div>

            <div className={styles.segmentedGroup} role="group" aria-label="Filter players">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'player', label: 'Team Players' },
                  { id: 'sub', label: 'Subs' },
                ] as const
              ).map((opt) => {
                const active = roleFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    className={`${styles.segmentBtn} ${
                      active ? styles.segmentBtnActive : ''
                    }`}
                    onClick={() => setRoleFilter(opt.id)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isLoading && handicaps.length === 0 ? (
          <p className={styles.noticeBox}>Loading player handicaps…</p>
        ) : handicapsSource === 'unavailable' && handicaps.length === 0 ? (
          <p className={styles.noticeBox}>
            Player handicaps are not configured yet. Publish your Handicaps sheet and add
            a &ldquo;Handicaps&rdquo; key to the URLs sheet, then refresh.
          </p>
        ) : handicaps.length === 0 ? (
          <p className={styles.noticeBox}>
            No player handicaps recorded yet in the Handicaps sheet.
          </p>
        ) : filteredHandicaps.length === 0 ? (
          <div className={styles.noticeBox}>
            <span>No players match the current search or filter.</span>
            <button
              type="button"
              className={styles.resetFilterBtn}
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('all');
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.dataTable} aria-label="Player handicaps and last 3 scores">
              <thead>
                <tr>
                  <th
                    aria-sort={
                      hcpSortBy === 'player'
                        ? hcpSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleHandicapSort('player')}
                    >
                      <span>Player</span>
                      {renderHcpSortMark('player')}
                    </button>
                  </th>
                  <th
                    className={styles.colNum}
                    aria-sort={
                      hcpSortBy === 'handicap'
                        ? hcpSortDir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className={styles.sortBtn}
                      onClick={() => handleHandicapSort('handicap')}
                    >
                      <span>Hcp</span>
                      {renderHcpSortMark('handicap')}
                    </button>
                  </th>
                  <th className={styles.colNum}>
                    <span className={styles.staticHeaderCell}>Last 3 Scores</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredHandicaps.map((entry) => (
                  <tr key={`${entry.sheetOrder}-${entry.playerName}`}>
                    <td>
                      <div className={styles.primaryNameCell}>
                        <span className={styles.primaryName}>{entry.playerName}</span>
                        {entry.affiliation && (
                          <span className={styles.secondarySubtext}>{entry.affiliation}</span>
                        )}
                      </div>
                    </td>
                    <td className={styles.numCell}>{formatHandicap(entry.handicap)}</td>
                    <td className={styles.recentScoresCell}>
                      {entry.recentScores.length > 0 ? (
                        <div className={styles.scoresList}>
                          {entry.recentScores.map((item, idx) => (
                            <span
                              key={`${entry.playerName}-${item.weekLabel}-${idx}`}
                              className={styles.scoreBox}
                            >
                              <span className={styles.scoreValue}>
                                {formatScore(item.score)}
                              </span>
                              <span className={styles.scoreWeek}>{item.weekLabel}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className={styles.mutedDash}>—</span>
                      )}
                    </td>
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
