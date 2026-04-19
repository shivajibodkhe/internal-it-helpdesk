/**
 * Serves the main web app UI.
 *
 * @function doGet
 * @returns {GoogleAppsScript.HTML.HtmlOutput} Web app HTML.
 * @throws {Error} When the UI cannot be rendered.
 */
function doGet() {
  try {
    bootstrapWorkbook_();
    ensureDriveFolders_();
    const template = HtmlService.createTemplateFromFile('Index');
    template.appTitle = getConfigValue_('TOOL_NAME') || APP_DEFAULTS.TOOL_NAME;
    return template
      .evaluate()
      .setTitle(template.appTitle)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (error) {
    logError_('doGet', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Includes an HTML partial file.
 *
 * @function include
 * @param {string} filename - HTML file name.
 * @returns {string} HTML content string.
 * @throws {Error} When the partial cannot be loaded.
 */
function include(filename) {
  try {
    return HtmlService.createHtmlOutputFromFile(filename).getContent();
  } catch (error) {
    logError_('include', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Bootstraps sheets, folders, and base config.
 *
 * @function bootstrapHelpdesk
 * @returns {Object} Setup summary.
 * @throws {Error} When setup fails.
 */
function bootstrapHelpdesk() {
  try {
    const actor = assertAuthorizedRole_(['Admin', 'Manager', 'User']);
    const workbook = bootstrapWorkbook_();
    const folders = ensureDriveFolders_();
    const config = setConfigValues_({
      FORM_RESPONSE_SPREADSHEET_ID: getSpreadsheet_().getId()
    });

    return {
      actor: actor,
      workbook: workbook,
      folderIds: {
        root: folders.rootFolder.getId(),
        database: folders.databaseFolder.getId(),
        exports: folders.exportsFolder.getId(),
        logs: folders.logsFolder.getId(),
        uploads: folders.uploadsFolder.getId()
      },
      config: config
    };
  } catch (error) {
    logError_('bootstrapHelpdesk', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Installs the spreadsheet form submit trigger.
 *
 * @function installHelpdeskAutomation
 * @returns {Object} Trigger installation summary.
 * @throws {Error} When trigger installation fails.
 */
function installHelpdeskAutomation() {
  try {
    const actor = assertAuthorizedRole_(['Admin', 'Manager']);
    const spreadsheet = getSpreadsheet_();
    const existingTrigger = ScriptApp.getProjectTriggers().find((trigger) => {
      return trigger.getHandlerFunction() === 'processFormSubmission';
    });

    if (!existingTrigger) {
      ScriptApp.newTrigger('processFormSubmission')
        .forSpreadsheet(spreadsheet)
        .onFormSubmit()
        .create();
    }

    logInfo_('installHelpdeskAutomation', 'Form submit trigger verified.', {
      userEmail: actor.email
    });

    return {
      installed: true,
      spreadsheetId: spreadsheet.getId(),
      handler: 'processFormSubmission'
    };
  } catch (error) {
    logError_('installHelpdeskAutomation', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns the initial UI payload.
 *
 * @function getInitialState
 * @returns {Object} Initial app state.
 * @throws {Error} When the payload cannot be built.
 */
function getInitialState() {
  try {
    const user = getCurrentUserContext();
    const config = getConfigValues_();
    const tickets = getTicketRows_({}, user);
    return {
      app: {
        toolName: config.TOOL_NAME,
        companyName: config.COMPANY_NAME,
        websiteUrl: config.WEBSITE_URL,
        builtBy: config.BUILT_BY
      },
      user: user,
      dashboard: getDashboardMetrics_(user),
      tickets: tickets,
      lookups: {
        statuses: ['All'].concat(STATUS_OPTIONS),
        priorities: ['All'].concat(PRIORITY_OPTIONS),
        categories: CATEGORY_OPTIONS,
        roles: ROLE_OPTIONS,
        impactLevels: ['Low', 'Medium', 'High', 'Critical']
      }
    };
  } catch (error) {
    logError_('getInitialState', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns dashboard data for refresh actions.
 *
 * @function getDashboardData
 * @returns {Object} Dashboard metrics.
 * @throws {Error} When dashboard data cannot be resolved.
 */
function getDashboardData() {
  try {
    const user = getCurrentUserContext();
    return getDashboardMetrics_(user);
  } catch (error) {
    logError_('getDashboardData', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Returns filtered tickets for the current user.
 *
 * @function getTickets
 * @param {Object=} filters - Optional search filters.
 * @returns {Object[]} Filtered tickets.
 * @throws {Error} When ticket loading fails.
 */
function getTickets(filters) {
  try {
    const user = getCurrentUserContext();
    return getTicketRows_(filters || {}, user);
  } catch (error) {
    logError_('getTickets', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Creates a ticket from the web app form.
 *
 * @function createTicket
 * @param {Object} payload - Ticket payload.
 * @returns {Object} Created ticket response.
 * @throws {Error} When ticket creation fails.
 */
function createTicket(payload) {
  try {
    const actor = getCurrentUserContext();
    const ticket = createTicketRecord_(payload, actor);
    sendTicketCreatedNotifications_(ticket, actor);
    return {
      success: true,
      ticket: ticket,
      dashboard: getDashboardMetrics_(actor)
    };
  } catch (error) {
    logError_('createTicket', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Updates a ticket status or assignee.
 *
 * @function updateTicketStatus
 * @param {string} ticketId - Ticket ID.
 * @param {Object} updates - Update payload.
 * @returns {Object} Updated ticket response.
 * @throws {Error} When the update fails.
 */
function updateTicketStatus(ticketId, updates) {
  try {
    const actor = assertAuthorizedRole_(['Admin', 'Manager']);
    const previousTicket = getTicketRows_({}, actor).find((ticket) => ticket['Ticket ID'] === ticketId);
    if (!previousTicket) {
      throw new Error('Ticket not found: ' + ticketId);
    }

    const sanitizedUpdates = {
      Status: STATUS_OPTIONS.indexOf(updates.status) !== -1 ? updates.status : previousTicket.Status,
      'Assigned To': updates.assignedTo || previousTicket['Assigned To'],
      updateNotes: String(updates.notes || '').trim()
    };
    const updatedTicket = updateTicketRecord_(ticketId, sanitizedUpdates, actor);
    sendTicketUpdatedNotifications_(previousTicket, updatedTicket, actor);
    return {
      success: true,
      ticket: updatedTicket,
      dashboard: getDashboardMetrics_(actor)
    };
  } catch (error) {
    logError_('updateTicketStatus', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Exports filtered tickets into Drive.
 *
 * @function exportTicketsCsv
 * @param {Object=} filters - Optional export filters.
 * @returns {Object} Export metadata.
 * @throws {Error} When export fails.
 */
function exportTicketsCsv(filters) {
  try {
    const actor = assertAuthorizedRole_(['Admin', 'Manager']);
    return exportTickets_(filters || {}, actor);
  } catch (error) {
    logError_('exportTicketsCsv', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Handles Google Form submissions routed into the response sheet.
 *
 * @function processFormSubmission
 * @param {Object} e - Installable trigger event object.
 * @returns {Object} Created ticket response.
 * @throws {Error} When form processing fails.
 */
function processFormSubmission(e) {
  try {
    bootstrapWorkbook_();
    const namedValues = flattenNamedValues_((e && e.namedValues) || {});
    const fallbackActor = {
      email: namedValues['Email Address'] || namedValues['Requester Email'] || getSafeUserEmail_(),
      name: namedValues['Requester Name'] || namedValues['Name'] || 'Form Submitter',
      role: 'User',
      department: namedValues.Department || '',
      team: '',
      isActive: true,
      canManage: false
    };

    const ticketPayload = {
      requesterName: namedValues['Requester Name'] || namedValues.Name,
      requesterEmail: namedValues['Requester Email'] || namedValues['Email Address'],
      department: namedValues.Department,
      location: namedValues.Location,
      category: namedValues.Category,
      subject: namedValues.Subject,
      description: namedValues.Description || namedValues['Issue Description'],
      impact: namedValues.Impact,
      urgency: namedValues.Urgency,
      attachmentUrls: namedValues['Attachment URLs'],
      source: 'Google Form',
      notes: 'Created from Google Form submission.'
    };

    const ticket = createTicketRecord_(ticketPayload, fallbackActor);
    sendTicketCreatedNotifications_(ticket, fallbackActor);
    return { success: true, ticket: ticket };
  } catch (error) {
    logError_('processFormSubmission', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Seeds sample users and tickets for testing.
 *
 * @function seedSampleData
 * @returns {Object} Seeding summary.
 * @throws {Error} When sample data cannot be inserted.
 */
function seedSampleData() {
  try {
    const actor = assertAuthorizedRole_(['Admin', 'Manager']);
    bootstrapWorkbook_();

    if (!getUsers_().length) {
      const now = nowIso_();
      [
        {
          'User Email': actor.email,
          'Full Name': actor.name,
          'Role': 'Admin',
          'Department': 'IT',
          'Team': 'Support',
          'Is Active': 'TRUE',
          'Default Assignee': 'TRUE',
          'Created Date': now,
          'Updated Date': now
        },
        {
          'User Email': 'it.manager@company.com',
          'Full Name': 'IT Manager',
          'Role': 'Manager',
          'Department': 'IT',
          'Team': 'Operations',
          'Is Active': 'TRUE',
          'Default Assignee': 'TRUE',
          'Created Date': now,
          'Updated Date': now
        },
        {
          'User Email': 'employee@company.com',
          'Full Name': 'Sample Employee',
          'Role': 'User',
          'Department': 'Finance',
          'Team': 'Accounts',
          'Is Active': 'TRUE',
          'Default Assignee': 'FALSE',
          'Created Date': now,
          'Updated Date': now
        }
      ].forEach((user) => appendObjectRow_(SHEET_NAMES.USERS, USERS_HEADERS, user));
    }

    const tickets = getSheetObjects_(SHEET_NAMES.TICKETS);
    if (!tickets.length) {
      createTicketRecord_({
        requesterName: 'Sample Employee',
        requesterEmail: 'employee@company.com',
        department: 'Finance',
        location: 'HQ',
        category: 'Software',
        subject: 'Excel crashing during payroll processing',
        description: 'Payroll team cannot complete monthly processing because Excel crashes whenever macro files open.',
        impact: 'High',
        urgency: 'High',
        source: 'Seed Data'
      }, actor);
      createTicketRecord_({
        requesterName: 'Sample Employee',
        requesterEmail: 'employee@company.com',
        department: 'Finance',
        location: 'Remote',
        category: 'Access',
        subject: 'VPN access request for new laptop',
        description: 'Need VPN profile and MFA setup for replacement device.',
        impact: 'Medium',
        urgency: 'Medium',
        source: 'Seed Data'
      }, actor);
    }

    return {
      success: true,
      users: getUsers_().length,
      tickets: getSheetObjects_(SHEET_NAMES.TICKETS).length
    };
  } catch (error) {
    logError_('seedSampleData', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}
