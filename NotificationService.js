/**
 * Sends notifications after a ticket is created.
 *
 * @function sendTicketCreatedNotifications_
 * @param {Object} ticket - Created ticket.
 * @param {Object} actor - Acting user context.
 * @returns {void} No return value.
 * @throws {Error} When notification dispatch fails.
 * @private
 */
function sendTicketCreatedNotifications_(ticket, actor) {
  try {
    const config = getConfigValues_();
    const recipients = uniqueEmails_([
      ticket['Requester Email'],
      ticket['Assigned To']
    ].concat(parseEmailList_(config.IT_QUEUE_EMAILS)));

    const subject = '[' + ticket['Ticket ID'] + '] New IT Ticket - ' + ticket.Subject;
    const htmlBody = buildTicketEmailHtml_(
      'A new ticket has been created.',
      ticket,
      actor,
      ''
    );
    const textBody = [
      'A new ticket has been created.',
      'Ticket: ' + ticket['Ticket ID'],
      'Subject: ' + ticket.Subject,
      'Priority: ' + ticket.Priority,
      'Assigned To: ' + (ticket['Assigned To'] || 'Unassigned'),
      'Status: ' + ticket.Status
    ].join('\n');

    if (config.FEATURE_FLAGS.enableEmailAlerts) {
      sendEmailMessage_(recipients, subject, textBody, htmlBody);
    }

    if (config.FEATURE_FLAGS.enableChatAlerts) {
      sendChatMessage_('New IT Ticket', [
        ticket['Ticket ID'] + ' | ' + ticket.Priority + ' | ' + ticket.Subject,
        'Assigned to: ' + (ticket['Assigned To'] || 'Unassigned'),
        'Raised by: ' + ticket['Requester Name'] + ' (' + ticket['Requester Email'] + ')'
      ]);
    }
  } catch (error) {
    logError_('sendTicketCreatedNotifications_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Sends notifications after a ticket update.
 *
 * @function sendTicketUpdatedNotifications_
 * @param {Object} previousTicket - Previous ticket state.
 * @param {Object} updatedTicket - Updated ticket state.
 * @param {Object} actor - Acting user context.
 * @returns {void} No return value.
 * @throws {Error} When notification dispatch fails.
 * @private
 */
function sendTicketUpdatedNotifications_(previousTicket, updatedTicket, actor) {
  try {
    const config = getConfigValues_();
    const recipients = uniqueEmails_([
      updatedTicket['Requester Email'],
      updatedTicket['Assigned To'],
      previousTicket['Assigned To']
    ].concat(parseEmailList_(config.IT_QUEUE_EMAILS)));

    const subject = '[' + updatedTicket['Ticket ID'] + '] Status Updated - ' + updatedTicket.Status;
    const changeSummary = 'Status changed from ' + previousTicket.Status + ' to ' + updatedTicket.Status + '.';
    const htmlBody = buildTicketEmailHtml_(changeSummary, updatedTicket, actor, updatedTicket.updateNotes || '');
    const textBody = [
      changeSummary,
      'Ticket: ' + updatedTicket['Ticket ID'],
      'Subject: ' + updatedTicket.Subject,
      'Priority: ' + updatedTicket.Priority,
      'Assigned To: ' + (updatedTicket['Assigned To'] || 'Unassigned')
    ].join('\n');

    if (config.FEATURE_FLAGS.enableEmailAlerts) {
      sendEmailMessage_(recipients, subject, textBody, htmlBody);
    }

    if (config.FEATURE_FLAGS.enableChatAlerts) {
      sendChatMessage_('IT Ticket Updated', [
        updatedTicket['Ticket ID'] + ' is now ' + updatedTicket.Status,
        'Priority: ' + updatedTicket.Priority,
        'Assigned to: ' + (updatedTicket['Assigned To'] || 'Unassigned')
      ]);
    }
  } catch (error) {
    logError_('sendTicketUpdatedNotifications_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Sends an error alert to admins and Chat.
 *
 * @function notifyErrorAlert_
 * @param {string} functionName - Failing function name.
 * @param {Error} error - Error object.
 * @param {string} userEmail - User email context.
 * @returns {void} No return value.
 * @throws {Error} When alerting fails unexpectedly.
 * @private
 */
function notifyErrorAlert_(functionName, error, userEmail) {
  try {
    const config = safeGetConfigForLogs_();
    const adminEmails = parseEmailList_(config.ADMIN_EMAILS);
    const subject = '[ERROR] ' + (config.TOOL_NAME || APP_DEFAULTS.TOOL_NAME) + ' - ' + functionName;
    const textBody = [
      'Function: ' + functionName,
      'User: ' + userEmail,
      'Message: ' + (error.message || String(error)),
      'Stack:',
      error.stack || 'No stack trace'
    ].join('\n');

    if (adminEmails.length) {
      try {
        GmailApp.sendEmail(adminEmails.join(','), subject, textBody);
      } catch (emailError) {
        console.error('notifyErrorAlert_ email failed', emailError);
      }
    }

    if (config.CHAT_WEBHOOK_URL) {
      try {
        UrlFetchApp.fetch(config.CHAT_WEBHOOK_URL, {
          method: 'post',
          contentType: 'application/json',
          muteHttpExceptions: true,
          payload: JSON.stringify({
            text: subject + '\n' + textBody
          })
        });
      } catch (chatError) {
        console.error('notifyErrorAlert_ chat failed', chatError);
      }
    }
  } catch (caughtError) {
    console.error('notifyErrorAlert_ failed', caughtError);
  }
}

/**
 * Sends an email with both text and HTML bodies.
 *
 * @function sendEmailMessage_
 * @param {string[]} recipients - Recipient list.
 * @param {string} subject - Email subject.
 * @param {string} body - Plain text body.
 * @param {string} htmlBody - HTML body.
 * @returns {void} No return value.
 * @throws {Error} When email send fails.
 * @private
 */
function sendEmailMessage_(recipients, subject, body, htmlBody) {
  try {
    const cleanRecipients = uniqueEmails_(recipients);
    if (!cleanRecipients.length) {
      return;
    }

    runQuotaAware_('Email notification', function() {
      GmailApp.sendEmail(cleanRecipients.join(','), subject, body, {
        htmlBody: htmlBody,
        name: getConfigValue_('TOOL_NAME') || APP_DEFAULTS.TOOL_NAME
      });
    });
  } catch (error) {
    logError_('sendEmailMessage_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Sends a message to a Google Chat incoming webhook.
 *
 * @function sendChatMessage_
 * @param {string} title - Chat card title.
 * @param {string[]} lines - Body lines.
 * @returns {void} No return value.
 * @throws {Error} When chat delivery fails.
 * @private
 */
function sendChatMessage_(title, lines) {
  try {
    const webhookUrl = getConfigValue_('CHAT_WEBHOOK_URL');
    if (!webhookUrl) {
      return;
    }

    runQuotaAware_('Chat notification', function() {
      UrlFetchApp.fetch(webhookUrl, {
        method: 'post',
        contentType: 'application/json',
        muteHttpExceptions: true,
        payload: JSON.stringify({
          text: ['*' + title + '*'].concat(lines || []).join('\n')
        })
      });
    });
  } catch (error) {
    logError_('sendChatMessage_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Builds the HTML body for ticket notifications.
 *
 * @function buildTicketEmailHtml_
 * @param {string} intro - Intro copy.
 * @param {Object} ticket - Ticket data.
 * @param {Object} actor - Acting user.
 * @param {string} notes - Optional notes.
 * @returns {string} HTML email body.
 * @throws {Error} When email HTML cannot be built.
 * @private
 */
function buildTicketEmailHtml_(intro, ticket, actor, notes) {
  try {
    const webAppUrl = getConfigValue_('WEB_APP_URL');
    const detailLink = webAppUrl ? '<p><a href="' + webAppUrl + '" style="color:#0f766e;">Open Helpdesk</a></p>' : '';

    return [
      '<div style="font-family:Arial,sans-serif;color:#0f172a;">',
      '<h2 style="margin:0 0 12px;">' + (getConfigValue_('TOOL_NAME') || APP_DEFAULTS.TOOL_NAME) + '</h2>',
      '<p>' + intro + '</p>',
      '<table cellpadding="8" cellspacing="0" style="border-collapse:collapse;">',
      '<tr><td><strong>Ticket</strong></td><td>' + ticket['Ticket ID'] + '</td></tr>',
      '<tr><td><strong>Subject</strong></td><td>' + ticket.Subject + '</td></tr>',
      '<tr><td><strong>Priority</strong></td><td>' + ticket.Priority + '</td></tr>',
      '<tr><td><strong>Status</strong></td><td>' + ticket.Status + '</td></tr>',
      '<tr><td><strong>Assigned To</strong></td><td>' + (ticket['Assigned To'] || 'Unassigned') + '</td></tr>',
      '<tr><td><strong>Updated By</strong></td><td>' + actor.email + '</td></tr>',
      notes ? '<tr><td><strong>Notes</strong></td><td>' + notes + '</td></tr>' : '',
      '</table>',
      detailLink,
      '</div>'
    ].join('');
  } catch (error) {
    logError_('buildTicketEmailHtml_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Removes blanks and duplicates from an email list.
 *
 * @function uniqueEmails_
 * @param {string[]} emails - Email list.
 * @returns {string[]} Unique email list.
 * @throws {Error} When normalization fails.
 * @private
 */
function uniqueEmails_(emails) {
  try {
    const seen = {};
    return (emails || []).filter((email) => {
      const normalized = String(email || '').trim().toLowerCase();
      if (!normalized || seen[normalized]) {
        return false;
      }
      seen[normalized] = true;
      return true;
    });
  } catch (error) {
    logError_('uniqueEmails_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}
