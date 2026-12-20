import type { ActivePlayer, Course, ScoresMap, SlotKey, Team } from '../types/league';
import {
  areAllNineHolesCompleted,
  computeHolePlayerMetrics,
  computeMatchSummary,
  getLowestMatchHandicap,
  getRelativeHandicap,
} from '../utils/scoring';
import { formatTeamLabel, MAX_HOLE_SCORE, MIN_HOLE_SCORE, SCORE_OPTIONS, toneClass } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './HoleEntryPage.module.css';

interface HoleEntryPageProps {
  week: number | null;
  course: Course | null;
  activeHole: number;
  teamAInfo: Team | null;
  teamBInfo: Team | null;
  teamAPlayers: ActivePlayer[];
  teamBPlayers: ActivePlayer[];
  scores: ScoresMap;
  onSelectHole: (holeIndex: number) => void;
  onScoreChange: (slotKey: SlotKey, holeIndex: number, gross: number | null) => void;
  onClearRequest: () => void;
  onGoSetup: () => void;
  onGoScorecard: () => void;
  onExport: () => void;
  isExporting: boolean;
  exportStatus: { ok: boolean; message: string } | null;
  onDismissExportStatus: () => void;
}

function getTeamSlotScores(
  players: ActivePlayer[],
  scores: ScoresMap,
  holeIdx: number
): [number | null, number | null] {
  return [
    players[0] ? scores[players[0].slotKey][holeIdx] : null,
    players[1] ? scores[players[1].slotKey][holeIdx] : null,
  ];
}

