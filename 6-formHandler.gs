/**
 * formHandler.gs - Web Form Handler
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * Serves the mobile-friendly web form and handles form submissions.
 * Deploy as Web App: Execute as Me, Access: Anyone
 *
 * IMPORTANT: After ANY changes, you must:
 * 1. Deploy → Manage deployments → Edit → New version → Deploy
 * 2. Or create a new deployment entirely
 */

/**
 * Serve the form page (GET request)
 * URL params: sheetTab, row, unit, tech
 * @param {Object} e - Request event object
 * @returns {HtmlOutput} - HTML page
 */
function doGet(e) {
  console.log('doGet called with params:', JSON.stringify(e.parameter));

  const params = e.parameter || {};
  const html = buildFormHtml(params);

  return HtmlService.createHtmlOutput(html)
    .setTitle(`Tech Notes — Unit ${params.unit || ''}`)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Handle form submission (POST request)
 * Supports both JSON body and form-urlencoded data
 * @param {Object} e - Request event object with postData
 * @returns {TextOutput|HtmlOutput} - JSON response or HTML success page
 */
function doPost(e) {
  console.log('=== doPost START ===');
  console.log('Content-Type:', e.postData ? e.postData.type : 'NO TYPE');
  console.log('Raw postData:', e.postData ? e.postData.contents : 'NO POST DATA');
  console.log('Parameters:', JSON.stringify(e.parameter));

  try {
    let data;

    // Check if we have postData
    if (e.postData && e.postData.contents) {
      const contentType = e.postData.type || '';

      if (contentType.includes('application/json')) {
        // JSON payload from fetch
        data = JSON.parse(e.postData.contents);
        console.log('Parsed JSON data:', JSON.stringify(data));
      } else {
        // Form-urlencoded data - use e.parameter
        data = e.parameter;
        console.log('Using form parameter data:', JSON.stringify(data));
      }
    } else if (e.parameter && Object.keys(e.parameter).length > 0) {
      // Fallback to URL parameters
      data = e.parameter;
      console.log('Using URL parameter data:', JSON.stringify(data));
    } else {
      throw new Error('No POST data received');
    }

    console.log('Final data:', JSON.stringify(data));
    console.log('Opening spreadsheet:', SHEET_ID);
    const ss = SpreadsheetApp.openById(SHEET_ID);

    console.log('Looking for sheet:', data.sheetTab);
    const sheet = ss.getSheetByName(data.sheetTab);

    if (!sheet) {
      console.error('Sheet not found! Available sheets:', ss.getSheets().map(s => s.getName()));
      throw new Error(`Sheet not found: ${data.sheetTab}`);
    }
    console.log('Sheet found:', sheet.getName());

    const row = parseInt(data.row, 10);
    console.log('Target row:', row, 'DATA_START_ROW:', DATA_START_ROW);

    if (isNaN(row) || row < DATA_START_ROW) {
      throw new Error(`Invalid row number: ${data.row}`);
    }

    // Write all form fields back to the sheet
    const writeCell = (colIndex, value, fieldName) => {
      if (value !== undefined && value !== null && value !== '') {
        console.log(`Writing ${fieldName} to col ${colIndex}: ${value}`);
        sheet.getRange(row, colIndex).setValue(value);
      }
    };

    // Write each field to its corresponding column
    writeCell(COL.SERVICE_COMPLETED, data.serviceCompleted, 'serviceCompleted');
    writeCell(COL.SEVERITY, data.severity, 'severity');
    writeCell(COL.CONDITION, data.conditionOfItems, 'conditionOfItems');
    writeCell(COL.FOLLOW_UP, data.followUpNeeded, 'followUpNeeded');
    writeCell(COL.FOLLOW_UP_TYPE, data.followUpType, 'followUpType');
    writeCell(COL.TECH_NOTES, data.techNotes, 'techNotes');
    writeCell(COL.PRODUCT_1, data.product1, 'product1');
    writeCell(COL.AMOUNT_1, data.amount1, 'amount1');
    writeCell(COL.PRODUCT_2, data.product2, 'product2');
    writeCell(COL.AMOUNT_2, data.amount2, 'amount2');
    writeCell(COL.PRODUCT_3, data.product3, 'product3');
    writeCell(COL.AMOUNT_3, data.amount3, 'amount3');

    // Stamp notes-filled timestamp
    console.log('Stamping notes-filled timestamp');
    stampNotesFilledAt(sheet, row);

    console.log('=== doPost SUCCESS ===');

    // Check content type to determine response format
    const isJsonRequest = e.postData && e.postData.type && e.postData.type.includes('application/json');

    if (isJsonRequest) {
      // JSON response for fetch requests
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        message: 'Notes saved successfully'
      })).setMimeType(ContentService.MimeType.JSON);
    } else {
      // HTML success page for form submissions
      return HtmlService.createHtmlOutput(buildSuccessHtml())
        .setTitle('Notes Saved!')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }

  } catch (err) {
    console.error('=== doPost ERROR ===');
    console.error('Error message:', err.message);
    console.error('Error stack:', err.stack);

    // Check content type to determine response format
    const isJsonRequest = e.postData && e.postData.type && e.postData.type.includes('application/json');

    if (isJsonRequest) {
      return ContentService.createTextOutput(JSON.stringify({
        success: false,
        error: err.message
      })).setMimeType(ContentService.MimeType.JSON);
    } else {
      // HTML error page for form submissions
      return HtmlService.createHtmlOutput(buildErrorHtml(err.message))
        .setTitle('Error')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    }
  }
}

