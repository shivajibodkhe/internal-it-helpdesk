/**
 * Returns the current signed-in user context and role.
 *
 * @function getCurrentUserContext
 * @returns {Object} Current user context.
 * @throws {Error} When the user context cannot be resolved.
 */
function getCurrentUserContext() {
  try {
    const email = getSafeUserEmail_();
    const config = getConfigValues_();
    const users = getUsers_();
    const matchedUser = users.find((user) => String(user['User Email']).toLowerCase() === email.toLowerCase());
    const role = matchedUser
      ? matchedUser.Role
      : resolveRoleFromConfig_(email, config);

    const userContext = {
      email: email,
      name: matchedUser ? matchedUser['Full Name'] : email,
      role: role,
      department: matchedUser ? matchedUser.Department : '',
      team: matchedUser ? matchedUser.Team : '',
      isActive: matchedUser ? toBoolean_(matchedUser['Is Active']) : true,
      canManage: ['Admin', 'Manager'].indexOf(role) !== -1
    };

    if (!email || email === 'unknown-user') {
      throw new Error('Active user email is not available. Deploy this as an internal Workspace app.');
    }

    return userContext;
  } catch (error) {
    logError_('getCurrentUserContext', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Ensures the current user is allowed to perform an action.
 *
 * @function assertAuthorizedRole_
 * @param {string[]} allowedRoles - Roles allowed for the action.
 * @returns {Object} User context.
 * @throws {Error} When the user is unauthorized.
 * @private
 */
function assertAuthorizedRole_(allowedRoles) {
  try {
    const userContext = getCurrentUserContext();
    if ((allowedRoles || []).indexOf(userContext.role) === -1) {
      throw new Error('You are not authorized to perform this action.');
    }
    return userContext;
  } catch (error) {
    logError_('assertAuthorizedRole_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Filters tickets based on the viewer role and email.
 *
 * @function filterTicketsForUser_
 * @param {Object[]} tickets - Ticket objects.
 * @param {Object} userContext - User context.
 * @returns {Object[]} Tickets visible to the user.
 * @throws {Error} When filtering fails.
 * @private
 */
function filterTicketsForUser_(tickets, userContext) {
  try {
    if (['Admin', 'Manager'].indexOf(userContext.role) !== -1) {
      return tickets;
    }

    return (tickets || []).filter((ticket) => {
      const requesterEmail = String(ticket['Requester Email'] || '').toLowerCase();
      const createdBy = String(ticket['Created By'] || '').toLowerCase();
      const assignedTo = String(ticket['Assigned To'] || '').toLowerCase();
      const userEmail = String(userContext.email || '').toLowerCase();
      return requesterEmail === userEmail || createdBy === userEmail || assignedTo === userEmail;
    });
  } catch (error) {
    logError_('filterTicketsForUser_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Resolves a user role using config lists when the Users sheet does not match.
 *
 * @function resolveRoleFromConfig_
 * @param {string} email - Email to resolve.
 * @param {Object} config - App config.
 * @returns {string} Matching role.
 * @throws {Error} When role resolution fails.
 * @private
 */
function resolveRoleFromConfig_(email, config) {
  try {
    const adminEmails = parseEmailList_(config.ADMIN_EMAILS);
    const managerEmails = parseEmailList_(config.MANAGER_EMAILS);
    const normalizedEmail = String(email || '').toLowerCase();

    if (adminEmails.map((value) => value.toLowerCase()).indexOf(normalizedEmail) !== -1) {
      return 'Admin';
    }

    if (managerEmails.map((value) => value.toLowerCase()).indexOf(normalizedEmail) !== -1) {
      return 'Manager';
    }

    return 'User';
  } catch (error) {
    logError_('resolveRoleFromConfig_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}
