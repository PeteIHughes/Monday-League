function handleGetWeekData(ss, data) {
  const weekNum = parseWeekNumber(data.week);
  if (isNaN(weekNum) || weekNum < 1) {
    throw new Error("Invalid week number.");
  }

  const scoresSheet = getSheetByNames(ss, ["Scores"]);
  if (!scoresSheet) {
    throw new Error('Could not find a "Scores" tab in the spreadsheet.');
  }
  const values = scoresSheet.getDataRange().getValues();
  const scoresByKey = new Map();
  const teamPointsMap = new Map();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (parseWeekNumber(row[1]) !== weekNum) continue;

    const teamName = String(row[2] || "").trim();
    const playerName = String(row[3] || "").trim();
    if (!teamName) continue;

    const rawTotalPts = row[5];
    const rawTeamPts = row[6];
    const hasTotalPts =
      rawTotalPts !== "" &&
      rawTotalPts !== null &&
      rawTotalPts !== undefined &&
      !isNaN(Number(rawTotalPts));
    const hasTeamPts =
      rawTeamPts !== "" &&
      rawTeamPts !== null &&
      rawTeamPts !== undefined &&
      !isNaN(Number(rawTeamPts));

    const totalPoints = hasTotalPts ? Number(rawTotalPts) : null;
    const teamPoints = hasTeamPts ? Number(rawTeamPts) : null;

    if (totalPoints !== null && teamPoints !== null) {
      teamPointsMap.set(teamName.toLowerCase(), {
        week: weekNum,
        teamName: teamName,
        teamPoints: teamPoints,
        totalPoints: totalPoints,
      });
    }

    const rawAdj = row[4];
    const hasAdj =
      rawAdj !== "" &&
      rawAdj !== null &&
      rawAdj !== undefined &&
      !isNaN(Number(rawAdj));

    if (playerName && playerName.toLowerCase() !== "no-show" && hasAdj) {
      const scoreKey = `${teamName.toLowerCase()}::${playerName.toLowerCase()}`;
      scoresByKey.set(scoreKey, {
        week: weekNum,
        teamName: teamName,
        playerName: playerName,
        adjGrossTotal: Number(rawAdj),
        totalPoints: totalPoints,
        teamPoints: teamPoints,
      });
    }
  }

  return {
    status: "success",
    action: "getWeekData",
    week: weekNum,
    scores: Array.from(scoresByKey.values()),
    teamPoints: Array.from(teamPointsMap.values()),
  };
}

function handleUpsertPlayerScore(ss, data) {
  const weekNum = parseWeekNumber(data.week);
  const teamName = String(data.teamName || "").trim();
  const playerName = String(data.playerName || "").trim();
  const adjGrossTotal = Number(data.adjGrossTotal);

  if (
    isNaN(weekNum) ||
    weekNum < 1 ||
    !teamName ||
    !playerName ||
    isNaN(adjGrossTotal)
  ) {
    throw new Error(
      "Missing or invalid week, teamName, playerName, or adjGrossTotal.",
    );
  }

  const scoresSheet = getSheetByNames(ss, ["Scores"]);
  if (!scoresSheet) {
    throw new Error('Could not find a "Scores" tab in the spreadsheet.');
  }
  const values = scoresSheet.getDataRange().getValues();
  const targetTeamLower = teamName.toLowerCase();
  const targetPlayerLower = playerName.toLowerCase();

  let matchedRowNum = -1;
  let existingTeamTotalPts = "";
  let existingTeamPts = "";

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (parseWeekNumber(row[1]) !== weekNum) continue;
    const rowTeam = String(row[2] || "")
      .trim()
      .toLowerCase();
    if (rowTeam !== targetTeamLower) continue;

    if (
      existingTeamTotalPts === "" &&
      row[5] !== "" &&
      row[5] !== null &&
      row[5] !== undefined
    ) {
      existingTeamTotalPts = row[5];
    }
    if (
      existingTeamPts === "" &&
      row[6] !== "" &&
      row[6] !== null &&
      row[6] !== undefined
    ) {
      existingTeamPts = row[6];
    }

    const rowPlayer = String(row[3] || "")
      .trim()
      .toLowerCase();
    if (rowPlayer === targetPlayerLower) {
      matchedRowNum = i + 1;
    }
  }

  if (matchedRowNum !== -1) {
    scoresSheet.getRange(matchedRowNum, 5).setValue(adjGrossTotal);
  } else {
    scoresSheet.appendRow([
      new Date(),
      weekNum,
      teamName,
      playerName,
      adjGrossTotal,
      existingTeamTotalPts,
      existingTeamPts,
      "Admin",
    ]);
    scoresSheet
      .getRange(scoresSheet.getLastRow(), 1)
      .setNumberFormat("m/d/yyyy h:mm am/pm");
  }

  // Sync into Handicaps only if a column
  // for this week already exists
  syncPlayerScoreToHandicapsIfWeekExists(
    ss,
    weekNum,
    playerName,
    adjGrossTotal,
  );

  return {
    status: "success",
    action: "upsertPlayerScore",
    week: weekNum,
    teamName: teamName,
    playerName: playerName,
    adjGrossTotal: adjGrossTotal,
    updatedExisting: matchedRowNum !== -1,
  };
}

