const SHEET_NAMES = Object.freeze({
  CONFIG: 'Config',
  USERS: 'Users',
  TICKETS: 'Tickets',
  AUDIT_LOGS: 'Audit Logs'
});

const CONFIG_HEADERS = Object.freeze(['Key', 'Value', 'Description']);

const USERS_HEADERS = Object.freeze([
  'User Email',
  'Full Name',
  'Role',
  'Department',
  'Team',
  'Is Active',
  'Default Assignee',
  'Created Date',
  'Updated Date'
]);

const TICKETS_HEADERS = Object.freeze([
  'Ticket ID',
  'Created Date',
  'Updated Date',
  'Created By',
  'Requester Name',
  'Requester Email',
  'Department',
  'Location',
  'Category',
  'Subject',
  'Description',
  'Impact',
  'Urgency',
  'Priority',
  'AI Priority Reason',
  'AI Confidence',
  'Status',
  'Assigned To',
  'Source',
  'SLA Due',
  'Last Notification Sent',
  'Attachment URLs'
]);

const AUDIT_LOG_HEADERS = Object.freeze([
  'Audit ID',
  'Ticket ID',
  'Action',
  'Old Value',
  'New Value',
  'Actor',
  'Actor Role',
  'Timestamp',
  'Notes'
]);

const STATUS_OPTIONS = Object.freeze([
  'New',
  'Open',
  'In Progress',
  'Waiting on User',
  'Resolved',
  'Closed'
]);

const PRIORITY_OPTIONS = Object.freeze(['Low', 'Medium', 'High', 'Critical']);
const ROLE_OPTIONS = Object.freeze(['Admin', 'Manager', 'User']);
const CATEGORY_OPTIONS = Object.freeze([
  'Access',
  'Hardware',
  'Software',
  'Network',
  'Email',
  'Security',
  'Other'
]);

const APP_DEFAULTS = Object.freeze({
  TOOL_NAME: 'IT Helpdesk',
  COMPANY_NAME: 'Your Company',
  BUILT_BY: 'ScriptingWithShiva',
  WEBSITE_URL: '',
  ADMIN_EMAILS: '',
  MANAGER_EMAILS: '',
  IT_QUEUE_EMAILS: '',
  CHAT_WEBHOOK_URL: '',
  GEMINI_API_KEY: '',
  GEMINI_MODEL: 'gemini-2.5-flash',
  FEATURE_FLAGS: JSON.stringify({
    enableChatAlerts: true,
    enableEmailAlerts: true,
    enableGeminiPriority: true,
    enableUiTicketForm: true
  }),
  ROOT_FOLDER_ID: '',
  DATABASE_FOLDER_ID: '',
  EXPORTS_FOLDER_ID: '',
  LOGS_FOLDER_ID: '',
  UPLOADS_FOLDER_ID: '',
  WEB_APP_URL: '',
  FORM_ID: '',
  FORM_RESPONSE_SPREADSHEET_ID: '',
  LAST_ASSIGNED_IT_EMAIL: ''
});

const CONFIG_DESCRIPTIONS = Object.freeze({
  TOOL_NAME: 'Display name of the internal helpdesk app.',
  COMPANY_NAME: 'Company name shown in the UI and notifications.',
  BUILT_BY: 'Builder label for documentation and footer.',
  WEBSITE_URL: 'Optional internal portal URL.',
  ADMIN_EMAILS: 'Comma-separated admin email addresses.',
  MANAGER_EMAILS: 'Comma-separated manager email addresses.',
  IT_QUEUE_EMAILS: 'Comma-separated IT inboxes or technicians.',
  CHAT_WEBHOOK_URL: 'Google Chat incoming webhook URL.',
  GEMINI_API_KEY: 'Gemini API key from Google AI Studio.',
  GEMINI_MODEL: 'Gemini model code used for auto-priority.',
  FEATURE_FLAGS: 'JSON object controlling optional features.',
  ROOT_FOLDER_ID: 'Root Drive folder ID for this app.',
  DATABASE_FOLDER_ID: 'Drive folder ID for data exports or backups.',
  EXPORTS_FOLDER_ID: 'Drive folder ID for CSV and Sheet exports.',
  LOGS_FOLDER_ID: 'Drive folder ID reserved for operational logs.',
  UPLOADS_FOLDER_ID: 'Drive folder ID for ticket attachment uploads.',
  WEB_APP_URL: 'Deployed Apps Script web app URL.',
  FORM_ID: 'Optional Google Form ID for ticket intake.',
  FORM_RESPONSE_SPREADSHEET_ID: 'Spreadsheet that receives Google Form responses.',
  LAST_ASSIGNED_IT_EMAIL: 'Last assignee used for simple load balancing.'
});

