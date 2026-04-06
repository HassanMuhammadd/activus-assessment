# Tech Note Compliance System - Technical Specification


### Problem Statement
 Pest Control techs were frequently forgetting to fill out tech notes after completing service visits. Property managers need these notes for compliance tracking, and missing notes create operational overhead.

**Pain Points:**
- No automated reminder system
- Manual follow-up by ops team
- No data on compliance rates

### Solution Built

An automated compliance system that:
1. Detects when a tech marks service complete but leaves notes blank
2. Alerts the tech immediately via Slack DM with a mobile-friendly form link
3. Escalates to ops channel if notes remain unfilled after a configurable window
4. Tracks compliance metrics per tech per month for reporting


### Tech Stack Summary

- Backend: Google Apps Script (GAS)
- Data Store: Google Sheets
- Messaging: Slack API
- Frontend: HTML/CSS/JS (served by GAS)
- Hosting: Google Apps Script Web App
- Triggers: Time-based (10 min) + onEdit

Why this stack? Zero hosting cost, zero infrastructure management, leverages existing Google Workspace, integrates natively with existing workflow.

---

## System Overview

### Architecture Diagram

```
                    Google Sheets
    Monthly Tabs: April '26, May '26, etc.
    Hidden Cols: _svc_completed_at, _notes_filled, _alert_sent_at, _escalated_at
    Config Tab: Tech roster, Slack IDs, global settings

                          ↑ ↓

              Google Apps Script (7 files)

   1-config.gs      → Constants, lookups, filters
   2-detection.gs   → Row analysis, escalation
   3-slack.gs       → Slack API integration
   4-triggers.gs    → onEdit, escalationPoll
   5-timestamps.gs  → Date handling, timezone
   6-formHandler.gs → Web form (doGet, doPost)
   7-compliance.gs  → Reporting, metrics

  Triggers:
  • onEdit (installable)         → Detects "Service Completed"
  • Time-based (10 min)          → Polls for escalations
  • Time-based (once per month)  → Updates Compliance Summary Tab

                          ↓

                     Slack Workspace
  • Direct Messages (DM) to tech with form link
  • #ops-alerts channel for escalations to ops members

                          ↓

                     Mobile Web Form
  • Pre-filled with visit context
  • Product selection
  • Tech notes textarea
  • Native form POST submission
```

### Data Flow

#### 1. Detection Flow (onEdit)
```
Tech marks "Service Completed" in col N
    ↓
onEdit trigger fires (< 1 sec)
    ↓
analyzeRow() checks if Tech notes (col S) are empty
    ↓
If empty:
  - Stamp _svc_completed_at (AB)
  - Resolve tech's Slack ID
  - Build form URL with params
  - Send Slack DM
  - Stamp _alert_sent_at (AD)
```

#### 2. Form Submission Flow
```
Tech clicks link in Slack
    ↓
doGet() serves HTML form
    ↓
Tech fills notes, selects products
    ↓
Native POST to doPost()
    ↓
doPost() validates, updates sheet:
  - Write tech notes to col S
  - Write products to cols T-AA
  - Stamp _notes_filled_at (AC)
    ↓
Return success HTML
```

#### 3. Escalation Flow (10 min polling)
```
Time-based trigger fires every 10 min
       ↓
escalationPoll() scans current month tab
       ↓
getRowsNeedingEscalation() finds:
  - Rows with _alert_sent_at
  - No _notes_filled_at
  - No _escalated_at
  - Time elapsed >= alert_window_minutes
        ↓
For each row:
  - Send Slack message to #ops-alerts
  - Include visit context, tech name
  - Stamp _escalated_at (AE)
```

#### 4. Compliance Reporting Flow
```
Monthly trigger (1st of each month at 6:00 AM)
        ↓
rebuildComplianceSummary()
        ↓
Scan current month tab:
  - Count visits per tech
  - Classify: on-time / late / never-filled
  - Calculate avg time to fill
        ↓
Write to "Compliance Summary" tab
```

---

## Technical Decisions & Rationale

### Decision 1: Google Apps Script (not standalone backend)

**Chosen:** Google Apps Script


**Why:**
1. **Zero hosting cost**: Free within Google Workspace quotas
2. **Native Sheets integration**: Instant read/write
3. **Zero infrastructure**: no servers, no deployments, no downtime management
4. **Built-in Web App hosting**: doGet/doPost pattern for forms
5. **Trigger system included**: time-based and onEdit triggers
6. **Existing access**: client already uses Google Workspace and ***it was mentioned that we should keep the same experience for the clients***


