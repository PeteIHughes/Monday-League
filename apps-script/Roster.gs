const AUTO_NAMES_FORMULA =
  '=IFERROR(UNIQUE(FILTER({Roster!B2:B; Subs!A2:A}, {Roster!B2:B; Subs!A2:A}<>"")), "")';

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
 * formulas referencing Roster!B2:B and Subs!A2:A while preserving and aligning
 * all existing attendance and weekly score columns by player name.
 */
function setupAutoPopulatedNames(ssOverride) {
  const ss = ssOverride || SpreadsheetApp.getActiveSpreadsheet();
  const absencesUpdated = syncNamesFormulaSheet_(ss, "Absences", null);
  const handicapsUpdated = syncNamesFormulaSheet_(ss, "Handicaps", null);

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
  }
}

function handleAddRosterPlayer(ss, data) {
  const rosterSheet = getSheetByNames(ss, ["Roster"]);
  if (!rosterSheet) {
    throw new Error('Could not find a "Roster" tab in the spreadsheet.');
  }

  const teamName = String(data.teamName || "").trim();
  const playerName = String(data.playerName || "").trim();
  const handicap = Number(data.handicap);

  if (!teamName || !playerName || isNaN(handicap)) {
    throw new Error("Missing teamName, playerName, or numeric handicap.");
  }

  const snapshots = snapshotDerivedNameSheets_(ss);

  // Remove selected teammate before adding new player
  const removeNames = Array.isArray(data.removePlayerNames)
    ? data.removePlayerNames
    : data.removePlayerName
      ? [data.removePlayerName]
      : [];
  const removeSet = new Set(
    removeNames.map((n) => normalizePersonName_(n)).filter(Boolean),
  );

  if (removeSet.size > 0 && rosterSheet.getLastRow() >= 2) {
    const existingRows = rosterSheet
      .getRange(2, 1, rosterSheet.getLastRow() - 1, 2)
      .getValues();
    const targetTeamNameLower = teamName.toLowerCase();

    for (let i = existingRows.length - 1; i >= 0; i--) {
      const rowTeamName = String(existingRows[i][0] || "")
        .trim()
        .toLowerCase();
      const rowPlayer = normalizePersonName_(existingRows[i][1]);

      if (rowTeamName === targetTeamNameLower && removeSet.has(rowPlayer)) {
        rosterSheet.deleteRow(i + 2);
      }
    }
  }

  // Prevent duplicate player names in Roster
  const lastRow = rosterSheet.getLastRow();
  if (lastRow >= 2) {
    const existingNames = rosterSheet
      .getRange(2, 2, lastRow - 1, 1)
      .getValues();
    const duplicate = existingNames.some(
      (r) => normalizePersonName_(r[0]) === normalizePersonName_(playerName),
    );
    if (duplicate) {
      throw new Error(`Player "${playerName}" is already in the Roster sheet.`);
    }
  }

  rosterSheet.appendRow([teamName, playerName, handicap]);
  sortRosterByTeamNumber(rosterSheet);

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

function sortRosterByTeamNumber(rosterSheet) {
  const lastRow = rosterSheet.getLastRow();
  if (lastRow < 3) return;

  const lastCol = Math.max(rosterSheet.getLastColumn(), 3);
  const range = rosterSheet.getRange(2, 1, lastRow - 1, lastCol);
  const values = range.getValues();

  // Preserve original row index so players
  // within the same team stay in exact order
  const indexed = values.map((row, idx) => ({ row: row, index: idx }));
  indexed.sort((a, b) => {
    const numA = extractTeamNumber(a.row[0]);
    const numB = extractTeamNumber(b.row[0]);

    if (numA !== numB) return numA - numB;
    return a.index - b.index;
  });

  range.setValues(indexed.map((item) => item.row));
}

function handleAddSubPlayer(ss, data) {
  const subsSheet = getSheetByNames(ss, ["Subs"]);
  if (!subsSheet) {
    throw new Error('Could not find a "Subs" tab in the spreadsheet.');
  }

  const playerName = String(data.playerName || "").trim();
  const handicap = Number(data.handicap);

  if (!playerName || isNaN(handicap)) {
    throw new Error("Missing playerName or numeric handicap.");
  }

  // Prevent duplicate names in Subs
  const lastRow = subsSheet.getLastRow();
  if (lastRow >= 2) {
    const existingNames = subsSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    const duplicate = existingNames.some(
      (r) => normalizePersonName_(r[0]) === normalizePersonName_(playerName),
    );
    if (duplicate) {
      throw new Error(
        `Substitute "${playerName}" is already in the Subs sheet.`,
      );
    }
  }

  const snapshots = snapshotDerivedNameSheets_(ss);
  subsSheet.appendRow([playerName, handicap]);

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
  const subsSheet = getSheetByNames(ss, ["Subs"]);
  if (!subsSheet) {
    throw new Error('Could not find a "Subs" tab in the spreadsheet.');
  }

  const playerName = String(data.playerName || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!playerName) {
    throw new Error("Missing playerName.");
  }

  const snapshots = snapshotDerivedNameSheets_(ss);
  const targetLower = normalizePersonName_(playerName);
  const lastRow = subsSheet.getLastRow();
  let removedCount = 0;

  if (lastRow >= 2) {
    const colA = subsSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = colA.length - 1; i >= 0; i--) {
      const rowName = normalizePersonName_(colA[i][0]);
      if (rowName === targetLower) {
        subsSheet.deleteRow(i + 2);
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
