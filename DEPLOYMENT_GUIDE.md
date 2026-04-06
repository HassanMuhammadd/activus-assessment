# Deployment Guide
# Heatwave Pest Control - Tech Note Compliance System
# ============================================================================

## Overview
This guide walks through deploying the complete tech note compliance system:
1. Google Sheets setup
2. Apps Script deployment
3. Slack bot configuration
4. Web form deployment
5. Testing & go-live

---

## STEP 1: Google Sheets Setup

### 1.1 Create Config Tab
1. Open your Google Sheets workbook
2. Click the "+" button to add a new tab
3. Rename it to exactly: `Config`
4. Enter the following data:

**Row 1 (Headers):**
```
A1: tech_name_canonical
B1: slack_user_id
C1: name_aliases
D1: active
```

**Row 2 (Tech data):**
```
A2: Hassan Muhammad
B2: U0AR2B3K0R0
C2: hassan,hassan m,Hassan
D2: Yes
```

**Row 15+ (Settings):**
```
A15: ops_channel_id          B15: C0AR09T25GW
A16: alert_window_minutes    B16: 60
A17: excluded_service_values B17: Cancelled,Could Not Enter
A18: form_base_url           B18: [FILL AFTER STEP 4]
A19: sheet_url               B19: [YOUR SPREADSHEET URL]
```

### 1.2 Add Hidden Columns to Monthly Tabs

