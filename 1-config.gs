/**
 * config.gs - Configuration Management
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * This file handles all configuration reads from the Config tab.
 * All other scripts import from here - nothing is hardcoded elsewhere.
 */

// Sheet ID - stored in Script Properties for security
const SHEET_ID = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');

// Tabs the script should NEVER process (system/reference tabs)
const EXCLUDED_TABS = [
  'Data Ranges',
  'Summary Page',
  'Exterior Service Log',
  'Config',
  'Compliance Summary'
];

// Column mappings based on ACTUAL sheet structure
// A and L are EMPTY columns
// Letters map to 1-indexed positions (A=1, B=2, etc.)
const COL = {
  EMPTY_A: 1,             // A - Empty
  WEEKLY_VISIT_DATE: 2,   // B
  REQUEST: 3,             // C
  SCHEDULED_BY: 4,        // D
  DATE_OF_REQUEST: 5,     // E
  UNIT: 6,                // F - Unit identifier (used in alerts)
  SERVICE_TYPE: 7,        // G - Service type
  PREP_SHEET: 8,          // H
  TARGET_PEST: 9,         // I
  NOTES_DESC: 10,         // J
  VACANT_OCCUPIED: 11,    // K
  EMPTY_L: 12,            // L - Empty column
  TECH_NAME: 13,          // M - Name (resolve to Slack ID)
  SERVICE_COMPLETED: 14,  // N - TRIGGER column
  SEVERITY: 15,           // O - Perceived Severity
  CONDITION: 16,          // P - Condition of Personal Items
  FOLLOW_UP: 17,          // Q - Follow Up Needed?
  FOLLOW_UP_TYPE: 18,     // R - Type of Follow Up
  TECH_NOTES: 19,         // S - REQUIRED field (triggers alert if blank)
  PRODUCT_1: 20,          // T
  AMOUNT_1: 21,           // U
  PRODUCT_2: 22,          // V
  AMOUNT_2: 23,           // W
  PRODUCT_3: 24,          // X
  AMOUNT_3: 25,           // Y
  PRODUCT_4: 26,          // Z
  AMOUNT_4: 27,           // AA
  // Hidden tracking columns (appended after existing columns)
  SVC_COMPLETED_AT: 28,   // AB - Timestamp when col N first filled
  NOTES_FILLED_AT: 29,    // AC - Timestamp when col S first filled
  ALERT_SENT_AT: 30,      // AD - Timestamp when tech DM sent
  ESCALATED_AT: 31        // AE - Timestamp when ops notified
};

// Header row position
const HEADER_ROW = 5;

// First data row
const DATA_START_ROW = 7;

// Timezone for timestamps
const TIMEZONE = 'America/Chicago';

/**
 * Read a named setting from the Config tab (settings section, key in col A, value in col B)
 * @param {string} key - The setting key to look up
 * @returns {string} - The setting value
 */
function getConfig(key) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const cfg = ss.getSheetByName('Config');
  if (!cfg) throw new Error('Config tab not found! Please create it first.');

  const data = cfg.getDataRange().getValues();
  for (const row of data) {
    if (row[0] && row[0].toString().trim() === key) {
      return String(row[1]).trim();
    }
  }
  throw new Error(`Config key not found: ${key}`);
}

/**
 * Get all active techs as array of objects
 * @returns {Array} - Array of { canonical, slackId, aliases[], active }
 */
function getAllTechs() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const cfg = ss.getSheetByName('Config');
  if (!cfg) throw new Error('Config tab not found!');

  const data = cfg.getDataRange().getValues();
  const techs = [];

  // Tech data starts at row 2 (after header), ends when we hit settings section
  for (let i = 1; i < data.length; i++) {
    const row = data[i];

    // Stop if we reach the settings section (keys like ops_channel_id)
    if (!row[0] || row[0].toString().startsWith('ops_') ||
        row[0].toString().startsWith('alert_') ||
        row[0].toString().startsWith('excluded_') ||
        row[0].toString().startsWith('form_') ||
        row[0].toString().startsWith('sheet_')) {
      break;
    }

    // Skip inactive techs
    if (row[3] && row[3].toString().trim().toLowerCase() !== 'yes') {
      continue;
    }

    // Parse aliases (comma-separated string)
    const aliasStr = row[2] ? row[2].toString() : '';
    const aliases = aliasStr.split(',').map(a => a.trim().toLowerCase()).filter(a => a);

    techs.push({
      canonical: row[0].toString().trim(),
      slackId: row[1].toString().trim(),
      aliases: aliases,
      active: true
    });
  }

  return techs;
}

