# Config Tab Template
# Heatwave Pest Control - Tech Note Compliance System
#
# Copy this data into a new tab named exactly "Config" in your Google Sheet
# ============================================================================

## SECTION 1: TECH ROSTER (Rows 1-10)
## Headers in Row 1, tech data starts Row 2

| tech_name_canonical | slack_user_id | name_aliases | active |
|---------------------|---------------|--------------|--------|
| Hassan Muhammad     | U0AR2B3K0R0   | hassan,hassan m,Hassan | Yes |

## Notes:
## - Add more techs as rows below Hassan
## - slack_user_id: Get from Slack profile → "..." menu → "Copy member ID"
## - name_aliases: Comma-separated list of ALL name variations used in col L
## - active: Set to "No" to disable alerts without deleting the row


## SECTION 2: SETTINGS (Start at Row 15, leave a gap)
## Settings are key-value pairs in columns A and B

| Key | Value |
|-----|-------|
| ops_channel_id | C0AR09T25GW |
| alert_window_minutes | 2 |
| excluded_service_values | Cancelled,Could Not Enter |
| form_base_url | https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec |
| sheet_url | https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit |


## IMPORTANT SETUP STEPS:

### 1. Create the Config Tab
   - In Google Sheets, click "+" to add new tab
   - Rename it to exactly: Config (case-sensitive)

### 2. Enter Tech Roster (Rows 1-10)
   Row 1 (Headers):
   - A1: tech_name_canonical
   - B1: slack_user_id
   - C1: name_aliases
   - D1: active

   Row 2 (First tech):
   - A2: Hassan Muhammad
   - B2: U0AR2B3K0R0
   - C2: hassan,hassan m,Hassan
   - D2: Yes

### 3. Enter Settings (Rows 15+)
   Row 15:
   - A15: ops_channel_id
   - B15: C0AR09T25GW

   Row 16:
   - A16: alert_window_minutes
   - B16: 2

   Row 17:
   - A17: excluded_service_values
   - B17: Cancelled,Could Not Enter

   Row 18:
   - A18: form_base_url
   - B18: [Your web app URL - get after deploying]

   Row 19:
   - A19: sheet_url
   - B19: [Your full Google Sheets URL]


### 4. Add Hidden Columns to Monthly Tabs
   For EACH monthly tab (February '26, March '26, etc.):

   a) Go to the last column with data (likely column Z)
   b) Add 4 new columns: AA, AB, AC, AD
   c) In row 5 (header row), enter:
      - AA5: _svc_completed_at
      - AB5: _notes_filled_at
      - AC5: _alert_sent_at
      - AD5: _escalated_at
   d) Right-click columns AA-AD → "Hide columns"

### 5. Create Compliance Summary Tab
   - Add new tab named: Compliance Summary
   - Leave it empty - the script will populate it


## FINAL CHECKLIST:
□ Config tab created with exact name "Config"
□ Hassan's row added with correct Slack ID
□ All settings filled in (ops_channel_id, alert_window_minutes, etc.)
□ Hidden columns (AA-AD) added to all monthly tabs
□ Compliance Summary tab created
□ form_base_url updated after web app deployment
□ sheet_url set to your spreadsheet URL
