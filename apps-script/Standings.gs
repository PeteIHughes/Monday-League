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
  if (!adminSheet) {
    throw new Error('Could not find an "Admin" tab in the spreadsheet.');
  }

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

function findAdminDarkModeColumn_(adminSheet) {
  const lastCol = Math.max(adminSheet.getLastColumn(), 1);
  const headers = adminSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (h === "dark mode" || h === "darkmode") {
      return c + 1;
    }
  }
  return -1;
}

function handleSetDarkModeEnabled(ss, data) {
  const raw = data.enabled;
  const enabled =
    raw === true ||
    String(raw || "").trim().toLowerCase() === "yes" ||
    String(raw || "").trim().toLowerCase() === "true";
  const value = enabled ? "yes" : "no";

  const adminSheet = getSheetByNames(ss, ["Admin"]);
  if (!adminSheet) {
    throw new Error('Could not find an "Admin" tab in the spreadsheet.');
  }

  let col = findAdminDarkModeColumn_(adminSheet);
  if (col === -1) {
    col = Math.max(adminSheet.getLastColumn(), 1) + 1;
    adminSheet.getRange(1, col).setValue("Dark Mode");
  }
  adminSheet.getRange(2, col).setValue(value);

  return {
    status: "success",
    action: "setDarkModeEnabled",
    enabled: enabled,
    value: value,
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

  recalculateHandicapsColumn_(ss, "Handicaps");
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

  // Col 1 = Name, Col 2 = Handicap, Col 3+ = weekly scores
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
  recalculateHandicapsColumn_(ss, tabName);
}

const HANDICAP_PAR_BASELINE = 36;

function normalizeHandicapName_(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function calculateHandicapFromScores_(weeklyScores) {
  const allScores = [];

  for (let i = 0; i < weeklyScores.length; i++) {
    const raw = weeklyScores[i];
    if (raw === "" || raw === null || raw === undefined) continue;
    const num = Number(raw);
    if (isFinite(num) && num > 0) {
      allScores.push(num);
    }
  }

  if (allScores.length === 0) return "";

  const last3 = allScores.slice(-3);
  if (last3.length === 1) {
    return Math.round(last3[0] - HANDICAP_PAR_BASELINE);
  }

  const best2 = last3.slice().sort((a, b) => a - b).slice(0, 2);
  const avg = (best2[0] + best2[1]) / 2;
  return Math.round(avg - HANDICAP_PAR_BASELINE);
}

function recalculateHandicapsColumn_(ss, tabName) {
  const hcpSheet = getSheetByNames(ss, [tabName || "Handicaps"]);
  if (!hcpSheet) {
    return { updatedCount: 0, skippedFormulaCount: 0 };
  }

  const lastRow = hcpSheet.getLastRow();
  if (lastRow < 2) {
    return { updatedCount: 0, skippedFormulaCount: 0 };
  }

  const lastCol = Math.max(hcpSheet.getLastColumn(), 2);
  const dataRows = lastRow - 1;
  const values = hcpSheet.getRange(2, 1, dataRows, lastCol).getValues();
  const colBFormulas = hcpSheet.getRange(2, 2, dataRows, 1).getFormulas();

  let updatedCount = 0;
  let skippedFormulaCount = 0;

  for (let i = 0; i < dataRows; i++) {
    const existingFormula = String(colBFormulas[i][0] || "").trim();
    if (existingFormula) {
      skippedFormulaCount++;
      continue;
    }

    const key = normalizeHandicapName_(values[i][0]);
    if (!key) continue;

    const weeklyScores = lastCol >= 3 ? values[i].slice(2) : [];
    const nextHcp = calculateHandicapFromScores_(weeklyScores);

    if (nextHcp !== "" && nextHcp !== values[i][1]) {
      hcpSheet.getRange(i + 2, 2).setValue(nextHcp);
      updatedCount++;
    }
  }

  return {
    updatedCount: updatedCount,
    skippedFormulaCount: skippedFormulaCount,
  };
}

/**
 * Runnable from the Apps Script editor or via the "recalculateHandicaps" POST action.
 * Updates non-formula cells in Handicaps column B from the player's weekly scores
 * (average of the best 2 of the last 3 rounds minus par 36).
 */
function recalculateHandicaps(ssOverride) {
  const ss = ssOverride || SpreadsheetApp.getActiveSpreadsheet();
  const result = recalculateHandicapsColumn_(ss, "Handicaps");
  return {
    status: "success",
    action: "recalculateHandicaps",
    updatedCount: result.updatedCount,
    skippedFormulaCount: result.skippedFormulaCount,
  };
}

function advanceWeekTab(ss) {
  const adminSheet = getSheetByNames(ss, ["Admin"]);
  if (!adminSheet) return;

  const weekCol = findAdminWeekColumn_(adminSheet);
  if (weekCol === -1) return;

  const cell = adminSheet.getRange(2, weekCol);
  const currentNum = parseWeekNumber(cell.getValue());
  if (!isNaN(currentNum) && currentNum >= 1) {
    cell.setValue(currentNum + 1);
  }
}