For EACH monthly tab (February '26, March '26, April '26, etc.):

1. Navigate to the tab
2. Click on column AA header (or insert columns after the last used column)
3. Add these headers in row 5:
   - AA5: `_svc_completed_at`
   - AB5: `_notes_filled_at`
   - AC5: `_alert_sent_at`
   - AD5: `_escalated_at`
4. Select columns AA through AD
5. Right-click → "Hide columns"

### 1.3 Create Compliance Summary Tab
1. Add a new tab
2. Name it exactly: `Compliance Summary`
3. Leave it empty (script will populate it)

---

## STEP 2: Apps Script Setup

### 2.1 Open Apps Script Editor
1. In Google Sheets, go to Extensions → Apps Script
2. Delete any default code in Code.gs

### 2.2 Create Script Files
Create the following files (File → New → Script):

1. **1-config.gs** - Copy content from `1-config.gs`
2. **2-detection.gs** - Copy content from `2-detection.gs`
3. **3-slack.gs** - Copy content from `3-slack.gs`
4. **4-triggers.gs** - Copy content from `4-triggers.gs`
5. **5-timestamps.gs** - Copy content from `5-timestamps.gs`
6. **6-formHandler.gs** - Copy content from `6-formHandler.gs`
7. **7-compliance.gs** - Copy content from `7-compliance.gs`

### 2.3 Set Script Properties
1. Go to Project Settings (gear icon in left sidebar)
2. Scroll to "Script Properties"
3. Click "Add script property"
4. Add these properties:

| Property | Value |
|----------|-------|
| SPREADSHEET_ID | Your sheet's ID (from URL: docs.google.com/spreadsheets/d/**THIS_PART**/edit) |
| SLACK_BOT_TOKEN | [TOKEN] |

### 2.4 Deploy as Web App
1. Click "Deploy" → "New deployment"
2. Click the gear next to "Select type" → "Web app"
3. Configure:
   - Description: `Tech Notes Form v1`
   - Execute as: `Me (your email)`
   - Who has access: `Anyone`
4. Click "Deploy"
5. **COPY THE WEB APP URL** - you need this for Config tab!
6. Click "Done"

### 2.5 Update Config Tab
1. Go back to your Google Sheet
2. In the Config tab, paste the web app URL in B18 (form_base_url)

### 2.6 Install Triggers
1. Go back to Apps Script editor
2. Select the `installTriggers` function from the dropdown
3. Click "Run"
4. Authorize when prompted (click through all warnings)
5. Verify triggers are installed: click the clock icon in left sidebar

---

## STEP 3: Slack Configuration

### 3.1 Verify Bot Setup
Your Slack app is already created with:
- Bot Token: `<TOKEN>`
- App ID: `<APP_ID>`
- Channel ID: `<CHANNEL_ID>`

### 3.2 Ensure Bot Permissions
Go to https://api.slack.com/apps/<APP_ID>/oauth

Verify these scopes are added:
- `chat:write` - Send messages
- `chat:write.public` - Post to public channels
- `im:write` - Open DM channels

### 3.3 Invite Bot to Channel
In Slack, go to #ops-alerts and type:
```
/invite @HeatwaveBot
```

### 3.4 Test Slack Connection
1. In Apps Script, select `testSlackDM` function
2. Click "Run"
3. Check if Hassan receives a test DM
4. Select `testOpsChannel` function
5. Click "Run"
6. Check if #ops-alerts receives a test message

---

## STEP 4: Setup Hidden Columns (Automated)

Run the column setup script:

1. In Apps Script, select `setupAllHiddenColumns` function
2. Click "Run"
3. This will add and hide columns AA-AD on all monthly tabs

---

## STEP 5: Testing Protocol

### Test 1: Alert Flow
1. Go to any monthly tab (e.g., April '26)
2. Find a row where column L (Name) = "Hassan Muhammad"
3. In column M (Service Completed), enter "Regular Service"
4. Leave column R (Tech Notes) blank
5. **Expected:**
   - Column AA gets timestamp
   - Hassan receives Slack DM within 30 seconds
   - Column AC gets timestamp

### Test 2: Notes via Sheet
1. After Test 1, fill column R with any text
2. **Expected:**
   - Column AB gets timestamp
   - No escalation after 60 min

### Test 3: Notes via Form
1. Click the form link in the Slack DM
2. Fill all fields, submit
3. **Expected:**
   - Sheet row updates with form values
   - Column AB gets timestamp

### Test 4: Escalation (Optional - Temporary)
1. In Config tab, change B16 (alert_window_minutes) to `2`
2. Create a new test row: Service Completed filled, Tech Notes blank
3. Wait 15 minutes
4. **Expected:** #ops-alerts receives escalation message
5. **Reset B16 back to `60`**

### Test 5: Excluded Values
1. Fill column M with "Cancelled"
2. Leave column R blank
3. **Expected:** No DM sent, no timestamps stamped

---

## STEP 6: Go Live

### 6.1 Brief the Team

**For Techs:**
> "Starting today, you'll get a Slack DM if you mark a service complete but leave tech notes blank. The DM has a button to fill notes from your phone. Fill them within 60 minutes to avoid ops being notified."

**For Ops:**
> "The #ops-alerts channel will automatically notify you if a tech's notes are blank after 60 minutes. You'll see the tech's name, unit, and time since completion."

### 6.2 Monitor First Week

Watch for:
- **Unresolved names:** Check Apps Script execution logs for warnings about name mismatches → add aliases to Config
- **False positives:** Techs getting DMs for Cancelled/CNE → add to excluded_service_values
- **Escalation volume:** Too many escalations → increase alert_window_minutes

### 6.3 Set Up Compliance Dashboard (Optional)
1. Go to lookerstudio.google.com
2. Create new report
3. Add data source: Google Sheets → Your workbook → Compliance Summary
4. Build charts for on_time, late, never_filled by tech/month

---

## Quick Reference

### Script Properties
| Key | Your Value |
|-----|------------|
| SPREADSHEET_ID | [Your sheet ID] |
| SLACK_BOT_TOKEN | [TOKEN] |

### Config Tab Keys
| Key | Value |
|-----|-------|
| ops_channel_id | [Channel ID] |
| alert_window_minutes | 60 |
| excluded_service_values | Cancelled,Could Not Enter |
| form_base_url | [Your web app URL] |
| sheet_url | [Your spreadsheet URL] |

### Column Mapping
| Column | Purpose |
|--------|---------|
| L | Tech Name |
| M | Service Completed (trigger) |
| R | Tech Notes (required) |
| AA | _svc_completed_at (hidden) |
| AB | _notes_filled_at (hidden) |
| AC | _alert_sent_at (hidden) |
| AD | _escalated_at (hidden) |

### Useful Functions to Run Manually
| Function | Purpose |
|----------|---------|
| `testSlackDM()` | Test DM to Hassan |
| `testOpsChannel()` | Test message to ops channel |
| `setupAllHiddenColumns()` | Add hidden columns to all tabs |
| `installTriggers()` | Install onEdit + time triggers |
| `rebuildComplianceSummary()` | Regenerate compliance report |
| `escalationPoll()` | Manually check for escalations |

---

## Troubleshooting

### "Config key not found" Error
- Make sure Config tab exists with exact name "Config"
- Check that setting key in column A matches exactly

### Slack DM Not Sending
- Run `testSlackDM()` and check execution logs
- Verify SLACK_BOT_TOKEN in Script Properties
- Check bot is installed in workspace

### Form Not Loading
- Redeploy web app (Deploy → Manage deployments → Edit)
- Verify form_base_url is correct in Config tab

### Escalations Not Firing
- Run `listTriggers()` to verify triggers exist
- Check escalationPoll is running every 15 min
- Manually run `escalationPoll()` to test

### Name Not Resolving
- Check Config tab has the tech with correct aliases
- Names are case-insensitive
- Check for extra spaces in name
