// Shared theme tokens and inline CSS strings for HTML emails.
// Email clients strip <link> stylesheets and often ignore <style> blocks,
// so Message.gs reads these inline strings when building each email.

const EMAIL_THEME = {
  fontFamily: "Arial,Helvetica,sans-serif",
  fontSizeBody: "14px",
  fontSizeFooter: "13px",
  fontSizeTitle: "17px",
  fontSizeSection: "13px",
  fontSizeHeaderCell: "12px",
  fontSizeEmphasis: "16px",
  lineHeight: "1.45",

  colorPrimary: "#0c3673",
  colorText: "#0b1c36",
  colorTextSecondary: "#2d466b",
  colorTextMuted: "#476287",
  colorTextFooter: "#253752",
  colorTextSubtle: "#374b68",

  bgCard: "#f0f6ff",
  bgHeader: "#d8e7fb",
  bgZebra: "#ecf3fd",

  borderOuter: "#a8c2e6",
  borderStrong: "#7fa4d9",
  borderRow: "#cbdcf4",

  maxWidthEmail: "600px",
  maxWidthWeekly: "440px",
  maxWidthScoreCard: "360px",
  maxWidthDataTable: "440px",
  scorePlayerColWidth: "160px",

  weeklyColLead: "32%",
  weeklyColTeam: "22%",
  weeklyColTrail: "46%",
  weeklyColPts: "23%",
  weeklyColSubName: "54%",
  matchupColTeam: "46%",
  matchupColVs: "8%",

  radiusCard: "6px",
};

