function escapeHtml_(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function padRight_(value, width) {
  const str = String(value === null || value === undefined ? "" : value);
  return str.length >= width ? str : str + " ".repeat(width - str.length);
}

function formatTimestamp_(timestamp) {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const tz =
    typeof Session !== "undefined" && Session.getScriptTimeZone
      ? Session.getScriptTimeZone()
      : "UTC";
  if (typeof Utilities !== "undefined" && Utilities.formatDate) {
    const datePart = Utilities.formatDate(date, tz, "EEEE MMM d yyyy");
    const timePart = Utilities.formatDate(date, tz, "h:mm a").toLowerCase();
    return `${datePart} at ${timePart}`;
  }
  return date.toString();
}

function groupScoreRowsByTeam_(rows) {
  const sortedRows = sortRowsByTeamNumber(rows);
  const teamsMap = new Map();

  sortedRows.forEach((r) => {
    const rawTeam = String(r[2] || "").trim();
    const teamLabel = /^\d+$/.test(rawTeam) ? `Team ${rawTeam}` : rawTeam;
    const teamKey = teamLabel.toLowerCase();

    if (!teamsMap.has(teamKey)) {
      teamsMap.set(teamKey, {
        teamLabel: teamLabel,
        players: [],
        teamPts: "-",
        matchPts: "-",
      });
    }

    const entry = teamsMap.get(teamKey);
    const player = String(r[3] || "").trim();
    const rawScore = r[4];
    const hasScore =
      rawScore !== "" && rawScore !== null && rawScore !== undefined;

    if (player.toLowerCase() === "no-show" && !hasScore) {
      entry.players.push({ name: "No-Show", scoreText: "", isFullNoShow: true });
    } else {
      entry.players.push({
        name: player,
        scoreText: hasScore ? `Score: ${rawScore}` : "No-Show",
        isFullNoShow: false,
      });
    }

    if (
      entry.teamPts === "-" &&
      r[5] !== "" &&
      r[5] !== null &&
      r[5] !== undefined
    ) {
      entry.teamPts = r[5];
    }
    if (
      entry.matchPts === "-" &&
      r[6] !== "" &&
      r[6] !== null &&
      r[6] !== undefined
    ) {
      entry.matchPts = r[6];
    }
  });

  return Array.from(teamsMap.values());
}

function formatScoreLines(rows) {
  const teams = groupScoreRowsByTeam_(rows);
  let maxNameLen = 0;
  teams.forEach((team) => {
    team.players.forEach((p) => {
      if (!p.isFullNoShow && p.name.length > maxNameLen) {
        maxNameLen = p.name.length;
      }
    });
  });
  const colWidth = Math.max(maxNameLen + 2, 10);

  const blocks = teams.map((team) => {
    const playerLines = team.players.map((p) => {
      if (p.isFullNoShow) return "No-Show";
      return `${padRight_(p.name, colWidth)}${p.scoreText}`;
    });
    return [
      `${team.teamLabel}:`,
      ...playerLines,
      `Match Pts: ${team.matchPts}, Team Pts: ${team.teamPts}`,
    ].join("\n");
  });

  return blocks.join("\n\n");
}

function buildScoresHtmlTables_(rows) {
  const teams = groupScoreRowsByTeam_(rows);
  if (teams.length === 0) return "";

  const teamBlocks = teams.map((team) => {
    const playerRowsHtml = team.players
      .map((p) => {
        if (p.isFullNoShow) {
          return (
            `<tr>` +
            `<td colspan="2" style="${EMAIL_STYLES.scoreCardNoShow}">No-Show</td>` +
            `</tr>`
          );
        }
        const scoreHtml = escapeHtml_(p.scoreText).replace(
          /^(Score:\s*)(.+)$/,
          `<span style="${EMAIL_STYLES.scoreCardLabel}">$1</span><strong>$2</strong>`,
        );
        return (
          `<tr>` +
          `<td style="${EMAIL_STYLES.scoreCardPlayerName}">${escapeHtml_(p.name)}</td>` +
          `<td style="${EMAIL_STYLES.scoreCardPlayerScore}">${scoreHtml}</td>` +
          `</tr>`
        );
      })
      .join("");

    return (
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.scoreCardTable}">` +
      `<tr>` +
      `<td colspan="2" style="${EMAIL_STYLES.scoreCardHeader}">${escapeHtml_(team.teamLabel)}</td>` +
      `</tr>` +
      `<tr>` +
      `<td colspan="2" style="${EMAIL_STYLES.scoreCardBodyCell}">` +
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.scoreCardInnerTable}">` +
      playerRowsHtml +
      `</table>` +
      `</td>` +
      `</tr>` +
      `<tr>` +
      `<td colspan="2" style="${EMAIL_STYLES.scoreCardFooter}">` +
      `Match Pts: <strong style="${EMAIL_STYLES.scoreCardFooterValue}">${escapeHtml_(team.matchPts)}</strong>` +
      `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp` +
      `Team Pts: <strong style="${EMAIL_STYLES.scoreCardFooterValue}">${escapeHtml_(team.teamPts)}</strong>` +
      `</td>` +
      `</tr>` +
      `</table>`
    );
  });

  return teamBlocks.join("");
}

