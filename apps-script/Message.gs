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
            `<td colspan="2" style="padding:3px 0;color:#475569;">No-Show</td>` +
            `</tr>`
          );
        }
        const scoreHtml = escapeHtml_(p.scoreText).replace(
          /^(Score:\s*)(.+)$/,
          "$1<strong>$2</strong>",
        );
        return (
          `<tr>` +
          `<td style="padding:3px 16px 3px 0;width:160px;vertical-align:top;color:#0f1f38;">${escapeHtml_(p.name)}</td>` +
          `<td style="padding:3px 0;vertical-align:top;color:#0f1f38;font-variant-numeric:tabular-nums;white-space:nowrap;">${scoreHtml}</td>` +
          `</tr>`
        );
      })
      .join("");

    return (
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 16px 0;width:100%;max-width:360px;border:1px solid #d5e1f2;border-radius:6px;background-color:#f8fbff;">` +
      `<tr>` +
      `<td colspan="2" style="padding:8px 12px 6px 12px;font-weight:700;color:#0f2d5c;border-bottom:1px solid #e2eaf6;background-color:#eef4fc;">${escapeHtml_(team.teamLabel)}</td>` +
      `</tr>` +
      `<tr>` +
      `<td colspan="2" style="padding:6px 12px 4px 12px;">` +
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">` +
      playerRowsHtml +
      `</table>` +
      `</td>` +
      `</tr>` +
      `<tr>` +
      `<td colspan="2" style="padding:4px 12px 8px 12px;font-size:13px;font-weight:600;color:#334155;border-top:1px solid #e2eaf6;">` +
      `Match Pts: ${escapeHtml_(team.matchPts)}&nbsp;&nbsp;&middot;&nbsp;&nbsp;Team Pts: ${escapeHtml_(team.teamPts)}` +
      `</td>` +
      `</tr>` +
      `</table>`
    );
  });

  return teamBlocks.join("");
}

function wrapEmailHtml_(contentHtml) {
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45;color:#0f1f38;max-width:600px;">` +
    contentHtml +
    `</div>`
  );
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
    `<p style="margin:0 0 14px 0;color:#0f1f38;">${headerHtml}</p>` +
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
    `<p style="margin:0 0 14px 0;color:#0f1f38;">${headerHtml}</p>` +
      buildScoresHtmlTables_(weekRows),
  );
}