/**
 * Build HTML for success page (after form submission)
 */
function buildSuccessHtml() {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Notes Saved!</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
:root {
  --primary: #111827;
  --accent: #4f46e5;
  --accent-light: #6366f1;

  --bg: #f9fafb;
  --card-bg: #ffffff;

  --text: #111827;
  --text-secondary: #6b7280;

  --border: #e5e7eb;

  --success: #059669;
  --error: #dc2626;
}

/* RESET */
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: 'Inter', sans-serif;
  background: var(--bg);
  padding: 20px;
}

/* LAYOUT */
.container {
  max-width: 480px;
  margin: 0 auto;
}

/* CARD */
.card {
  background: var(--card-bg);
  border-radius: 20px;
  padding: 24px;
  border: 1px solid var(--border);
  box-shadow: 0 10px 25px rgba(0,0,0,0.05);
}

/* HEADER */
.header {
  text-align: center;
  margin-bottom: 24px;
}

.unit-badge {
  display: inline-block;
  background: var(--primary);
  color: white;
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 18px;
  font-weight: 700;
  margin-bottom: 10px;
}

.tech-name {
  font-size: 14px;
  color: var(--text-secondary);
  font-weight: 500;
}

.tab-info {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}

/* SECTION */
.form-section {
  margin-bottom: 26px;
}

.section-header {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 12px;
  letter-spacing: 1px;
}

/* INPUTS */
label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 6px;
  display: block;
}

.required::after {
  content: '*';
  color: var(--error);
}

input,
select,
textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  font-size: 15px;
  background: white;
  transition: 0.2s ease;
}

input:focus,
select:focus,
textarea:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(79,70,229,0.1);
}

textarea {
  min-height: 110px;
  resize: vertical;
}

/* GRID */
.row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

/* CHIPS */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 13px;
  cursor: pointer;
  background: white;
  transition: 0.2s;
}

.chip:hover {
  border-color: var(--accent);
}

.chip.selected {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}

/* PRODUCT ENTRY */
.product-entry {
  margin-top: 10px;
  padding: 12px;
  border-radius: 12px;
  background: #f3f4f6;
  border: 1px solid var(--border);
}

/* BUTTON */
.submit-btn {
  width: 100%;
  padding: 16px;
  border-radius: 14px;
  border: none;
  background: var(--primary);
  color: white;
  font-weight: 600;
  font-size: 16px;
  cursor: pointer;
  transition: 0.2s;
}

.submit-btn:hover {
  background: var(--accent);
}

.submit-btn:active {
  transform: scale(0.98);
}

.submit-btn:disabled {
  background: #d1d5db;
  cursor: not-allowed;
}

/* STATES */
.error-msg {
  display: none;
  background: #fee2e2;
  color: var(--error);
  padding: 12px;
  border-radius: 10px;
  margin-bottom: 12px;
}

.loading {
  display: none;
  text-align: center;
  padding: 30px;
}

