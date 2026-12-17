function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function getSheetByNames(ss, names) {
  const sheets = ss.getSheets();
  for (let n = 0; n < names.length; n++) {
    const target = String(names[n]).trim().toLowerCase();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getName().trim().toLowerCase() === target) {
        return sheets[i];
      }
    }
  }
  return null;
}

function parseWeekNumber(val) {
  if (typeof val === "number" && !isNaN(val)) {
    return Math.floor(val);
  }
  const m = String(val || "")
    .trim()
    .match(/(\d+)/);
  return m ? parseInt(m[1], 10) : NaN;
}

function calcTeamPoints(totalPoints) {
  if (totalPoints === "" || totalPoints === null || totalPoints === undefined) {
    return "";
  }
  const tp = Number(totalPoints);
  if (isNaN(tp)) return "";

  if (tp < 18) return 0;
  if (tp === 18) return 1;
  if (tp > 18 && tp < 26) return 2;
  if (tp > 25) return 3;
  return "";
}

function extractTeamNumber(teamLabel) {
  const match = String(teamLabel || "").match(/(\d+)/);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function sortRowsByTeamNumber(rows) {
  return rows.slice().sort((a, b) => {
    const teamA = String(a[2] || "").trim();
    const teamB = String(b[2] || "").trim();
    const numA = extractTeamNumber(teamA);
    const numB = extractTeamNumber(teamB);
    if (numA !== numB) return numA - numB;
    return teamA.localeCompare(teamB);
  });
}

function getRowsForWeek(sheet, week) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const targetWeekNum = parseWeekNumber(week);
  const targetWeekStr = String(week).trim();
  const rows = [];

  for (let i = 1; i < values.length; i++) {
    const rowWeekNum = parseWeekNumber(values[i][1]);
    const matches =
      !isNaN(targetWeekNum) && !isNaN(rowWeekNum)
        ? rowWeekNum === targetWeekNum
        : String(values[i][1]).trim() === targetWeekStr;
    if (matches) {
      rows.push(values[i]);
    }
  }
  return rows;
}

function getDistinctTeamsInWeekRows(weekRows) {
  const teams = new Set();
  weekRows.forEach((r) => {
    const team = String(r[2] || "").trim();
    if (team) {
      teams.add(team);
    }
  });
  return Array.from(teams);
}
