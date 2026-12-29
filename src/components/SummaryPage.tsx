import { useEffect, useRef } from 'react';
import type { ActivePlayer, Course, ScoresMap, Team } from '../types/league';
import {
  areAllNineHolesCompleted,
  computeMatchSummary,
  computePlayerTotals,
  getLowestMatchHandicap,
  getRelativeHandicap,
} from '../utils/scoring';
import { formatTeamLabel, toneClass } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './SummaryPage.module.css';

interface SummaryPageProps {
  week: number | null;
  course: Course | null;
  teamAInfo: Team | null;
  teamBInfo: Team | null;
  teamAPlayers: ActivePlayer[];
  teamBPlayers: ActivePlayer[];
  scores: ScoresMap;
  onGoSetup: () => void;
  onGoScorecard: () => void;
  onGoHoleEntry: () => void;
  onExport: () => void;
  isExporting: boolean;
  allPlayersNoShow?: boolean;
  exportStatus: { ok: boolean; message: string } | null;
  onDismissExportStatus: () => void;
}

export function SummaryPage({
  week,
  course,
  teamAInfo,
  teamBInfo,
  teamAPlayers,
  teamBPlayers,
  scores,
  onGoSetup,
  onGoScorecard,
  onGoHoleEntry,
  onExport,
  isExporting,
  allPlayersNoShow = false,
  exportStatus,
  onDismissExportStatus,
}: SummaryPageProps) {
  const exportBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (exportStatus && exportBannerRef.current) {
      exportBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [exportStatus]);

  if (!course) {
    return (
      <div className={shared.page}>
        <div className={shared.headerRow}>
          <h1 className={shared.pageTitle}>Match Summary</h1>
        </div>
        <div className={shared.emptyCard}>
          <span>Select a course on Match Setup to view the match summary.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      </div>
    );
  }

  const totalPar = course.pars.reduce((sum, p) => sum + p, 0);
  const lowestMatchHcp = getLowestMatchHandicap(teamAPlayers, teamBPlayers);
  const summary = computeMatchSummary(course, teamAPlayers, teamBPlayers, scores);
  const teamALabel = teamAInfo ? formatTeamLabel(teamAInfo.name) : 'Team A';
  const teamBLabel = teamBInfo ? formatTeamLabel(teamBInfo.name) : 'Team B';
  const hasTeamAGhost = Boolean(teamAInfo && teamAPlayers.length === 0);
  const hasTeamBGhost = Boolean(teamBInfo && teamBPlayers.length === 0);
  const hasTeamASection = teamAPlayers.length > 0 || hasTeamAGhost;
  const hasTeamBSection = teamBPlayers.length > 0 || hasTeamBGhost;
  const hasMatchSelected = hasTeamASection || hasTeamBSection;
  const activePlayers = [...teamAPlayers, ...teamBPlayers];
  const canSubmit = areAllNineHolesCompleted(activePlayers, scores) || allPlayersNoShow;
  const submitDisabledReason = canSubmit
    ? undefined
    : 'Enter scores for all 9 holes to submit';

  const totalBestA = summary.holes.reduce((s, h) => s + (h.completed ? h.bestNetPtsA : 0), 0);
  const totalBestB = summary.holes.reduce((s, h) => s + (h.completed ? h.bestNetPtsB : 0), 0);
  const totalCombA = summary.holes.reduce(
    (s, h) => s + (h.completed ? h.combinedNetPtsA : 0),
    0
  );
  const totalCombB = summary.holes.reduce(
    (s, h) => s + (h.completed ? h.combinedNetPtsB : 0),
    0
  );

  const renderPlayerCard = (player: ActivePlayer) => {
    const playingHcp = getRelativeHandicap(player.handicap, lowestMatchHcp);
    const totals = computePlayerTotals(
      course,
      scores[player.slotKey],
      playingHcp
    );
    const isTeamA = player.side === 'A';

    return (
      <div
        key={player.slotKey}
        className={isTeamA ? styles.playerTotalCardA : styles.playerTotalCardB}
      >
        <div className={styles.playerHeaderRow}>
          <div className={styles.playerNameGroup}>
            <span className={styles.playerName}>{player.name}</span>
            {player.isSub && (
              <span
                className={`${styles.subBadge} ${
                  isTeamA ? styles.subBadgeA : styles.subBadgeB
                }`}
              >
                SUB
              </span>
            )}
          </div>

          {totals.adjTotal !== null && (
            <div className={styles.adjCallout} data-testid={`summary-adj-${player.slotKey}`}>
              <span className={styles.adjCalloutLabel}>Adj</span>
              <span className={styles.adjCalloutValue}>{totals.adjTotal}</span>
            </div>
          )}
        </div>

        <div className={styles.playerMetaRow}>
          <span className={styles.playerSubMeta}>
            <span className={isTeamA ? styles.teamLabelA : styles.teamLabelB}>
              {formatTeamLabel(player.teamName)}
            </span>
            <span aria-hidden="true">·</span>
            <span className={isTeamA ? styles.hcpLabelA : styles.hcpLabelB}>
              Hcp {player.handicap}
            </span>
          </span>

          {totals.grossTotal !== null && totals.netTotal !== null && (
            <span className={styles.playerSecondaryStats}>
              <span>
                Gross {totals.grossTotal}{' '}
                <span className={toneClass(totals.grossTone)}>
                  ({totals.grossDiffText})
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Net {totals.netTotal}{' '}
                <span className={toneClass(totals.netTone)}>
                  ({totals.netDiffText})
                </span>
              </span>
            </span>
          )}
        </div>
      </div>
    );
  };

  if (!hasMatchSelected) {
    return (
      <div className={shared.page}>
        <div className={shared.headerRow}>
          <h1 className={shared.pageTitle}>Match Summary</h1>
          <div className={shared.courseMeta}>
            {week !== null ? `Week ${week} · ` : ''}
            {course.name} · Par {totalPar}
          </div>
        </div>
        <div className={shared.emptyCard}>
          <span>No teams selected. Select on the Match Setup to record scores.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <div className={styles.titleGroup}>
          <h1 className={shared.pageTitle}>Match Summary</h1>
          <span className={styles.holesScoredMeta}>
            {summary.completedHolesCount} / 9 Holes Scored
          </span>
        </div>
        <div className={styles.headerActions}>
          <div className={shared.courseMeta}>
            {week !== null ? `Week ${week} · ` : ''}
            {course.name} · Par {totalPar}
          </div>
          <button
            id="summary-submit-top-btn"
            type="button"
            className={`${shared.exportBtn} ${styles.topSubmitBtn}`}
            disabled={!canSubmit || isExporting}
            title={submitDisabledReason}
            onClick={onExport}
          >
            {isExporting ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </div>

      {exportStatus && (
        <div
          ref={exportBannerRef}
          role={exportStatus.ok ? 'status' : 'alert'}
          className={`export-banner ${
            exportStatus.ok ? 'export-banner-ok' : 'export-banner-err'
          } ${shared.inlineExportBanner}`}
        >
          <span>{exportStatus.message}</span>
          <button
            type="button"
            className="export-banner-close"
            aria-label="Dismiss submit notice"
            onClick={onDismissExportStatus}
          >
            ×
          </button>
        </div>
      )}

      <section className={styles.scoreboardCard} aria-label="Final Match Totals">
        <h2 className={styles.sectionHeading}>Team Points</h2>
        <div className={styles.scoreboardGrid}>
          <div className={styles.teamScoreBlockA}>
            <span className={styles.teamName}>{teamALabel}</span>
            <span className={styles.teamPoints} data-testid="summary-points-a">
              {summary.totalPointsA}
            </span>
          </div>

          <span className={styles.vsDivider}>vs</span>

          <div className={styles.teamScoreBlockB}>
            <span className={styles.teamName}>{teamBLabel}</span>
            <span className={styles.teamPoints} data-testid="summary-points-b">
              {summary.totalPointsB}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.card} aria-label="Player Rounds">
        <h2 className={styles.sectionHeading}>Player Round</h2>
        <div className={styles.playerTotalsGrid}>
          {hasTeamASection && (
            <div className={styles.teamPlayersColumn}>
              {teamAPlayers.map(renderPlayerCard)}
              {hasTeamAGhost && (
                <div className={styles.playerTotalCardA}>
                  <div className={styles.playerHeaderRow}>
                    <span className={styles.playerName}>{teamALabel} (No-Show)</span>
                  </div>
                  <div className={styles.playerMetaRow}>
                    <span className={styles.playerSubMeta}>
                      Scratch <span className={styles.hcpLabelA}>Hcp 0</span> · +6 over par
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {hasTeamASection && hasTeamBSection && (
            <span className={styles.playerVsDivider}>vs</span>
          )}

          {hasTeamBSection && (
            <div className={styles.teamPlayersColumn}>
              {teamBPlayers.map(renderPlayerCard)}
              {hasTeamBGhost && (
                <div className={styles.playerTotalCardB}>
                  <div className={styles.playerHeaderRow}>
                    <span className={styles.playerName}>{teamBLabel} (No-Show)</span>
                  </div>
                  <div className={styles.playerMetaRow}>
                    <span className={styles.playerSubMeta}>
                      Scratch <span className={styles.hcpLabelB}>Hcp 0</span> · +6 over par
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className={styles.card} aria-label="Hole-by-Hole">
        <h2 className={styles.sectionHeading}>Hole-by-Hole</h2>
        <div className={styles.tableWrap}>
          <table className={styles.pointsTable}>
            <thead>
              <tr>
                <th scope="col">Hole</th>
                <th scope="col">Par</th>
                <th scope="col">SI</th>
                <th scope="col">Individual Net</th>
                <th scope="col">Team Net</th>
                <th scope="col">Hole Pts</th>
              </tr>
            </thead>
            <tbody>
              {summary.holes.map((h) => (
                <tr key={h.holeIndex}>
                  <td>Hole {h.holeIndex + 1}</td>
                  <td>{h.par}</td>
                  <td>{h.strokeIndexDisp}</td>
                  <td>
                    {h.completed ? (
                      <>
                        <span className={styles.ptsHighlight}>
                          <span className={styles.pointsTeamA}>{h.bestNetPtsA}</span>
                          <span className={styles.pointsSep}> - </span>
                          <span className={styles.pointsTeamB}>{h.bestNetPtsB}</span>
                        </span>
                        <span className={styles.subDetail}>
                          Net <span className={styles.pointsTeamA}>{h.teamABestNet}</span> vs{' '}
                          <span className={styles.pointsTeamB}>{h.teamBBestNet}</span>
                        </span>
                      </>
                    ) : (
                      '--'
                    )}
                  </td>
                  <td>
                    {h.completed ? (
                      <>
                        <span className={styles.ptsHighlight}>
                          <span className={styles.pointsTeamA}>{h.combinedNetPtsA}</span>
                          <span className={styles.pointsSep}> - </span>
                          <span className={styles.pointsTeamB}>{h.combinedNetPtsB}</span>
                        </span>
                        <span className={styles.subDetail}>
                          Net <span className={styles.pointsTeamA}>{h.teamACombinedNet}</span> vs{' '}
                          <span className={styles.pointsTeamB}>{h.teamBCombinedNet}</span>
                        </span>
                      </>
                    ) : (
                      '--'
                    )}
                  </td>
                  <td className={styles.ptsHighlight}>
                    {h.completed ? (
                      <>
                        <span className={styles.pointsTeamA}>{h.totalPtsA}</span>
                        <span className={styles.pointsSep}> - </span>
                        <span className={styles.pointsTeamB}>{h.totalPtsB}</span>
                      </>
                    ) : (
                      '--'
                    )}
                  </td>
                </tr>
              ))}
              <tr className={styles.totalRow}>
                <td>Total</td>
                <td>{course.pars.reduce((a, b) => a + b, 0)}</td>
                <td>—</td>
                <td>
                  <span className={styles.pointsTeamA}>{totalBestA}</span>
                  <span className={styles.pointsSep}> - </span>
                  <span className={styles.pointsTeamB}>{totalBestB}</span>
                </td>
                <td>
                  <span className={styles.pointsTeamA}>{totalCombA}</span>
                  <span className={styles.pointsSep}> - </span>
                  <span className={styles.pointsTeamB}>{totalCombB}</span>
                </td>
                <td className={styles.ptsHighlight}>
                  <span className={styles.pointsTeamA}>{summary.totalPointsA}</span>
                  <span className={styles.pointsSep}> - </span>
                  <span className={styles.pointsTeamB}>{summary.totalPointsB}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer className={shared.footerActions}>
        <div className={shared.footerLeft}>
          <button type="button" className={shared.primaryBtn} onClick={onGoScorecard}>
            Scorecard
          </button>
          <button type="button" className={shared.secondaryBtn} onClick={onGoHoleEntry}>
            Hole Scores
          </button>
        </div>
        <div className={shared.footerRight}>
          <button
            id="summary-submit-bottom-btn"
            type="button"
            className={shared.exportBtn}
            disabled={!canSubmit || isExporting}
            title={submitDisabledReason}
            onClick={onExport}
          >
            {isExporting ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </footer>
    </div>
  );
}