**Trade-offs accepted:**
- GAS execution limits (6 min max, 90 min/day quota)
- No native TypeScript (plain JavaScript only)

**Mitigation:**
- Keep functions under 30 seconds
- Monitor quota usage via Google Cloud Console

**NOTE: This is acceptable for a prototype, but we can surely build a lot on top of this by working with a proper Frontend (NextJS) to facilitate all the views and triggers, specially for the managers**

---


### Decision 2: 10-Minute Polling (not 1-minute)

**Chosen:** Trigger runs every 10 minutes
**Rejected:** 1-minute, 30-minute

**Why 10 minutes won:**
1. **Quota efficient**: 144 executions/day vs. 1440/day
2. **Low latency acceptable**: ops escalation isn't emergency-critical

**Why we rejected alternatives:**
- **1 minute:** Used for testing, but wastes 90% of quota for production
- **30 minutes:** Too slow, The tech could be on his way to another client, and could have forgotten what notes to add

**Trade-offs accepted:**
- Escalations have up to 10-min delay after window expires
- Not suitable for emergency/safety-critical alerts

**Mitigation:**
- Document expected latency for ops team
- Can manually trigger with `forceEscalationPollNow()` if needed

---


## Build Phases

### Phase 1: Core Detection & Alerting
**Goal:** Detect missing notes and send Slack DM

**Deliverables:**
-  `1-config.gs` with COL mappings and tech lookup
-  `2-detection.gs` with row analysis
-  `3-slack.gs` with DM sending
-  `4-triggers.gs` with onEdit handler
-  `5-timestamps.gs` with Date object handling
-  Config tab structure
-  Hidden columns added to monthly tabs

**Testing:**
- Manual row creation
- Slack DM received
- Timestamp written correctly

**Outcome:**  Tech receives DM

---

### Phase 2: Web Form
**Goal:** Mobile-friendly form for tech people to submit notes

**Deliverables:**
-  `6-formHandler.gs` with doGet/doPost
-  Initial form design
-  Form submission via native POST
-  Success/error HTML responses


**Testing:**
- Manual form submission
- Data written to correct row and columns
- Success screen displays

**Outcome:**  Techs can fill notes from their iPad

---

### Phase 3: Escalation System
**Goal:** Ops team gets alerted if tech doesn't respond

**Deliverables:**
-  Time-based trigger (10 min)
-  Ops channel message with visit context
-  Current month filtering (performance optimization)


**Testing:**
- Force escalation with `forceEscalationPollNow()`
- Verify ops channel message
- Check timestamp accuracy

**Outcome:**  Ops alerted within 10 min of window expiring

---


### Phase 4: Compliance Reporting
**Timeline:** Day 5
**Goal:** Track metrics per tech per month

**Deliverables:**
-  `7-compliance.gs` with reporting functions
-  Compliance Summary tab structure
-  Monthly trigger (1st of each month at 6:00 AM)
-  Weekly digest function (optional)

**Metrics Tracked:**
- Total visits
- On-time notes (filled within window)
- Late notes (filled after window)
- Never filled (escalated)
- Average time to fill
- Compliance rate %

**Outcome:** The management has data for performance reviews

---


## Risks & Constraints

### Google Apps Script Limits

**Execution time (6 min max):** Long reports may timeout -> filter by current month
**Total runtime (90 min/day):** Could hit quota under heavy use

---


### Data Integrity Risks

**Column structure changes:** Can break mappings
**Manual timestamp edits:** Can break logic -> hide columns
**Sheet deleted/renamed:** Breaks system -> enforce naming + error handling


---



### Scalability Limits

- **50+ techs:** Config tab becomes extra messy; need UI for tech management
- **100K+ total rows:** Sheet performance degrades; need archival strategy

**Current Scale:** Designed for 1-10 techs, ~250 visits/month

---

# Duration

### Elapsed Duration
For the approach implemented, **it took me around 6 hours** to read the problem and understand it clearly, find out some possible implementations, filter them and decide on the most suitable one, then actually implementing and testing it.

The prototype that is delivered gets the job done, but it could be enhanced of course.

### Duration For production
**We have 2 approaches:**
1. I Think we could **integrate NextJS** as a Full-stack application here, to manage roles and authentication, so management can have full visibility instead of having to keep opening spreadsheets, and all of the work can be done through the app, **Ops, Tech, and Management**, this may take **around 7-10 days** to have such flow ready.

2. We can **keep working with GAS**, including some forms that are sent to the management slack DMs daily/weekly,or they can have a minimal interface to manually call the triggers to view the data on excel, or have them also sent to their slack DMs, this may take **around 1-2 extra days** above the current implementation,
