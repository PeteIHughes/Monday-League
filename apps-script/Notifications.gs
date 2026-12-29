function findHeaderIndexByCandidates_(headers, candidates) {
  for (let i = 0; i < candidates.length; i++) {
    const idx = headers.indexOf(candidates[i]);
    if (idx !== -1) return idx;
  }
  return -1;
}

function getRoleNamesByType_(ss, recipientType) {
  const targetType = String(recipientType || "").trim().toLowerCase();
  const allowedNames = new Set();
  if (!targetType) return allowedNames;

  const rolesSheet = getSheetByNames(ss, ["Players", "Player"]);
  if (!rolesSheet || rolesSheet.getLastRow() < 2) return allowedNames;

  const values = rolesSheet.getDataRange().getValues();
  if (values.length < 2) return allowedNames;

  const headers = values[0].map((h) => String(h || "").trim().toLowerCase());
  const nameColIndex = findHeaderIndexByCandidates_(headers, [
    "name",
    "player",
    "player name",
    "user",
  ]);
  const typeColIndex = findHeaderIndexByCandidates_(headers, ["type", "role"]);
  if (nameColIndex === -1 || typeColIndex === -1) return allowedNames;

  for (let i = 1; i < values.length; i++) {
    const rowType = String(values[i][typeColIndex] || "").trim().toLowerCase();
    if (rowType !== targetType) continue;

    const nameKey = normalizeNameKey_(values[i][nameColIndex]);
    if (nameKey) {
      allowedNames.add(nameKey);
    }
  }

  return allowedNames;
}

function getRecipientEmails(ss, tabName, headerName, recipientType) {
  const emailSheet = getSheetByNames(ss, [tabName, "Players", "Player"]);
  if (!emailSheet) return [];

  const values = emailSheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map((h) => String(h || "").trim().toLowerCase());
  const normalizedTargetHeader = String(headerName || "").trim().toLowerCase();
  const emailColIndex = findHeaderIndexByCandidates_(headers, [
    normalizedTargetHeader,
    "email",
    "e-mail",
    "email address",
    "e-mail address",
  ]);
  if (emailColIndex === -1) return [];

  const targetType = String(recipientType || "").trim().toLowerCase();
  let allowedNames = null;
  let nameColIndex = -1;
  if (targetType) {
    allowedNames = getRoleNamesByType_(ss, targetType);
    if (allowedNames.size === 0) return [];

    nameColIndex = findHeaderIndexByCandidates_(headers, [
      "name",
      "player",
      "player name",
      "user",
    ]);
    if (nameColIndex === -1) return [];
  }

  const emails = [];
  for (let i = 1; i < values.length; i++) {
    if (allowedNames) {
      const rowNameKey = normalizeNameKey_(values[i][nameColIndex]);
      if (!rowNameKey || !allowedNames.has(rowNameKey)) continue;
    }

    const val = String(values[i][emailColIndex] || "").trim();
    if (val && val.includes("@")) {
      emails.push(val);
    }
  }

  return Array.from(new Set(emails));
}

function getTextRecipients(ss, tabName, recipientType) {
  const emailSheet = getSheetByNames(ss, [tabName, "Players", "Player"]);
  if (!emailSheet) return [];

  const values = emailSheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map((h) => String(h || "").trim().toLowerCase());
  const numberColIndex = headers.indexOf("text number");
  const carrierColIndex = headers.indexOf("text carrier");
  if (numberColIndex === -1 || carrierColIndex === -1) return [];

  const targetType = String(recipientType || "").trim().toLowerCase();
  let allowedNames = null;
  let nameColIndex = -1;
  if (targetType) {
    allowedNames = getRoleNamesByType_(ss, targetType);
    if (allowedNames.size === 0) return [];

    nameColIndex = findHeaderIndexByCandidates_(headers, [
      "name",
      "player",
      "player name",
      "user",
    ]);
    if (nameColIndex === -1) return [];
  }

  const recipients = [];
  for (let i = 1; i < values.length; i++) {
    if (allowedNames) {
      const rowNameKey = normalizeNameKey_(values[i][nameColIndex]);
      if (!rowNameKey || !allowedNames.has(rowNameKey)) continue;
    }

    let digits = String(values[i][numberColIndex] || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) {
      digits = digits.slice(1);
    }

    const carrierGateway = String(values[i][carrierColIndex] || "")
      .trim()
      .replace(/^@+/, "");

    if (digits.length === 10 && carrierGateway) {
      recipients.push(`${digits}@${carrierGateway}`);
    }
  }

  return Array.from(new Set(recipients));
}

