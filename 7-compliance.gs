/**
 * compliance.gs - Compliance Reporting
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * Generates compliance metrics per tech per month.
 * By default, only processes current month's data.
 * Writes to 'Compliance Summary' tab for Looker Studio.
 */

/**
 * Rebuild the entire Compliance Summary tab
 * Only processes current month's data
 * Run on 1st of each month (via trigger) or manually
 */
function rebuildComplianceSummary() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const summarySheet = ss.getSheetByName('Compliance Summary');

  if (!summarySheet) {
    console.error('Compliance Summary tab not found!');
    return;
  }

  const windowMinutes = getAlertWindowMinutes();

  // Collect stats: key = "TabName|TechName"
  const stats = {};

  console.log('Starting compliance rebuild (current month only)...');

  // Only process current month's sheet
  for (const tabName of getSheetsToMonitor()) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;

    const lastRow = sheet.getLastRow();
    if (lastRow < DATA_START_ROW) continue;

    const lastCol = Math.max(sheet.getLastColumn(), COL.ESCALATED_AT);

    // Get all data at once for performance
    const allData = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, lastCol).getValues();

    for (let i = 0; i < allData.length; i++) {
      const rowData = allData[i];

      // Get values (0-indexed array, columns are 1-indexed)
      const techName = rowData[COL.TECH_NAME - 1];
      const serviceCompleted = rowData[COL.SERVICE_COMPLETED - 1];
      const svcCompletedAt = rowData[COL.SVC_COMPLETED_AT - 1];
      const notesFilledAt = rowData[COL.NOTES_FILLED_AT - 1];
      const escalatedAt = rowData[COL.ESCALATED_AT - 1];

      // Skip empty or excluded rows
      if (!serviceCompleted || !techName) continue;
      if (isExcludedService(serviceCompleted)) continue;

      const tech = techName.toString().trim();
      const key = `${tabName}|${tech}`;

      // Initialize stats for this tech/month combo
      if (!stats[key]) {
        stats[key] = {
          month: tabName,
          tech: tech,
          totalVisits: 0,
          onTime: 0,
          late: 0,
          neverFilled: 0,
          escalations: 0,
          totalMinutesToFill: 0,
          filledCount: 0
        };
      }

      const s = stats[key];
      s.totalVisits++;

      // Count escalations
      if (escalatedAt) {
        s.escalations++;
      }

      // Calculate compliance
      if (notesFilledAt && svcCompletedAt) {
        // Notes were filled
        const minutes = minutesBetween(svcCompletedAt, notesFilledAt);
        s.totalMinutesToFill += minutes;
        s.filledCount++;

        if (minutes <= windowMinutes) {
          s.onTime++;
        } else {
          s.late++;
        }
      } else if (svcCompletedAt && !notesFilledAt) {
        // Service completed but notes never filled
        s.neverFilled++;
      }
    }

    console.log(`Processed ${tabName}: ${allData.length} rows`);
  }

  // Build output rows
  const headers = [
    'month',
    'tech_name',
    'total_visits',
    'on_time',
    'late',
    'never_filled',
    'escalations',
    'avg_minutes_to_fill',
    'compliance_rate'
  ];

  const outputRows = [headers];

  for (const key of Object.keys(stats).sort()) {
    const s = stats[key];
    const avgMinutes = s.filledCount > 0 ? Math.round(s.totalMinutesToFill / s.filledCount) : '';
    const complianceRate = s.totalVisits > 0
      ? Math.round((s.onTime / s.totalVisits) * 100) + '%'
      : '';

    outputRows.push([
      s.month,
      s.tech,
      s.totalVisits,
      s.onTime,
      s.late,
      s.neverFilled,
      s.escalations,
      avgMinutes,
      complianceRate
    ]);
  }

  // Clear and write to summary sheet
  summarySheet.clearContents();

  if (outputRows.length > 0) {
    summarySheet.getRange(1, 1, outputRows.length, headers.length).setValues(outputRows);
  }

  // Format header row
  const headerRange = summarySheet.getRange(1, 1, 1, headers.length);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#f0f0f0');

  console.log(`Compliance summary rebuilt: ${outputRows.length - 1} tech/month combinations`);
}

