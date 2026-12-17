function findAdminWeekColumn_(adminSheet) {
  const lastCol = Math.max(adminSheet.getLastColumn(), 1);
  const headers = adminSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || "").trim().toLowerCase();
    if (h === "week" || h === "current week" || /\bweek\b/.test(h)) {
      return c + 1;
    }
  }
  return -1;
}

function handleSetCurrentWeek(ss, data) {
  const weekNum = parseInt(data.week, 10);
  if (isNaN(weekNum) || weekNum < 1) {
    throw new Error("Invalid week number.");
  }

  const adminSheet = getSheetByNames(ss, ["Admin"]);
  if (adminSheet) {
    let weekCol = findAdminWeekColumn_(adminSheet);
    if (weekCol === -1) {
      weekCol = Math.max(adminSheet.getLastColumn(), 1) + 1;
      adminSheet.getRange(1, weekCol).setValue("Week");
    }
    adminSheet.getRange(2, weekCol).setValue(weekNum);

    return {
      status: "success",
      action: "setCurrentWeek",
      week: weekNum,
      label: String(weekNum),
    };
  }

  const weekSheet = getSheetByNames(ss, ["Week"]);
  if (!weekSheet) {
    throw new Error('Could not find an "Admin" or "Week" tab in the spreadsheet.');
  }

  weekSheet.getRange("A2").setValue(weekNum);

  return {
    status: "success",
    action: "setCurrentWeek",
    week: weekNum,
    label: String(weekNum),
  };
}

function syncPlayerScoreToHandicapsIfWeekExists(
  ss,
  weekNum,
  playerName,
  adjGrossTotal,
) {
  const hcpSheet = getSheetByNames(ss, ["Handicaps"]);
  if (!hcpSheet) return;

  const lastRow = hcpSheet.getLastRow();
  const lastCol = hcpSheet.getLastColumn();
  if (lastRow < 2 || lastCol < 3) return;

  const headers = hcpSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  let targetCol = -1;
  for (let c = 2; c < headers.length; c++) {
    if (parseWeekNumber(headers[c]) === weekNum) {
      targetCol = c + 1;
      break;
    }
  }
  if (targetCol === -1) return;

  const players = hcpSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const targetLower = playerName.toLowerCase();
  for (let i = 0; i < players.length; i++) {
    if (
      String(players[i][0] || "")
        .trim()
        .toLowerCase() === targetLower
    ) {
      hcpSheet.getRange(i + 2, targetCol).setValue(adjGrossTotal);
      break;
    }
  }
}

function isWeekAlreadyTallied(ss, scoresSheet, weekNum) {
  const hcpSheet = getSheetByNames(ss, ["Handicaps"]);
  if (hcpSheet && hcpSheet.getLastColumn() >= 3) {
    const headers = hcpSheet
      .getRange(1, 1, 1, hcpSheet.getLastColumn())
      .getValues()[0];
    for (let c = 2; c < headers.length; c++) {
      if (parseWeekNumber(headers[c]) === weekNum) {
        return true;
      }
    }
  }

  const weekRows = getRowsForWeek(scoresSheet, weekNum);
  return getDistinctTeamsInWeekRows(weekRows).length >= 8;
}

function adjustTeamPointsTabDelta(
  ss,
  tabName,
  teamName,
  deltaTeamPts,
  deltaTotalPts,
) {
  if (deltaTeamPts === 0 && deltaTotalPts === 0) return;

  const tpSheet = getSheetByNames(ss, [tabName]);
  if (!tpSheet) return;

  const lastRow = tpSheet.getLastRow();
  if (lastRow < 2) return;

  const range = tpSheet.getRange(2, 1, lastRow - 1, 3);
  const values = range.getValues();
  const targetLower = teamName.toLowerCase();

  for (let i = 0; i < values.length; i++) {
    if (
      String(values[i][0] || "")
        .trim()
        .toLowerCase() === targetLower
    ) {
      values[i][1] = (Number(values[i][1]) || 0) + deltaTeamPts;
      values[i][2] = (Number(values[i][2]) || 0) + deltaTotalPts;
      range.setValues(values);
      return;
    }
  }
}

