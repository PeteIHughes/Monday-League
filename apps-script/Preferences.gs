function handleUpdatePreferences(ss, data) {
  const prefSheet = getSheetByNames(ss, ["Players", "Player"]);
  if (!prefSheet) {
    throw new Error('Could not find a "Players" tab in the spreadsheet.');
  }

  const rawName = String(data.name || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!rawName) {
    throw new Error("Missing player name.");
  }

  const rawDarkMode = String(data.darkMode || "").trim().toLowerCase();
  const darkMode = rawDarkMode === "yes" ? "yes" : "no";

  const rawComm = String(data.communicationMethod || "").trim().toLowerCase();
  const communicationMethod =
    rawComm === "text" || rawComm === "both" ? rawComm : "email";

  const rawEntry = String(data.defaultEntryPage || "").trim().toLowerCase();
  const defaultEntryPage =
    rawEntry === "hole" || rawEntry === "hole scores" || rawEntry === "hole entry"
      ? "hole"
      : "scorecard";

  const lastCol = Math.max(prefSheet.getLastColumn(), 1);
  const headerValues = prefSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const headers = headerValues.map((h) => String(h || "").trim().toLowerCase());

  const nameCol = ensureSheetHeaderColumn_(
    prefSheet,
    headers,
    ["name", "player", "player name", "user"],
    "Name",
  );
  const darkModeCol = ensureSheetHeaderColumn_(
    prefSheet,
    headers,
    ["dark mode", "darkmode", "dark", "theme"],
    "Dark Mode",
  );
  const commCol = ensureSheetHeaderColumn_(
    prefSheet,
    headers,
    ["communication method", "communication", "comm method", "contact method"],
    "Communication Method",
  );
  const entryCol = ensureSheetHeaderColumn_(
    prefSheet,
    headers,
    ["default hole entry", "default entry", "hole entry", "default hole entry page"],
    "Default Hole Entry",
  );

  const targetKey = normalizeNameKey_(rawName);
  const lastRow = prefSheet.getLastRow();
  let targetRow = -1;

  if (lastRow >= 2) {
    const names = prefSheet.getRange(2, nameCol, lastRow - 1, 1).getValues();
    for (let i = 0; i < names.length; i++) {
      if (normalizeNameKey_(names[i][0]) === targetKey) {
        targetRow = i + 2;
        break;
      }
    }
  }

  const isNewRow = targetRow === -1;
  if (isNewRow) {
    targetRow = Math.max(lastRow, 1) + 1;
    prefSheet.getRange(targetRow, nameCol).setValue(rawName);
  }

  prefSheet.getRange(targetRow, darkModeCol).setValue(darkMode);
  prefSheet.getRange(targetRow, commCol).setValue(communicationMethod);
  prefSheet.getRange(targetRow, entryCol).setValue(defaultEntryPage);

  return {
    status: "success",
    action: "updatePreferences",
    name: rawName,
    darkMode: darkMode,
    communicationMethod: communicationMethod,
    defaultEntryPage: defaultEntryPage,
    created: isNewRow,
  };
}
