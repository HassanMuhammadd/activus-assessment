/**
 * triggers.gs - Event Handlers
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * Entry points for all triggers:
 * - onSheetEdit: Installable onEdit trigger for real-time detection
 * - escalationPoll: Time-based trigger for escalation checks
 */

/**
 * Called by the installable onEdit trigger
 * NOTE: Must be registered as an INSTALLABLE trigger, not simple onEdit
 * Simple onEdit cannot call external services (Slack). Installable can.
 *
 * @param {Object} e - Edit event object
 */
function onSheetEdit(e) {
  try {
    if (!e || !e.range) {
      console.log('Edit event missing range');
      return;
    }

    const sheet = e.range.getSheet();
    const sheetName = sheet.getName();

    // Ignore system tabs
    if (EXCLUDED_TABS.includes(sheetName)) {
      return;
    }

    const row = e.range.getRow();
    const col = e.range.getColumn();

    // Ignore header rows (data starts at row 7)
    if (row < DATA_START_ROW) {
      return;
    }

    // Case 1: Service Completed column (M = col 13) was edited
    if (col === COL.SERVICE_COMPLETED) {
      handleServiceCompletedEdit(sheet, row, e.value);
    }

    // Case 2: Tech Notes column (R = col 18) was edited
    if (col === COL.TECH_NOTES) {
      handleTechNotesEdit(sheet, row, e.value);
    }

  } catch (err) {
    console.error('onSheetEdit error:', err.message, err.stack);
  }
}

/**
 * Handle when Service Completed column is filled
 * @param {Sheet} sheet - The sheet
 * @param {number} row - Row number
 * @param {*} newValue - New cell value
 */
function handleServiceCompletedEdit(sheet, row, newValue) {
  // Stamp the service completed timestamp (only if not already stamped)
  stampSvcCompletedAt(sheet, row);

  // Brief pause to let sheet settle
  Utilities.sleep(500);

  // Analyze the row
  const state = analyzeRow(sheet, row);

  // If needs alert and hasn't been alerted yet
  if (state.needsAlert && !state.alreadyAlerted) {
    // Send DM to tech
    const result = sendTechDM(
      state.slackId,
      state.unit,
      state.techName,
      state.sheetTab,
      state.row
    );

    // Stamp alert timestamp if DM was sent successfully
    if (result.ok) {
      stampAlertSentAt(sheet, row);
    }
  }
}

/**
 * Handle when Tech Notes column is filled
 * @param {Sheet} sheet - The sheet
 * @param {number} row - Row number
 * @param {*} newValue - New cell value
 */
function handleTechNotesEdit(sheet, row, newValue) {
  // Only stamp if there's actual content
  if (newValue && newValue.toString().trim() !== '') {
    stampNotesFilledAt(sheet, row);
    // No need to cancel escalation - the poll will check and skip
    console.log(`Tech notes filled for row ${row} in ${sheet.getName()}`);
  }
}

/**
 * Escalation poll - runs every 10 minutes via time-based trigger
 * Checks all alerted rows to see if they need escalation
 * Only checks the current month's sheet
 */
function escalationPoll() {
  try {
    console.log('Starting escalation poll...');

    const ss = SpreadsheetApp.openById(SHEET_ID);
    const windowMinutes = getAlertWindowMinutes();
    const now = new Date();
    let escalationCount = 0;

    // Only check current month's sheet
    for (const tabName of getSheetsToMonitor()) {
      const sheet = ss.getSheetByName(tabName);
      if (!sheet) continue;

      console.log(`Checking sheet: ${tabName}`);
      const lastRow = sheet.getLastRow();
      if (lastRow < DATA_START_ROW) continue;

      for (let r = DATA_START_ROW; r <= lastRow; r++) {
        try {
          const state = analyzeRow(sheet, r);

          // Skip if:
          // - Not alerted yet (onEdit handles this)
          // - Already escalated
          // - Notes are filled
          if (!state.alreadyAlerted) continue;
          if (state.alreadyEscalated) continue;
          if (state.notesFilled) continue;

          // Check if window has elapsed
          if (!state.alertSentAt) continue;

          const alertTime = new Date(state.alertSentAt);
          const minutesElapsed = (now - alertTime) / 60000;

          console.log(`Row ${r}: Alert sent ${minutesElapsed.toFixed(2)} min ago (window: ${windowMinutes} min)`);
          console.log(`  - Alert time (raw): ${state.alertSentAt}`);
          console.log(`  - Alert time (parsed): ${alertTime}`);
          console.log(`  - Current time: ${now}`);
          console.log(`  - Should escalate: ${minutesElapsed >= windowMinutes}`);

          if (minutesElapsed >= windowMinutes) {
            console.log(`Row ${r}: ✅ ESCALATING to ops (${minutesElapsed.toFixed(2)} >= ${windowMinutes})`);
            
            // Send escalation to ops
            const result = sendOpsEscalation(state);

            if (result.ok) {
              stampEscalatedAt(sheet, r);
              escalationCount++;
              console.log(`Row ${r}: ✅ Escalation sent and timestamped`);
            } else {
              console.error(`Row ${r}: ❌ Failed to send escalation:`, result.error);
            }
          } else {
            console.log(`Row ${r}: ⏳ Not yet time to escalate (need ${(windowMinutes - minutesElapsed).toFixed(2)} more min)`);
          }
        } catch (rowErr) {
          console.error(`Error processing row ${r} in ${tabName}:`, rowErr.message);
        }
      }
    }

    console.log(`Escalation poll complete. Escalations sent: ${escalationCount}`);

  } catch (err) {
    console.error('escalationPoll error:', err.message, err.stack);
  }
}

