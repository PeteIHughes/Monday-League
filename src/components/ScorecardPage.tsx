import type { ActivePlayer, Course, ScoresMap, SlotKey, Team } from '../types/league';
import {
  areAllNineHolesCompleted,
  computeHolePlayerMetrics,
  computeMatchSummary,
  computePlayerTotals,
  getLowestMatchHandicap,
  getRelativeHandicap,
} from '../utils/scoring';
import { formatTeamLabel, SCORE_OPTIONS, toneClass } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './ScorecardPage.module.css';

interface ScorecardPageProps {
  week: number | null;
  course: Course | null;
  teamAInfo: Team | null;
  teamBInfo: Team | null;
  teamAPlayers: ActivePlayer[];
  teamBPlayers: ActivePlayer[];
  activePlayers: ActivePlayer[];
  scores: ScoresMap;
  onScoreChange: (slotKey: SlotKey, holeIndex: number, gross: number | null) => void;
  onGoSetup: () => void;
  onBackToHoleEntry: () => void;
  onClearRequest: () => void;
  onExport: () => void;
  isExporting: boolean;
  exportStatus: { ok: boolean; message: string } | null;
  onDismissExportStatus: () => void;
}

export function ScorecardPage({
  week,
  course,
  teamAInfo,
  teamBInfo,
  teamAPlayers,
  teamBPlayers,
  activePlayers,
  scores,
  onScoreChange,
  onGoSetup,
  onBackToHoleEntry,
  onClearRequest,
  onExport,
  isExporting,
  exportStatus,
  onDismissExportStatus,
}: ScorecardPageProps) {
  if (!course) {
    return (
      <div className={shared.page}>
        <div className={shared.headerRow}>
          <h1 className={shared.pageTitle}>Scorecard</h1>
        </div>
        <div className={shared.emptyCard}>
          <span>Select a course on Match Setup to view the scorecard.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      </div>
    );
  }

  const totalPar = course.pars.reduce((sum, p) => sum + p, 0);
  const lowestMatchHcp = getLowestMatchHandicap(teamAPlayers, teamBPlayers);
  const hasEnteredScores = activePlayers.some((p) =>
    scores[p.slotKey].some((v) => v !== null)
  );
  const canExport = areAllNineHolesCompleted(activePlayers, scores);
  const summary = computeMatchSummary(course, teamAPlayers, teamBPlayers, scores);
  const teamALabel = teamAInfo ? formatTeamLabel(teamAInfo.name) : 'Team A';
  const teamBLabel = teamBInfo ? formatTeamLabel(teamBInfo.name) : 'Team B';

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Scorecard</h1>
        <div className={shared.courseMeta}>
          {week !== null ? `Week ${week} · ` : ''}
          {course.name} · Par {totalPar}
        </div>
      </div>

      {activePlayers.length === 0 ? (
        <div className={shared.emptyCard}>
          <span>No teams selected. Select on the Match Setup to record scores.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      ) : (
        <div className={styles.tableOuter}>
          <div className={styles.tableScroll}>
            <table className={styles.table} aria-label="9-hole scorecard">
              <thead className={styles.thead}>
                <tr>
                  <th scope="col" className={styles.stickyPlayerHeader}>
                    <div className={styles.cornerHeader}>
                      <div className={styles.cornerPlayer}>
                        <span className={styles.cornerLabel}>Player</span>
                        <svg
                          className={styles.cornerArrow}
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M8 2.5V13M8 13L3.75 8.75M8 13L12.25 8.75"
                            stroke="currentColor"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                      <div className={styles.cornerHole}>
                        <span className={styles.cornerLabel}>Hole</span>
                        <svg
                          className={styles.cornerArrow}
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M2.5 8H13M13 8L8.75 3.75M13 8L8.75 12.25"
                            stroke="currentColor"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    </div>
                  </th>
                  {course.pars.map((par, i) => (
                    <th key={i} scope="col">
                      <span className={styles.holeHeaderNum}>{i + 1}</span>
                      <span className={styles.holeHeaderMeta}>Par {par}</span>
                      <span className={styles.holeHeaderMeta}>
                        SI {course.strokeIndexDisp[i]}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className={styles.totalsHeader}>
                    <span className={styles.holeHeaderNum}>Totals</span>
                    <span className={styles.holeHeaderMeta}>Par {totalPar}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {activePlayers.map((player) => {
                  const playingHcp = getRelativeHandicap(player.handicap, lowestMatchHcp);
                  const totals = computePlayerTotals(
                    course,
                    scores[player.slotKey],
                    playingHcp
                  );
                  const isTeamA = player.side === 'A';

                  return (
                    <tr key={player.slotKey} className={styles.row}>
                      <td
                        className={
                          isTeamA ? styles.stickyPlayerCellA : styles.stickyPlayerCellB
                        }
                      >
                        <span className={styles.playerName}>{player.name}</span>
                        <span className={styles.playerMeta}>
                          <span className={isTeamA ? styles.teamLabelA : styles.teamLabelB}>
                            {formatTeamLabel(player.teamName)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={isTeamA ? styles.hcpLabelA : styles.hcpLabelB}>
                            Hcp {player.handicap}
                          </span>
                          {player.isSub && (
                            <span
                              className={`${styles.subBadge} ${
                                isTeamA ? styles.subBadgeA : styles.subBadgeB
                              }`}
                            >
                              SUB
                            </span>
                          )}
                        </span>
                      </td>

                      {course.pars.map((par, holeIdx) => {
                        const gross = scores[player.slotKey][holeIdx];
                        const metrics = computeHolePlayerMetrics(
                          gross,
                          par,
                          course.strokeIndex[holeIdx],
                          playingHcp
                        );

                        return (
                          <td key={holeIdx} className={styles.holeCell}>
                            <div className={styles.cellInner}>
                              {metrics.dots > 0 ? (
                                <div
                                  className={styles.dotsRow}
                                  aria-label={`${metrics.dots} handicap stroke dot${
                                    metrics.dots === 1 ? '' : 's'
                                  }`}
                                >
                                  {Array.from({ length: metrics.dots }, (_, dIdx) => (
                                    <span
                                      key={dIdx}
                                      className={styles.strokeDot}
                                      aria-hidden="true"
                                    />
                                  ))}
                                </div>
                              ) : (
                                <div className={styles.dotsRow} aria-hidden="true" />
                              )}

                              <select
                                aria-label={`Scorecard gross score for ${player.name} Hole ${
                                  holeIdx + 1
                                }`}
                                className={`${styles.cellSelect} ${
                                  gross !== null ? styles.cellSelectFilled : ''
                                }`}
                                value={gross === null ? '' : String(gross)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onScoreChange(
                                    player.slotKey,
                                    holeIdx,
                                    val === '' ? null : Number(val)
                                  );
                                }}
                              >
                                <option value="">--</option>
                                {SCORE_OPTIONS.map((num) => (
                                  <option key={num} value={num}>
                                    {num}
                                  </option>
                                ))}
                              </select>

                              {gross !== null && metrics.grossDiffText !== null && (
                                <div className={styles.metricsStack}>
                                  <span className={styles.metricLine}>
                                    Gross{' '}
                                    <span className={toneClass(metrics.grossTone)}>
                                      ({metrics.grossDiffText})
                                    </span>
                                  </span>
                                  {metrics.dots > 0 &&
                                    metrics.net !== null &&
                                    metrics.netDiffText !== null && (
                                      <span className={styles.metricLine}>
                                        Net {metrics.net}{' '}
                                        <span className={toneClass(metrics.netTone)}>
                                          ({metrics.netDiffText})
                                        </span>
                                      </span>
                                    )}
                                  {metrics.isCapped && metrics.adj !== null && (
                                    <span className={styles.adjLine}>
                                      Adj <span className="tone-over">{metrics.adj}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}

                      <td className={styles.totalsCell}>
                        {totals.holesCompleted > 0 && (
                          <div className={styles.totalsStack}>
                            <div className={styles.totalLine}>
                              <span className={styles.totalLabel}>Gross</span>
                              <span>
                                {totals.grossTotal}{' '}
                                <span className={toneClass(totals.grossTone)}>
                                  ({totals.grossDiffText})
                                </span>
                              </span>
                            </div>

                            <div className={styles.totalLine}>
                              <span className={styles.totalLabel}>Net</span>
                              <span>
                                {totals.netTotal}{' '}
                                <span className={toneClass(totals.netTone)}>
                                  ({totals.netDiffText})
                                </span>
                              </span>
                            </div>

                            <div className={styles.totalLine}>
                              <span className={styles.totalLabel}>Adjusted</span>
                              <span data-testid={`card-adjusted-${player.slotKey}`}>
                                {totals.adjTotal}{' '}
                                <span className={toneClass(totals.adjTone)}>
                                  ({totals.adjDiffText})
                                </span>
                              </span>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                <tr className={styles.matchPointsRow}>
                  <td className={styles.stickyPointsCell}>
                    <span className={styles.pointsRowTitle}>Match Points</span>
                    <span className={styles.pointsRowSub}>
                      <span className={styles.pointsTeamA}>{teamALabel}</span>
                      <span className={styles.pointsSep}> - </span>
                      <span className={styles.pointsTeamB}>{teamBLabel}</span>
                    </span>
                  </td>

                  {summary.holes.map((h) => (
                    <td key={h.holeIndex} data-testid={`card-hole-pts-${h.holeIndex + 1}`}>
                      {h.completed ? (
                        <span className={styles.pointsCellValue}>
                          <span className={styles.pointsTeamA}>{h.totalPtsA}</span>
                          <span className={styles.pointsSep}> / </span>
                          <span className={styles.pointsTeamB}>{h.totalPtsB}</span>
                        </span>
                      ) : (
                        <span className={styles.pointsSep}>--</span>
                      )}
                    </td>
                  ))}

                  <td className={styles.totalsPointsCell}>
                    <span className={styles.pointsTeamA}>{summary.totalPointsA}</span>
                    <span className={styles.pointsSep}> / </span>
                    <span className={styles.pointsTeamB}>{summary.totalPointsB}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activePlayers.length > 0 && (
        <div
          className={styles.bottomTotalsBar}
          aria-label="Match points summary"
          data-testid="card-total-points"
        >
          <span className={styles.bottomTotalsLabel}>
            Match Points ({summary.completedHolesCount} of 9 Holes)
          </span>
          <div className={styles.bottomTotalsScore}>
            <span className={styles.pointsTeamA}>{teamALabel}</span>
            <span className={styles.scorePair}>
              <span className={styles.pointsTeamA}>{summary.totalPointsA}</span>
              <span className={styles.pointsDivider} aria-hidden="true">/</span>
              <span className={styles.pointsTeamB}>{summary.totalPointsB}</span>
            </span>
            <span className={styles.pointsTeamB}>{teamBLabel}</span>
          </div>
        </div>
      )}

      {activePlayers.length > 0 && (
        <footer className={shared.footerActions}>
          <div className={shared.footerLeft}>
            <button type="button" className={shared.primaryBtn} onClick={onBackToHoleEntry}>
              Hole Scores
            </button>
            {hasEnteredScores && (
              <button type="button" className={shared.secondaryBtn} onClick={onClearRequest}>
                Clear
              </button>
            )}
          </div>

          {(exportStatus || canExport) && (
            <div className={shared.footerRight}>
              {exportStatus && (
                <div
                  role={exportStatus.ok ? 'status' : 'alert'}
                  className={`export-banner ${
                    exportStatus.ok ? 'export-banner-ok' : 'export-banner-err'
                  } ${shared.inlineExportBanner}`}
                >
                  <span>{exportStatus.message}</span>
                  <button
                    type="button"
                    className="export-banner-close"
                    aria-label="Dismiss export notice"
                    onClick={onDismissExportStatus}
                  >
                    ×
                  </button>
                </div>
              )}

              {canExport && (
                <button
                  id="card-export-btn"
                  type="button"
                  className={shared.exportBtn}
                  disabled={isExporting}
                  onClick={onExport}
                >
                  {isExporting ? 'Exporting...' : 'Export'}
                </button>
              )}
            </div>
          )}
        </footer>
      )}
    </div>
  );
}