function wrapEmailHtml_(contentHtml) {
  return `<div style="${EMAIL_STYLES.wrapper}">${contentHtml}</div>`;
}

function wrapWeeklyEmailHtml_(contentHtml) {
  return `<div style="${EMAIL_STYLES.weeklyWrapper}">${contentHtml}</div>`;
}

function buildSubmissionSubject(week) {
  return `Monday League - Week ${week} Score Submission`;
}

function buildFullWeekSubject(week) {
  return `Monday League - Week ${week} Final Results (All 8 Teams)`;
}

function buildSubmissionBody(week, rows, timestamp, submittedBy) {
  const formattedTime = formatTimestamp_(timestamp);
  const scoreBlocks = formatScoreLines(rows);
  return [
    `Week ${week} scores submitted${submittedBy ? ` by ${submittedBy}` : ""}, ${formattedTime}`,
    "",
    scoreBlocks,
  ].join("\n");
}

function buildSubmissionHtmlBody(week, rows, timestamp, submittedBy) {
  const formattedTime = formatTimestamp_(timestamp);
  const byHtml = submittedBy
    ? ` by <strong>${escapeHtml_(submittedBy)}</strong>`
    : "";
  const headerHtml = `Week <strong>${escapeHtml_(week)}</strong> scores submitted${byHtml}, ${escapeHtml_(formattedTime)}`;
  return wrapEmailHtml_(
    `<p style="${EMAIL_STYLES.introParagraph}">${headerHtml}</p>` +
      buildScoresHtmlTables_(rows),
  );
}

function buildFullWeekBody(week, weekRows, timestamp) {
  const formattedTime = formatTimestamp_(timestamp);
  const scoreBlocks = formatScoreLines(weekRows);
  return [
    `All 8 teams have reported for Week ${week}, ${formattedTime}`,
    "",
    scoreBlocks,
  ].join("\n");
}

function buildFullWeekHtmlBody(week, weekRows, timestamp) {
  const formattedTime = formatTimestamp_(timestamp);
  const headerHtml = `All 8 teams have reported for Week <strong>${escapeHtml_(week)}</strong>, ${escapeHtml_(formattedTime)}`;
  return wrapEmailHtml_(
    `<p style="${EMAIL_STYLES.introParagraph}">${headerHtml}</p>` +
      buildScoresHtmlTables_(weekRows),
  );
}

function buildWeeklyEmailSubject(week) {
  return `Monday League - Week ${week} Update`;
}

