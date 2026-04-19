/**
 * Writes an informational log row.
 *
 * @function logInfo_
 * @param {string} functionName - Function being logged.
 * @param {string} message - Message text.
 * @param {Object=} metadata - Optional metadata payload.
 * @returns {void} No return value.
 * @throws {Error} When log writing fails unexpectedly.
 * @private
 */
function logInfo_(functionName, message, metadata) {
  try {
    appendLogRow_('INFO', functionName, message, '', metadata);
  } catch (error) {
    console.info('INFO', functionName, message, metadata || {}, error);
  }
}

/**
 * Writes a warning log row.
 *
 * @function logWarning_
 * @param {string} functionName - Function being logged.
 * @param {string} message - Warning message.
 * @param {Object=} metadata - Optional metadata payload.
 * @returns {void} No return value.
 * @throws {Error} When log writing fails unexpectedly.
 * @private
 */
function logWarning_(functionName, message, metadata) {
  try {
    appendLogRow_('WARNING', functionName, message, '', metadata);
  } catch (error) {
    console.warn('WARNING', functionName, message, metadata || {}, error);
  }
}

/**
 * Writes an error log row and triggers admin alerts.
 *
 * @function logError_
 * @param {string} functionName - Function being logged.
 * @param {Error|string} error - Error object or string.
 * @param {Object=} metadata - Optional metadata payload.
 * @returns {void} No return value.
 * @throws {Error} When log writing fails unexpectedly.
 * @private
 */
function logError_(functionName, error, metadata) {
  try {
    const normalizedError = error instanceof Error ? error : new Error(String(error));
    appendLogRow_(
      'ERROR',
      functionName,
      normalizedError.message || String(normalizedError),
      normalizedError.stack || '',
      metadata
    );
    notifyErrorAlert_(
      functionName,
      normalizedError,
      (metadata && metadata.userEmail) || getSafeUserEmail_()
    );
  } catch (caughtError) {
    console.error('ERROR', functionName, error, metadata || {}, caughtError);
  }
}

/**
 * Appends a row into the dedicated app log sheet.
 *
 * @function appendLogRow_
 * @param {string} level - Log level.
 * @param {string} functionName - Function name.
 * @param {string} message - Log message.
 * @param {string} stackTrace - Stack trace text.
 * @param {Object=} metadata - Optional metadata payload.
 * @returns {void} No return value.
 * @throws {Error} When the log sheet cannot be written.
 * @private
 */
function appendLogRow_(level, functionName, message, stackTrace, metadata) {
  try {
    const sheet = getLogSheet_();
    const config = safeGetConfigForLogs_();
    const userEmail = (metadata && metadata.userEmail) || getSafeUserEmail_();
    sheet.appendRow([
      formatDateTime_(new Date()),
      config.TOOL_NAME || APP_DEFAULTS.TOOL_NAME,
      functionName,
      userEmail,
      level,
      message,
      stackTrace
    ]);
  } catch (error) {
    console.error('appendLogRow_ failed', {
      level: level,
      functionName: functionName,
      message: message,
      stackTrace: stackTrace,
      metadata: metadata || {},
      error: error
    });
    throw error;
  }
}

/**
 * Returns the dedicated log sheet, creating it when missing.
 *
 * @function getLogSheet_
 * @returns {GoogleAppsScript.Spreadsheet.Sheet} Log sheet instance.
 * @throws {Error} When the sheet cannot be resolved.
 * @private
 */
function getLogSheet_() {
  try {
    const spreadsheet = getSpreadsheet_();
    const config = safeGetConfigForLogs_();
    const sheetName = sanitizeLogSheetName_(config.TOOL_NAME || APP_DEFAULTS.TOOL_NAME);
    let sheet = spreadsheet.getSheetByName(sheetName);

    if (!sheet) {
      sheet = spreadsheet.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, 7).setValues([[
        'Timestamp',
        'App Name',
        'Function Name',
        'User Email',
        'Log Level',
        'Message',
        'Stack Trace'
      ]]);
      sheet.setFrozenRows(1);
    }

    return sheet;
  } catch (error) {
    console.error('getLogSheet_ failed', error);
    throw error;
  }
}

/**
 * Builds a safe log sheet name from the app name.
 *
 * @function sanitizeLogSheetName_
 * @param {string} toolName - Tool name.
 * @returns {string} Sheet-safe log name.
 * @throws {Error} When normalization fails.
 * @private
 */
function sanitizeLogSheetName_(toolName) {
  try {
    return (String(toolName || APP_DEFAULTS.TOOL_NAME).substring(0, 85) + '_appLogs').substring(0, 99);
  } catch (error) {
    console.error('sanitizeLogSheetName_ failed', error);
    throw error;
  }
}

/**
 * Reads config without depending on the log system.
 *
 * @function safeGetConfigForLogs_
 * @returns {Object} Best-effort config payload.
 * @throws {Error} When config access fails.
 * @private
 */
function safeGetConfigForLogs_() {
  try {
    const sheet = getSpreadsheet_().getSheetByName(SHEET_NAMES.CONFIG);
    if (!sheet || sheet.getLastRow() < 2) {
      return Object.assign({}, APP_DEFAULTS);
    }

    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    const config = Object.assign({}, APP_DEFAULTS);
    rows.forEach((row) => {
      if (row[0]) {
        config[row[0]] = row[1];
      }
    });
    return config;
  } catch (error) {
    console.error('safeGetConfigForLogs_ failed', error);
    return Object.assign({}, APP_DEFAULTS);
  }
}