const EMAIL_STYLES = {
  wrapper:
    `font-family:${EMAIL_THEME.fontFamily};font-size:${EMAIL_THEME.fontSizeBody};` +
    `line-height:${EMAIL_THEME.lineHeight};color:${EMAIL_THEME.colorText};` +
    `max-width:${EMAIL_THEME.maxWidthEmail};`,

  weeklyWrapper:
    `font-family:${EMAIL_THEME.fontFamily};font-size:${EMAIL_THEME.fontSizeBody};` +
    `line-height:${EMAIL_THEME.lineHeight};color:${EMAIL_THEME.colorText};` +
    `width:100%;max-width:${EMAIL_THEME.maxWidthWeekly};`,

  introParagraph: `margin:0 0 14px 0;color:${EMAIL_THEME.colorText};`,

  scoreCardTable:
    `border-collapse:collapse;margin:0 0 16px 0;width:100%;` +
    `max-width:${EMAIL_THEME.maxWidthScoreCard};border:1px solid ${EMAIL_THEME.borderOuter};` +
    `border-radius:${EMAIL_THEME.radiusCard};background-color:${EMAIL_THEME.bgCard};`,

  scoreCardHeader:
    `padding:8px 12px 6px 12px;font-weight:700;color:${EMAIL_THEME.colorPrimary};` +
    `border-bottom:1px solid ${EMAIL_THEME.borderRow};background-color:${EMAIL_THEME.bgHeader};`,

  scoreCardBodyCell: "padding:6px 12px 4px 12px;",
  scoreCardInnerTable: "border-collapse:collapse;width:100%;",
  scoreCardNoShow: `padding:3px 0;color:${EMAIL_THEME.colorTextSubtle};`,
  scoreCardPlayerName:
    `padding:3px 16px 3px 0;width:${EMAIL_THEME.scorePlayerColWidth};` +
    `vertical-align:top;color:${EMAIL_THEME.colorText};`,
  scoreCardPlayerScore:
    `padding:3px 0;vertical-align:top;color:${EMAIL_THEME.colorText};` +
    `font-variant-numeric:tabular-nums;white-space:nowrap;`,
  scoreCardLabel:
    `font-weight:400;color:${EMAIL_THEME.colorTextMuted};`,
  scoreCardFooter:
    `padding:4px 12px 8px 12px;font-size:${EMAIL_THEME.fontSizeBody};` +
    `font-weight:400;color:${EMAIL_THEME.colorTextMuted};border-top:1px solid ${EMAIL_THEME.borderRow};`,
  scoreCardFooterValue:
    `font-size:${EMAIL_THEME.fontSizeBody};font-weight:700;` +
    `color:${EMAIL_THEME.colorText};font-variant-numeric:tabular-nums;`,

  weeklyTitle:
    `margin:0 0 4px 0;font-size:${EMAIL_THEME.fontSizeTitle};font-weight:400;` +
    `color:${EMAIL_THEME.colorPrimary};`,
  weeklyMeta: `margin:0 0 8px 0;font-weight:400;color:${EMAIL_THEME.colorTextSecondary};`,
  weeklyMetaValue:
    `font-size:${EMAIL_THEME.fontSizeEmphasis};font-weight:700;` +
    `color:${EMAIL_THEME.colorPrimary};`,
  sectionHeading:
    `margin:18px 0 8px 0;font-size:${EMAIL_THEME.fontSizeSection};font-weight:700;` +
    `letter-spacing:0.03em;color:${EMAIL_THEME.colorPrimary};text-transform:uppercase;` +
    `border-bottom:2px solid ${EMAIL_THEME.borderStrong};padding-bottom:4px;` +
    `width:100%;max-width:${EMAIL_THEME.maxWidthWeekly};box-sizing:border-box;`,
  sectionHeadingTable:
    `border-collapse:collapse;table-layout:fixed;width:100%;` +
    `max-width:${EMAIL_THEME.maxWidthWeekly};margin:18px 0 8px 0;border:0;`,
  sectionHeadingCell:
    `padding:0 0 4px 0;font-family:${EMAIL_THEME.fontFamily};` +
    `font-size:${EMAIL_THEME.fontSizeSection};font-weight:700;letter-spacing:0.03em;` +
    `color:${EMAIL_THEME.colorPrimary};text-transform:uppercase;` +
    `border-bottom:2px solid ${EMAIL_THEME.borderStrong};`,
  emptyNote: `margin:4px 0;color:${EMAIL_THEME.colorTextMuted};`,

  zebraRow: `background-color:${EMAIL_THEME.bgZebra};`,

  matchupsTable:
    `border-collapse:collapse;table-layout:fixed;width:100%;` +
    `max-width:${EMAIL_THEME.maxWidthWeekly};border:1px solid ${EMAIL_THEME.borderOuter};`,
  matchupCell:
    `width:${EMAIL_THEME.matchupColTeam};padding:6px 10px;` +
    `border-bottom:1px solid ${EMAIL_THEME.borderRow};vertical-align:top;`,
  matchupVsCell:
    `width:${EMAIL_THEME.matchupColVs};padding:6px 4px;` +
    `border-bottom:1px solid ${EMAIL_THEME.borderRow};` +
    `color:${EMAIL_THEME.colorTextMuted};font-weight:700;text-align:center;` +
    `vertical-align:top;white-space:nowrap;`,
  matchupFallbackCell: `padding:6px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};`,
  matchupTeamNum:
    `font-size:${EMAIL_THEME.fontSizeEmphasis};font-weight:700;` +
    `line-height:1;color:${EMAIL_THEME.colorPrimary};`,

  dataTable:
    `border-collapse:collapse;table-layout:fixed;width:100%;` +
    `max-width:${EMAIL_THEME.maxWidthDataTable};` +
    `border:1px solid ${EMAIL_THEME.borderOuter};`,
  tableHeaderRow:
    `background-color:${EMAIL_THEME.bgHeader};color:${EMAIL_THEME.colorPrimary};`,
  th:
    `padding:6px 10px;font-size:${EMAIL_THEME.fontSizeHeaderCell};` +
    `border-bottom:1px solid ${EMAIL_THEME.borderStrong};`,
  td: `padding:5px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};`,
  tdMuted:
    `padding:5px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};` +
    `color:${EMAIL_THEME.colorTextSecondary};`,
  tdNumBold:
    `padding:5px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};` +
    `font-size:${EMAIL_THEME.fontSizeEmphasis};line-height:1;color:${EMAIL_THEME.colorPrimary};` +
    `text-align:right;font-weight:700;font-variant-numeric:tabular-nums;`,
  tdNum:
    `padding:5px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};` +
    `text-align:right;font-variant-numeric:tabular-nums;`,
  tdNumMuted:
    `padding:5px 10px;border-bottom:1px solid ${EMAIL_THEME.borderRow};` +
    `text-align:right;font-variant-numeric:tabular-nums;color:${EMAIL_THEME.colorTextSecondary};`,
};
