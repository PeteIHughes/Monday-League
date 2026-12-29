function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Admin: change current week
    if (data.action === "setCurrentWeek") {
      const result = handleSetCurrentWeek(ss, data);
      return jsonOutput(result);
    }

    // Admin: show/hide Dark Mode toggle button
    if (data.action === "setDarkModeEnabled") {
      const result = handleSetDarkModeEnabled(ss, data);
      return jsonOutput(result);
    }

    // Admin: add a player to Players
    if (data.action === "addRosterPlayer") {
      const result = handleAddRosterPlayer(ss, data);
      return jsonOutput(result);
    }

    // Admin: add a substitute
    if (data.action === "addSubPlayer") {
      const result = handleAddSubPlayer(ss, data);
      return jsonOutput(result);
    }

    // Admin: remove a substitute
    if (data.action === "removeSubPlayer") {
      const result = handleRemoveSubPlayer(ss, data);
      return jsonOutput(result);
    }

    // Admin: convert Absences & Handicaps names to formulas from Players
    if (data.action === "setupAutoPopulatedNames") {
      const result = setupAutoPopulatedNames(ss);
      return jsonOutput(result);
    }

    // Admin: recalculate Handicaps column B from weekly scores
    if (data.action === "recalculateHandicaps") {
      const result = recalculateHandicaps(ss);
      return jsonOutput(result);
    }

    // Admin: load player scores and team points for given week
    if (data.action === "getWeekData") {
      const result = handleGetWeekData(ss, data);
      return jsonOutput(result);
    }

    // Admin: modify or add a player's gross score
    if (data.action === "upsertPlayerScore") {
      const result = handleUpsertPlayerScore(ss, data);
      return jsonOutput(result);
    }

    // Admin: modify a team's points
    if (data.action === "updateTeamPoints") {
      const result = handleUpdateTeamPoints(ss, data);
      return jsonOutput(result);
    }

    // Player attendance update
    if (data.action === "setPlayerStatus") {
      const result = handleSetPlayerStatus(ss, data);
      return jsonOutput(result);
    }

    // Logged-on user: update Email, Text Number, and Text Carrier on Players sheet
    if (data.action === "updateContactInfo") {
      const result = handleUpdateContactInfo(ss, data);
      return jsonOutput(result);
    }

    // Logged-on user: update per-user preferences on Players sheet
    if (data.action === "updatePreferences") {
      const result = handleUpdatePreferences(ss, data);
      return jsonOutput(result);
    }

    // Admin: send weekly summary email to all players
    if (data.action === "sendWeeklyEmail") {
      const result = handleSendWeeklyEmail(ss, data);
      return jsonOutput(result);
    }

    // Match score submission
    const sheet = getSheetByNames(ss, ["Scores"]);
    if (!sheet) {
      throw new Error('Could not find a "Scores" tab in the spreadsheet.');
    }
    const timestamp = new Date();
    const submittedBy = data.submittedBy || "";
    const week = data.week;

    let firstAppendedRow = null;
    const appendedRows = [];
    (data.rows || []).forEach((row) => {
      const totalPoints = row.matchPoints ?? "";
      const teamPoints = calcTeamPoints(totalPoints);

      const newRow = [
        timestamp,
        week,
        String(row.teamName || "").trim(),
        row.playerName || "No-Show",
        row.adjGrossTotal ?? "",
        totalPoints,
        teamPoints,
        submittedBy,
      ];
      sheet.appendRow(newRow);
      if (firstAppendedRow === null) {
        firstAppendedRow = sheet.getLastRow();
      }
      appendedRows.push(newRow);
    });

    if (firstAppendedRow !== null && appendedRows.length > 0) {
      sheet
        .getRange(firstAppendedRow, 1, appendedRows.length, 1)
        .setNumberFormat("m/d/yyyy h:mm am/pm");
    }

    const recipients = getRecipientEmails(ss, "Players", "Email", "Admin");
    const textRecipients = getTextRecipients(ss, "Players", "Admin");

    // Always send a per-submission email (and text when enabled) when recipients exist
    if (appendedRows.length > 0) {
      if (recipients.length > 0) {
        sendSubmissionEmail(
          recipients,
          week,
          appendedRows,
          timestamp,
          submittedBy,
        );
      }
      if (textRecipients.length > 0) {
        // sendTextViaEmailGateway(
        //   textRecipients,
        //   buildSubmissionBody(week, appendedRows, timestamp, submittedBy),
        // );
      }
    }

    // When all 8 teams have reported for this week:
    // - Send full-week email (and text when enabled)
    // - Append a new score column on "Handicaps" tab
    // - Update cumulative "Points" tab
    // - Advance "Week"
    const weekRows = getRowsForWeek(sheet, week);
    const teamsReceived = getDistinctTeamsInWeekRows(weekRows);

    if (teamsReceived.length === 8) {
      if (recipients.length > 0) {
        sendFullWeekEmail(recipients, week, weekRows, timestamp);
      }
      if (textRecipients.length > 0) {
        // sendTextViaEmailGateway(
        //   textRecipients,
        //   buildFullWeekBody(week, weekRows, timestamp),
        // );
      }
      updateTeamPointsTab(ss, "Points", weekRows);
      updateHandicapsTab(ss, "Handicaps", week, weekRows);
      advanceWeekTab(ss);
    }

    return jsonOutput({
      status: "success",
      rowsAdded: appendedRows.length,
      weekRowsTotal: weekRows.length,
      weekTeamsSubmitted: teamsReceived.length,
      teams: teamsReceived,
    });
  } catch (err) {
    return jsonOutput({
      status: "error",
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}