/**
 * Get compliance stats for a specific tech in the current month
 * @param {string} techName - Tech's canonical name
 * @returns {Object} - Compliance stats
 */
function getTechComplianceStats(techName) {
  const now = new Date();
  const currentMonth = Utilities.formatDate(now, TIMEZONE, "MMMM ''yy");

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(currentMonth);

  if (!sheet) {
    return { error: `No sheet found for ${currentMonth}` };
  }

  const stats = {
    month: currentMonth,
    tech: techName,
    totalVisits: 0,
    onTime: 0,
    late: 0,
    neverFilled: 0,
    pendingAlerts: 0
  };

  const windowMinutes = getAlertWindowMinutes();
  const lastRow = sheet.getLastRow();

  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    const state = analyzeRow(sheet, r);

    if (state.techName.toLowerCase() !== techName.toLowerCase()) continue;
    if (isExcludedService(state.serviceCompleted)) continue;

    stats.totalVisits++;

    if (state.notesFilledAt && state.svcCompletedAt) {
      const minutes = minutesBetween(state.svcCompletedAt, state.notesFilledAt);
      if (minutes <= windowMinutes) {
        stats.onTime++;
      } else {
        stats.late++;
      }
    } else if (state.svcCompletedAt && !state.notesFilledAt) {
      if (state.alreadyAlerted) {
        stats.pendingAlerts++;
      } else {
        stats.neverFilled++;
      }
    }
  }

  return stats;
}

/**
 * Generate a weekly digest of compliance
 * Can be scheduled to run weekly
 */
function generateWeeklyDigest() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const techs = getAllTechs();

  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const digest = [];

  for (const tech of techs) {
    const stats = {
      tech: tech.canonical,
      visits: 0,
      onTime: 0,
      late: 0,
      missing: 0
    };

    // Only scan current month's sheet
    for (const tabName of getSheetsToMonitor()) {
      const sheet = ss.getSheetByName(tabName);
      if (!sheet) continue;

      const lastRow = sheet.getLastRow();

      for (let r = DATA_START_ROW; r <= lastRow; r++) {
        const state = analyzeRow(sheet, r);

        if (state.techName.toLowerCase() !== tech.canonical.toLowerCase()) continue;
        if (!state.svcCompletedAt) continue;

        const completedDate = new Date(state.svcCompletedAt);
        if (completedDate < oneWeekAgo) continue;

        stats.visits++;

        if (state.notesFilledAt) {
          const minutes = minutesBetween(state.svcCompletedAt, state.notesFilledAt);
          if (minutes <= getAlertWindowMinutes()) {
            stats.onTime++;
          } else {
            stats.late++;
          }
        } else {
          stats.missing++;
        }
      }
    }

    if (stats.visits > 0) {
      digest.push(stats);
    }
  }

  return digest;
}

/**
 * Send weekly compliance digest to ops channel
 */
function sendWeeklyDigestToOps() {
  const digest = generateWeeklyDigest();

  if (digest.length === 0) {
    console.log('No compliance data for weekly digest');
    return;
  }

  // Build message
  let message = '*📊 Weekly Tech Notes Compliance*\n\n';

  for (const stats of digest) {
    const complianceRate = stats.visits > 0
      ? Math.round((stats.onTime / stats.visits) * 100)
      : 0;

    const emoji = complianceRate >= 90 ? '🟢' : (complianceRate >= 70 ? '🟡' : '🔴');

    message += `${emoji} *${stats.tech}*: ${complianceRate}% (${stats.visits} visits, ${stats.onTime} on-time, ${stats.late} late, ${stats.missing} missing)\n`;
  }

  const opsChannelId = getOpsChannelId();
  slackPost('chat.postMessage', {
    channel: opsChannelId,
    text: message
  });

  console.log('Weekly digest sent to ops channel');
}

/**
 * Rebuild compliance for ALL monthly tabs (not just current month)
 * Use this for historical reporting or one-time full rebuild
 */