function handleUpdateTeamPoints(ss, data) {
  const weekNum = parseWeekNumber(data.week);
  const teamName = String(data.teamName || "").trim();
  const teamPoints = Number(data.teamPoints);
  const totalPoints = Number(data.totalPoints);

  if (
    isNaN(weekNum) ||
    weekNum < 1 ||
    !teamName ||
    isNaN(teamPoints) ||
    isNaN(totalPoints)
  ) {
    throw new Error(
      "Missing or invalid week, teamName, teamPoints, or totalPoints.",
    );
  }

  const scoresSheet = getSheetByNames(ss, ["Scores"]);
  if (!scoresSheet) {
    throw new Error('Could not find a "Scores" tab in the spreadsheet.');
  }
  const wasAlreadyTallied = isWeekAlreadyTallied(ss, scoresSheet, weekNum);
  const values = scoresSheet.getDataRange().getValues();
  const targetTeamLower = teamName.toLowerCase();

  let oldTeamPoints = 0;
  let oldTotalPoints = 0;
  let foundOldPoints = false;
  const matchedRowNums = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (parseWeekNumber(row[1]) !== weekNum) continue;
    const rowTeam = String(row[2] || "")
      .trim()
      .toLowerCase();
    if (rowTeam !== targetTeamLower) continue;

    matchedRowNums.push(i + 1);
    if (!foundOldPoints && row[5] !== "" && row[6] !== "") {
      const prevTot = Number(row[5]);
      const prevTp = Number(row[6]);
      if (!isNaN(prevTot) && !isNaN(prevTp)) {
        oldTotalPoints = prevTot;
        oldTeamPoints = prevTp;
        foundOldPoints = true;
      }
    }
  }

  if (matchedRowNums.length > 0) {
    for (let k = 0; k < matchedRowNums.length; k++) {
      scoresSheet
        .getRange(matchedRowNums[k], 6, 1, 2)
        .setValues([[totalPoints, teamPoints]]);
    }
  } else {
    scoresSheet.appendRow([
      new Date(),
      weekNum,
      teamName,
      "No-Show",
      "",
      totalPoints,
      teamPoints,
      "Admin",
    ]);
    scoresSheet
      .getRange(scoresSheet.getLastRow(), 1)
      .setNumberFormat("m/d/yyyy h:mm am/pm");
  }

  // Only adjust cumulative "Points" tab
  // if week was already tallied into it
  if (wasAlreadyTallied) {
    adjustTeamPointsTabDelta(
      ss,
      "Points",
      teamName,
      teamPoints - oldTeamPoints,
      totalPoints - oldTotalPoints,
    );
  }

  return {
    status: "success",
    action: "updateTeamPoints",
    week: weekNum,
    teamName: teamName,
    teamPoints: teamPoints,
    totalPoints: totalPoints,
    updatedRows: matchedRowNums.length,
  };
}
