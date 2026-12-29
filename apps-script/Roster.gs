const AUTO_NAMES_FORMULA =
  '=IFERROR(UNIQUE(FILTER(Players!A2:A, Players!A2:A<>"")), "")';

function normalizePersonName_(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isColAFormulaDriven_(sheet) {
  if (!sheet || sheet.getMaxRows() < 2) return false;
  return Boolean(String(sheet.getRange(2, 1).getFormula() || "").trim());
}

function snapshotSheetSideColumns_(sheet) {
  if (!sheet) {
    return { lastRow: 1, lastCol: 1, col2HasFormulas: false, byName: new Map() };
  }
  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const byName = new Map();
  let col2HasFormulas = false;

  if (lastRow >= 2 && lastCol >= 2) {
    const colA = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    const sideRange = sheet.getRange(2, 2, lastRow - 1, lastCol - 1);
    const sideValues = sideRange.getValues();
    const sideFormulas = sideRange.getFormulas();

    for (let i = 0; i < sideFormulas.length; i++) {
      if (String(sideFormulas[i][0] || "").trim()) {
        col2HasFormulas = true;
        break;
      }
    }

    for (let i = 0; i < colA.length; i++) {
      const key = normalizePersonName_(colA[i][0]);
      if (!key || byName.has(key)) continue;
      const cells = [];
      for (let c = 0; c < lastCol - 1; c++) {
        const formula = String(sideFormulas[i][c] || "").trim();
        cells.push(formula || sideValues[i][c]);
      }
      byName.set(key, cells);
    }
  }

  return {
    lastRow: lastRow,
    lastCol: lastCol,
    col2HasFormulas: col2HasFormulas,
    byName: byName,
  };
}

function restoreSheetSideColumns_(
  sheet,
  snapshot,
  preserveCol2Formulas,
  extraHandicapsByName,
) {
  if (!sheet || sheet.getMaxRows() < 2) return;

  const currentLastRow = sheet.getLastRow();
  const maxDataRows = Math.max(currentLastRow, snapshot.lastRow) - 1;
  if (maxDataRows < 1) return;

  let colCount = Math.max(snapshot.lastCol, sheet.getLastColumn(), 1);
  if (colCount < 2 && extraHandicapsByName && extraHandicapsByName.size > 0) {
    colCount = 2;
  }
  if (colCount < 2) return;

  const skipCol2 = preserveCol2Formulas && snapshot.col2HasFormulas;
  const startCol = skipCol2 ? 3 : 2;
  if (startCol > colCount) return;

  const colA = sheet.getRange(2, 1, maxDataRows, 1).getValues();
  const numColsToWrite = colCount - startCol + 1;
  const output = [];

  for (let i = 0; i < colA.length; i++) {
    const key = normalizePersonName_(colA[i][0]);
    const existing = key ? snapshot.byName.get(key) : null;
    const rowOut = [];

    for (let c = startCol; c <= colCount; c++) {
      const sideIdx = c - 2;
      if (existing && sideIdx < existing.length) {
        rowOut.push(existing[sideIdx]);
      } else if (
        c === 2 &&
        key &&
        extraHandicapsByName &&
        extraHandicapsByName.has(key)
      ) {
        rowOut.push(extraHandicapsByName.get(key));
      } else {
        rowOut.push("");
      }
    }
    output.push(rowOut);
  }

  sheet.getRange(2, startCol, maxDataRows, numColsToWrite).setValues(output);
}

function syncNamesFormulaSheet_(ss, sheetName, extraHandicapsByName) {
  const sheet = getSheetByNames(ss, [sheetName]);
  if (!sheet) return false;

  const snapshot = snapshotSheetSideColumns_(sheet);
  const maxRows = sheet.getMaxRows();
  if (maxRows >= 2) {
    sheet.getRange(2, 1, maxRows - 1, 1).clearContent();
  }
  sheet.getRange(2, 1).setFormula(AUTO_NAMES_FORMULA);
  SpreadsheetApp.flush();

  restoreSheetSideColumns_(
    sheet,
    snapshot,
    sheetName.toLowerCase() === "handicaps",
    extraHandicapsByName,
  );
  return true;
}

/**
 * Run once from the Apps Script editor (or via setupAutoPopulatedNames action)
 * to replace static names in Absences!A2 and Handicaps!A2 with dynamic
 * formulas referencing Players!A2:A while preserving and aligning
 * all existing attendance and weekly score columns by player name.
 */
function setupAutoPopulatedNames(ssOverride) {
  const ss = ssOverride || SpreadsheetApp.getActiveSpreadsheet();
  const absencesUpdated = syncNamesFormulaSheet_(ss, "Absences", null);
  const handicapsUpdated = syncNamesFormulaSheet_(ss, "Handicaps", null);
  if (handicapsUpdated && typeof recalculateHandicapsColumn_ === "function") {
    recalculateHandicapsColumn_(ss, "Handicaps");
  }

  return {
    status: "success",
    action: "setupAutoPopulatedNames",
    absencesUpdated: absencesUpdated,
    handicapsUpdated: handicapsUpdated,
  };
}

function snapshotDerivedNameSheets_(ss) {
  const absencesSheet = getSheetByNames(ss, ["Absences"]);
  const hcpSheet = getSheetByNames(ss, ["Handicaps"]);
  return {
    absencesSheet: absencesSheet,
    absencesWasFormula: isColAFormulaDriven_(absencesSheet),
    absencesSnapshot: snapshotSheetSideColumns_(absencesSheet),
    hcpSheet: hcpSheet,
    hcpWasFormula: isColAFormulaDriven_(hcpSheet),
    hcpSnapshot: snapshotSheetSideColumns_(hcpSheet),
  };
}

function syncDerivedNameSheetsAfterRosterMutation_(
  ss,
  snapshots,
  extraHandicapsByName,
) {
  if (snapshots.absencesSheet) {
    if (!snapshots.absencesWasFormula) {
      const maxRows = snapshots.absencesSheet.getMaxRows();
      if (maxRows >= 2) {
        snapshots.absencesSheet.getRange(2, 1, maxRows - 1, 1).clearContent();
      }
      snapshots.absencesSheet.getRange(2, 1).setFormula(AUTO_NAMES_FORMULA);
    }
  }

  if (snapshots.hcpSheet) {
    if (!snapshots.hcpWasFormula) {
      const maxRows = snapshots.hcpSheet.getMaxRows();
      if (maxRows >= 2) {
        snapshots.hcpSheet.getRange(2, 1, maxRows - 1, 1).clearContent();
      }
      snapshots.hcpSheet.getRange(2, 1).setFormula(AUTO_NAMES_FORMULA);
    }
  }

  SpreadsheetApp.flush();

  if (snapshots.absencesSheet) {
    restoreSheetSideColumns_(
      snapshots.absencesSheet,
      snapshots.absencesSnapshot,
      false,
      null,
    );
  }
  if (snapshots.hcpSheet) {
    restoreSheetSideColumns_(
      snapshots.hcpSheet,
      snapshots.hcpSnapshot,
      true,
      extraHandicapsByName,
    );
    if (typeof recalculateHandicapsColumn_ === "function") {
      recalculateHandicapsColumn_(ss, "Handicaps");
    }
  }
}

function getConsolidatedPlayersSheet_(ss) {
  const sheet = getSheetByNames(ss, ["Players", "Player"]);
  if (!sheet || sheet.getLastRow() < 1) return null;
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map((h) => String(h || "").trim().toLowerCase());
  const nameCol = findHeaderIndexByCandidates_(headers, ["name", "player", "player name", "user"]);
  const teamCol = findHeaderIndexByCandidates_(headers, ["team", "team name"]);
  const typeCol = findHeaderIndexByCandidates_(headers, ["type", "role"]);
  if (nameCol === -1 || teamCol === -1) return null;
  return {
    sheet: sheet,
    headers: headers,
    nameCol: nameCol + 1,
    teamCol: teamCol + 1,
    typeCol: typeCol !== -1 ? typeCol + 1 : -1,
  };
}

function handleAddRosterPlayer(ss, data) {
  const teamName = String(data.teamName || "").trim();
  const playerName = String(data.playerName || "").trim();
  const handicap = Number(data.handicap);

  if (!teamName || !playerName || isNaN(handicap)) {
    throw new Error("Missing teamName, playerName, or numeric handicap.");
  }

  const removeNames = Array.isArray(data.removePlayerNames)
    ? data.removePlayerNames
    : data.removePlayerName
      ? [data.removePlayerName]
      : [];
  const removeSet = new Set(
    removeNames.map((n) => normalizePersonName_(n)).filter(Boolean),
  );

  const snapshots = snapshotDerivedNameSheets_(ss);
  const playersMeta = getConsolidatedPlayersSheet_(ss);

  if (!playersMeta) {
    throw new Error('Could not find a "Players" tab with "Name" and "Team" columns in the spreadsheet.');
  }

  const sheet = playersMeta.sheet;
  const lastRow = sheet.getLastRow();
  const targetTeamLower = teamName.toLowerCase();

  if (removeSet.size > 0 && lastRow >= 2) {
    const lastCol = Math.max(sheet.getLastColumn(), playersMeta.nameCol, playersMeta.teamCol);
    const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (let i = rows.length - 1; i >= 0; i--) {
      const rowTeam = String(rows[i][playersMeta.teamCol - 1] || "").trim().toLowerCase();
      const rowPlayer = normalizePersonName_(rows[i][playersMeta.nameCol - 1]);
      if (rowTeam === targetTeamLower && removeSet.has(rowPlayer)) {
        sheet.deleteRow(i + 2);
      }
    }
  }

  const updatedLastRow = sheet.getLastRow();
  if (updatedLastRow >= 2) {
    const existingNames = sheet.getRange(2, playersMeta.nameCol, updatedLastRow - 1, 1).getValues();
    const duplicate = existingNames.some(
      (r) => normalizePersonName_(r[0]) === normalizePersonName_(playerName),
    );
    if (duplicate) {
      throw new Error(`Player "${playerName}" is already in the Players sheet.`);
    }
  }

  const newRow = Math.max(updatedLastRow, 1) + 1;
  sheet.getRange(newRow, playersMeta.nameCol).setValue(playerName);
  sheet.getRange(newRow, playersMeta.teamCol).setValue(teamName);
  if (playersMeta.typeCol !== -1) {
    sheet.getRange(newRow, playersMeta.typeCol).setValue("Player");
  }

  const extraHandicapsByName = new Map();
  extraHandicapsByName.set(normalizePersonName_(playerName), handicap);
  syncDerivedNameSheetsAfterRosterMutation_(ss, snapshots, extraHandicapsByName);

  return {
    status: "success",
    action: "addRosterPlayer",
    teamName: teamName,
    playerName: playerName,
    handicap: handicap,
  };
}

function handleAddSubPlayer(ss, data) {
  const playerName = String(data.playerName || "").trim();
  const handicap = Number(data.handicap);

  if (!playerName || isNaN(handicap)) {
    throw new Error("Missing playerName or numeric handicap.");
  }

  const playersMeta = getConsolidatedPlayersSheet_(ss);
  if (!playersMeta) {
    throw new Error('Could not find a "Players" tab with "Name" and "Team" columns in the spreadsheet.');
  }
  if (playersMeta.typeCol === -1) {
    throw new Error('The "Players" tab must include a "Type" column to add substitutes.');
  }

  const sheet = playersMeta.sheet;
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const existingNames = sheet.getRange(2, playersMeta.nameCol, lastRow - 1, 1).getValues();
    const duplicate = existingNames.some(
      (r) => normalizePersonName_(r[0]) === normalizePersonName_(playerName),
    );
    if (duplicate) {
      throw new Error(`Substitute "${playerName}" is already in the Players sheet.`);
    }
  }

  const snapshots = snapshotDerivedNameSheets_(ss);
  const newRow = Math.max(lastRow, 1) + 1;
  sheet.getRange(newRow, playersMeta.nameCol).setValue(playerName);
  sheet.getRange(newRow, playersMeta.typeCol).setValue("Sub");

  const extraHandicapsByName = new Map();
  extraHandicapsByName.set(normalizePersonName_(playerName), handicap);
  syncDerivedNameSheetsAfterRosterMutation_(ss, snapshots, extraHandicapsByName);

  return {
    status: "success",
    action: "addSubPlayer",
    playerName: playerName,
    handicap: handicap,
  };
}

