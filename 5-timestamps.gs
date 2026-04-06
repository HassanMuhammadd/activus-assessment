/**
 * timestamps.gs - Timestamp Operations
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * Centralized timestamp read/write operations.
 * All timestamp columns are handled here to prevent drift.
 */

/**
 * Stamp a timestamp in a specific column for a row
 * Only stamps once - never overwrites existing timestamps
 * Stores as Date object - Google Sheets will format it
 *
 * @param {Sheet} sheet - The sheet
 * @param {number} row - Row number (1-indexed)
 * @param {number} colIndex - Column index (1-indexed)
 */
function stampTimestamp(sheet, row, colIndex) {
  try {
    const cell = sheet.getRange(row, colIndex);
    const existingValue = cell.getValue();

    // Only stamp if cell is empty (never overwrite)
    if (!existingValue) {
      const now = new Date();
      
      // Store as Date object (not formatted string)
      // Google Sheets will display it in the configured timezone
      cell.setValue(now);
      
      // Set number format to show date and time
      cell.setNumberFormat('yyyy-mm-dd hh:mm:ss');
      
      const displayTime = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
      console.log(`Stamped timestamp at row ${row}, col ${colIndex}: ${displayTime}`);
    }
  } catch (err) {
    console.error(`Error stamping timestamp at row ${row}, col ${colIndex}:`, err.message);
  }
}

/**
 * Get timestamp value from a specific column
 * Handles both Date objects and formatted strings
 * @param {Sheet} sheet - The sheet
 * @param {number} row - Row number (1-indexed)
 * @param {number} colIndex - Column index (1-indexed)
 * @returns {Date|null} - Timestamp or null
 */
function getTimestamp(sheet, row, colIndex) {
  try {
    const cell = sheet.getRange(row, colIndex);
    const value = cell.getValue();

    if (!value) {
      return null;
    }

    // If already a Date object, return it
    if (value instanceof Date) {
      return value;
    }
    
    // Handle formatted string (legacy data or manual entry)
    if (typeof value === 'string' || typeof value === 'number') {
      // Try to parse the value as a date in the configured timezone
      try {
        const parsed = new Date(value);
        if (!isNaN(parsed.getTime())) {
          return parsed;
        }
      } catch (e) {
        // Parsing failed, continue
      }
    }
    
    return null;
  } catch (err) {
    console.error(`Error getting timestamp at row ${row}, col ${colIndex}:`, err.message);
    return null;
  }
}

/**
 * Stamp service completed timestamp (col AA = 27)
 * Called when col M (Service Completed) is filled
 */
function stampSvcCompletedAt(sheet, row) {
  stampTimestamp(sheet, row, COL.SVC_COMPLETED_AT);
}

/**
 * Stamp notes filled timestamp (col AB = 28)
 * Called when col R (Tech Notes) is filled
 */
function stampNotesFilledAt(sheet, row) {
  stampTimestamp(sheet, row, COL.NOTES_FILLED_AT);
}

/**
 * Stamp alert sent timestamp (col AC = 29)
 * Called when Slack DM is successfully sent
 */
function stampAlertSentAt(sheet, row) {
  stampTimestamp(sheet, row, COL.ALERT_SENT_AT);
}

/**
 * Stamp escalated timestamp (col AD = 30)
 * Called when ops channel message is successfully sent
 */
function stampEscalatedAt(sheet, row) {
  stampTimestamp(sheet, row, COL.ESCALATED_AT);
}

/**
 * Get service completed timestamp
 */
function getSvcCompletedAt(sheet, row) {
  return getTimestamp(sheet, row, COL.SVC_COMPLETED_AT);
}

/**
 * Get notes filled timestamp
 */
function getNotesFilledAt(sheet, row) {
  return getTimestamp(sheet, row, COL.NOTES_FILLED_AT);
}

/**
 * Get alert sent timestamp
 */
function getAlertSentAt(sheet, row) {
  return getTimestamp(sheet, row, COL.ALERT_SENT_AT);
}

/**
 * Get escalated timestamp
 */
function getEscalatedAt(sheet, row) {
  return getTimestamp(sheet, row, COL.ESCALATED_AT);
}

/**
 * UTILITY: Fix existing timestamp strings by converting them to Date objects
 * Run this once if you have existing timestamps stored as strings
 * @param {string} tabName - Tab name to fix
 */
