/**
 * Returns the current spreadsheet for the app.
 *
 * @function getSpreadsheet_
 * @returns {GoogleAppsScript.Spreadsheet.Spreadsheet} Spreadsheet instance.
 * @throws {Error} When no spreadsheet is available.
 * @private
 */
function getSpreadsheet_() {
  try {
    const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (activeSpreadsheet) {
      return activeSpreadsheet;
    }

    throw new Error('No active spreadsheet found. Bind this script to the destination Google Sheet.');
  } catch (error) {
    console.error('getSpreadsheet_ failed', error);
    throw error;
  }
}

/**
 * Returns a sheet by name, creating it when needed.
 *
 * @function getSheetByName_
 * @param {string} sheetName - Sheet name to fetch.
 * @returns {GoogleAppsScript.Spreadsheet.Sheet} Sheet instance.
 * @throws {Error} When the sheet cannot be created.
 * @private
 */
function getSheetByName_(sheetName) {
  try {
    const spreadsheet = getSpreadsheet_();
    let sheet = spreadsheet.getSheetByName(sheetName);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(sheetName);
    }
    return sheet;
  } catch (error) {
    console.error('getSheetByName_ failed', error);
    throw error;
  }
}

/**
 * Ensures all required sheets and headers exist.
 *
 * @function bootstrapWorkbook_
 * @returns {Object} Summary of initialized sheets.
 * @throws {Error} When sheet setup fails.
 * @private
 */
