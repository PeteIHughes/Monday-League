import { useMemo, useState } from 'react';
import type { Player, PlayerHandicapEntry, Team } from '../types/league';
import {
  enrichAndFilterHandicaps,
  type HandicapRoleFilter,
  type HandicapsSortField,
  type SortDirection,
} from '../utils/standings';
import shared from './shared.module.css';
import styles from './StandingsPage.module.css';

interface HandicapsPageProps {
  week: number | null;
  isLoading: boolean;
  teams: Team[];
  subs: Player[];
  handicaps: PlayerHandicapEntry[];
  handicapsSource: 'live' | 'unavailable';
}

function formatHandicap(value: number | null): string {
  if (value === null) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function HandicapsPage({
  week,
  isLoading,
  teams,
  subs,
  handicaps,
  handicapsSource,
}: HandicapsPageProps) {
  const [roleFilter, setRoleFilter] = useState<HandicapRoleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hcpSortBy, setHcpSortBy] = useState<HandicapsSortField>('sheet');
  const [hcpSortDir, setHcpSortDir] = useState<SortDirection>('asc');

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

  const handleHandicapSort = (field: HandicapsSortField) => {
    if (hcpSortBy === field) {
      setHcpSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setHcpSortBy(field);
    setHcpSortDir('asc');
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
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Handicaps</h1>
        <span className={shared.weekMeta}>
          {isLoading && week === null
            ? 'Loading week…'
            : week !== null
              ? `Through Week ${week}`
              : 'Current Season'}
        </span>
      </div>

      {/* Player Handicaps & Last 3 Scores from Handicaps sheet */}
      <section className={styles.card} aria-labelledby="handicaps-heading">
        <div className={shared.cardHeadingRow}>
          <h2 id="handicaps-heading" className={shared.cardHeading}>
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
                type="text"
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
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 4L12 12M12 4L4 12"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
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