/**
 * Returns the current configuration object, merged with defaults.
 *
 * @function getConfigValues_
 * @returns {Object} Resolved configuration values.
 * @throws {Error} When the config sheet cannot be read.
 * @private
 */
function getConfigValues_() {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get('APP_CONFIG');
    if (cached) {
      return JSON.parse(cached);
    }

    const sheet = getSheetByName_(SHEET_NAMES.CONFIG);
    const config = Object.assign({}, APP_DEFAULTS);

    if (sheet.getLastRow() > 1) {
      const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
      rows.forEach((row) => {
        const key = String(row[0] || '').trim();
        if (key) {
          config[key] = row[1];
        }
      });
    }

    config.FEATURE_FLAGS = parseFeatureFlags_(config.FEATURE_FLAGS);
    cache.put('APP_CONFIG', JSON.stringify(config), 300);
    return config;
  } catch (error) {
    console.error('getConfigValues_ failed', error);
    throw error;
  }
}

/**
 * Returns a single configuration value.
 *
 * @function getConfigValue_
 * @param {string} key - Config key to read.
 * @returns {*} Config value or empty string.
 * @throws {Error} When config resolution fails.
 * @private
 */
function getConfigValue_(key) {
  try {
    const config = getConfigValues_();
    return Object.prototype.hasOwnProperty.call(config, key) ? config[key] : '';
  } catch (error) {
    console.error('getConfigValue_ failed', error);
    throw error;
  }
}

/**
 * Updates one or more config values in the Config sheet.
 *
 * @function setConfigValues_
 * @param {Object} updates - Key-value pairs to persist.
 * @returns {Object} Updated config values.
 * @throws {Error} When config persistence fails.
 * @private
 */
function setConfigValues_(updates) {
  try {
    const keys = Object.keys(updates || {});
    if (!keys.length) {
      return getConfigValues_();
    }

    const sheet = getSheetByName_(SHEET_NAMES.CONFIG);
    const existingRange = Math.max(sheet.getLastRow() - 1, 0);
    const existingRows = existingRange
      ? sheet.getRange(2, 1, existingRange, 3).getValues()
      : [];
    const rowMap = {};

    existingRows.forEach((row, index) => {
      const key = String(row[0] || '').trim();
      if (key) {
        rowMap[key] = index + 2;
      }
    });

    keys.forEach((key) => {
      const value = typeof updates[key] === 'object'
        ? JSON.stringify(updates[key])
        : updates[key];
      const description = CONFIG_DESCRIPTIONS[key] || '';
      if (rowMap[key]) {
        sheet.getRange(rowMap[key], 2, 1, 2).setValues([[value, description]]);
      } else {
        sheet.appendRow([key, value, description]);
      }
    });

    resetConfigCache_();
    return getConfigValues_();
  } catch (error) {
    console.error('setConfigValues_ failed', error);
    throw error;
  }
}

/**
 * Clears the cached config payload.
 *
 * @function resetConfigCache_
 * @returns {void} No return value.
 * @throws {Error} When cache removal fails.
 * @private
 */
function resetConfigCache_() {
  try {
    CacheService.getScriptCache().remove('APP_CONFIG');
  } catch (error) {
    console.error('resetConfigCache_ failed', error);
    throw error;
  }
}

/**
 * Parses feature flags safely into an object.
 *
 * @function parseFeatureFlags_
 * @param {*} rawValue - Raw feature flags value.
 * @returns {Object} Parsed feature flag object.
 * @throws {Error} When parsing fails unexpectedly.
 * @private
 */
function parseFeatureFlags_(rawValue) {
  try {
    if (!rawValue) {
      return JSON.parse(APP_DEFAULTS.FEATURE_FLAGS);
    }

    if (typeof rawValue === 'object') {
      return rawValue;
    }

    return JSON.parse(rawValue);
  } catch (error) {
    console.warn('parseFeatureFlags_ fell back to defaults', error);
    return JSON.parse(APP_DEFAULTS.FEATURE_FLAGS);
  }
}
