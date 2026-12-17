function handleAddRosterPlayer(ss, data) {
  const rosterSheet = getSheetByNames(ss, ["Roster"]);
  if (!rosterSheet) {
    throw new Error('Could not find a "Roster" tab in the spreadsheet.');
  }

  const teamId = String(data.teamId || "").trim();
  const teamName = String(data.teamName || "").trim() || teamId;
  const playerName = String(data.playerName || "").trim();
  const handicap = Number(data.handicap);

  if (!teamId || !playerName || isNaN(handicap)) {
    throw new Error("Missing teamId, playerName, or numeric handicap.");
  }

  // Remove selected teammate before adding new player
  const removeNames = Array.isArray(data.removePlayerNames)
    ? data.removePlayerNames
    : data.removePlayerName
      ? [data.removePlayerName]
      : [];
  const removeSet = new Set(
    removeNames
      .map((n) =>
        String(n || "")
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean),
  );

  if (removeSet.size > 0 && rosterSheet.getLastRow() >= 2) {
    const existingRows = rosterSheet
      .getRange(2, 1, rosterSheet.getLastRow() - 1, 3)
      .getValues();
    const targetTeamIdLower = teamId.toLowerCase();
    const targetTeamNameLower = teamName.toLowerCase();

    for (let i = existingRows.length - 1; i >= 0; i--) {
      const rowTeamId = String(existingRows[i][0] || "")
        .trim()
        .toLowerCase();
      const rowTeamName = String(existingRows[i][1] || "")
        .trim()
        .toLowerCase();
      const rowPlayer = String(existingRows[i][2] || "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      const isSameTeam =
        rowTeamId === targetTeamIdLower ||
        (targetTeamNameLower && rowTeamName === targetTeamNameLower);

      if (isSameTeam && removeSet.has(rowPlayer)) {
        rosterSheet.deleteRow(i + 2);
      }
    }
  }

  // Prevent duplicate player names in Roster
  const lastRow = rosterSheet.getLastRow();
  if (lastRow >= 2) {
    const existingNames = rosterSheet
      .getRange(2, 3, lastRow - 1, 1)
      .getValues();
    const duplicate = existingNames.some(
      (r) =>
        String(r[0] || "")
          .trim()
          .toLowerCase() === playerName.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`Player "${playerName}" is already in the Roster sheet.`);
    }
  }

  rosterSheet.appendRow([teamId, teamName, playerName, handicap]);
  sortRosterByTeamNumber(rosterSheet);
  ensurePlayerInStatusAndHandicaps(ss, playerName, handicap);

  return {
    status: "success",
    action: "addRosterPlayer",
    teamId: teamId,
    teamName: teamName,
    playerName: playerName,
    handicap: handicap,
  };
}

function sortRosterByTeamNumber(rosterSheet) {
  const lastRow = rosterSheet.getLastRow();
  if (lastRow < 3) return;

  const lastCol = Math.max(rosterSheet.getLastColumn(), 4);
  const range = rosterSheet.getRange(2, 1, lastRow - 1, lastCol);
  const values = range.getValues();

  // Preserve original row index so players
  // within the same team stay in exact order
  const indexed = values.map((row, idx) => ({ row: row, index: idx }));
  indexed.sort((a, b) => {
    const numIdA = extractTeamNumber(a.row[0]);
    const numA =
      numIdA !== Number.MAX_SAFE_INTEGER ? numIdA : extractTeamNumber(a.row[1]);

    const numIdB = extractTeamNumber(b.row[0]);
    const numB =
      numIdB !== Number.MAX_SAFE_INTEGER ? numIdB : extractTeamNumber(b.row[1]);

    if (numA !== numB) return numA - numB;
    return a.index - b.index;
  });

  range.setValues(indexed.map((item) => item.row));
}

function handleAddSubPlayer(ss, data) {
  const subsSheet = getSheetByNames(ss, ["Subs", "Substitutes"]);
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
      (r) =>
        String(r[0] || "")
          .trim()
          .toLowerCase() === playerName.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(
        `Substitute "${playerName}" is already in the Subs sheet.`,
      );
    }
  }

  subsSheet.appendRow([playerName, handicap]);
  ensurePlayerInStatusAndHandicaps(ss, playerName, handicap);

  return {
    status: "success",
    action: "addSubPlayer",
    playerName: playerName,
    handicap: handicap,
  };
}

function handleRemoveSubPlayer(ss, data) {
  const subsSheet = getSheetByNames(ss, ["Subs", "Substitutes"]);
  if (!subsSheet) {
    throw new Error('Could not find a "Subs" tab in the spreadsheet.');
  }

  const playerName = String(data.playerName || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!playerName) {
    throw new Error("Missing playerName.");
  }

  const targetLower = playerName.toLowerCase();
  const lastRow = subsSheet.getLastRow();
  let removedCount = 0;

  if (lastRow >= 2) {
    const colA = subsSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = colA.length - 1; i >= 0; i--) {
      const rowName = String(colA[i][0] || "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      if (rowName === targetLower) {
        subsSheet.deleteRow(i + 2);
        removedCount++;
      }
    }
  }

  return {
    status: "success",
    action: "removeSubPlayer",
    playerName: playerName,
    removedCount: removedCount,
  };
}

function ensurePlayerInStatusAndHandicaps(ss, playerName, handicap) {
  const lower = playerName.toLowerCase();

  // Add to Status tab if not already listed
  const statusSheet = getSheetByNames(ss, ["Status"]);
  if (statusSheet) {
    const lastRow = statusSheet.getLastRow();
    let existsInStatus = false;
    if (lastRow >= 2) {
      const colA = statusSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      existsInStatus = colA.some(
        (r) =>
          String(r[0] || "")
            .trim()
            .toLowerCase() === lower,
      );
    }
    if (!existsInStatus) {
      const nextRow = Math.max(lastRow + 1, 2);
      statusSheet.getRange(nextRow, 1).setValue(playerName);
    }
  }

  // Add to Handicaps tab Column
  // if player is not already listed
  const hcpSheet = getSheetByNames(ss, ["Handicaps"]);
  if (hcpSheet) {
    const lastRow = hcpSheet.getLastRow();
    let existsInHcp = false;
    if (lastRow >= 2) {
      const colA = hcpSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      existsInHcp = colA.some(
        (r) =>
          String(r[0] || "")
            .trim()
            .toLowerCase() === lower,
      );
    }
    if (!existsInHcp) {
      const nextRow = Math.max(lastRow + 1, 2);
      hcpSheet.getRange(nextRow, 1, 1, 2).setValues([[playerName, handicap]]);
    }
  }
}
