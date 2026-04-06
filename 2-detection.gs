/**
 * detection.gs - Row Analysis Logic
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * Core logic for determining whether a row needs an alert.
 * Analyzes service completion status and tech notes presence.
 */

/**
 * Analyze a single row to determine its alert state
 * @param {Sheet} sheet - The sheet object
 * @param {number} rowNum - 1-indexed row number
 * @returns {Object} - Row state object
 */
function analyzeRow(sheet, rowNum) {
  const lastCol = Math.max(sheet.getLastColumn(), COL.ESCALATED_AT);
  const rowData = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];

  // Extract values using column constants (must be inside function to access rowData)
  const getValue = (colIndex) => {
    const val = rowData[colIndex - 1]; // Convert to 0-indexed
    return val !== undefined && val !== null ? val : '';
  };

  const unit = getValue(COL.UNIT);
  const serviceType = getValue(COL.SERVICE_TYPE);
  const techName = getValue(COL.TECH_NAME);
  const serviceCompleted = getValue(COL.SERVICE_COMPLETED);
  const techNotes = getValue(COL.TECH_NOTES);

  // Tracking timestamps
  const svcCompletedAt = getValue(COL.SVC_COMPLETED_AT);
  const notesFilledAt = getValue(COL.NOTES_FILLED_AT);
  const alertSentAt = getValue(COL.ALERT_SENT_AT);
  const escalatedAt = getValue(COL.ESCALATED_AT);

  // Determine if service is completed (non-empty, non-excluded)
  const svcVal = serviceCompleted.toString().trim();
  const isCompleted = svcVal !== '' && !isExcludedService(svcVal);

  // Check if notes are missing
  const isNotesMissing = techNotes.toString().trim() === '';

  // Resolve tech to Slack ID
  const slackId = resolveSlackId(techName);

  // Determine if this row needs an alert
  const needsAlert = isCompleted && isNotesMissing && !!slackId;

  return {
    needsAlert: needsAlert,
    techName: techName.toString().trim(),
    slackId: slackId,
    unit: unit.toString().trim(),
    serviceType: serviceType.toString().trim(),
    serviceCompleted: svcVal,
    techNotes: techNotes.toString().trim(),
    sheetTab: sheet.getName(),
    row: rowNum,
    // Timestamps
    svcCompletedAt: svcCompletedAt || null,
    notesFilledAt: notesFilledAt || null,
    alertSentAt: alertSentAt || null,
    escalatedAt: escalatedAt || null,
    // Derived states
    alreadyAlerted: !!alertSentAt,
    alreadyEscalated: !!escalatedAt,
    notesFilled: !!notesFilledAt || !isNotesMissing
  };
}

/**
 * Scan a sheet for all rows that need alerts
 * @param {Sheet} sheet - The sheet to scan
 * @returns {Array} - Array of row state objects that need attention
 */
function scanSheet(sheet) {
  const lastRow = sheet.getLastRow();
  const results = [];

  // Data starts at row 7
  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    try {
      const state = analyzeRow(sheet, r);
      if (state.needsAlert) {
        results.push(state);
      }
    } catch (err) {
      console.error(`Error analyzing row ${r} in ${sheet.getName()}:`, err.message);
    }
  }

  return results;
}

/**
 * Scan all monthly sheets for alertable rows
 * @returns {Array} - All alertable rows across all sheets
 */
function scanAllSheets() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const allResults = [];

  for (const tabName of getMonthlyTabs()) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;

    const results = scanSheet(sheet);
    allResults.push(...results);
  }

  return allResults;
}

/**
 * Check if a row needs escalation (alert sent but notes still missing after window)
 * @param {Object} rowState - Row state object from analyzeRow
 * @returns {boolean} - True if should escalate
 */
function shouldEscalate(rowState) {
  // Must have been alerted already
  if (!rowState.alreadyAlerted) return false;

  // Must not already be escalated
  if (rowState.alreadyEscalated) return false;

  // Notes must still be missing
  if (rowState.notesFilled) return false;

  // Check time elapsed
  if (!rowState.alertSentAt) return false;

  const now = new Date();
  const alertTime = new Date(rowState.alertSentAt);
  const minutesElapsed = (now - alertTime) / 60000;
  const windowMinutes = getAlertWindowMinutes();

  return minutesElapsed >= windowMinutes;
}

/**
 * Get all rows that need escalation
 * Only checks current month's sheet
 * @returns {Array} - Rows needing escalation
 */
function getRowsNeedingEscalation() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const needEscalation = [];

  // Only check current month's sheet
  for (const tabName of getSheetsToMonitor()) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;

    const lastRow = sheet.getLastRow();

    for (let r = DATA_START_ROW; r <= lastRow; r++) {
      try {
        const state = analyzeRow(sheet, r);

        // Only check rows that were alerted but notes still missing
        if (state.alreadyAlerted && !state.notesFilled && !state.alreadyEscalated) {
          if (shouldEscalate(state)) {
            needEscalation.push(state);
          }
        }
      } catch (err) {
        console.error(`Error checking escalation for row ${r}:`, err.message);
      }
    }
  }

  return needEscalation;
}

/**
 * Debug function - analyze a specific row and log results
 * @param {string} tabName - Sheet tab name
 * @param {number} rowNum - Row number
 */
function debugRow(tabName, rowNum) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(tabName);

  if (!sheet) {
    console.log(`Sheet not found: ${tabName}`);
    return;
  }

  const state = analyzeRow(sheet, rowNum);
  console.log('Row Analysis:', JSON.stringify(state, null, 2));
}