function bootstrapWorkbook_() {
  try {
    ensureSheetStructure_(SHEET_NAMES.CONFIG, CONFIG_HEADERS);
    ensureSheetStructure_(SHEET_NAMES.USERS, USERS_HEADERS);
    ensureSheetStructure_(SHEET_NAMES.TICKETS, TICKETS_HEADERS);
    ensureSheetStructure_(SHEET_NAMES.AUDIT_LOGS, AUDIT_LOG_HEADERS);
    ensureDefaultConfigRows_();

    logInfo_('bootstrapWorkbook_', 'Workbook structure verified.', {
      userEmail: getSafeUserEmail_()
    });

    return {
      sheets: [SHEET_NAMES.CONFIG, SHEET_NAMES.USERS, SHEET_NAMES.TICKETS, SHEET_NAMES.AUDIT_LOGS],
      spreadsheetId: getSpreadsheet_().getId()
    };
  } catch (error) {
    logError_('bootstrapWorkbook_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Ensures a sheet has the expected header row.
 *
 * @function ensureSheetStructure_
 * @param {string} sheetName - Sheet name.
 * @param {string[]} headers - Required headers.
 * @returns {void} No return value.
 * @throws {Error} When header setup fails.
 * @private
 */
function ensureSheetStructure_(sheetName, headers) {
  try {
    const sheet = getSheetByName_(sheetName);
    const existingHeaders = sheet.getLastRow()
      ? sheet.getRange(1, 1, 1, headers.length).getValues()[0]
      : [];

    if (!existingHeaders.length || existingHeaders.join('|') !== headers.join('|')) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    }

    sheet.setFrozenRows(1);
    autoResizeSheet_(sheet, headers.length);
  } catch (error) {
    logError_('ensureSheetStructure_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Auto-resizes sheet columns after setup.
 *
 * @function autoResizeSheet_
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet - Sheet instance.
 * @param {number} columnCount - Number of columns to resize.
 * @returns {void} No return value.
 * @throws {Error} When resize fails.
 * @private
 */
function autoResizeSheet_(sheet, columnCount) {
  try {
    sheet.autoResizeColumns(1, columnCount);
  } catch (error) {
    logWarning_('autoResizeSheet_', 'Column auto-resize failed.', {
      userEmail: getSafeUserEmail_(),
      details: error.message || String(error)
    });
  }
}

/**
 * Inserts missing default config rows into the Config sheet.
 *
 * @function ensureDefaultConfigRows_
 * @returns {void} No return value.
 * @throws {Error} When config rows cannot be created.
 * @private
 */
function ensureDefaultConfigRows_() {
  try {
    const sheet = getSheetByName_(SHEET_NAMES.CONFIG);
    const existingKeys = sheet.getLastRow() > 1
      ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().flat().map(String)
      : [];

    Object.keys(APP_DEFAULTS).forEach((key) => {
      if (existingKeys.indexOf(key) === -1) {
        sheet.appendRow([
          key,
          APP_DEFAULTS[key],
          CONFIG_DESCRIPTIONS[key] || ''
        ]);
      }
    });

    resetConfigCache_();
  } catch (error) {
    logError_('ensureDefaultConfigRows_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns all users from the Users sheet.
 *
 * @function getUsers_
 * @returns {Object[]} Users list.
 * @throws {Error} When user data cannot be read.
 * @private
 */
function getUsers_() {
  try {
    return getSheetObjects_(SHEET_NAMES.USERS);
  } catch (error) {
    logError_('getUsers_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns all tickets, optionally filtered for the viewer.
 *
 * @function getTicketRows_
 * @param {Object=} filters - Optional filters.
 * @param {Object=} userContext - User context.
 * @returns {Object[]} Ticket list.
 * @throws {Error} When ticket data cannot be read.
 * @private
 */
function getTicketRows_(filters, userContext) {
  try {
    const normalizedFilters = filters || {};
    const viewer = userContext || getCurrentUserContext();
    let tickets = getSheetObjects_(SHEET_NAMES.TICKETS);
    tickets = filterTicketsForUser_(tickets, viewer);

    if (normalizedFilters.status && normalizedFilters.status !== 'All') {
      tickets = tickets.filter((ticket) => ticket.Status === normalizedFilters.status);
    }

    if (normalizedFilters.priority && normalizedFilters.priority !== 'All') {
      tickets = tickets.filter((ticket) => ticket.Priority === normalizedFilters.priority);
    }

    if (normalizedFilters.search) {
      const query = String(normalizedFilters.search).toLowerCase();
      tickets = tickets.filter((ticket) => {
        return [
          ticket['Ticket ID'],
          ticket.Subject,
          ticket.Description,
          ticket['Requester Name'],
          ticket['Requester Email'],
          ticket['Assigned To']
        ].join(' ').toLowerCase().indexOf(query) !== -1;
      });
    }

    tickets.sort((left, right) => {
      return new Date(right['Created Date']).getTime() - new Date(left['Created Date']).getTime();
    });

    return tickets;
  } catch (error) {
    logError_('getTicketRows_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Creates a ticket record in the Tickets sheet.
 *
 * @function createTicketRecord_
 * @param {Object} payload - Ticket payload.
 * @param {Object=} actor - Current actor context.
 * @returns {Object} Created ticket.
 * @throws {Error} When ticket creation fails.
 * @private
 */
function createTicketRecord_(payload, actor) {
  try {
    const currentActor = actor || getCurrentUserContext();
    const normalized = normalizeTicketPayload_(payload, currentActor);
    const priorityAnalysis = analyzeTicketPriority_(normalized);
    const ticketId = buildTicketNumber_(createUuid_());
    const assignee = selectAssignee_(normalized);
    const now = nowIso_();
    const ticket = {
      'Ticket ID': ticketId,
      'Created Date': now,
      'Updated Date': now,
      'Created By': currentActor.email,
      'Requester Name': normalized.requesterName,
      'Requester Email': normalized.requesterEmail,
      'Department': normalized.department,
      'Location': normalized.location,
      'Category': normalized.category,
      'Subject': normalized.subject,
      'Description': normalized.description,
      'Impact': normalized.impact,
      'Urgency': normalized.urgency,
      'Priority': priorityAnalysis.priority,
      'AI Priority Reason': priorityAnalysis.reason,
      'AI Confidence': priorityAnalysis.confidence,
      'Status': 'New',
      'Assigned To': assignee,
      'Source': normalized.source,
      'SLA Due': calculateSlaDue_(priorityAnalysis.priority),
      'Last Notification Sent': '',
      'Attachment URLs': normalized.attachmentUrls
    };

    appendObjectRow_(SHEET_NAMES.TICKETS, TICKETS_HEADERS, ticket);
    appendAuditLog_(ticketId, 'Ticket Created', '', JSON.stringify(ticket), currentActor, normalized.notes);

    logInfo_('createTicketRecord_', 'Ticket created successfully.', {
      userEmail: currentActor.email,
      details: ticketId
    });

    return ticket;
  } catch (error) {
    logError_('createTicketRecord_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Updates ticket status and assignment fields.
 *
 * @function updateTicketRecord_
 * @param {string} ticketId - Ticket ID.
 * @param {Object} updates - Partial ticket updates.
 * @param {Object=} actor - Acting user context.
 * @returns {Object} Updated ticket.
 * @throws {Error} When the ticket cannot be updated.
 * @private
 */
function updateTicketRecord_(ticketId, updates, actor) {
  try {
    const currentActor = actor || getCurrentUserContext();
    const sheet = getSheetByName_(SHEET_NAMES.TICKETS);
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const rowIndex = findRowIndexByValue_(data, headers.indexOf('Ticket ID'), ticketId);

    if (rowIndex === -1) {
      throw new Error('Ticket not found: ' + ticketId);
    }

    const currentRow = rowToObject_(headers, data[rowIndex]);
    const merged = Object.assign({}, currentRow, updates || {}, {
      'Updated Date': nowIso_()
    });

    const values = headers.map((header) => merged[header] || '');
    sheet.getRange(rowIndex + 1, 1, 1, headers.length).setValues([values]);
    appendAuditLog_(
      ticketId,
      'Ticket Updated',
      JSON.stringify(currentRow),
      JSON.stringify(merged),
      currentActor,
      updates && updates.updateNotes ? updates.updateNotes : ''
    );

    logInfo_('updateTicketRecord_', 'Ticket updated successfully.', {
      userEmail: currentActor.email,
      details: ticketId
    });

    return merged;
  } catch (error) {
    logError_('updateTicketRecord_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Adds an audit event to the Audit Logs sheet.
 *
 * @function appendAuditLog_
 * @param {string} ticketId - Ticket ID.
 * @param {string} action - Action label.
 * @param {string} oldValue - Previous state.
 * @param {string} newValue - New state.
 * @param {Object} actor - Acting user context.
 * @param {string=} notes - Optional notes.
 * @returns {void} No return value.
 * @throws {Error} When audit logging fails.
 * @private
 */
function appendAuditLog_(ticketId, action, oldValue, newValue, actor, notes) {
  try {
    appendObjectRow_(SHEET_NAMES.AUDIT_LOGS, AUDIT_LOG_HEADERS, {
      'Audit ID': createUuid_(),
      'Ticket ID': ticketId,
      'Action': action,
      'Old Value': oldValue,
      'New Value': newValue,
      'Actor': actor.email,
      'Actor Role': actor.role,
      'Timestamp': nowIso_(),
      'Notes': notes || ''
    });
  } catch (error) {
    logError_('appendAuditLog_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns dashboard metrics for the current user.
 *
 * @function getDashboardMetrics_
 * @param {Object=} userContext - Current user context.
 * @returns {Object} Dashboard summary.
 * @throws {Error} When metrics calculation fails.
 * @private
 */
function getDashboardMetrics_(userContext) {
  try {
    const viewer = userContext || getCurrentUserContext();
    const tickets = getTicketRows_({}, viewer);
    const openStatuses = ['New', 'Open', 'In Progress', 'Waiting on User'];
    const myEmail = String(viewer.email || '').toLowerCase();

    return {
      totalTickets: tickets.length,
      openTickets: tickets.filter((ticket) => openStatuses.indexOf(ticket.Status) !== -1).length,
      criticalTickets: tickets.filter((ticket) => ticket.Priority === 'Critical').length,
      assignedToMe: tickets.filter((ticket) => String(ticket['Assigned To'] || '').toLowerCase() === myEmail).length,
      resolvedThisView: tickets.filter((ticket) => ['Resolved', 'Closed'].indexOf(ticket.Status) !== -1).length,
      statusBreakdown: STATUS_OPTIONS.map((status) => ({
        label: status,
        count: tickets.filter((ticket) => ticket.Status === status).length
      }))
    };
  } catch (error) {
    logError_('getDashboardMetrics_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Exports filtered tickets to Drive as CSV and a spreadsheet copy.
 *
 * @function exportTickets_
 * @param {Object=} filters - Optional ticket filters.
 * @param {Object=} userContext - Viewer context.
 * @returns {Object} Export result details.
 * @throws {Error} When export fails.
 * @private
 */
function exportTickets_(filters, userContext) {
  try {
    const viewer = userContext || assertAuthorizedRole_(['Admin', 'Manager']);
    const tickets = getTicketRows_(filters || {}, viewer);
    const config = getConfigValues_();
    const exportsFolder = ensureDriveFolders_().exportsFolder;
    const csvContent = buildCsvFromObjects_(tickets, TICKETS_HEADERS);
    const exportTimestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
    const csvName = 'tickets_export_' + exportTimestamp + '.csv';
    const csvFile = exportsFolder.createFile(csvName, csvContent, MimeType.CSV);

    const exportSheet = SpreadsheetApp.create('Tickets Export ' + exportTimestamp);
    const exportTab = exportSheet.getSheets()[0];
    exportTab.setName('Tickets');
    exportTab.getRange(1, 1, 1, TICKETS_HEADERS.length).setValues([TICKETS_HEADERS]);
    if (tickets.length) {
      exportTab.getRange(2, 1, tickets.length, TICKETS_HEADERS.length).setValues(
        tickets.map((ticket) => TICKETS_HEADERS.map((header) => ticket[header] || ''))
      );
    }

    DriveApp.getFileById(exportSheet.getId()).moveTo(exportsFolder);

    logInfo_('exportTickets_', 'Tickets exported successfully.', {
      userEmail: viewer.email,
      details: JSON.stringify({ csvFileId: csvFile.getId(), spreadsheetId: exportSheet.getId() })
    });

    return {
      csvFileId: csvFile.getId(),
      csvFileUrl: csvFile.getUrl(),
      spreadsheetId: exportSheet.getId(),
      spreadsheetUrl: exportSheet.getUrl(),
      count: tickets.length,
      toolName: config.TOOL_NAME
    };
  } catch (error) {
    logError_('exportTickets_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns plain objects for a sheet using its header row.
 *
 * @function getSheetObjects_
 * @param {string} sheetName - Sheet name.
 * @returns {Object[]} Sheet rows as objects.
 * @throws {Error} When the sheet cannot be read.
 * @private
 */
function getSheetObjects_(sheetName) {
  try {
    const sheet = getSheetByName_(sheetName);
    if (sheet.getLastRow() < 2) {
      return [];
    }

    const values = sheet.getDataRange().getValues();
    const headers = values[0];
    return values.slice(1).filter((row) => row.join('') !== '').map((row) => rowToObject_(headers, row));
  } catch (error) {
    logError_('getSheetObjects_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Appends an object row to a sheet using header order.
 *
 * @function appendObjectRow_
 * @param {string} sheetName - Sheet name.
 * @param {string[]} headers - Header order.
 * @param {Object} rowObject - Object to write.
 * @returns {void} No return value.
 * @throws {Error} When row append fails.
 * @private
 */
function appendObjectRow_(sheetName, headers, rowObject) {
  try {
    const sheet = getSheetByName_(sheetName);
    sheet.appendRow(headers.map((header) => rowObject[header] || ''));
  } catch (error) {
    logError_('appendObjectRow_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Maps a row array to an object using provided headers.
 *
 * @function rowToObject_
 * @param {string[]} headers - Header row.
 * @param {Array} row - Data row.
 * @returns {Object} Row object.
 * @throws {Error} When mapping fails.
 * @private
 */
function rowToObject_(headers, row) {
  try {
    return headers.reduce((result, header, index) => {
      result[header] = row[index];
      return result;
    }, {});
  } catch (error) {
    logError_('rowToObject_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Finds a row index by value in a 2D array.
 *
 * @function findRowIndexByValue_
 * @param {Array[]} values - 2D data array.
 * @param {number} columnIndex - Zero-based column index.
 * @param {string} targetValue - Value to match.
 * @returns {number} Zero-based row index or -1.
 * @throws {Error} When lookup fails.
 * @private
 */
function findRowIndexByValue_(values, columnIndex, targetValue) {
  try {
    for (let index = 1; index < values.length; index += 1) {
      if (String(values[index][columnIndex] || '') === String(targetValue || '')) {
        return index;
      }
    }
    return -1;
  } catch (error) {
    logError_('findRowIndexByValue_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Normalizes ticket payloads from UI or form submissions.
 *
 * @function normalizeTicketPayload_
 * @param {Object} payload - Raw payload.
 * @param {Object} actor - Actor context.
 * @returns {Object} Normalized ticket payload.
 * @throws {Error} When validation fails.
 * @private
 */
function normalizeTicketPayload_(payload, actor) {
  try {
    const sourcePayload = payload || {};
    const requesterEmail = String(sourcePayload.requesterEmail || actor.email || '').trim();
    const normalized = {
      requesterName: String(sourcePayload.requesterName || actor.name || '').trim(),
      requesterEmail: requesterEmail,
      department: String(sourcePayload.department || actor.department || '').trim(),
      location: String(sourcePayload.location || '').trim(),
      category: CATEGORY_OPTIONS.indexOf(sourcePayload.category) !== -1 ? sourcePayload.category : 'Other',
      subject: String(sourcePayload.subject || '').trim(),
      description: String(sourcePayload.description || '').trim(),
      impact: String(sourcePayload.impact || 'Medium').trim(),
      urgency: String(sourcePayload.urgency || 'Medium').trim(),
      source: String(sourcePayload.source || 'Web App').trim(),
      notes: String(sourcePayload.notes || '').trim(),
      attachmentUrls: String(sourcePayload.attachmentUrls || '').trim()
    };

    if (!normalized.subject || !normalized.description || !normalized.requesterEmail) {
      throw new Error('Requester email, subject, and description are required.');
    }

    return normalized;
  } catch (error) {
    logError_('normalizeTicketPayload_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Selects an assignee for a newly created ticket.
 *
 * @function selectAssignee_
 * @param {Object} payload - Normalized ticket payload.
 * @returns {string} Assigned email or queue address.
 * @throws {Error} When assignment fails.
 * @private
 */
function selectAssignee_(payload) {
  try {
    const config = getConfigValues_();
    const users = getUsers_().filter((user) => {
      const email = String(user['User Email'] || '').trim();
      return email &&
        toBoolean_(user['Is Active']) &&
        (String(user.Department || '').toLowerCase() === 'it' ||
          toBoolean_(user['Default Assignee']));
    });

    if (!users.length) {
      const queueEmails = parseEmailList_(config.IT_QUEUE_EMAILS);
      return queueEmails[0] || parseEmailList_(config.MANAGER_EMAILS)[0] || '';
    }

    const tickets = getSheetObjects_(SHEET_NAMES.TICKETS);
    const openStatuses = ['New', 'Open', 'In Progress', 'Waiting on User'];
    const openLoad = {};
    tickets.forEach((ticket) => {
      const assignee = String(ticket['Assigned To'] || '').toLowerCase();
      if (assignee && openStatuses.indexOf(ticket.Status) !== -1) {
        openLoad[assignee] = (openLoad[assignee] || 0) + 1;
      }
    });

    const sortedUsers = users.sort((left, right) => {
      const leftLoad = openLoad[String(left['User Email']).toLowerCase()] || 0;
      const rightLoad = openLoad[String(right['User Email']).toLowerCase()] || 0;
      return leftLoad - rightLoad;
    });

    const chosen = String(sortedUsers[0]['User Email'] || '').trim();
    setConfigValues_({ LAST_ASSIGNED_IT_EMAIL: chosen });
    return chosen;
  } catch (error) {
    logError_('selectAssignee_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Creates the Drive folder structure for the app if missing.
 *
 * @function ensureDriveFolders_
 * @returns {Object} Folder references.
 * @throws {Error} When folder setup fails.
 * @private
 */
function ensureDriveFolders_() {
  try {
    const config = getConfigValues_();
    let rootFolder = config.ROOT_FOLDER_ID ? DriveApp.getFolderById(config.ROOT_FOLDER_ID) : null;

    if (!rootFolder) {
      const rootName = [
        config.TOOL_NAME || APP_DEFAULTS.TOOL_NAME,
        config.COMPANY_NAME || APP_DEFAULTS.COMPANY_NAME,
        config.BUILT_BY || APP_DEFAULTS.BUILT_BY
      ].join('_').replace(/\s+/g, '_');
      rootFolder = DriveApp.createFolder(rootName);
    }

    const folders = {
      rootFolder: rootFolder,
      databaseFolder: getOrCreateChildFolder_(rootFolder, 'Database', config.DATABASE_FOLDER_ID),
      exportsFolder: getOrCreateChildFolder_(rootFolder, 'Exports', config.EXPORTS_FOLDER_ID),
      logsFolder: getOrCreateChildFolder_(rootFolder, 'Logs', config.LOGS_FOLDER_ID),
      uploadsFolder: getOrCreateChildFolder_(rootFolder, 'Uploads', config.UPLOADS_FOLDER_ID)
    };

    setConfigValues_({
      ROOT_FOLDER_ID: folders.rootFolder.getId(),
      DATABASE_FOLDER_ID: folders.databaseFolder.getId(),
      EXPORTS_FOLDER_ID: folders.exportsFolder.getId(),
      LOGS_FOLDER_ID: folders.logsFolder.getId(),
      UPLOADS_FOLDER_ID: folders.uploadsFolder.getId()
    });

    return folders;
  } catch (error) {
    logError_('ensureDriveFolders_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns an existing child folder or creates a new one.
 *
 * @function getOrCreateChildFolder_
 * @param {GoogleAppsScript.Drive.Folder} parentFolder - Parent folder.
 * @param {string} childName - Child folder name.
 * @param {string=} existingId - Existing child folder ID.
 * @returns {GoogleAppsScript.Drive.Folder} Child folder.
 * @throws {Error} When folder resolution fails.
 * @private
 */
function getOrCreateChildFolder_(parentFolder, childName, existingId) {
  try {
    if (existingId) {
      return DriveApp.getFolderById(existingId);
    }

    const iterator = parentFolder.getFoldersByName(childName);
    return iterator.hasNext() ? iterator.next() : parentFolder.createFolder(childName);
  } catch (error) {
    logError_('getOrCreateChildFolder_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}