/**
 * Resolve a name from the sheet (possibly messy) to a Slack User ID
 * @param {string} nameFromSheet - The name value from column L
 * @returns {string|null} - Slack User ID or null if no match
 */
function resolveSlackId(nameFromSheet) {
  if (!nameFromSheet) return null;

  const normalized = nameFromSheet.toString().trim().toLowerCase();
  if (!normalized) return null;

  const techs = getAllTechs();

  for (const tech of techs) {
    // Check canonical name
    if (tech.canonical.toLowerCase() === normalized) {
      return tech.slackId;
    }
    // Check aliases
    if (tech.aliases.includes(normalized)) {
      return tech.slackId;
    }
  }

  // No match found - log this for debugging
  console.warn(`Unresolved tech name: "${nameFromSheet}" - add to Config aliases`);
  return null;
}

/**
 * Get canonical tech name from Slack ID
 * @param {string} slackId - The Slack User ID
 * @returns {string|null} - Canonical name or null
 */
function getTechNameFromSlackId(slackId) {
  if (!slackId) return null;

  const techs = getAllTechs();
  const tech = techs.find(t => t.slackId === slackId);
  return tech ? tech.canonical : null;
}

/**
 * Get all active monthly tab names (everything not in EXCLUDED_TABS)
 * @returns {Array} - Array of tab names
 */
function getMonthlyTabs() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  return ss.getSheets()
    .map(s => s.getName())
    .filter(name => !EXCLUDED_TABS.includes(name));
}

/**
 * Get only the current month's sheet name
 * Format: "April '26", "May '26", etc.
 * @returns {string|null} - Current month's tab name or null if not found
 */
function getCurrentMonthTab() {
  const now = new Date();
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                      'July', 'August', 'September', 'October', 'November', 'December'];

  const currentMonth = monthNames[now.getMonth()]; // 0-indexed
  const currentYear = now.getFullYear().toString().slice(-2); // Last 2 digits (e.g., "26")

  // Expected format: "April '26"
  const expectedTabName = `${currentMonth} '${currentYear}`;

  // Verify it exists
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(expectedTabName);

  if (sheet) {
    console.log(`Current month tab found: ${expectedTabName}`);
    return expectedTabName;
  }

  console.warn(`Current month tab not found: ${expectedTabName}`);
  return null;
}

/**
 * Get sheets to monitor - returns only current month's sheet
 * Falls back to all monthly tabs if current month not found
 * @returns {Array} - Array of tab names to monitor
 */
function getSheetsToMonitor() {
  const currentTab = getCurrentMonthTab();

  if (currentTab) {
    return [currentTab];
  }

  // Fallback to all monthly tabs if current month not found
  console.warn('Current month tab not found, falling back to all monthly tabs');
  return getMonthlyTabs();
}

/**
 * Check if a service value should be excluded from alerts
 * @param {string} serviceValue - The value from Service Completed column
 * @returns {boolean} - True if should be excluded
 */
function isExcludedService(serviceValue) {
  if (!serviceValue) return true;

  const excludedStr = getConfig('excluded_service_values');
  const excluded = excludedStr.split(',').map(v => v.trim().toLowerCase());

  return excluded.includes(serviceValue.toString().trim().toLowerCase());
}

/**
 * Get the spreadsheet URL for linking
 * @returns {string} - Full spreadsheet URL
 */
function getSpreadsheetUrl() {
  return getConfig('sheet_url');
}

/**
 * Get the alert window in minutes
 * @returns {number} - Minutes before escalation
 */
function getAlertWindowMinutes() {
  return parseInt(getConfig('alert_window_minutes'), 10);
}

/**
 * Get the ops channel ID
 * @returns {string} - Slack channel ID (starts with C)
 */
function getOpsChannelId() {
  return getConfig('ops_channel_id');
}

/**
 * Get the form base URL
 * @returns {string} - Web app deployment URL
 */
function getFormBaseUrl() {
  return getConfig('form_base_url');
}