.spinner {
  width: 36px;
  height: 36px;
  border: 3px solid #e5e7eb;
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
  margin: 0 auto 10px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* SUCCESS */
.success-screen {
  display: none;
  text-align: center;
  padding: 40px 20px;
}

.success-icon {
  width: 70px;
  height: 70px;
  background: var(--success);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 18px;
}

.success-screen h2 {
  font-size: 22px;
  margin-bottom: 6px;
}

.success-screen p {
  font-size: 14px;
  color: var(--text-secondary);
}
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
    </div>
    <h1>Notes Submitted! ✨</h1>
    <p>The sheet has been updated.<br>You can close this window.</p>
  </div>
</body>
</html>`;
}

/**
 * Build HTML for error page (after form submission failure)
 */
function buildErrorHtml(errorMessage) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Error</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Inter', sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
      padding: 20px;
    }
    .card {
      background: rgba(255,255,255,0.95);
      backdrop-filter: blur(20px);
      border-radius: 24px;
      padding: 48px 32px;
      text-align: center;
      max-width: 400px;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
    }
    .icon {
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
    }
    .icon svg {
      width: 40px;
      height: 40px;
      fill: white;
    }
    h1 {
      font-size: 24px;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 8px;
    }
    p {
      color: #6b7280;
      line-height: 1.6;
      margin-bottom: 16px;
    }
    .error-detail {
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      padding: 12px;
      border-radius: 12px;
      font-size: 14px;
      font-family: monospace;
      word-break: break-all;
    }
    .back-btn {
      display: inline-block;
      margin-top: 24px;
      padding: 12px 24px;
      background: #6366f1;
      color: white;
      text-decoration: none;
      border-radius: 12px;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
    </div>
    <h1>Something Went Wrong</h1>
    <p>We couldn't save your notes. Please try again.</p>
    <div class="error-detail">${errorMessage}</div>
    <a href="javascript:history.back()" class="back-btn">← Go Back</a>
  </div>
</body>
</html>`;
}

/**
 * Test function to manually test doPost
 * Run this from Apps Script editor to test
 */
function testDoPost() {
  const mockEvent = {
    postData: {
      contents: JSON.stringify({
        sheetTab: "April '26",
        row: "7",
        tech: "Hassan Muhammad",
        serviceCompleted: "Regular Service",
        severity: "3",
        conditionOfItems: "3",
        followUpNeeded: "No",
        followUpType: "",
        techNotes: "Test notes from manual test",
        product1: "Alpine WSG (499-561)",
        amount1: "2 oz",
        product2: "",
        amount2: "",
        product3: "",
        amount3: ""
      })
    }
  };

  const result = doPost(mockEvent);
  console.log('Test result:', result.getContent());
}

/**
 * Process form submission from google.script.run
 * This is called by the client-side JavaScript when using google.script.run
 * @param {Object} data - Form data object
 * @returns {Object} - Result object
 */
function processFormSubmission(data) {
  console.log('=== processFormSubmission START ===');
  console.log('Received data:', JSON.stringify(data));

  try {
    console.log('Opening spreadsheet:', SHEET_ID);
    const ss = SpreadsheetApp.openById(SHEET_ID);

    console.log('Looking for sheet:', data.sheetTab);
    const sheet = ss.getSheetByName(data.sheetTab);

    if (!sheet) {
      const availableSheets = ss.getSheets().map(s => s.getName());
      console.error('Sheet not found! Available:', availableSheets);
      throw new Error(`Sheet "${data.sheetTab}" not found. Available: ${availableSheets.join(', ')}`);
    }

    const row = parseInt(data.row, 10);
    console.log('Target row:', row);

    if (isNaN(row) || row < DATA_START_ROW) {
      throw new Error(`Invalid row: ${data.row}. Must be >= ${DATA_START_ROW}`);
    }

    // Write each field
    const writeCell = (colIndex, value, fieldName) => {
      if (value !== undefined && value !== null && value !== '') {
        console.log(`Writing ${fieldName} to col ${colIndex}: ${value}`);
        sheet.getRange(row, colIndex).setValue(value);
      }
    };

    writeCell(COL.SERVICE_COMPLETED, data.serviceCompleted, 'serviceCompleted');
    writeCell(COL.SEVERITY, data.severity, 'severity');
    writeCell(COL.CONDITION, data.conditionOfItems, 'conditionOfItems');
    writeCell(COL.FOLLOW_UP, data.followUpNeeded, 'followUpNeeded');
    writeCell(COL.FOLLOW_UP_TYPE, data.followUpType, 'followUpType');
    writeCell(COL.TECH_NOTES, data.techNotes, 'techNotes');
    writeCell(COL.PRODUCT_1, data.product1, 'product1');
    writeCell(COL.AMOUNT_1, data.amount1, 'amount1');
    writeCell(COL.PRODUCT_2, data.product2, 'product2');
    writeCell(COL.AMOUNT_2, data.amount2, 'amount2');
    writeCell(COL.PRODUCT_3, data.product3, 'product3');
    writeCell(COL.AMOUNT_3, data.amount3, 'amount3');

    // Stamp notes-filled timestamp
    stampNotesFilledAt(sheet, row);

    console.log('=== processFormSubmission SUCCESS ===');
    return { success: true, message: 'Notes saved successfully' };

  } catch (err) {
    console.error('=== processFormSubmission ERROR ===');
    console.error('Error:', err.message);
    console.error('Stack:', err.stack);
    throw new Error(err.message);
  }
}