function sendSubmissionEmail(recipients, week, rows, timestamp, submittedBy) {
  const subject = buildSubmissionSubject(week);
  const body = buildSubmissionBody(week, rows, timestamp, submittedBy);
  const htmlBody = buildSubmissionHtmlBody(week, rows, timestamp, submittedBy);

  MailApp.sendEmail({
    to: recipients.join(","),
    subject: subject,
    body: body,
    htmlBody: htmlBody,
  });
}

function sendFullWeekEmail(recipients, week, weekRows, timestamp) {
  const subject = buildFullWeekSubject(week);
  const body = buildFullWeekBody(week, weekRows, timestamp);
  const htmlBody = buildFullWeekHtmlBody(week, weekRows, timestamp);

  MailApp.sendEmail({
    to: recipients.join(","),
    subject: subject,
    body: body,
    htmlBody: htmlBody,
  });
}

function sendTextViaEmailGateway(recipients, message) {
  if (!recipients || recipients.length === 0) return;

  recipients.forEach((recipient) => {
    // Leave the subject blank ("") so it doesn't clutter the text message
    MailApp.sendEmail(recipient, "", message);
  });
}

function sendWeeklyEmail(recipients, week, body, htmlBody) {
  const subject = buildWeeklyEmailSubject(week);
  if (htmlBody) {
    MailApp.sendEmail({
      to: recipients.join(","),
      subject: subject,
      body: body,
      htmlBody: htmlBody,
    });
    return;
  }
  MailApp.sendEmail(recipients.join(","), subject, body);
}

function formatTeamLabel_(rawTeam) {
  const trimmed = String(rawTeam || "").trim();
  if (!trimmed) return "";
  return /^\d+$/.test(trimmed) ? `Team ${trimmed}` : trimmed;
}

function isAbsentCellValue_(raw) {
  const val = String(raw || "")
    .trim()
    .toLowerCase();
  return (
    val === "absent" ||
    val === "no-show" ||
    val === "noshow" ||
    val === "no show" ||
    val === "out" ||
    val === "away" ||
    val === "off" ||
    val === "a" ||
    val === "x" ||
    val === "true" ||
    val === "yes"
  );
}