function buildWeeklyEmailSubject(week) {
  return `Monday League - Week ${week} Weekly Update`;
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

  const hcpLines = ["PLAYERS & HANDICAPS"];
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
    hcpLines.push("SUBSTITUTES & HANDICAPS");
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
  return `<h3 style="margin:18px 0 8px 0;font-size:13px;font-weight:700;letter-spacing:0.03em;color:#0f2d5c;text-transform:uppercase;border-bottom:2px solid #cbdcf4;padding-bottom:4px;">${escapeHtml_(title)}</h3>`;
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
    metaParts.push(`Date: ${scheduleInfo.date}`);
  }
  if (scheduleInfo && scheduleInfo.course) {
    metaParts.push(`Course: ${scheduleInfo.course}`);
  }
  parts.push(
    `<h2 style="margin:0 0 4px 0;font-size:17px;color:#0f2d5c;">${escapeHtml_(`SCHEDULE - WEEK ${week}`)}</h2>` +
      (metaParts.length > 0
        ? `<p style="margin:0 0 8px 0;font-weight:600;color:#415573;">${escapeHtml_(metaParts.join("  |  "))}</p>`
        : ""),
  );

  // Matchups table
  const formatMatchupTeamHtml_ = (raw) =>
    escapeHtml_(raw).replace(/^((?:Team\s+)?)(\d+)(?=\s|$|\()/i, "$1<strong>$2</strong>");
  let matchupsHtml = buildWeeklySectionHeading_("MATCHUPS");
  if (matchups && matchups.length > 0) {
    const rowsHtml = matchups
      .map((m, idx) => {
        const bg = idx % 2 === 1 ? "background-color:#f7faff;" : "";
        const vsMatch = String(m).match(/^(.+?)\s+vs\s+(.+)$/i);
        if (vsMatch) {
          return (
            `<tr style="${bg}">` +
            `<td style="padding:6px 10px;border-bottom:1px solid #e2eaf6;vertical-align:top;">${formatMatchupTeamHtml_(vsMatch[1])}</td>` +
            `<td style="padding:6px 8px;border-bottom:1px solid #e2eaf6;color:#5d7290;font-weight:700;text-align:center;vertical-align:top;white-space:nowrap;">vs</td>` +
            `<td style="padding:6px 10px;border-bottom:1px solid #e2eaf6;vertical-align:top;">${formatMatchupTeamHtml_(vsMatch[2])}</td>` +
            `</tr>`
          );
        }
        return (
          `<tr style="${bg}">` +
          `<td colspan="3" style="padding:6px 10px;border-bottom:1px solid #e2eaf6;">${escapeHtml_(m)}</td>` +
          `</tr>`
        );
      })
      .join("");
    matchupsHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;border:1px solid #d5e1f2;">` +
      rowsHtml +
      `</table>`;
  } else {
    matchupsHtml += `<p style="margin:4px 0;color:#5d7290;">No matchups scheduled.</p>`;
  }
  parts.push(matchupsHtml);

  // Absences table
  let absencesHtml = buildWeeklySectionHeading_("ABSENCES");
  if (absences && absences.length > 0) {
    const aRows = absences
      .map((entry, idx) => {
        const bg = idx % 2 === 1 ? "background-color:#f7faff;" : "";
        const m = String(entry || "").trim().match(/^(.*?)\s*\(([^()]+)\)$/);
        const name = m ? m[1].trim() : String(entry || "").trim();
        const team = m ? m[2].trim() : "";
        return (
          `<tr style="${bg}">` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;">${escapeHtml_(name)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;color:#415573;">${escapeHtml_(team)}</td>` +
          `</tr>`
        );
      })
      .join("");
    absencesHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:420px;border:1px solid #d5e1f2;">` +
      `<tr style="background-color:#eef4fc;color:#0f2d5c;">` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Player</th>` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Team</th>` +
      `</tr>` +
      aRows +
      `</table>`;
  } else {
    absencesHtml += `<p style="margin:4px 0;color:#5d7290;">None reported.</p>`;
  }
  parts.push(absencesHtml);

  // Players & Handicaps table
  let hcpHtml = buildWeeklySectionHeading_("PLAYERS & HANDICAPS");
  if (teamPlayers && teamPlayers.length > 0) {
    const pRows = teamPlayers
      .map((p, idx) => {
        const bg = idx % 2 === 1 ? "background-color:#f7faff;" : "";
        const hcpText = p.handicap !== "" && p.handicap !== null ? p.handicap : "-";
        return (
          `<tr style="${bg}">` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;">${escapeHtml_(p.name)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;color:#415573;">${escapeHtml_(p.teamLabel || "")}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${escapeHtml_(hcpText)}</td>` +
          `</tr>`
        );
      })
      .join("");
    hcpHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:420px;border:1px solid #d5e1f2;">` +
      `<tr style="background-color:#eef4fc;color:#0f2d5c;">` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Player</th>` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Team</th>` +
      `<th align="right" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Hcp</th>` +
      `</tr>` +
      pRows +
      `</table>`;
  } else {
    hcpHtml += `<p style="margin:4px 0;color:#5d7290;">No players listed.</p>`;
  }
  parts.push(hcpHtml);

  // Substitutes & Handicaps table
  if (subPlayers && subPlayers.length > 0) {
    const sRows = subPlayers
      .map((s, idx) => {
        const bg = idx % 2 === 1 ? "background-color:#f7faff;" : "";
        const hcpText = s.handicap !== "" && s.handicap !== null ? s.handicap : "-";
        return (
          `<tr style="${bg}">` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;">${escapeHtml_(s.name)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${escapeHtml_(hcpText)}</td>` +
          `</tr>`
        );
      })
      .join("");
    parts.push(
      buildWeeklySectionHeading_("SUBSTITUTES & HANDICAPS") +
        `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:420px;border:1px solid #d5e1f2;">` +
        `<tr style="background-color:#eef4fc;color:#0f2d5c;">` +
        `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Substitute</th>` +
        `<th align="right" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Hcp</th>` +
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
        const bg = idx % 2 === 1 ? "background-color:#f7faff;" : "";
        const rankLabel = row.isTied ? `T${row.rank}` : `${row.rank}`;
        return (
          `<tr style="${bg}">` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;color:#415573;">${escapeHtml_(rankLabel)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;">${escapeHtml_(row.teamLabel)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;text-align:right;font-variant-numeric:tabular-nums;">${escapeHtml_(row.matchPoints)}</td>` +
          `<td style="padding:5px 10px;border-bottom:1px solid #e2eaf6;text-align:right;font-variant-numeric:tabular-nums;color:#415573;">${escapeHtml_(row.totalPoints)}</td>` +
          `</tr>`
        );
      })
      .join("");
    pointsHtml +=
      `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;max-width:420px;border:1px solid #d5e1f2;">` +
      `<tr style="background-color:#eef4fc;color:#0f2d5c;">` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Rank</th>` +
      `<th align="left" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Team</th>` +
      `<th align="right" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Match Pts</th>` +
      `<th align="right" style="padding:6px 10px;font-size:12px;border-bottom:1px solid #cbdcf4;">Total Pts</th>` +
      `</tr>` +
      stRows +
      `</table>`;
  } else {
    pointsHtml += `<p style="margin:4px 0;color:#5d7290;">No team points recorded yet.</p>`;
  }
  parts.push(pointsHtml);

  return wrapEmailHtml_(parts.join(""));
}