function fixTimestampStrings(tabName) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(tabName);
  
  if (!sheet) {
    console.log(`Sheet not found: ${tabName}`);
    return;
  }
  
  const lastRow = sheet.getLastRow();
  let fixedCount = 0;
  
  console.log(`Fixing timestamps in ${tabName}, rows ${DATA_START_ROW} to ${lastRow}`);
  
  // Timestamp columns to fix
  const timestampCols = [
    COL.SVC_COMPLETED_AT,
    COL.NOTES_FILLED_AT,
    COL.ALERT_SENT_AT,
    COL.ESCALATED_AT
  ];
  
  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    for (const col of timestampCols) {
      const cell = sheet.getRange(r, col);
      const value = cell.getValue();
      
      // If it's a string, convert to Date object
      if (value && typeof value === 'string' && value.trim() !== '') {
        try {
          // Parse the string - assumes format "2026-04-06 09:06:00" in America/Chicago
          const parts = value.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
          
          if (parts) {
            // Create date in local timezone (Apps Script runs in your timezone)
            const date = new Date(
              parseInt(parts[1]), // year
              parseInt(parts[2]) - 1, // month (0-indexed)
              parseInt(parts[3]), // day
              parseInt(parts[4]), // hour
              parseInt(parts[5]), // minute
              parseInt(parts[6])  // second
            );
            
            // Store as Date object with proper formatting
            cell.setValue(date);
            cell.setNumberFormat('yyyy-mm-dd hh:mm:ss');
            fixedCount++;
            
            console.log(`Fixed row ${r}, col ${col}: "${value}" → ${date}`);
          }
        } catch (e) {
          console.error(`Error fixing row ${r}, col ${col}:`, e.message);
        }
      }
    }
  }
  
  console.log(`Fixed ${fixedCount} timestamp cells in ${tabName}`);
}

/**
 * UTILITY: Fix all timestamps in current month's sheet
 */
function fixCurrentMonthTimestamps() {
  const tabName = getCurrentMonthTab();
  if (tabName) {
    fixTimestampStrings(tabName);
  } else {
    console.log('Current month tab not found');
  }
}

/**
 * Clear all timestamps for a row (for testing/reset purposes)
 * @param {Sheet} sheet - The sheet
 * @param {number} row - Row number
 */
function clearTimestamps(sheet, row) {
  const range = sheet.getRange(row, COL.SVC_COMPLETED_AT, 1, 4);
  range.clearContent();
  console.log(`Cleared timestamps for row ${row}`);
}

/**
 * Ensure hidden columns exist on a sheet
 * Adds columns AA-AD if they don't exist with proper headers
 * @param {Sheet} sheet - The sheet to check/update
 */
function ensureHiddenColumns(sheet) {
  const lastCol = sheet.getLastColumn();

  // If sheet doesn't have enough columns, add them
  if (lastCol < COL.ESCALATED_AT) {
    const colsToAdd = COL.ESCALATED_AT - lastCol;
    sheet.insertColumnsAfter(lastCol, colsToAdd);
    console.log(`Added ${colsToAdd} columns to ${sheet.getName()}`);
  }

  // Set headers in row 5
  const headers = ['_svc_completed_at', '_notes_filled_at', '_alert_sent_at', '_escalated_at'];

  for (let i = 0; i < headers.length; i++) {
    const col = COL.SVC_COMPLETED_AT + i;
    const headerCell = sheet.getRange(HEADER_ROW, col);

    if (!headerCell.getValue()) {
      headerCell.setValue(headers[i]);
    }
  }
}

/**
 * Add hidden columns to ALL monthly tabs
 * Run this ONCE during initial setup
 */
function setupAllHiddenColumns() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  for (const tabName of getMonthlyTabs()) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;

    ensureHiddenColumns(sheet);

    // Hide the columns
    try {
      sheet.hideColumns(COL.SVC_COMPLETED_AT, 4);
      console.log(`Hidden columns set up for ${tabName}`);
    } catch (err) {
      console.log(`Columns may already be hidden for ${tabName}`);
    }
  }

  console.log('Hidden columns setup complete for all monthly tabs');
}

/**
 * Format timestamp for display
 * @param {Date} timestamp - The timestamp
 * @returns {string} - Formatted string
 */
function formatTimestampForDisplay(timestamp) {
  if (!timestamp) return 'N/A';

  return Utilities.formatDate(
    new Date(timestamp),
    TIMEZONE,
    'MMM d, h:mm a'
  );
}

/**
 * Calculate minutes between two timestamps
 * @param {Date} start - Start timestamp
 * @param {Date} end - End timestamp
 * @returns {number} - Minutes elapsed
 */
function minutesBetween(start, end) {
  if (!start || !end) return 0;
  return Math.round((new Date(end) - new Date(start)) / 60000);
}