/**
 * Manual escalation check - useful for testing
 * Runs the escalation logic immediately without waiting for trigger
 * @param {string} tabName - Tab to check (optional - defaults to current month)
 */
function manualEscalationCheck(tabName) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  
  // Use provided tab or current month
  const sheetName = tabName || getCurrentMonthTab();
  const sheet = ss.getSheetByName(sheetName);

  if (!sheet) {
    console.log(`Sheet not found: ${sheetName}`);
    return;
  }

  const lastRow = sheet.getLastRow();
  const windowMinutes = getAlertWindowMinutes();
  const now = new Date();
  
  console.log(`Checking ${sheetName}, rows ${DATA_START_ROW} to ${lastRow}`);
  console.log(`Alert window: ${windowMinutes} minutes`);
  console.log(`Current time: ${now}`);

  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    const state = analyzeRow(sheet, r);
    
    if (state.alreadyAlerted && !state.notesFilled && !state.alreadyEscalated) {
      const alertTime = state.alertSentAt ? new Date(state.alertSentAt) : null;
      const minutesElapsed = alertTime ? (now - alertTime) / 60000 : 0;
      
      console.log(`\nRow ${r}: Needs escalation check`);
      console.log(`  - Alert sent at: ${alertTime}`);
      console.log(`  - Minutes elapsed: ${minutesElapsed.toFixed(2)}`);
      console.log(`  - Should escalate: ${minutesElapsed >= windowMinutes}`);
      console.log(`  - State:`, JSON.stringify({
        unit: state.unit,
        techName: state.techName,
        alreadyAlerted: state.alreadyAlerted,
        alreadyEscalated: state.alreadyEscalated,
        notesFilled: state.notesFilled
      }));
    }
  }
}

/**
 * Install all triggers - RUN THIS ONCE after deploying
 * Sets up installable onEdit and time-based triggers
 */
function installTriggers() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  // Remove any existing triggers to avoid duplicates
  const existingTriggers = ScriptApp.getProjectTriggers();
  for (const trigger of existingTriggers) {
    ScriptApp.deleteTrigger(trigger);
  }
  console.log(`Removed ${existingTriggers.length} existing triggers`);

  // Install onEdit trigger (installable, not simple)
  ScriptApp.newTrigger('onSheetEdit')
    .forSpreadsheet(ss)
    .onEdit()
    .create();
  console.log('Installed onSheetEdit trigger');

  // Install escalation poll - every 10 minutes
  ScriptApp.newTrigger('escalationPoll')
    .timeBased()
    .everyMinutes(10)
    .create();
  console.log('Installed escalationPoll trigger (every 10 min)');

  console.log('All triggers installed successfully!');
}

/**
 * List all current triggers - for debugging
 */
function listTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  console.log(`Found ${triggers.length} triggers:`);

  for (const trigger of triggers) {
    console.log(`- ${trigger.getHandlerFunction()} | ${trigger.getEventType()} | ${trigger.getTriggerSource()}`);
  }
}

/**
 * Remove all triggers - for cleanup
 */
function removeAllTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (const trigger of triggers) {
    ScriptApp.deleteTrigger(trigger);
  }
  console.log(`Removed ${triggers.length} triggers`);
}

/**
 * Force an escalation poll right now - useful for testing
 * This calls the escalationPoll function immediately
 */
function forceEscalationPollNow() {
  console.log('=== MANUAL ESCALATION POLL ===');
  escalationPoll();
  console.log('=== MANUAL ESCALATION POLL COMPLETE ===');
}

/**
 * Test function to check if current month detection works
 */
function testCurrentMonthDetection() {
  console.log('Current month tab:', getCurrentMonthTab());
  console.log('Sheets to monitor:', getSheetsToMonitor());
}
