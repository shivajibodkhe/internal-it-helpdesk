/**
 * Creates a new UUID value.
 *
 * @function createUuid_
 * @returns {string} UUID string.
 * @throws {Error} When UUID generation fails.
 * @private
 */
function createUuid_() {
  try {
    return Utilities.getUuid();
  } catch (error) {
    console.error('createUuid_ failed', error);
    throw error;
  }
}

/**
 * Returns the current date-time in ISO 8601 format.
 *
 * @function nowIso_
 * @returns {string} ISO timestamp string.
 * @throws {Error} When formatting fails.
 * @private
 */
function nowIso_() {
  try {
    return new Date().toISOString();
  } catch (error) {
    console.error('nowIso_ failed', error);
    throw error;
  }
}

/**
 * Formats a date in the script timezone.
 *
 * @function formatDateTime_
 * @param {Date|string} value - Date value to format.
 * @returns {string} Formatted date-time string.
 * @throws {Error} When formatting fails.
 * @private
 */
function formatDateTime_(value) {
  try {
    if (!value) {
      return '';
    }

    return Utilities.formatDate(
      new Date(value),
      Session.getScriptTimeZone(),
      'yyyy-MM-dd HH:mm:ss'
    );
  } catch (error) {
    console.error('formatDateTime_ failed', error);
    throw error;
  }
}

/**
 * Parses a comma-separated email string into a clean array.
 *
 * @function parseEmailList_
 * @param {string} rawEmails - Comma-separated email list.
 * @returns {string[]} Parsed email list.
 * @throws {Error} When normalization fails.
 * @private
 */
function parseEmailList_(rawEmails) {
  try {
    return String(rawEmails || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
  } catch (error) {
    console.error('parseEmailList_ failed', error);
    throw error;
  }
}

/**
 * Converts namedValues from a trigger event into a flat object.
 *
 * @function flattenNamedValues_
 * @param {Object} namedValues - Trigger namedValues object.
 * @returns {Object} Flattened key/value object.
 * @throws {Error} When flattening fails.
 * @private
 */
function flattenNamedValues_(namedValues) {
  try {
    const payload = {};
    Object.keys(namedValues || {}).forEach((key) => {
      payload[key] = Array.isArray(namedValues[key]) ? namedValues[key][0] : namedValues[key];
    });
    return payload;
  } catch (error) {
    console.error('flattenNamedValues_ failed', error);
    throw error;
  }
}

/**
 * Builds a CSV string from an array of objects.
 *
 * @function buildCsvFromObjects_
 * @param {Object[]} rows - Row objects.
 * @param {string[]} headers - Header order for CSV output.
 * @returns {string} CSV string.
 * @throws {Error} When CSV generation fails.
 * @private
 */
function buildCsvFromObjects_(rows, headers) {
  try {
    const allRows = [headers].concat(
      (rows || []).map((row) => headers.map((header) => escapeCsvValue_(row[header])))
    );
    return allRows.map((line) => line.join(',')).join('\n');
  } catch (error) {
    console.error('buildCsvFromObjects_ failed', error);
    throw error;
  }
}

/**
 * Escapes a value for CSV output.
 *
 * @function escapeCsvValue_
 * @param {*} value - Value to escape.
 * @returns {string} Escaped CSV-safe string.
 * @throws {Error} When escaping fails.
 * @private
 */
function escapeCsvValue_(value) {
  try {
    const normalized = value === null || value === undefined ? '' : String(value);
    return `"${normalized.replace(/"/g, '""')}"`;
  } catch (error) {
    console.error('escapeCsvValue_ failed', error);
    throw error;
  }
}

/**
 * Returns true when an error looks like a quota issue.
 *
 * @function isQuotaError_
 * @param {Error|string} error - Error object or string.
 * @returns {boolean} Whether the message indicates quota pressure.
 * @throws {Error} When inspection fails.
 * @private
 */
function isQuotaError_(error) {
  try {
    const message = String((error && error.message) || error || '').toLowerCase();
    return message.indexOf('quota') !== -1 || message.indexOf('service invoked too many times') !== -1;
  } catch (caughtError) {
    console.error('isQuotaError_ failed', caughtError);
    throw caughtError;
  }
}

/**
 * Executes an operation with one retry for quota-related failures.
 *
 * @function runQuotaAware_
 * @param {string} label - Human-readable operation label.
 * @param {Function} operation - Operation callback.
 * @returns {*} Callback result.
 * @throws {Error} When the operation still fails.
 * @private
 */
function runQuotaAware_(label, operation) {
  try {
    return operation();
  } catch (error) {
    if (!isQuotaError_(error)) {
      throw error;
    }

    logWarning_('runQuotaAware_', label + ' hit quota, retrying once.', {
      userEmail: getSafeUserEmail_(),
      details: JSON.stringify({ message: error.message || String(error) })
    });

    Utilities.sleep(500);

    try {
      return operation();
    } catch (retryError) {
      notifyErrorAlert_('runQuotaAware_', retryError, getSafeUserEmail_());
      throw retryError;
    }
  }
}

/**
 * Builds a display ticket number from a UUID.
 *
 * @function buildTicketNumber_
 * @param {string} uuid - Ticket UUID.
 * @returns {string} Human-friendly ticket number.
 * @throws {Error} When formatting fails.
 * @private
 */
function buildTicketNumber_(uuid) {
  try {
    return 'IT-' + String(uuid || '').replace(/-/g, '').substring(0, 8).toUpperCase();
  } catch (error) {
    console.error('buildTicketNumber_ failed', error);
    throw error;
  }
}

/**
 * Normalizes truthy spreadsheet values into booleans.
 *
 * @function toBoolean_
 * @param {*} value - Raw value.
 * @returns {boolean} Boolean representation.
 * @throws {Error} When normalization fails.
 * @private
 */
function toBoolean_(value) {
  try {
    return ['true', 'yes', '1', 'y'].indexOf(String(value || '').trim().toLowerCase()) !== -1;
  } catch (error) {
    console.error('toBoolean_ failed', error);
    throw error;
  }
}

/**
 * Safely returns the current user email for logs and alerts.
 *
 * @function getSafeUserEmail_
 * @returns {string} User email or fallback label.
 * @throws {Error} When Session access fails.
 * @private
 */
function getSafeUserEmail_() {
  try {
    return Session.getActiveUser().getEmail() || 'unknown-user';
  } catch (error) {
    console.error('getSafeUserEmail_ failed', error);
    return 'unknown-user';
  }
}

/**
 * Calculates an SLA date based on priority.
 *
 * @function calculateSlaDue_
 * @param {string} priority - Ticket priority.
 * @returns {string} ISO timestamp for SLA due date.
 * @throws {Error} When SLA calculation fails.
 * @private
 */
function calculateSlaDue_(priority) {
  try {
    const dueAt = new Date();
    const hoursByPriority = {
      Critical: 4,
      High: 8,
      Medium: 24,
      Low: 72
    };
    dueAt.setHours(dueAt.getHours() + (hoursByPriority[priority] || 24));
    return dueAt.toISOString();
  } catch (error) {
    console.error('calculateSlaDue_ failed', error);
    throw error;
  }
}
