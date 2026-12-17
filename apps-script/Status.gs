function handleSetPlayerStatus(ss, data) {
  const statusSheet = getSheetByNames(ss, ["Status"]);
  if (!statusSheet) {
    throw new Error('Could not find a "Status" tab in the spreadsheet.');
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

  const lastRow = Math.max(statusSheet.getLastRow(), 1);
  const lastCol = Math.max(statusSheet.getLastColumn(), 2);
  const headers = statusSheet.getRange(1, 1, 1, lastCol).getValues()[0];

  // Find matching player row
  let targetRow = -1;
  if (lastRow >= 2) {
    const colA = statusSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < colA.length; i++) {
      if (
        String(colA[i][0] || "")
          .trim()
          .toLowerCase() === playerName.toLowerCase()
      ) {
        targetRow = i + 2;
        break;
      }
    }
  }
  if (targetRow === -1) {
    targetRow = statusSheet.getLastRow() + 1;
    if (targetRow < 2) targetRow = 2;
    statusSheet.getRange(targetRow, 1).setValue(playerName);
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
      statusSheet.getRange(1, targetCol).setValue(`Week ${targetWeek}`);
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

  statusSheet.getRange(targetRow, targetCol).setValue(cellValue);

  return {
    status: "success",
    action: "setPlayerStatus",
    playerName: playerName,
    week: targetWeek,
    value: cellValue || "Playing",
  };
}