export function HoleEntryPage({
  week,
  course,
  activeHole,
  teamAInfo,
  teamBInfo,
  teamAPlayers,
  teamBPlayers,
  scores,
  onSelectHole,
  onScoreChange,
  onClearRequest,
  onGoSetup,
  onGoScorecard,
  onExport,
  isExporting,
  exportStatus,
  onDismissExportStatus,
}: HoleEntryPageProps) {
  if (!course) {
    return (
      <div className={shared.page}>
        <div className={shared.headerRow}>
          <h1 className={shared.pageTitle}>Hole Entry</h1>
        </div>
        <div className={shared.emptyCard}>
          <span>Select a course on Match Setup to start entering hole scores.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      </div>
    );
  }

  const totalPar = course.pars.reduce((sum, p) => sum + p, 0);
  const par = course.pars[activeHole];
  const strokeIndex = course.strokeIndex[activeHole];
  const strokeIndexDisp = course.strokeIndexDisp[activeHole];

  const activePlayers = [...teamAPlayers, ...teamBPlayers];
  const hasCurrentHoleScores = activePlayers.some(
    (p) => scores[p.slotKey][activeHole] !== null
  );
  const lowestMatchHcp = getLowestMatchHandicap(teamAPlayers, teamBPlayers);
  const canExport = areAllNineHolesCompleted(activePlayers, scores);
  const summary = computeMatchSummary(course, teamAPlayers, teamBPlayers, scores);
  const currentHolePoints = summary.holes[activeHole];

  const teamALabel = teamAInfo ? formatTeamLabel(teamAInfo.name) : 'Team A';
  const teamBLabel = teamBInfo ? formatTeamLabel(teamBInfo.name) : 'Team B';

  const isHoleScoredForAll = (holeIdx: number): boolean => {
    if (activePlayers.length === 0) return false;
    return activePlayers.every((p) => scores[p.slotKey][holeIdx] !== null);
  };

  const handleStep = (player: ActivePlayer, delta: -1 | 1) => {
    const current = scores[player.slotKey][activeHole];
    if (current === null) {
      onScoreChange(player.slotKey, activeHole, par);
      return;
    }
    const next = Math.min(MAX_HOLE_SCORE, Math.max(MIN_HOLE_SCORE, current + delta));
    onScoreChange(player.slotKey, activeHole, next);
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Hole Entry</h1>
        <div className={shared.courseMeta}>
          {week !== null ? `Week ${week} · ` : ''}
          {course.name} · Par {totalPar}
        </div>
      </div>

      {activePlayers.length > 0 && (
        <section className={styles.holeNavCard} aria-label="Hole navigation">
        <div className={styles.holeNavTop}>
          <button
            type="button"
            className={styles.prevNextBtn}
            disabled={activeHole === 0}
            onClick={() => onSelectHole(Math.max(0, activeHole - 1))}
          >
            <svg
              className={styles.arrowIcon}
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M13.5 8H3M3 8L7.25 3.75M3 8L7.25 12.25"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Previous Hole
          </button>

          <div className={styles.holeHeaderInfo}>
            <h1 className={styles.holeTitle}>
              Hole {activeHole + 1}
            </h1>
            <div className={styles.holeMeta}>
              Par {par} · Stroke Index {strokeIndexDisp}
            </div>
          </div>

          <button
            type="button"
            className={styles.prevNextBtn}
            disabled={activeHole === 8}
            onClick={() => onSelectHole(Math.min(8, activeHole + 1))}
          >
            Next Hole
            <svg
              className={styles.arrowIcon}
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M2.5 8H13M13 8L8.75 3.75M13 8L8.75 12.25"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        <div className={styles.carousel} role="tablist" aria-label="Select hole 1 through 9">
          {Array.from({ length: 9 }, (_, i) => {
            const isActive = i === activeHole;
            const isComplete = isHoleScoredForAll(i);
            const [a0, a1] = getTeamSlotScores(teamAPlayers, scores, i);
            const [b0, b1] = getTeamSlotScores(teamBPlayers, scores, i);

            return (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Hole ${i + 1}`}
                className={`${styles.carouselBtn} ${
                  isComplete ? styles.carouselBtnComplete : ''
                } ${isActive ? styles.carouselBtnActive : ''}`}
                onClick={() => onSelectHole(i)}
              >
                <span className={styles.carouselHoleNum}>{i + 1}</span>

                <span className={styles.miniRow} data-testid={`hole-${i + 1}-mini-a`}>
                  {a0 !== null ? (
                    <span className={styles.miniBadgeA}>{a0}</span>
                  ) : (
                    <span className={styles.miniSpacer} aria-hidden="true" />
                  )}
                  {a1 !== null ? (
                    <span className={styles.miniBadgeA}>{a1}</span>
                  ) : (
                    <span className={styles.miniSpacer} aria-hidden="true" />
                  )}
                </span>

                <span className={styles.miniRow} data-testid={`hole-${i + 1}-mini-b`}>
                  {b0 !== null ? (
                    <span className={styles.miniBadgeB}>{b0}</span>
                  ) : (
                    <span className={styles.miniSpacer} aria-hidden="true" />
                  )}
                  {b1 !== null ? (
                    <span className={styles.miniBadgeB}>{b1}</span>
                  ) : (
                    <span className={styles.miniSpacer} aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        </section>
      )}

      {teamAInfo && teamAPlayers.length === 0 && teamBPlayers.length > 0 && (
        <div className={styles.noShowNotice}>
          {teamALabel} is a full team no-show (Scratch Hcp 0, +6 applies in Summary).
        </div>
      )}
      {teamBInfo && teamBPlayers.length === 0 && teamAPlayers.length > 0 && (
        <div className={styles.noShowNotice}>
          {teamBLabel} is a full team no-show (Scratch Hcp 0, +6 applies in Summary).
        </div>
      )}

      {activePlayers.length === 0 ? (
        <div className={shared.emptyCard}>
          <span>No teams selected. Select on the Match Setup to record scores.</span>
          <button type="button" className={shared.primaryBtn} onClick={onGoSetup}>
            Go to Match Setup
          </button>
        </div>
      ) : (
        <section className={styles.playersList} aria-label="Hole player scores">
          {activePlayers.map((player) => {
            const gross = scores[player.slotKey][activeHole];
            const playingHcp = getRelativeHandicap(player.handicap, lowestMatchHcp);
            const metrics = computeHolePlayerMetrics(
              gross,
              par,
              strokeIndex,
              playingHcp
            );
            const isTeamA = player.side === 'A';

            return (
              <div
                key={player.slotKey}
                className={`${styles.playerRow} ${
                  isTeamA ? styles.playerRowA : styles.playerRowB
                }`}
                data-testid={`hole-player-row-${player.slotKey}`}
              >
                {/* Left Zone: Player Info & Stroke Dots */}
                <div className={styles.leftZone}>
                  <div className={styles.nameDotsRow}>
                    <span className={styles.playerName}>{player.name}</span>
                    {metrics.dots > 0 && (
                      <span
                        className={styles.dotsGroup}
                        aria-label={`${metrics.dots} handicap stroke dot${
                          metrics.dots === 1 ? '' : 's'
                        }`}
                      >
                        {Array.from({ length: metrics.dots }, (_, dIdx) => (
                          <span key={dIdx} className={styles.strokeDot} aria-hidden="true" />
                        ))}
                      </span>
                    )}
                  </div>
                  <div className={styles.playerSubRow}>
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
                  </div>
                </div>

                {/* Center Zone: Score Entry */}
                <div className={styles.centerZone}>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-label={`Decrease gross score for ${player.name}`}
                    disabled={gross !== null && gross <= MIN_HOLE_SCORE}
                    onClick={() => handleStep(player, -1)}
                  >
                    −
                  </button>
                  <select
                    aria-label={`Gross score for ${player.name} on Hole ${activeHole + 1}`}
                    className={styles.scoreSelect}
                    value={gross === null ? '' : String(gross)}
                    onChange={(e) => {
                      const val = e.target.value;
                      onScoreChange(
                        player.slotKey,
                        activeHole,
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
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-label={`Increase gross score for ${player.name}`}
                    disabled={gross !== null && gross >= MAX_HOLE_SCORE}
                    onClick={() => handleStep(player, 1)}
                  >
                    +
                  </button>
                </div>

                {/* Right Zone: Per-Hole Readouts (Hidden until a Gross Score is entered) */}
                <div className={styles.rightZone}>
                  {gross !== null && metrics.grossDiffText !== null && (
                    <>
                      <span className={styles.grossLine}>
                        Gross{' '}
                        <span className={`ov-mini ${toneClass(metrics.grossTone)}`}>
                          ({metrics.grossDiffText})
                        </span>
                      </span>
                      {metrics.dots > 0 && metrics.net !== null && metrics.netDiffText !== null && (
                        <span className={styles.netLine}>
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
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {activePlayers.length > 0 && currentHolePoints.completed && (
        <section className={styles.matchPointsCard} aria-label="Hole match points">
          <div className={styles.matchPointsRow}>
            <span className={styles.matchPointsLabel}>
              Hole {activeHole + 1} Match Points
            </span>
            <div className={styles.matchPointsValues} data-testid="hole-match-points">
              <span className={styles.pointsTeamA}>{teamALabel}</span>
              <span className={styles.scorePair}>
                <span className={styles.pointsTeamA}>{currentHolePoints.totalPtsA}</span>
                <span className={styles.pointsDivider} aria-hidden="true">/</span>
                <span className={styles.pointsTeamB}>{currentHolePoints.totalPtsB}</span>
              </span>
              <span className={styles.pointsTeamB}>{teamBLabel}</span>
            </div>
          </div>
          <div className={styles.matchPointsSub} data-testid="hole-match-subpoints">
            <span className={styles.subPointGroup}>
              <span>Individual</span>
              <span className={styles.subScorePair}>
                <span className={styles.pointsTeamA}>{currentHolePoints.bestNetPtsA}</span>
                <span className={styles.pointsDivider} aria-hidden="true">/</span>
                <span className={styles.pointsTeamB}>{currentHolePoints.bestNetPtsB}</span>
              </span>
            </span>
            <span className={styles.subPointGroup}>
              <span>Team</span>
              <span className={styles.subScorePair}>
                <span className={styles.pointsTeamA}>{currentHolePoints.combinedNetPtsA}</span>
                <span className={styles.pointsDivider} aria-hidden="true">/</span>
                <span className={styles.pointsTeamB}>{currentHolePoints.combinedNetPtsB}</span>
              </span>
            </span>
          </div>
        </section>
      )}

      {activePlayers.length > 0 && (
        <footer className={shared.footerActions}>
          <div className={shared.footerLeft}>
            <button type="button" className={shared.primaryBtn} onClick={onGoScorecard}>
              Scorecard
            </button>
            {hasCurrentHoleScores && (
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
                  id="hole-export-btn"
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
