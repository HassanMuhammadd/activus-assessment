/**
 * slack.gs - Slack API Integration
 * Heatwave Pest Control - Tech Note Compliance System
 *
 * All Slack API calls are centralized here.
 * Uses Bot Token from Script Properties.
 */

const SLACK_API_BASE = 'https://slack.com/api/';

/**
 * Make a POST request to Slack API
 * @param {string} endpoint - API endpoint (e.g., 'chat.postMessage')
 * @param {Object} payload - Request payload
 * @returns {Object} - Parsed response
 */
function slackPost(endpoint, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');

  if (!token) {
    throw new Error('SLACK_BOT_TOKEN not found in Script Properties');
  }

  const response = UrlFetchApp.fetch(SLACK_API_BASE + endpoint, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: {
      'Authorization': `Bearer ${token}`
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const result = JSON.parse(response.getContentText());

  if (!result.ok) {
    console.error(`Slack API error [${endpoint}]:`, result.error);
    console.error('Payload:', JSON.stringify(payload));
  }

  return result;
}

/**
 * Build the form URL with pre-filled parameters
 * @param {string} sheetTab - Tab name
 * @param {number} rowNum - Row number
 * @param {string} unit - Unit identifier
 * @param {string} techName - Tech name
 * @returns {string} - Complete form URL
 */
function buildFormUrl(sheetTab, rowNum, unit, techName) {
  const baseUrl = getFormBaseUrl();
  const params = [
    `sheetTab=${encodeURIComponent(sheetTab)}`,
    `row=${rowNum}`,
    `unit=${encodeURIComponent(unit)}`,
    `tech=${encodeURIComponent(techName)}`
  ].join('&');

  return `${baseUrl}?${params}`;
}

/**
 * Send a DM to a tech about missing notes
 * @param {string} slackUserId - Tech's Slack User ID
 * @param {string} unit - Unit identifier
 * @param {string} techName - Tech's name
 * @param {string} sheetTab - Tab name
 * @param {number} rowNum - Row number
 * @returns {Object} - Slack API response
 */
function sendTechDM(slackUserId, unit, techName, sheetTab, rowNum) {
  const formUrl = buildFormUrl(sheetTab, rowNum, unit, techName);
  const sheetUrl = getSpreadsheetUrl();
  const windowMinutes = getAlertWindowMinutes();

  // Get first name for friendly greeting
  const firstName = techName.split(' ')[0];

  const result = slackPost('chat.postMessage', {
    channel: slackUserId,
    text: `Unit ${unit} — tech notes are missing`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '📝 Tech Notes Missing',
          emoji: true
        }
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `Hey ${firstName}! You marked *Unit ${unit}* as complete but the tech notes are blank.\n\nPlease fill them in before moving on. You have *~${windowMinutes} minutes* before ops gets notified.`
        }
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `📍 *Tab:* ${sheetTab} | *Row:* ${rowNum}`
          }
        ]
      },
      {
        type: 'divider'
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: '✏️ Fill Notes Now',
              emoji: true
            },
            style: 'primary',
            url: formUrl
          },
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: '📊 Open Sheet',
              emoji: true
            },
            url: sheetUrl
          }
        ]
      }
    ]
  });

  if (result.ok) {
    console.log(`DM sent to ${techName} (${slackUserId}) for Unit ${unit}`);
  } else {
    console.error(`Failed to send DM to ${techName}:`, result.error);
  }

  return result;
}

/**
 * Send escalation message to ops channel
 * @param {Object} rowState - Row state object from analyzeRow
 * @returns {Object} - Slack API response
 */
function sendOpsEscalation(rowState) {
  const opsChannelId = getOpsChannelId();
  const sheetUrl = getSpreadsheetUrl();
  const formUrl = buildFormUrl(rowState.sheetTab, rowState.row, rowState.unit, rowState.techName);

  // Calculate time since alert
  let timeSinceAlert = 'unknown';
  if (rowState.alertSentAt) {
    const minutes = Math.round((new Date() - new Date(rowState.alertSentAt)) / 60000);
    timeSinceAlert = `${minutes} min ago`;
  }

  // Format service completed timestamp
  let completedTime = 'unknown';
  if (rowState.svcCompletedAt) {
    completedTime = Utilities.formatDate(
      new Date(rowState.svcCompletedAt),
      TIMEZONE,
      'MMM d, h:mm a'
    );
  }

  const result = slackPost('chat.postMessage', {
    channel: opsChannelId,
    text: `⚠️ Incomplete note escalation — ${rowState.techName}, Unit ${rowState.unit}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: '⚠️ Tech Notes Escalation',
          emoji: true
        }
      },
      {
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: `*Tech:*\n<@${rowState.slackId}>`
          },
          {
            type: 'mrkdwn',
            text: `*Unit:*\n${rowState.unit}`
          },
          {
            type: 'mrkdwn',
            text: `*Service:*\n${rowState.serviceCompleted}`
          },
          {
            type: 'mrkdwn',
            text: `*Tab:*\n${rowState.sheetTab}`
          },
          {
            type: 'mrkdwn',
            text: `*Marked Complete:*\n${completedTime}`
          },
          {
            type: 'mrkdwn',
            text: `*Alert Sent:*\n${timeSinceAlert}`
          }
        ]
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `Tech was notified but notes remain blank after ${getAlertWindowMinutes()} minutes.`
          }
        ]
      },
      {
        type: 'divider'
      },
      {
        type: 'actions',
        elements: [
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: '📊 Open Sheet',
              emoji: true
            },
            url: sheetUrl
          },
          {
            type: 'button',
            text: {
              type: 'plain_text',
              text: '✏️ Fill Form',
              emoji: true
            },
            url: formUrl
          }
        ]
      }
    ]
  });

  if (result.ok) {
    console.log(`Escalation sent to ops for ${rowState.techName}, Unit ${rowState.unit}`);
  } else {
    console.error(`Failed to send escalation:`, result.error);
  }

  return result;
}

/**
 * Send a test message to verify Slack connection
 * @param {string} channelOrUserId - Channel ID or User ID to send to
 * @param {string} message - Test message
 * @returns {Object} - Slack API response
 */
function sendTestMessage(channelOrUserId, message) {
  return slackPost('chat.postMessage', {
    channel: channelOrUserId,
    text: message || '✅ Test message from Heatwave Bot - connection working!'
  });
}

/**
 * Test function - send test DM to a specific user
 * Run this manually to verify Slack setup
 */
function testSlackDM() {
  const testUserId = 'U0AR2B3K0R0'; // Hassan's Slack ID
  const result = sendTestMessage(testUserId, '🧪 Test DM from Heatwave Bot - if you see this, the bot is working!');
  console.log('Test DM result:', JSON.stringify(result));
}

/**
 * Test function - send test message to ops channel
 * Run this manually to verify channel setup
 */
function testOpsChannel() {
  const opsChannelId = 'C0AR09T25GW';
  const result = sendTestMessage(opsChannelId, '🧪 Test message to ops-alerts - bot is connected!');
  console.log('Test channel result:', JSON.stringify(result));
}