function normalizeNameKey_(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function resolveWeeklyEmailWeek_(ss, data) {
  if (data && data.week !== null && data.week !== undefined && data.week !== "") {
    const parsed = parseWeekNumber(data.week);
    if (!isNaN(parsed) && parsed >= 1) return parsed;
  }
  const adminSheet = getSheetByNames(ss, ["Admin"]);
  if (adminSheet && adminSheet.getLastRow() >= 2) {
    const weekCol = findAdminWeekColumn_(adminSheet);
    if (weekCol !== -1) {
      const parsed = parseWeekNumber(adminSheet.getRange(2, weekCol).getValue());
      if (!isNaN(parsed) && parsed >= 1) return parsed;
    }
  }
  return NaN;
}

function buildWeeklyRosterInfo_(ss) {
  const teamPlayersByTeamKey = new Map();
  const teamByPlayerKey = new Map();
  const teamLabelByNum = new Map();
  const teamLabelByKey = new Map();
  const orderedRosterPlayers = [];
  const orderedSubs = [];
  const subKeySet = new Set();

  const playersSheet = getSheetByNames(ss, ["Players", "Player"]);
  if (playersSheet && playersSheet.getLastRow() >= 2) {
    const values = playersSheet.getDataRange().getValues();
    const headers = values[0].map((h) => String(h || "").trim().toLowerCase());
    const nameCol = findHeaderIndexByCandidates_(headers, ["name", "player", "player name", "user"]);
    const teamCol = findHeaderIndexByCandidates_(headers, ["team", "team name"]);
    const typeCol = findHeaderIndexByCandidates_(headers, ["type", "role"]);
    if (nameCol !== -1 && teamCol !== -1) {
      for (let i = 1; i < values.length; i++) {
        const playerName = String(values[i][nameCol] || "").trim();
        if (!playerName) continue;
        const rawTeam = String(values[i][teamCol] || "").trim();
        const rawType = typeCol !== -1 ? String(values[i][typeCol] || "").trim().toLowerCase() : "";
        const pKey = normalizeNameKey_(playerName);
        if (rawType === "sub") {
          subKeySet.add(pKey);
          orderedSubs.push({ name: playerName });
          continue;
        }
        if (!rawTeam) continue;

        const teamLabel = formatTeamLabel_(rawTeam);
        const teamKey = teamLabel.toLowerCase();
        const num = extractTeamNumber(rawTeam);
        if (num !== Number.MAX_SAFE_INTEGER && !teamLabelByNum.has(num)) {
          teamLabelByNum.set(num, teamLabel);
        }
        teamLabelByKey.set(rawTeam.toLowerCase(), teamLabel);
        teamLabelByKey.set(teamKey, teamLabel);

        if (!teamPlayersByTeamKey.has(teamKey)) {
          teamPlayersByTeamKey.set(teamKey, []);
        }
        teamPlayersByTeamKey.get(teamKey).push(playerName);
        teamByPlayerKey.set(pKey, teamLabel);
        orderedRosterPlayers.push({ name: playerName, teamLabel: teamLabel });
      }
    }
  }

  return {
    teamPlayersByTeamKey: teamPlayersByTeamKey,
    teamByPlayerKey: teamByPlayerKey,
    teamLabelByNum: teamLabelByNum,
    teamLabelByKey: teamLabelByKey,
    orderedRosterPlayers: orderedRosterPlayers,
    orderedSubs: orderedSubs,
    subKeySet: subKeySet,
  };
}

function formatTeamRefForEmail_(rawRef, rosterInfo) {
  const trimmed = String(rawRef || "").trim();
  if (!trimmed) return "";

  let label = rosterInfo.teamLabelByKey.get(trimmed.toLowerCase()) || "";
  if (!label) {
    const num = extractTeamNumber(trimmed);
    if (num !== Number.MAX_SAFE_INTEGER && rosterInfo.teamLabelByNum.has(num)) {
      label = rosterInfo.teamLabelByNum.get(num);
    }
  }
  if (!label) {
    label = formatTeamLabel_(trimmed);
  }

  const names = rosterInfo.teamPlayersByTeamKey.get(label.toLowerCase()) || [];
  return names.length > 0 ? `${label} (${names.join(" & ")})` : label;
}

function readWeeklyScheduleForEmail_(ss, weekNum, rosterInfo) {
  const scheduleSheet = getSheetByNames(ss, ["Schedule"]);
  const info = { date: "", course: "" };
  const matchups = [];
  if (!scheduleSheet || scheduleSheet.getLastRow() < 2) {
    return { info: info, matchups: matchups };
  }

  const values = scheduleSheet.getDataRange().getValues();
  const headers = values[0].map((h) => String(h || "").trim().toLowerCase());
  let weekCol = headers.findIndex((h) => h.includes("week"));
  if (weekCol === -1) weekCol = 0;
  const dateCol = headers.findIndex((h) => h === "date");
  const courseCol = headers.findIndex((h) => h === "course");

  let matchCols = [];
  for (let c = 0; c < headers.length; c++) {
    if (/^match\b|^game\b/.test(headers[c])) matchCols.push(c);
  }
  if (matchCols.length === 0) {
    const startCol = Math.max(weekCol, dateCol, courseCol) + 1;
    for (let c = startCol; c < headers.length; c++) matchCols.push(c);
  }

  const tz =
    typeof Session !== "undefined" && Session.getScriptTimeZone
      ? Session.getScriptTimeZone()
      : "UTC";

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (parseWeekNumber(row[weekCol]) !== weekNum) continue;

    if (dateCol !== -1 && row[dateCol] !== "" && row[dateCol] !== null) {
      if (
        row[dateCol] instanceof Date &&
        typeof Utilities !== "undefined" &&
        Utilities.formatDate
      ) {
        info.date = Utilities.formatDate(row[dateCol], tz, "d-MMM-yyyy");
      } else {
        info.date = String(row[dateCol]).trim();
      }
    }
    if (courseCol !== -1 && row[courseCol] !== "" && row[courseCol] !== null) {
      info.course = String(row[courseCol]).trim();
    }

    matchCols.forEach((colIdx) => {
      const cell = String(row[colIdx] || "").trim();
      if (!cell) return;
      const vsMatch =
        cell.match(/^(.+?)\s+(?:vs\.?|v)\s+(.+)$/i) ||
        cell.match(/^(.+?)\s*[-–—]\s*(.+)$/);
      if (vsMatch) {
        const left = formatTeamRefForEmail_(vsMatch[1], rosterInfo);
        const right = formatTeamRefForEmail_(vsMatch[2], rosterInfo);
        if (left && right) {
          matchups.push(`${left} vs ${right}`);
        }
      }
    });
    break;
  }

  return { info: info, matchups: matchups };
}