function buildWeeklyEmailBody(
  week,
  scheduleInfo,
  matchups,
  absences,
  teamPlayers,
  subPlayers,
  standings,
) {
  const sections = [];

  const headerLines = [`SCHEDULE - WEEK ${week}`];
  const metaParts = [];
  if (scheduleInfo && scheduleInfo.date) {
    metaParts.push(`Date: ${scheduleInfo.date}`);
  }
  if (scheduleInfo && scheduleInfo.course) {
    metaParts.push(`Course: ${scheduleInfo.course}`);
  }
  if (metaParts.length > 0) {
    headerLines.push(metaParts.join(" | "));
  }
  sections.push(headerLines.join("\n"));

  const matchupLines = ["MATCHUPS"];
  if (matchups && matchups.length > 0) {
    matchups.forEach((m) => {
      matchupLines.push(`${m}`);
    });
  } else {
    matchupLines.push("No matchups scheduled.");
  }
  sections.push(matchupLines.join("\n"));

  const absenceLines = ["ABSENCES"];
  if (absences && absences.length > 0) {
    const parsedAbsences = absences.map((entry) => {
      const m = String(entry || "").trim().match(/^(.*?)\s*\(([^()]+)\)$/);
      return m ? { name: m[1].trim(), team: m[2].trim() } : { name: String(entry || "").trim(), team: "" };
    });
    const maxAbsNameLen = Math.max(...parsedAbsences.map((a) => a.name.length), 10);
    parsedAbsences.forEach((a) => {
      absenceLines.push(a.team ? `${padRight_(a.name, maxAbsNameLen + 2)}${a.team}` : a.name);
    });
  } else {
    absenceLines.push("None reported.");
  }
  sections.push(absenceLines.join("\n"));

  const hcpLines = ["PLAYERS / HANDICAPS"];
  if (teamPlayers && teamPlayers.length > 0) {
    const maxNameLen = Math.max(
      ...teamPlayers.map((p) => `${p.name}${p.teamLabel ? ` (${p.teamLabel})` : ""}`.length),
      10,
    );
    teamPlayers.forEach((p) => {
      const hcpText = p.handicap !== "" && p.handicap !== null ? p.handicap : "-";
      const label = `${p.name}${p.teamLabel ? ` (${p.teamLabel})` : ""}`;
      hcpLines.push(`${padRight_(label, maxNameLen + 2)}Hcp: ${hcpText}`);
    });
  } else {
    hcpLines.push("No players listed.");
  }
  if (subPlayers && subPlayers.length > 0) {
    const maxSubLen = Math.max(...subPlayers.map((s) => s.name.length), 10);
    hcpLines.push("");
    hcpLines.push("SUBSTITUTES / HANDICAPS");
    subPlayers.forEach((s) => {
      const hcpText = s.handicap !== "" && s.handicap !== null ? s.handicap : "-";
      hcpLines.push(`${padRight_(s.name, maxSubLen + 2)}Hcp: ${hcpText}`);
    });
  }
  sections.push(hcpLines.join("\n"));

  const pointsLines = ["TEAM POINTS"];
  if (standings && standings.length > 0) {
    const maxTeamLen = Math.max(...standings.map((r) => r.teamLabel.length), 8);
    standings.forEach((row) => {
      pointsLines.push(
        `${padRight_(row.teamLabel, maxTeamLen + 2)}Match Pts: ${row.matchPoints}, Total Pts: ${row.totalPoints}`,
      );
    });
  } else {
    pointsLines.push("No team points recorded yet.");
  }
  sections.push(pointsLines.join("\n"));

  return sections.join("\n\n");
}

function buildWeeklySectionHeading_(title) {
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.sectionHeadingTable}">` +
    `<tr>` +
    `<td style="${EMAIL_STYLES.sectionHeadingCell}">${escapeHtml_(title)}</td>` +
    `</tr>` +
    `</table>`
  );
}