function rebuildComplianceSummaryAllMonths() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const summarySheet = ss.getSheetByName('Compliance Summary');

  if (!summarySheet) {
    console.error('Compliance Summary tab not found!');
    return;
  }

  const windowMinutes = getAlertWindowMinutes();

  // Collect stats: key = "TabName|TechName"
  const stats = {};

  console.log('Starting compliance rebuild (ALL MONTHS)...');

  // Process ALL monthly tabs
  for (const tabName of getMonthlyTabs()) {
    const sheet = ss.getSheetByName(tabName);
    if (!sheet) continue;

    const lastRow = sheet.getLastRow();
    if (lastRow < DATA_START_ROW) continue;

    const lastCol = Math.max(sheet.getLastColumn(), COL.ESCALATED_AT);

    // Get all data at once for performance
    const allData = sheet.getRange(DATA_START_ROW, 1, lastRow - DATA_START_ROW + 1, lastCol).getValues();

    for (let i = 0; i < allData.length; i++) {
      const rowData = allData[i];

      // Get values (0-indexed array, columns are 1-indexed)
      const techName = rowData[COL.TECH_NAME - 1];
      const serviceCompleted = rowData[COL.SERVICE_COMPLETED - 1];
      const svcCompletedAt = rowData[COL.SVC_COMPLETED_AT - 1];
      const notesFilledAt = rowData[COL.NOTES_FILLED_AT - 1];
      const escalatedAt = rowData[COL.ESCALATED_AT - 1];

      // Skip empty or excluded rows
      if (!serviceCompleted || !techName) continue;
      if (isExcludedService(serviceCompleted)) continue;

      const tech = techName.toString().trim();
      const key = `${tabName}|${tech}`;

      // Initialize stats for this tech/month combo
      if (!stats[key]) {
        stats[key] = {
          month: tabName,
          tech: tech,
          totalVisits: 0,
          onTime: 0,
          late: 0,
          neverFilled: 0,
          escalations: 0,
          totalMinutesToFill: 0,
          filledCount: 0
        };
      }

      const s = stats[key];
      s.totalVisits++;

      // Count escalations
      if (escalatedAt) {
        s.escalations++;
      }

      // Calculate compliance
      if (notesFilledAt && svcCompletedAt) {
        // Notes were filled
        const minutes = minutesBetween(svcCompletedAt, notesFilledAt);
        s.totalMinutesToFill += minutes;
        s.filledCount++;

        if (minutes <= windowMinutes) {
          s.onTime++;
        } else {
          s.late++;
        }
      } else if (svcCompletedAt && !notesFilledAt) {
        // Service completed but notes never filled
        s.neverFilled++;
      }
    }

    console.log(`Processed ${tabName}: ${allData.length} rows`);
  }

  // Build output rows
  const headers = [
    'month',
    'tech_name',
    'total_visits',
    'on_time',
    'late',
    'never_filled',
    'escalations',
    'avg_minutes_to_fill',
    'compliance_rate'
  ];

  const outputRows = [headers];

  for (const key of Object.keys(stats).sort()) {
    const s = stats[key];
    const avgMinutes = s.filledCount > 0 ? Math.round(s.totalMinutesToFill / s.filledCount) : '';
    const complianceRate = s.totalVisits > 0
      ? Math.round((s.onTime / s.totalVisits) * 100) + '%'
      : '';

    outputRows.push([
      s.month,
      s.tech,
      s.totalVisits,
      s.onTime,
      s.late,
      s.neverFilled,
      s.escalations,
      avgMinutes,
      complianceRate
    ]);
  }

  // Clear and write to summary sheet
  summarySheet.clearContents();

  if (outputRows.length > 0) {
    summarySheet.getRange(1, 1, outputRows.length, headers.length).setValues(outputRows);
  }

  // Format header row
  const headerRange = summarySheet.getRange(1, 1, 1, headers.length);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#f0f0f0');

  console.log(`Compliance summary rebuilt (ALL MONTHS): ${outputRows.length - 1} tech/month combinations`);
}

/**
 * Install compliance triggers - run ONCE
 */
function installComplianceTriggers() {
  // Monthly compliance rebuild - 1st of month at 6 AM
  ScriptApp.newTrigger('rebuildComplianceSummary')
    .timeBased()
    .onMonthDay(1)
    .atHour(6)
    .create();

  console.log('Compliance trigger installed (runs on 1st of each month at 6 AM)');
}