function updateTeamPointsTab(ss, tabName, weekRows) {
  const tpSheet = ss.getSheetByName(tabName);
  if (!tpSheet) return;

  // Map each team's weekly Points and Total Points
  const weeklyMap = new Map();
  weekRows.forEach((r) => {
    const teamKey = String(r[2] || "")
      .trim()
      .toLowerCase();
    const totalPts = Number(r[5]);
    const teamPts = Number(r[6]);
    if (
      teamKey &&
      !weeklyMap.has(teamKey) &&
      !isNaN(totalPts) &&
      !isNaN(teamPts)
    ) {
      weeklyMap.set(teamKey, { teamPts: teamPts, totalPts: totalPts });
    }
  });

  const lastRow = tpSheet.getLastRow();
  if (lastRow < 2) return;

  // Columns: A = Team (0), B = Points (1), C = Total Points (2)
  const range = tpSheet.getRange(2, 1, lastRow - 1, 3);
  const values = range.getValues();

  for (let i = 0; i < values.length; i++) {
    const rowTeamKey = String(values[i][0] || "")
      .trim()
      .toLowerCase();
    if (weeklyMap.has(rowTeamKey)) {
      const add = weeklyMap.get(rowTeamKey);
      const currentMatchPts = Number(values[i][1]) || 0;
      const currentTotalPts = Number(values[i][2]) || 0;
      values[i][1] = currentMatchPts + add.teamPts;
      values[i][2] = currentTotalPts + add.totalPts;
    }
  }

  range.setValues(values);
}

function updateHandicapsTab(ss, tabName, week, weekRows) {
  const hcpSheet = ss.getSheetByName(tabName);
  if (!hcpSheet) return;

  const lastRow = hcpSheet.getLastRow();
  if (lastRow < 2) return;

  // Build lookup of player name (lowercase)
  // -> numeric score for this week
  const playerScoreMap = new Map();
  weekRows.forEach((r) => {
    const playerName = String(r[3] || "").trim();
    const rawScore = r[4];
    if (
      playerName &&
      playerName.toLowerCase() !== "no-show" &&
      rawScore !== "" &&
      rawScore !== null &&
      rawScore !== undefined &&
      !isNaN(Number(rawScore))
    ) {
      playerScoreMap.set(playerName.toLowerCase(), Number(rawScore));
    }
  });

  // Col 1 = Player, Col 2 = Handicap, Col 3+ = weekly scores
  const lastCol = hcpSheet.getLastColumn();
  let targetCol = Math.max(3, lastCol + 1);

  if (lastCol === 3) {
    const col3Data = hcpSheet.getRange(2, 3, lastRow - 1, 1).getValues();
    const hasAnyScore = col3Data.some(
      (cell) => cell[0] !== "" && cell[0] !== null,
    );
    if (!hasAnyScore) {
      targetCol = 3;
    }
  }

  hcpSheet.getRange(1, targetCol).setValue(`Week ${week}`);

  const playerValues = hcpSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const newColValues = playerValues.map((row) => {
    const key = String(row[0] || "")
      .trim()
      .toLowerCase();
    return [playerScoreMap.has(key) ? playerScoreMap.get(key) : ""];
  });

  hcpSheet.getRange(2, targetCol, lastRow - 1, 1).setValues(newColValues);
}

function advanceWeekTab(ss, tabName) {
  const adminSheet = getSheetByNames(ss, ["Admin"]);
  if (adminSheet) {
    const weekCol = findAdminWeekColumn_(adminSheet);
    if (weekCol !== -1) {
      const cell = adminSheet.getRange(2, weekCol);
      const currentNum = parseWeekNumber(cell.getValue());
      if (!isNaN(currentNum) && currentNum >= 1) {
        cell.setValue(currentNum + 1);
      }
      return;
    }
  }

  const fallbackTab =
    tabName && tabName.trim().toLowerCase() !== "admin" ? tabName : "Week";
  const weekSheet = getSheetByNames(ss, [fallbackTab]);
  if (!weekSheet) return;

  const cell = weekSheet.getRange("A2");
  const currentNum = parseWeekNumber(cell.getValue());
  if (isNaN(currentNum) || currentNum < 1) return;

  cell.setValue(currentNum + 1);
}