function readWeeklyAbsencesForEmail_(ss, weekNum, rosterInfo) {
  const absencesSheet = getSheetByNames(ss, ["Absences"]);
  if (!absencesSheet || absencesSheet.getLastRow() < 2) return [];

  const values = absencesSheet.getDataRange().getValues();
  const headers = values[0];
  let weekCol = -1;
  for (let c = 1; c < headers.length; c++) {
    if (parseWeekNumber(headers[c]) === weekNum) {
      weekCol = c;
      break;
    }
  }
  if (weekCol === -1) return [];

  const absences = [];
  for (let i = 1; i < values.length; i++) {
    const name = String(values[i][0] || "").trim();
    if (!name) continue;
    if (isAbsentCellValue_(values[i][weekCol])) {
      const pKey = normalizeNameKey_(name);
      const teamLabel = rosterInfo.teamByPlayerKey.get(pKey);
      if (teamLabel) {
        absences.push(`${name} (${teamLabel})`);
      } else if (rosterInfo.subKeySet.has(pKey)) {
        absences.push(`${name} (Sub)`);
      } else {
        absences.push(name);
      }
    }
  }
  return absences;
}

function readHandicapsForEmail_(ss, rosterInfo) {
  const liveHandicapByKey = new Map();
  const hcpSheet = getSheetByNames(ss, ["Handicaps"]);
  if (hcpSheet && hcpSheet.getLastRow() >= 2) {
    const values = hcpSheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      const name = String(values[i][0] || "").trim();
      const rawHcp = values[i][1];
      if (!name) continue;
      if (rawHcp !== "" && rawHcp !== null && rawHcp !== undefined) {
        liveHandicapByKey.set(normalizeNameKey_(name), rawHcp);
      }
    }
  }

  const getHcp = (name) => {
    const key = normalizeNameKey_(name);
    return liveHandicapByKey.has(key) ? liveHandicapByKey.get(key) : "";
  };

  const teamPlayers = rosterInfo.orderedRosterPlayers.map((p) => ({
    name: p.name,
    teamLabel: p.teamLabel,
    handicap: getHcp(p.name),
  }));
  const subPlayers = rosterInfo.orderedSubs.map((s) => ({
    name: s.name,
    handicap: getHcp(s.name),
  }));

  return { teamPlayers: teamPlayers, subPlayers: subPlayers };
}

function readStandingsForEmail_(ss) {
  const pointsSheet = getSheetByNames(ss, ["Points"]);
  if (!pointsSheet || pointsSheet.getLastRow() < 2) return [];

  const values = pointsSheet.getDataRange().getValues();
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const rawTeam = String(values[i][0] || "").trim();
    if (!rawTeam) continue;
    const matchPoints = Number(values[i][1]);
    const totalPoints = Number(values[i][2]);
    rows.push({
      teamLabel: formatTeamLabel_(rawTeam),
      matchPoints: isNaN(matchPoints) ? 0 : matchPoints,
      totalPoints: isNaN(totalPoints) ? 0 : totalPoints,
    });
  }

  rows.sort((a, b) => {
    if (b.matchPoints !== a.matchPoints) return b.matchPoints - a.matchPoints;
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return extractTeamNumber(a.teamLabel) - extractTeamNumber(b.teamLabel);
  });

  const ranked = [];
  for (let i = 0; i < rows.length; i++) {
    const curr = rows[i];
    const prev = i > 0 ? ranked[i - 1] : null;
    const sameAsPrev =
      prev &&
      prev.matchPoints === curr.matchPoints &&
      prev.totalPoints === curr.totalPoints;
    const rank = sameAsPrev ? prev.rank : i + 1;
    ranked.push({
      rank: rank,
      isTied: false,
      teamLabel: curr.teamLabel,
      matchPoints: curr.matchPoints,
      totalPoints: curr.totalPoints,
    });
  }

  const rankCounts = new Map();
  ranked.forEach((r) => {
    rankCounts.set(r.rank, (rankCounts.get(r.rank) || 0) + 1);
  });
  ranked.forEach((r) => {
    r.isTied = rankCounts.get(r.rank) > 1;
  });

  return ranked;
}

