function getRecipientEmails(ss, tabName, headerName, recipientType) {
  const emailSheet = ss.getSheetByName(tabName);
  if (!emailSheet) return [];

  const values = emailSheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map((h) => String(h).trim().toLowerCase());
  const emailColIndex = headers.indexOf(
    String(headerName).trim().toLowerCase(),
  );
  if (emailColIndex === -1) return [];

  const typeColIndex = headers.indexOf("type");
  const targetType = String(recipientType || "").trim().toLowerCase();
  if (targetType && typeColIndex === -1) return [];

  const emails = [];
  for (let i = 1; i < values.length; i++) {
    if (targetType) {
      const rowType = String(values[i][typeColIndex] || "").trim().toLowerCase();
      if (rowType !== targetType) continue;
    }

    const val = String(values[i][emailColIndex] || "").trim();
    if (val && val.includes("@")) {
      emails.push(val);
    }
  }

  return Array.from(new Set(emails));
}

function getTextRecipients(ss, tabName, recipientType) {
  const emailSheet = ss.getSheetByName(tabName);
  if (!emailSheet) return [];

  const values = emailSheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map((h) => String(h).trim().toLowerCase());
  const numberColIndex = headers.indexOf("text number");
  const carrierColIndex = headers.indexOf("text carrier");
  if (numberColIndex === -1 || carrierColIndex === -1) return [];

  const typeColIndex = headers.indexOf("type");
  const targetType = String(recipientType || "").trim().toLowerCase();
  if (targetType && typeColIndex === -1) return [];

  const recipients = [];
  for (let i = 1; i < values.length; i++) {
    if (targetType) {
      const rowType = String(values[i][typeColIndex] || "").trim().toLowerCase();
      if (rowType !== targetType) continue;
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

  MailApp.sendEmail(recipients.join(","), subject, body);
}

function sendFullWeekEmail(recipients, week, weekRows, timestamp) {
  const subject = buildFullWeekSubject(week);
  const body = buildFullWeekBody(week, weekRows, timestamp);

  MailApp.sendEmail(recipients.join(","), subject, body);
}

function sendTextViaEmailGateway(recipients, message) {
  if (!recipients || recipients.length === 0) return;

  recipients.forEach((recipient) => {
    // Leave the subject blank ("") so it doesn't clutter the text message
    MailApp.sendEmail(recipient, "", message);
  });
}
