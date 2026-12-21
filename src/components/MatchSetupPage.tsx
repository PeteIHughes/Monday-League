import { useState } from 'react';
import type { Course, Player, Team, TeamSetup, TeamSide } from '../types/league';
import { formatTeamLabel } from '../utils/uiHelpers';
import shared from './shared.module.css';
import styles from './MatchSetupPage.module.css';

interface MatchSetupPageProps {
  week: number | null;
  scheduledDate?: string | null;
  isWeekLoading?: boolean;
  courses: Course[];
  selectedCourse: Course | null;
  teams: Team[];
  subs: Player[];
  absentNames?: Set<string>;
  teamA: TeamSetup;
  teamB: TeamSetup;
  updatingSlots?: Set<string>;
  showNoShowExport: boolean;
  isExporting: boolean;
  onCourseChange: (courseId: string) => void;
  onTeamChange: (side: TeamSide, teamName: string) => void;
  onSlotAttendanceChange: (side: TeamSide, slotIndex: 0 | 1, isNoShow: boolean) => void;
  onSlotSubChange: (side: TeamSide, slotIndex: 0 | 1, subName: string | null) => void;
  onClearRequest: () => void;
  onEnterScores: () => void;
  onExportNoShow: () => void;
}

export function MatchSetupPage({
  week,
  scheduledDate = null,
  isWeekLoading = false,
  courses,
  selectedCourse,
  teams,
  subs,
  absentNames,
  teamA,
  teamB,
  updatingSlots,
  showNoShowExport,
  isExporting,
  onCourseChange,
  onTeamChange,
  onSlotAttendanceChange,
  onSlotSubChange,
  onClearRequest,
  onEnterScores,
  onExportNoShow,
}: MatchSetupPageProps) {
  const [setupError, setSetupError] = useState<string | null>(null);

  // Collect subs already chosen in any slot so we prevent picking the exact same sub twice
  const usedSubs = new Set<string>();
  for (const s of [...teamA.slots, ...teamB.slots]) {
    if (s.isNoShow && s.subName) {
      usedSubs.add(s.subName);
    }
  }

  const hasAnyTeamSelected =
    teams.some((t) => t.name === teamA.teamName) ||
    teams.some((t) => t.name === teamB.teamName);
  const areTeamsSelected =
    teams.some((t) => t.name === teamA.teamName) &&
    teams.some((t) => t.name === teamB.teamName);

  const handleEnterClick = () => {
    if (!selectedCourse) {
      setSetupError('Please select a course before entering scores.');
      return;
    }
    setSetupError(null);
    onEnterScores();
  };

  const renderTeamPanel = (side: TeamSide, setup: TeamSetup) => {
    const team = teams.find((t) => t.name === setup.teamName) ?? null;
    const activeCount = team
      ? setup.slots.filter((s) => !s.isNoShow || Boolean(s.subName)).length
      : null;

    return (
      <section
        className={`${styles.teamCard} ${
          side === 'A' ? styles.teamCardA : styles.teamCardB
        }`}
        aria-labelledby={`team-${side}-heading`}
      >
        <div className={`${styles.teamHeaderRow} ${styles.mobileHidden}`}>
          <span
            id={`team-${side}-heading`}
            className={`${styles.teamTag} ${
              side === 'A' ? styles.teamTagA : styles.teamTagB
            }`}
          >
            Team {side}
          </span>
        </div>

        <div className={styles.field}>
          {side === 'A' ? (
            <select
              id="select-team-A"
              aria-label="Team A"
              className={styles.select}
              value={setup.teamName}
              onChange={(e) => onTeamChange('A', e.target.value)}
            >
              <option value="">--Team A--</option>
              {teams.map((t) => (
                <option key={t.name} value={t.name}>
                  {formatTeamLabel(t.name)} ({t.players.map((p) => p.name).join(' & ')})
                </option>
              ))}
            </select>
          ) : (
            <div
              id="team-B-display"
              className={`${styles.teamDisplay} ${!team ? styles.teamDisplayMuted : ''}`}
              aria-label="Team B"
            >
              {team
                ? `${formatTeamLabel(team.name)} (${team.players.map((p) => p.name).join(' & ')})`
                : teamA.teamName
                  ? 'No scheduled opponent'
                  : '--Team B--'}
            </div>
          )}
        </div>

        {team && (
          <>
            <div className={styles.rosterList}>
              {([0, 1] as const).map((slotIndex) => {
                const regularPlayer = team.players[slotIndex];
                const slotConfig = setup.slots[slotIndex];
                const noShowId = `noshow-${side}-${slotIndex}`;
                const subSelectId = `sub-${side}-${slotIndex}`;
                const isReportedAbsent = Boolean(
                  regularPlayer &&
                    absentNames?.has(regularPlayer.name.toLowerCase())
                );

                const isSlotUpdating = Boolean(updatingSlots?.has(`${side}${slotIndex}`));

                return (
                  <div key={slotIndex} className={styles.slotBox}>
                    <div className={styles.slotTopRow}>
                      <div className={styles.playerIdentity}>
                        <div className={styles.playerIdentityMain}>
                          <span className={styles.playerName}>
                            {regularPlayer ? regularPlayer.name : 'Open Slot'}
                          </span>
                          {regularPlayer && (
                            <span
                              className={`${styles.playerHcp} ${
                                side === 'A' ? styles.playerHcpA : styles.playerHcpB
                              }`}
                            >
                              Hcp {regularPlayer.handicap}
                            </span>
                          )}
                        </div>
                        {isReportedAbsent && (
                          <span className={styles.absentBadge}>Absent</span>
                        )}
                      </div>

                      <label
                        htmlFor={noShowId}
                        className={`${styles.noShowToggle} ${
                          slotConfig.isNoShow ? styles.noShowToggleChecked : ''
                        } ${isSlotUpdating ? styles.noShowToggleDisabled : ''}`}
                      >
                        <input
                          id={noShowId}
                          type="checkbox"
                          className={styles.checkbox}
                          checked={slotConfig.isNoShow}
                          disabled={isSlotUpdating}
                          onChange={(e) =>
                            onSlotAttendanceChange(side, slotIndex, e.target.checked)
                          }
                        />
                        <span>No-Show</span>
                      </label>
                    </div>

                    {slotConfig.isNoShow && (
                      <div className={styles.subField}>
                        <label htmlFor={subSelectId} className={styles.subLabel}>
                          Substitute
                        </label>
                        <select
                          id={subSelectId}
                          className={styles.subSelect}
                          value={slotConfig.subName ?? ''}
                          onChange={(e) =>
                            onSlotSubChange(
                              side,
                              slotIndex,
                              e.target.value ? e.target.value : null
                            )
                          }
                        >
                          <option value="">-- Sub --</option>
                          {subs.map((sub) => {
                            const takenElsewhere =
                              usedSubs.has(sub.name) && slotConfig.subName !== sub.name;
                            const isSubAbsent = Boolean(
                              absentNames?.has(sub.name.toLowerCase())
                            );
                            return (
                              <option
                                key={sub.name}
                                value={sub.name}
                                disabled={takenElsewhere}
                              >
                                {sub.name} (Hcp {sub.handicap}){isSubAbsent ? ' — Absent' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeCount === 0 && (
              <p className={styles.teamStatusNote}>
                Full Team No-Show: Opposing team plays against Scratch (Hcp 0, +6 across hardest 6 holes).
              </p>
            )}
          </>
        )}
      </section>
    );
  };

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Match Setup</h1>
        {hasAnyTeamSelected && (
          <div className={styles.topActions}>
            {areTeamsSelected && (
              <button
                type="button"
                className={`${shared.primaryBtn} ${styles.topBtn}`}
                onClick={handleEnterClick}
              >
                Enter Scores
              </button>
            )}
            <button
              type="button"
              className={`${shared.secondaryBtn} ${styles.topBtn}`}
              onClick={onClearRequest}
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {setupError && (
        <p className={styles.validationNote} role="alert">
          {setupError}
        </p>
      )}

      <section className={styles.card} aria-label="Week and Course Selection">
        <div className={styles.controlsGrid}>
          <div className={styles.field}>
            <span
              id="week-display-label"
              className={`${styles.label} ${styles.mobileHidden}`}
            >
              Week
            </span>
            <div
              id="week-display"
              className={`${styles.weekDisplay} ${
                isWeekLoading || week === null ? styles.weekDisplayMuted : ''
              }`}
              aria-label="Week"
            >
              <span>
                {isWeekLoading
                  ? 'Loading...'
                  : week !== null
                    ? `Week ${week}`
                    : 'Unavailable'}
              </span>
              {!isWeekLoading && week !== null && scheduledDate && (
                <span className={styles.weekDate}>{scheduledDate}</span>
              )}
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="select-course" className={styles.label}>
              Course
            </label>
            <select
              id="select-course"
              className={styles.select}
              value={selectedCourse?.id ?? ''}
              onChange={(e) => {
                setSetupError(null);
                onCourseChange(e.target.value);
              }}
            >
              <option value="">--Course--</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className={styles.teamsGrid}>
        {renderTeamPanel('A', teamA)}
        {renderTeamPanel('B', teamB)}
      </div>

      {(hasAnyTeamSelected || showNoShowExport) && (
        <div className={shared.footerActions}>
          <div className={shared.footerLeft}>
            {areTeamsSelected && (
              <button
                type="button"
                className={`${shared.primaryBtn} ${styles.enterBtn}`}
                onClick={handleEnterClick}
              >
                Enter Scores
              </button>
            )}
            {hasAnyTeamSelected && (
              <button type="button" className={shared.secondaryBtn} onClick={onClearRequest}>
                Clear
              </button>
            )}
          </div>

          {showNoShowExport && (
            <div className={shared.footerRight}>
              <button
                id="setup-export-noshow-btn"
                type="button"
                className={shared.exportBtn}
                disabled={isExporting}
                onClick={onExportNoShow}
              >
                {isExporting ? 'Exporting...' : 'Export No-Show Teams'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
