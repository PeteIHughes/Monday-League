import { useState } from 'react';
import type { Course, Player, Team, TeamSetup, TeamSide } from '../types/league';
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
  onTeamChange: (side: TeamSide, teamId: string) => void;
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

  const handleEnterClick = () => {
    if (!selectedCourse) {
      setSetupError('Please select a course before entering scores.');
      return;
    }
    setSetupError(null);
    onEnterScores();
  };

  const renderTeamPanel = (
    side: TeamSide,
    setup: TeamSetup,
    otherTeamId: string
  ) => {
    const team = teams.find((t) => t.id === setup.teamId) ?? null;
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
        <div className={styles.teamHeaderRow}>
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
          <select
            id={`select-team-${side}`}
            aria-label={`Team ${side}`}
            className={styles.select}
            value={setup.teamId}
            onChange={(e) => onTeamChange(side, e.target.value)}
          >
            <option value="">--Select Team--</option>
            {teams.map((t) => (
              <option
                key={t.id}
                value={t.id}
                disabled={Boolean(otherTeamId) && t.id === otherTeamId}
              >
                {t.name} ({t.players.map((p) => p.name).join(' & ')})
              </option>
            ))}
          </select>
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
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Match Setup</h1>
      </div>

      <section className={styles.card} aria-label="Week and Course Selection">
        <h2 className={styles.cardHeading}>Match Details</h2>
        <div className={styles.controlsGrid}>
          <div className={styles.field}>
            <span id="week-display-label" className={styles.label}>
              Week
            </span>
            <div
              id="week-display"
              className={`${styles.weekDisplay} ${
                isWeekLoading || week === null ? styles.weekDisplayMuted : ''
              }`}
              aria-labelledby="week-display-label"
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
        {renderTeamPanel('A', teamA, teamB.teamId)}
        {renderTeamPanel('B', teamB, teamA.teamId)}
      </div>

      {setupError && (
        <p className={styles.validationNote} role="alert">
          {setupError}
        </p>
      )}

      <div className={styles.actionsBar}>
        <button type="button" className={styles.clearBtn} onClick={onClearRequest}>
          Clear
        </button>
        {showNoShowExport && (
          <button
            id="setup-export-noshow-btn"
            type="button"
            className={styles.exportNoShowBtn}
            disabled={isExporting}
            onClick={onExportNoShow}
          >
            {isExporting ? 'Exporting...' : 'Export No-Show Teams'}
          </button>
        )}
        <button type="button" className={styles.enterBtn} onClick={handleEnterClick}>
          Enter Scores
        </button>
      </div>
    </div>
  );
}