function handleRemoveSubPlayer(ss, data) {
  const playerName = String(data.playerName || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!playerName) {
    throw new Error("Missing playerName.");
  }

  const targetLower = normalizePersonName_(playerName);
  const playersMeta = getConsolidatedPlayersSheet_(ss);
  if (!playersMeta) {
    throw new Error('Could not find a "Players" tab with "Name" and "Team" columns in the spreadsheet.');
  }
  if (playersMeta.typeCol === -1) {
    throw new Error('The "Players" tab must include a "Type" column to remove substitutes.');
  }

  const sheet = playersMeta.sheet;
  const snapshots = snapshotDerivedNameSheets_(ss);
  const lastRow = sheet.getLastRow();
  let removedCount = 0;

  if (lastRow >= 2) {
    const lastCol = Math.max(sheet.getLastColumn(), playersMeta.nameCol, playersMeta.typeCol);
    const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (let i = rows.length - 1; i >= 0; i--) {
      const rowName = normalizePersonName_(rows[i][playersMeta.nameCol - 1]);
      const rowType = String(rows[i][playersMeta.typeCol - 1] || "").trim().toLowerCase();
      if (rowName === targetLower && rowType === "sub") {
        sheet.deleteRow(i + 2);
        removedCount++;
      }
    }
  }

  if (removedCount > 0) {
    syncDerivedNameSheetsAfterRosterMutation_(ss, snapshots, null);
  }

  return {
    status: "success",
    action: "removeSubPlayer",
    playerName: playerName,
    removedCount: removedCount,
  };
}
