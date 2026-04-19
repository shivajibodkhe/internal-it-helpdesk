/**
 * Uses Gemini to calculate ticket priority, with fallback heuristics.
 *
 * @function analyzeTicketPriority_
 * @param {Object} ticket - Normalized ticket payload.
 * @returns {Object} Priority analysis result.
 * @throws {Error} When fallback analysis also fails.
 * @private
 */
function analyzeTicketPriority_(ticket) {
  try {
    const config = getConfigValues_();
    if (!config.FEATURE_FLAGS.enableGeminiPriority || !config.GEMINI_API_KEY) {
      return calculateFallbackPriority_(ticket);
    }

    const payload = {
      system_instruction: {
        parts: [{
          text: 'You triage internal IT support tickets. Return JSON only.'
        }]
      },
      contents: [{
        parts: [{
          text: buildPriorityPrompt_(ticket)
        }]
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    };

    const response = runQuotaAware_('Gemini priority analysis', function() {
      return callGeminiApi_(config.GEMINI_MODEL, config.GEMINI_API_KEY, payload);
    });

    const text = extractGeminiText_(response);
    const parsed = JSON.parse(text);
    const priority = PRIORITY_OPTIONS.indexOf(parsed.priority) !== -1
      ? parsed.priority
      : calculateFallbackPriority_(ticket).priority;

    return {
      priority: priority,
      confidence: parsed.confidence || 'medium',
      reason: parsed.reason || 'Auto-prioritized by Gemini.',
      source: 'Gemini'
    };
  } catch (error) {
    logWarning_('analyzeTicketPriority_', 'Gemini prioritization failed, using fallback.', {
      userEmail: getSafeUserEmail_(),
      details: error.message || String(error)
    });
    return calculateFallbackPriority_(ticket);
  }
}

/**
 * Calls the Gemini REST API via UrlFetchApp.
 *
 * @function callGeminiApi_
 * @param {string} model - Gemini model code.
 * @param {string} apiKey - Gemini API key.
 * @param {Object} payload - Request payload.
 * @returns {Object} Parsed API response.
 * @throws {Error} When the API request fails.
 * @private
 */
function callGeminiApi_(model, apiKey, payload) {
  try {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
    const response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'x-goog-api-key': apiKey
      },
      muteHttpExceptions: true,
      payload: JSON.stringify(payload)
    });

    const statusCode = response.getResponseCode();
    const body = response.getContentText();
    if (statusCode < 200 || statusCode >= 300) {
      throw new Error('Gemini API error ' + statusCode + ': ' + body);
    }

    return JSON.parse(body);
  } catch (error) {
    logError_('callGeminiApi_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Extracts response text from the Gemini response object.
 *
 * @function extractGeminiText_
 * @param {Object} response - Gemini API response.
 * @returns {string} Response text.
 * @throws {Error} When no text candidate is present.
 * @private
 */
function extractGeminiText_(response) {
  try {
    const candidate = response &&
      response.candidates &&
      response.candidates[0] &&
      response.candidates[0].content &&
      response.candidates[0].content.parts &&
      response.candidates[0].content.parts[0];

    if (!candidate || !candidate.text) {
      throw new Error('Gemini response did not include text output.');
    }

    return candidate.text;
  } catch (error) {
    logError_('extractGeminiText_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Builds the prompt used for Gemini ticket prioritization.
 *
 * @function buildPriorityPrompt_
 * @param {Object} ticket - Normalized ticket payload.
 * @returns {string} Prompt text.
 * @throws {Error} When prompt construction fails.
 * @private
 */
function buildPriorityPrompt_(ticket) {
  try {
    return [
      'Classify this internal IT helpdesk ticket priority as one of: Low, Medium, High, Critical.',
      'Use business impact, urgency, security risk, and number of users affected.',
      'Return strict JSON: {"priority":"", "confidence":"low|medium|high", "reason":""}.',
      'Ticket details:',
      JSON.stringify(ticket)
    ].join('\n');
  } catch (error) {
    logError_('buildPriorityPrompt_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Calculates a fallback priority matrix without Gemini.
 *
 * @function calculateFallbackPriority_
 * @param {Object} ticket - Normalized ticket payload.
 * @returns {Object} Fallback analysis result.
 * @throws {Error} When fallback logic fails.
 * @private
 */
function calculateFallbackPriority_(ticket) {
  try {
    const impactScore = scoreLevel_(ticket.impact);
    const urgencyScore = scoreLevel_(ticket.urgency);
    const securityBoost = /security|breach|phishing|locked out|vpn down|network down/i.test(ticket.description + ' ' + ticket.subject)
      ? 1
      : 0;
    const totalScore = impactScore + urgencyScore + securityBoost;

    let priority = 'Medium';
    if (totalScore >= 7) {
      priority = 'Critical';
    } else if (totalScore >= 5) {
      priority = 'High';
    } else if (totalScore <= 2) {
      priority = 'Low';
    }

    return {
      priority: priority,
      confidence: 'medium',
      reason: 'Fallback matrix based on impact, urgency, and security keywords.',
      source: 'Fallback'
    };
  } catch (error) {
    logError_('calculateFallbackPriority_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}

/**
 * Scores a qualitative impact or urgency level.
 *
 * @function scoreLevel_
 * @param {string} level - Raw level string.
 * @returns {number} Numeric score.
 * @throws {Error} When scoring fails.
 * @private
 */
function scoreLevel_(level) {
  try {
    const normalized = String(level || '').toLowerCase();
    if (normalized === 'critical') {
      return 4;
    }
    if (normalized === 'high') {
      return 3;
    }
    if (normalized === 'medium') {
      return 2;
    }
    return 1;
  } catch (error) {
    logError_('scoreLevel_', error, { userEmail: getSafeUserEmail_() });
    throw error;
  }
}
