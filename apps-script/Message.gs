function formatScoreLines(rows) {
  return sortRowsByTeamNumber(rows).map((r) => {
    const team = String(r[2] || "").trim();
    const player = String(r[3] || "").trim();
    const rawScore = r[4];
    const hasScore =
      rawScore !== "" && rawScore !== null && rawScore !== undefined;
    const scoreText = hasScore ? `Adj Gross ${rawScore}` : "No-Show";
    const totalPts = r[5] !== "" && r[5] !== null ? r[5] : "-";
    const teamPts = r[6] !== "" && r[6] !== null ? r[6] : "-";
    return `${team} | ${player} | ${scoreText} | Match Pts: ${totalPts} | Team Pts: ${teamPts}`;
  });
}

function buildSubmissionSubject(week) {
  return `Monday League - Week ${week} Score Submission`;
}

function buildFullWeekSubject(week) {
  return `Monday League - Week ${week} Final Results (All 8 Teams)`;
}

function buildSubmissionBody(week, rows, timestamp, submittedBy) {
  const lines = formatScoreLines(rows);
  return [
    `Week ${week} match scores submitted${submittedBy ? ` by ${submittedBy}` : ""}.`,
    `Time: ${timestamp.toString()}`,
    "",
    ...lines,
  ].join("\n");
}

function buildFullWeekBody(week, weekRows, timestamp) {
  const lines = formatScoreLines(weekRows);
  return [
    `All 8 teams have reported for Week ${week}.`,
    `Completed: ${timestamp.toString()}`,
    "",
    ...lines,
  ].join("\n");
}