function buildWeeklyEmailHtmlBody(
  week,
  scheduleInfo,
  matchups,
  absences,
  teamPlayers,
  subPlayers,
  standings,
) {
  const parts = [];

  // Schedule header
  const metaParts = [];
  if (scheduleInfo && scheduleInfo.date) {
    metaParts.push(
      `Date: <span style="${EMAIL_STYLES.weeklyMetaValue}">${escapeHtml_(scheduleInfo.date)}</span>`,
    );
  }
  if (scheduleInfo && scheduleInfo.course) {
    metaParts.push(
      `Course: <span style="${EMAIL_STYLES.weeklyMetaValue}">${escapeHtml_(scheduleInfo.course)}</span>`,
    );
  }
  parts.push(
    `<h2 style="${EMAIL_STYLES.weeklyTitle}">${escapeHtml_(`SCHEDULE - WEEK ${week}`)}</h2>` +
      (metaParts.length > 0
        ? `<p style="${EMAIL_STYLES.weeklyMeta}">${metaParts.join("&nbsp;&nbsp;|&nbsp;&nbsp;")}</p>`
        : ""),
  );

  // Matchups table
  const formatMatchupTeamHtml_ = (raw) =>
    escapeHtml_(raw).replace(
      /^((?:Team\s+)?)(\d+)(?=\s|$|\()/i,
      `$1<strong style="${EMAIL_STYLES.matchupTeamNum}">$2</strong>`,
    );
  let matchupsHtml = buildWeeklySectionHeading_("MATCHUPS");
  if (matchups && matchups.length > 0) {
    const rowsHtml = matchups
      .map((m, idx) => {
        const bg = idx % 2 === 1 ? EMAIL_STYLES.zebraRow : "";
        const vsMatch = String(m).match(/^(.+?)\s+vs\s+(.+)$/i);
        if (vsMatch) {
          return (
            `<tr style="${bg}">` +
            `<td width="${EMAIL_THEME.matchupColTeam}" style="${EMAIL_STYLES.matchupCell}">${formatMatchupTeamHtml_(vsMatch[1])}</td>` +
            `<td width="${EMAIL_THEME.matchupColVs}" style="${EMAIL_STYLES.matchupVsCell}">vs</td>` +
            `<td width="${EMAIL_THEME.matchupColTeam}" style="${EMAIL_STYLES.matchupCell}">${formatMatchupTeamHtml_(vsMatch[2])}</td>` +
            `</tr>`
          );
        }
        return (
          `<tr style="${bg}">` +
          `<td colspan="3" style="${EMAIL_STYLES.matchupFallbackCell}">${escapeHtml_(m)}</td>` +
          `</tr>`
        );
      })
      .join("");
    matchupsHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.matchupsTable}">` +
      rowsHtml +
      `</table>`;
  } else {
    matchupsHtml += `<p style="${EMAIL_STYLES.emptyNote}">No matchups scheduled.</p>`;
  }
  parts.push(matchupsHtml);

  // Absences table
  let absencesHtml = buildWeeklySectionHeading_("ABSENCES");
  if (absences && absences.length > 0) {
    const aRows = absences
      .map((entry, idx) => {
        const bg = idx % 2 === 1 ? EMAIL_STYLES.zebraRow : "";
        const m = String(entry || "").trim().match(/^(.*?)\s*\(([^()]+)\)$/);
        const name = m ? m[1].trim() : String(entry || "").trim();
        const team = m ? m[2].trim() : "";
        return (
          `<tr style="${bg}">` +
          `<td width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.td}">${escapeHtml_(name)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.td}">${escapeHtml_(team)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.td}"></td>` +
          `</tr>`
        );
      })
      .join("");
    absencesHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.dataTable}">` +
      `<tr style="${EMAIL_STYLES.tableHeaderRow}">` +
      `<th align="left" width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.th}">Player</th>` +
      `<th align="left" width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.th}">Team</th>` +
      `<th align="right" width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.th}"></th>` +
      `</tr>` +
      aRows +
      `</table>`;
  } else {
    absencesHtml += `<p style="${EMAIL_STYLES.emptyNote}">None reported.</p>`;
  }
  parts.push(absencesHtml);

  // Players & Handicaps table
  let hcpHtml = buildWeeklySectionHeading_("PLAYERS / HANDICAPS");
  if (teamPlayers && teamPlayers.length > 0) {
    const pRows = teamPlayers
      .map((p, idx) => {
        const bg = idx % 2 === 1 ? EMAIL_STYLES.zebraRow : "";
        const hcpText = p.handicap !== "" && p.handicap !== null ? p.handicap : "-";
        return (
          `<tr style="${bg}">` +
          `<td width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.td}">${escapeHtml_(p.name)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.td}">${escapeHtml_(p.teamLabel || "")}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.tdNumBold}">${escapeHtml_(hcpText)}</td>` +
          `</tr>`
        );
      })
      .join("");
    hcpHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.dataTable}">` +
      `<tr style="${EMAIL_STYLES.tableHeaderRow}">` +
      `<th align="left" width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.th}">Player</th>` +
      `<th align="left" width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.th}">Team</th>` +
      `<th align="right" width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.th}">Hcp</th>` +
      `</tr>` +
      pRows +
      `</table>`;
  } else {
    hcpHtml += `<p style="${EMAIL_STYLES.emptyNote}">No players listed.</p>`;
  }
  parts.push(hcpHtml);

  // Substitutes & Handicaps table
  if (subPlayers && subPlayers.length > 0) {
    const sRows = subPlayers
      .map((s, idx) => {
        const bg = idx % 2 === 1 ? EMAIL_STYLES.zebraRow : "";
        const hcpText = s.handicap !== "" && s.handicap !== null ? s.handicap : "-";
        return (
          `<tr style="${bg}">` +
          `<td width="${EMAIL_THEME.weeklyColSubName}" style="width:${EMAIL_THEME.weeklyColSubName};${EMAIL_STYLES.td}">${escapeHtml_(s.name)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.tdNumBold}">${escapeHtml_(hcpText)}</td>` +
          `</tr>`
        );
      })
      .join("");
    parts.push(
      buildWeeklySectionHeading_("SUBSTITUTES / HANDICAPS") +
        `<table cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.dataTable}">` +
        `<tr style="${EMAIL_STYLES.tableHeaderRow}">` +
        `<th align="left" width="${EMAIL_THEME.weeklyColSubName}" style="width:${EMAIL_THEME.weeklyColSubName};${EMAIL_STYLES.th}">Substitute</th>` +
        `<th align="right" width="${EMAIL_THEME.weeklyColTrail}" style="width:${EMAIL_THEME.weeklyColTrail};${EMAIL_STYLES.th}">Hcp</th>` +
        `</tr>` +
        sRows +
        `</table>`,
    );
  }

  // Team Points table
  let pointsHtml = buildWeeklySectionHeading_("TEAM POINTS");
  if (standings && standings.length > 0) {
    const stRows = standings
      .map((row, idx) => {
        const bg = idx % 2 === 1 ? EMAIL_STYLES.zebraRow : "";
        const rankLabel = row.isTied ? `T${row.rank}` : `${row.rank}`;
        return (
          `<tr style="${bg}">` +
          `<td width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.td}">${escapeHtml_(rankLabel)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.td}">${escapeHtml_(row.teamLabel)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColPts}" style="width:${EMAIL_THEME.weeklyColPts};${EMAIL_STYLES.tdNum}">${escapeHtml_(row.matchPoints)}</td>` +
          `<td width="${EMAIL_THEME.weeklyColPts}" style="width:${EMAIL_THEME.weeklyColPts};${EMAIL_STYLES.tdNum}">${escapeHtml_(row.totalPoints)}</td>` +
          `</tr>`
        );
      })
      .join("");
    pointsHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="${EMAIL_STYLES.dataTable}">` +
      `<tr style="${EMAIL_STYLES.tableHeaderRow}">` +
      `<th align="left" width="${EMAIL_THEME.weeklyColLead}" style="width:${EMAIL_THEME.weeklyColLead};${EMAIL_STYLES.th}">Rank</th>` +
      `<th align="left" width="${EMAIL_THEME.weeklyColTeam}" style="width:${EMAIL_THEME.weeklyColTeam};${EMAIL_STYLES.th}">Team</th>` +
      `<th align="right" width="${EMAIL_THEME.weeklyColPts}" style="width:${EMAIL_THEME.weeklyColPts};${EMAIL_STYLES.th}">Match Pts</th>` +
      `<th align="right" width="${EMAIL_THEME.weeklyColPts}" style="width:${EMAIL_THEME.weeklyColPts};${EMAIL_STYLES.th}">Total Pts</th>` +
      `</tr>` +
      stRows +
      `</table>`;
  } else {
    pointsHtml += `<p style="${EMAIL_STYLES.emptyNote}">No team points recorded yet.</p>`;
  }
  parts.push(pointsHtml);

  return wrapWeeklyEmailHtml_(parts.join(""));
}
