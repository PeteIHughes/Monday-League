function handleSetPlayerStatus(ss, data) {
  const absencesSheet = getSheetByNames(ss, ["Absences"]);
  if (!absencesSheet) {
    throw new Error('Could not find an "Absences" tab in the spreadsheet.');
  }

  const playerName = String(data.playerName || "").trim();
  if (!playerName) {
    throw new Error("Missing playerName.");
  }

  const targetWeek =
    data.week !== null && data.week !== undefined && data.week !== ""
      ? parseInt(data.week, 10)
      : null;
  const cellValue =
    String(data.status || "")
      .trim()
      .toLowerCase() === "absent"
      ? "Absent"
      : "";

  const lastRow = Math.max(absencesSheet.getLastRow(), 1);
  const lastCol = Math.max(absencesSheet.getLastColumn(), 2);
  const headers = absencesSheet.getRange(1, 1, 1, lastCol).getValues()[0];

  // Find matching player row (Col A = Name, auto-populated from Roster & Subs)
  const targetLower = playerName.replace(/\s+/g, " ").trim().toLowerCase();
  let targetRow = -1;
  if (lastRow >= 2) {
    const colA = absencesSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < colA.length; i++) {
      const rowLower = String(colA[i][0] || "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      if (rowLower === targetLower) {
        targetRow = i + 2;
        break;
      }
    }
  }
  if (targetRow === -1) {
    throw new Error(
      `Player "${playerName}" was not found in the Absences sheet. Add them to Roster or Subs first.`,
    );
  }

  // Find target week column (e.g. "Week 5")
  let targetCol = -1;
  if (targetWeek !== null && !isNaN(targetWeek)) {
    for (let c = 1; c < headers.length; c++) {
      const h = String(headers[c] || "").trim();
      const m = h.match(/(\d+)/);
      if (m && parseInt(m[1], 10) === targetWeek) {
        targetCol = c + 1;
        break;
      }
    }
    // Create Week column if it doesn't exist yet
    if (targetCol === -1) {
      targetCol = headers.length + 1;
      absencesSheet.getRange(1, targetCol).setValue(`Week ${targetWeek}`);
    }
  } else {
    for (let c = 1; c < headers.length; c++) {
      if (
        String(headers[c] || "")
          .trim()
          .toLowerCase() === "status"
      ) {
        targetCol = c + 1;
        break;
      }
    }
    if (targetCol === -1) {
      targetCol = 2;
    }
  }

  absencesSheet.getRange(targetRow, targetCol).setValue(cellValue);

  return {
    status: "success",
    action: "setPlayerStatus",
    playerName: playerName,
    week: targetWeek,
    value: cellValue || "Playing",
  };
}