function handleSendWeeklyEmail(ss, data) {
  const weekNum = resolveWeeklyEmailWeek_(ss, data);
  if (isNaN(weekNum) || weekNum < 1) {
    throw new Error("Could not determine the current week.");
  }

  const recipients = getRecipientEmails(ss, "Players", "Email", "");
  if (recipients.length === 0) {
    throw new Error('No recipient email addresses found in the "Players" tab.');
  }

  const rosterInfo = buildWeeklyRosterInfo_(ss);
  const scheduleData = readWeeklyScheduleForEmail_(ss, weekNum, rosterInfo);
  const absences = readWeeklyAbsencesForEmail_(ss, weekNum, rosterInfo);
  const handicaps = readHandicapsForEmail_(ss, rosterInfo);
  const standings = readStandingsForEmail_(ss);

  const body = buildWeeklyEmailBody(
    weekNum,
    scheduleData.info,
    scheduleData.matchups,
    absences,
    handicaps.teamPlayers,
    handicaps.subPlayers,
    standings,
  );
  const htmlBody = buildWeeklyEmailHtmlBody(
    weekNum,
    scheduleData.info,
    scheduleData.matchups,
    absences,
    handicaps.teamPlayers,
    handicaps.subPlayers,
    standings,
  );
  sendWeeklyEmail(recipients, weekNum, body, htmlBody);

  return {
    status: "success",
    action: "sendWeeklyEmail",
    week: weekNum,
    recipientCount: recipients.length,
    matchCount: scheduleData.matchups.length,
    absenceCount: absences.length,
    playerCount: handicaps.teamPlayers.length + handicaps.subPlayers.length,
    teamCount: standings.length,
  };
}

function ensureSheetHeaderColumn_(sheet, headers, candidates, defaultTitle) {
  const existingIdx = findHeaderIndexByCandidates_(headers, candidates);
  if (existingIdx !== -1) {
    return existingIdx + 1;
  }
  const newCol = Math.max(sheet.getLastColumn(), headers.length, 1) + 1;
  sheet.getRange(1, newCol).setValue(defaultTitle);
  while (headers.length < newCol - 1) {
    headers.push("");
  }
  headers.push(String(defaultTitle).trim().toLowerCase());
  return newCol;
}

function handleUpdateContactInfo(ss, data) {
  const contactSheet = getSheetByNames(ss, ["Players", "Player"]);
  if (!contactSheet) {
    throw new Error('Could not find a "Players" tab in the spreadsheet.');
  }

  const rawName = String(data.name || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!rawName) {
    throw new Error("Missing player name.");
  }

  const email = String(data.email || "").trim();
  if (email && (/^[=+-]/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("Invalid email address.");
  }

  const rawNumber = String(data.textNumber || "").trim();
  let digits = "";
  if (rawNumber) {
    digits = rawNumber.replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) {
      digits = digits.slice(1);
    }
    if (digits.length !== 10) {
      throw new Error("Text number must be a 10-digit phone number (or blank).");
    }
  }

  const textCarrier = String(data.textCarrier || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  if (
    textCarrier &&
    (/^[=+-]/.test(textCarrier) ||
      /\s/.test(textCarrier) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(textCarrier))
  ) {
    throw new Error("Invalid text carrier domain (e.g. txt.att.net).");
  }

  const lastCol = Math.max(contactSheet.getLastColumn(), 1);
  const headerValues = contactSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const headers = headerValues.map((h) => String(h || "").trim().toLowerCase());

  const nameCol = ensureSheetHeaderColumn_(
    contactSheet,
    headers,
    ["name", "player", "player name", "user"],
    "Name",
  );
  const emailCol = ensureSheetHeaderColumn_(
    contactSheet,
    headers,
    ["email", "e-mail", "email address", "e-mail address"],
    "Email",
  );
  const numberCol = ensureSheetHeaderColumn_(
    contactSheet,
    headers,
    ["text number", "phone", "phone number", "sms number"],
    "Text Number",
  );
  const carrierCol = ensureSheetHeaderColumn_(
    contactSheet,
    headers,
    ["text carrier", "carrier", "sms carrier"],
    "Text Carrier",
  );

  const targetKey = normalizeNameKey_(rawName);
  const lastRow = contactSheet.getLastRow();
  let targetRow = -1;

  if (lastRow >= 2) {
    const names = contactSheet.getRange(2, nameCol, lastRow - 1, 1).getValues();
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
    contactSheet.getRange(targetRow, nameCol).setValue(rawName);
  }

  contactSheet.getRange(targetRow, emailCol).setValue(email);
  const numberCell = contactSheet.getRange(targetRow, numberCol);
  numberCell.setNumberFormat("@");
  numberCell.setValue(digits);
  contactSheet.getRange(targetRow, carrierCol).setValue(textCarrier);

  return {
    status: "success",
    action: "updateContactInfo",
    name: rawName,
    email: email,
    textNumber: digits,
    textCarrier: textCarrier,
    created: isNewRow,
  };
}