/**
 * Build the complete HTML for the web form
 * @param {Object} params - URL parameters (sheetTab, row, unit, tech)
 * @returns {string} - Complete HTML document
 */
function buildFormHtml(params) {
  // Escape values for safe JavaScript string embedding
  const escapeJs = (str) => {
    if (!str) return '';
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r');
  };

  const sheetTab = escapeJs(params.sheetTab);
  const row = escapeJs(params.row);
  const unit = escapeJs(params.unit);
  const tech = escapeJs(params.tech);

  // Display values (HTML escaped)
  const escapeHtml = (str) => {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const displaySheetTab = escapeHtml(params.sheetTab);
  const displayRow = escapeHtml(params.row);
  const displayUnit = escapeHtml(params.unit);
  const displayTech = escapeHtml(params.tech);

  // Get the current script URL for the form action
  const scriptUrl = ScriptApp.getService().getUrl();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
  <title>Tech Notes — Unit ${displayUnit}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    /* DARK MODE DESIGN SYSTEM */
    :root {
      --bg-primary: #0a0e1a;
      --bg-secondary: #141825;
      --bg-tertiary: #1e2333;
      --bg-hover: #252b3f;
      
      --surface: rgba(30, 35, 51, 0.8);
      --surface-elevated: rgba(37, 43, 63, 0.9);
      
      --text-primary: #e8eaf0;
      --text-secondary: #9ca3b8;
      --text-tertiary: #6b7280;
      
      --accent: #6366f1;
      --accent-hover: #4f46e5;
      --accent-light: rgba(99, 102, 241, 0.1);
      
      --success: #10b981;
      --success-light: rgba(16, 185, 129, 0.1);
      
      --error: #ef4444;
      --error-light: rgba(239, 68, 68, 0.1);
      
      --border: rgba(255, 255, 255, 0.1);
      --border-hover: rgba(255, 255, 255, 0.2);
      
      --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.3);
      --shadow-md: 0 4px 12px -2px rgba(0, 0, 0, 0.5);
      --shadow-lg: 0 10px 30px -5px rgba(0, 0, 0, 0.6);
      
      --glass-bg: rgba(30, 35, 51, 0.6);
      --glass-border: rgba(255, 255, 255, 0.08);
    }
    
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
      background: var(--bg-primary);
      background-image: 
        radial-gradient(at 0% 0%, rgba(99, 102, 241, 0.15) 0px, transparent 50%),
        radial-gradient(at 100% 100%, rgba(16, 185, 129, 0.1) 0px, transparent 50%);
      min-height: 100vh;
      color: var(--text-primary);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      padding: 20px 16px;
    }
    
    .container {
      max-width: 640px;
      margin: 0 auto;
    }
    
    /* GLASSMORPHISM CARD */
    .card {
      background: var(--glass-bg);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid var(--glass-border);
      border-radius: 24px;
      padding: 28px 24px;
      box-shadow: var(--shadow-lg);
      margin-bottom: 20px;
      animation: slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    }
    
    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    /* HEADER */
    .header {
      margin-bottom: 28px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    
    .unit-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--accent-light);
      border: 1px solid rgba(99, 102, 241, 0.2);
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 600;
      color: var(--accent);
      margin-bottom: 12px;
    }
    
    .unit-badge span:first-child {
      font-size: 18px;
    }
    
    .tech-name {
      font-size: 14px;
      color: var(--text-secondary);
      margin-bottom: 8px;
      font-weight: 500;
    }
    
    .tab-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: var(--text-tertiary);
    }
    
    /* FORM SECTIONS */
    .form-section {
      margin-bottom: 24px;
    }
    
    .section-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      font-weight: 600;
      font-size: 15px;
      color: var(--text-primary);
    }
    
    .section-header .icon {
      font-size: 18px;
      opacity: 0.8;
    }
    
    /* FORM GROUPS */
    .form-group {
      margin-bottom: 16px;
    }
    
    label {
      display: block;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      margin-bottom: 8px;
      letter-spacing: 0.01em;
    }
    
    .required::after {
      content: '*';
      color: var(--error);
      margin-left: 4px;
    }
    
    /* INPUTS */
    input,
    select,
    textarea {
      width: 100%;
      background: var(--bg-tertiary);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      font-size: 15px;
      font-family: inherit;
      color: var(--text-primary);
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    input::placeholder,
    textarea::placeholder {
      color: var(--text-tertiary);
    }
    
    input:focus,
    select:focus,
    textarea:focus {
      outline: none;
      background: var(--bg-secondary);
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-light);
    }
    
    input:hover:not(:focus),
    select:hover:not(:focus),
    textarea:hover:not(:focus) {
      border-color: var(--border-hover);
    }
    
    textarea {
      min-height: 120px;
      resize: vertical;
      line-height: 1.6;
    }
    
    select {
      cursor: pointer;
      appearance: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%239ca3b8' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3E%3C/svg%3E");
      background-position: right 12px center;
      background-repeat: no-repeat;
      background-size: 20px;
      padding-right: 40px;
    }
    
    /* GRID LAYOUT */
    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    
    /* CHIPS */
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    
    .chip {
      padding: 10px 16px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg-tertiary);
      font-size: 14px;
      font-weight: 500;
      color: var(--text-secondary);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    
    .chip:hover {
      background: var(--bg-hover);
      border-color: var(--border-hover);
      transform: translateY(-1px);
    }
    
    .chip:active {
      transform: translateY(0);
    }
    
    .chip.selected {
      background: var(--accent);
      color: white;
      border-color: var(--accent);
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
    }
    
    /* PRODUCT ENTRIES */
    #productAmounts {
      margin-top: 12px;
    }
    
    .product-entry {
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 10px;
    }
    
    .product-name {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      margin-bottom: 8px;
    }
    
    .product-entry input {
      margin-top: 0;
    }
    
    /* FOLLOW UP WRAPPER */
    #followUpWrap {
      max-height: 0;
      overflow: hidden;
      opacity: 0;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    #followUpWrap.visible {
      max-height: 200px;
      opacity: 1;
      margin-top: 12px;
    }
    
    /* SUBMIT BUTTON */
    .submit-btn {
      width: 100%;
      padding: 16px;
      border-radius: 14px;
      border: none;
      background: linear-gradient(135deg, var(--accent) 0%, var(--accent-hover) 100%);
      color: white;
      font-weight: 600;
      font-size: 16px;
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
      -webkit-tap-highlight-color: transparent;
    }
    
    .submit-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(99, 102, 241, 0.5);
    }
    
    .submit-btn:active {
      transform: translateY(0);
    }
    
    .submit-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }
    
    /* ERROR MESSAGE */
    .error-msg {
      display: none;
      background: var(--error-light);
      border: 1px solid rgba(239, 68, 68, 0.3);
      color: #fca5a5;
      padding: 14px 16px;
      border-radius: 12px;
      font-size: 14px;
      margin-bottom: 16px;
      line-height: 1.5;
    }
    
    .debug-info {
      display: none;
      background: var(--bg-secondary);
      border: 1px solid var(--border);
      color: var(--text-tertiary);
      padding: 12px;
      border-radius: 12px;
      font-size: 12px;
      font-family: 'SF Mono', Monaco, Consolas, monospace;
      margin-top: 12px;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 200px;
      overflow-y: auto;
    }
    
    /* LOADING STATE */
    .loading {
      display: none;
      text-align: center;
      padding: 48px 20px;
    }
    
    .spinner {
      width: 48px;
      height: 48px;
      border: 3px solid var(--border);
      border-top-color: var(--accent);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 16px;
    }
    
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    
    .loading-text {
      color: var(--text-secondary);
      font-size: 15px;
      font-weight: 500;
    }
    
    /* SUCCESS SCREEN */
    .success-screen {
      display: none;
      text-align: center;
      padding: 48px 24px;
    }
    
    .success-icon {
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, var(--success) 0%, #059669 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.4);
      animation: successPop 0.6s cubic-bezier(0.16, 1, 0.3, 1);
    }
    
    @keyframes successPop {
      0% {
        opacity: 0;
        transform: scale(0.5);
      }
      50% {
        transform: scale(1.05);
      }
      100% {
        opacity: 1;
        transform: scale(1);
      }
    }
    
    .success-icon svg {
      width: 40px;
      height: 40px;
      fill: white;
    }
    
    .success-screen h2 {
      font-size: 24px;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 8px;
    }
    
    .success-screen p {
      color: var(--text-secondary);
      line-height: 1.6;
      font-size: 15px;
    }
    
    /* RESPONSIVE */
    @media (max-width: 640px) {
      body {
        padding: 16px 12px;
      }
      
      .card {
        padding: 24px 20px;
        border-radius: 20px;
      }
      
      .row-2 {
        grid-template-columns: 1fr;
      }
    }
    
    /* TOUCH IMPROVEMENTS */
    @media (hover: none) {
      .chip:hover {
        transform: none;
      }
      
      .submit-btn:hover {
        transform: none;
      }
    }
    
    /* UTILITY: Hide scrollbars but keep functionality */
    .debug-info::-webkit-scrollbar {
      width: 6px;
    }
    
    .debug-info::-webkit-scrollbar-track {
      background: transparent;
    }
    
    .debug-info::-webkit-scrollbar-thumb {
      background: var(--border);
      border-radius: 3px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="card" id="formCard">
      <div class="header">
        <div class="unit-badge">
          <span>🏠</span>
          <span>Unit ${displayUnit || '—'}</span>
        </div>
        <div class="tech-name">Tech: ${displayTech || '—'}</div>
        <div class="tab-info">
          <span>📋</span>
          <span>${displaySheetTab || 'Unknown Tab'} • Row ${displayRow}</span>
        </div>
      </div>
      --error: #ef4444;
      --warning: #f59e0b;
      --bg: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      --card-bg: rgba(255, 255, 255, 0.95);
      --text: #1f2937;
      --text-secondary: #6b7280;
      --border: rgba(0, 0, 0, 0.08);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-tap-highlight-color: transparent;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--bg);
      min-height: 100vh;
      padding: 16px;
    }

    .container {
      max-width: 480px;
      margin: 0 auto;
    }

    .card {
      background: var(--card-bg);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border-radius: 24px;
      padding: 28px;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      border: 1px solid rgba(255, 255, 255, 0.2);
    }

    .header {
      text-align: center;
      margin-bottom: 28px;
    }

    .unit-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%);
      color: white;
      padding: 12px 24px;
      border-radius: 50px;
      font-size: 20px;
      font-weight: 700;
      margin-bottom: 12px;
      box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
    }

    .tech-name {
      font-size: 15px;
      color: var(--text-secondary);
      font-weight: 500;
    }

    .tab-info {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #f0f9ff;
      color: #0369a1;
      padding: 6px 14px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 500;
      margin-top: 10px;
    }

    .form-section {
      margin-bottom: 24px;
    }

    .section-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--text);
      margin-bottom: 14px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .section-header .icon {
      font-size: 18px;
    }

    .form-group {
      margin-bottom: 16px;
    }

    label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: var(--text-secondary);
      margin-bottom: 8px;
    }

    .required::after {
      content: ' *';
      color: var(--error);
    }

    select, input[type="text"], textarea {
      width: 100%;
      border: 2px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      font-size: 16px;
      font-family: inherit;
      background: white;
      color: var(--text);
      transition: all 0.2s ease;
      -webkit-appearance: none;
      appearance: none;
    }

    select {
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 14px center;
      padding-right: 44px;
      cursor: pointer;
    }

    select:focus, input:focus, textarea:focus {
      outline: none;
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.1);
    }

    textarea {
      min-height: 120px;
      resize: vertical;
      line-height: 1.6;
    }

    .row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 10px 16px;
      border: 2px solid var(--border);
      border-radius: 50px;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-secondary);
      background: white;
      cursor: pointer;
      transition: all 0.2s ease;
      user-select: none;
    }

    .chip:hover {
      border-color: var(--primary-light);
      background: #f5f3ff;
    }

    .chip.selected {
      background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%);
      border-color: transparent;
      color: white;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
    }

    .product-entry {
      background: #f9fafb;
      border-radius: 14px;
      padding: 14px;
      margin-top: 12px;
      border: 1px solid var(--border);
    }

    .product-entry .product-name {
      font-size: 13px;
      font-weight: 600;
      color: var(--text);
      margin-bottom: 8px;
    }

    .product-entry input {
      background: white;
    }

    .submit-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      width: 100%;
      padding: 18px;
      background: linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%);
      color: white;
      border: none;
      border-radius: 16px;
      font-size: 17px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
    }

    .submit-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 20px rgba(99, 102, 241, 0.5);
    }

    .submit-btn:active {
      transform: translateY(0);
    }

    .submit-btn:disabled {
      background: #d1d5db;
      box-shadow: none;
      cursor: not-allowed;
      transform: none;
    }

    .error-msg {
      display: none;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #dc2626;
      padding: 14px 16px;
      border-radius: 12px;
      font-size: 14px;
      margin-bottom: 16px;
      line-height: 1.5;
    }

    .debug-info {
      display: none;
      background: #fefce8;
      border: 1px solid #fde047;
      color: #854d0e;
      padding: 12px;
      border-radius: 12px;
      font-size: 12px;
      font-family: monospace;
      margin-top: 12px;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .loading {
      display: none;
      text-align: center;
      padding: 40px 20px;
    }

    .spinner {
      width: 48px;
      height: 48px;
      border: 4px solid #e5e7eb;
      border-top-color: var(--primary);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 16px;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .loading-text {
      color: var(--text-secondary);
      font-size: 15px;
    }

    .success-screen {
      display: none;
      text-align: center;
      padding: 40px 20px;
    }

    .success-icon {
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 20px;
      box-shadow: 0 8px 20px rgba(16, 185, 129, 0.3);
    }

    .success-icon svg {
      width: 40px;
      height: 40px;
      fill: white;
    }

    .success-screen h2 {
      font-size: 24px;
      font-weight: 700;
      color: var(--text);
      margin-bottom: 8px;
    }

    .success-screen p {
      color: var(--text-secondary);
      line-height: 1.6;
    }

    .follow-up-wrap {
      margin-top: 12px;
      display: none;
    }

    .follow-up-wrap.visible {
      display: block;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="card" id="formCard">
      <div class="header">
        <div class="unit-badge">
          <span>🏠</span>
          <span>Unit ${displayUnit || '—'}</span>
        </div>
        <div class="tech-name">Tech: ${displayTech || '—'}</div>
        <div class="tab-info">
          <span>📋</span>
          <span>${displaySheetTab || 'Unknown Tab'} • Row ${displayRow}</span>
        </div>
      </div>

      <form id="techForm" onsubmit="return false;">
        <div class="form-section">
          <div class="section-header">
            <span class="icon">📝</span>
            <span>Service Details</span>
          </div>

          <div class="form-group">
            <label>Service Completed</label>
            <select id="serviceCompleted">
              <option value="Regular Service">Regular Service</option>
              <option value="Roach Clean Out">Roach Clean Out</option>
              <option value="Roach Clean Out F/U">Roach Clean Out F/U</option>
              <option value="Inspection">Inspection</option>
              <option value="Could Not Enter">Could Not Enter</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div class="row-2">
            <div class="form-group">
              <label>Severity (1-5)</label>
              <select id="severity">
                <option value="1">1 - None</option>
                <option value="2">2 - Light</option>
                <option value="3" selected>3 - Moderate</option>
                <option value="4">4 - Heavy</option>
                <option value="5">5 - Severe</option>
              </select>
            </div>
            <div class="form-group">
              <label>Condition (1-5)</label>
              <select id="condition">
                <option value="1">1 - Excellent</option>
                <option value="2">2 - Good</option>
                <option value="3" selected>3 - Fair</option>
                <option value="4">4 - Poor</option>
                <option value="5">5 - Very Poor</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label>Follow Up Needed?</label>
            <select id="followUp" onchange="toggleFollowUp()">
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
            <div class="follow-up-wrap" id="followUpWrap">
              <input type="text" id="followUpType" placeholder="e.g., 2 week follow up">
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="section-header">
            <span class="icon">🧴</span>
            <span>Products Used</span>
          </div>

          <div class="chips" id="productChips">
            <span class="chip" data-product="Alpine WSG (499-561)">Alpine WSG</span>
            <span class="chip" data-product="Vendetta Gel (1021-2593)">Vendetta Gel</span>
            <span class="chip" data-product="Delta Dust (432-772)">Delta Dust</span>
            <span class="chip" data-product="Shockwave 1 (1021-2804)">Shockwave 1</span>
            <span class="chip" data-product="InTice Exterior (73079-6)">InTice Exterior</span>
            <span class="chip" data-product="Bifen LP (53883-124)">Bifen LP</span>
          </div>

          <div id="productAmounts"></div>
        </div>

        <div class="form-section">
          <div class="section-header">
            <span class="icon">💬</span>
            <span>Tech Notes</span>
          </div>

          <div class="form-group">
            <label class="required">Notes</label>
            <textarea
              id="techNotes"
              placeholder="What did you find? What did you treat? Any observations..."
              required
            ></textarea>
          </div>
        </div>

        <div class="error-msg" id="errorMsg"></div>
        <div class="debug-info" id="debugInfo"></div>

        <button type="button" class="submit-btn" id="submitBtn" onclick="submitForm()">
          <span>✓</span>
          <span>Submit Notes</span>
        </button>
      </form>

      <div class="loading" id="loadingState">
        <div class="spinner"></div>
        <div class="loading-text">Saving your notes...</div>
      </div>
    </div>

    <div class="card success-screen" id="successScreen">
      <div class="success-icon">
        <svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
      </div>
      <h2>Notes Submitted! ✨</h2>
      <p>The sheet has been updated.<br>You can close this window.</p>
    </div>
  </div>

<script>
  // Form parameters
  const params = {
    sheetTab: "${sheetTab}",
    row: "${row}",
    unit: "${unit}",
    tech: "${tech}"
  };

  // Script URL for submission
  const scriptUrl = "${scriptUrl}";

  let selectedProducts = [];

  // Initialize chip selection
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', function() {
      this.classList.toggle('selected');
      updateProductAmounts();
    });
  });

  function updateProductAmounts() {
    const chips = document.querySelectorAll('.chip.selected');
    selectedProducts = Array.from(chips).map(c => c.dataset.product);

    const container = document.getElementById('productAmounts');
    container.innerHTML = selectedProducts.map((product, idx) => \`
      <div class="product-entry">
        <div class="product-name">\${product.split(' (')[0]}</div>
        <input type="text" id="amount_\${idx}" placeholder="Amount (oz, lbs, placements...)">
      </div>
    \`).join('');
  }

  function toggleFollowUp() {
    const val = document.getElementById('followUp').value;
    document.getElementById('followUpWrap').classList.toggle('visible', val === 'Yes');
  }

  function showError(message, debugData) {
    const el = document.getElementById('errorMsg');
    el.innerHTML = message;
    el.style.display = 'block';

    if (debugData) {
      const debugEl = document.getElementById('debugInfo');
      debugEl.textContent = JSON.stringify(debugData, null, 2);
      debugEl.style.display = 'block';
    }
  }

  function hideError() {
    document.getElementById('errorMsg').style.display = 'none';
    document.getElementById('debugInfo').style.display = 'none';
  }

  function submitForm() {
    hideError();

    const techNotes = document.getElementById('techNotes').value.trim();

    if (!techNotes) {
      showError('⚠️ Tech notes are required. Please describe what you found and treated.');
      document.getElementById('techNotes').focus();
      return;
    }

    const products = selectedProducts.map((prod, idx) => ({
      name: prod,
      amount: (document.getElementById('amount_' + idx) || {}).value || ''
    }));

    // Build payload object
    const payload = {
      sheetTab: params.sheetTab,
      row: params.row,
      tech: params.tech,
      serviceCompleted: document.getElementById('serviceCompleted').value,
      severity: document.getElementById('severity').value,
      conditionOfItems: document.getElementById('condition').value,
      followUpNeeded: document.getElementById('followUp').value,
      followUpType: document.getElementById('followUpType').value || '',
      techNotes: techNotes,
      product1: products[0] ? products[0].name : '',
      amount1: products[0] ? products[0].amount : '',
      product2: products[1] ? products[1].name : '',
      amount2: products[1] ? products[1].amount : '',
      product3: products[2] ? products[2].name : '',
      amount3: products[2] ? products[2].amount : ''
    };

    console.log('Submitting payload:', payload);

    // Show loading
    document.getElementById('techForm').style.display = 'none';
    document.getElementById('loadingState').style.display = 'block';
    document.getElementById('submitBtn').disabled = true;

    // Use hidden form submission (most reliable for GAS web apps)
    const submitUrl = scriptUrl || window.location.href.split('?')[0];
    console.log('Submitting to:', submitUrl);

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = submitUrl;
    form.style.display = 'none';

    // Add all payload fields as hidden inputs
    Object.entries(payload).forEach(function(entry) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = entry[0];
      input.value = entry[1];
      form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
  }
</script>
</body>
</html>`;
}
