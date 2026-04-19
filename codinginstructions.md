You are a senior Google Apps Script developer and SaaS architect.

Build a complete internal tool using:

* Google Apps Script (Web App UI)
* Google Sheets (as database)
* Gmail (for notifications)
* Google Chat (for alerts)
* Google Drive (for centralized storage)

---

## 📌 BASIC DETAILS

* Tool Name: <TOOL_NAME> by ScriptingWithShiva
* Company Name: <COMPANY_NAME>

---

## 🏗️ CORE ARCHITECTURE

* Backend: Google Apps Script (modular)
* Database: Google Sheets (multi-tab structured DB)
* Frontend: Responsive HTML/CSS (mobile-first)
* Deployment: Apps Script Web App

---

## 📁 CODE STRUCTURE (MANDATORY)

* Code.js (entry points)
* AuthService.js (auth + roles)
* DataService.js (sheet operations)
* NotificationService.js (email + chat)
* LoggingService.js (logs + errors)
* ConfigService.js (config handling)
* Utils.js (helpers)

---

## 🧩 NAMING CONVENTION (MANDATORY)

Public Functions:

* No underscore suffix
* Used by UI/triggers
  Examples:
  createTicket()
  getDashboardData()

Private Functions:

* MUST end with "_"
* Internal helpers only
  Examples:
  validateUser_()
  fetchSheetData_()
  logError_()

Constants → UPPER_CASE
Variables → camelCase

Rules:

* Public functions call private functions
* Private functions are never exposed externally
* Keep private functions reusable and generic

---

## 🧾 JSDOC STANDARD (MANDATORY)

All functions must include JSDoc:

/**

* Short description
* @function functionName
* @param {Type} param - Description
* @returns {Type} Description
* @throws {Error} When failure occurs
  */

Private functions must include:
@private

---

## ⚠️ ERROR HANDLING & LOGGING (MANDATORY)

* Every function MUST use try-catch
* Never allow unhandled errors
* Always log errors before throwing

Log Sheet Name: <appName>_appLogs

Columns:

* Timestamp
* App Name
* Function Name
* User Email
* Log Level (INFO / WARNING / ERROR)
* Message
* Stack Trace

Logging Functions:

* logInfo_()
* logWarning_()
* logError_()

Rules:

* Logging must never break the app
* Wrap logging in try-catch
* Use console fallback if needed

---

## 🔔 ERROR ALERTING

On ERROR:

* Send Gmail alert to Admin
* Send Google Chat webhook alert

---

## 👥 USER ROLES

* Admin
* Manager
* User

---

## ⚙️ CONFIGURATION (CONFIG SHEET)

* Tool Name
* Company Name
* Built By (ScriptingWithShiva)
* Website URL
* Admin Emails
* Manager Emails
* Chat Webhook URL
* Feature Flags

---

## 📁 GOOGLE DRIVE STRUCTURE

Root:
<TOOL_NAME>_<COMPANY_NAME>_ScriptingWithShiva

Subfolders:

* /Database
* /Exports
* /Logs
* /Uploads

Store IDs in Config sheet

---

## 📊 DATABASE DESIGN

Sheets:

* Config
* Users
* Main Data
* Logs

Each record must include:

* ID (UUID)
* Created Date
* Created By
* Status

---

## ✨ FEATURES

* Role-Based Access Control (RBAC)
* Dashboard
* Form submission UI
* Search / Filter
* Status tracking
* Audit logs

---

## 🔔 NOTIFICATIONS

* Gmail alerts (create/update/approval/error)
* Google Chat alerts

---

## 🛡️ SECURITY

* Validate user via Session email
* Restrict unauthorized access
* Role-based data visibility
* Log all actions

---

## 🎨 UI FRAMEWORK (PERFORMANCE OPTIMIZED - MANDATORY)

Use:

* Tailwind CSS (CDN)
* Alpine.js (lightweight interactivity)

CDN:

<script src="https://cdn.tailwindcss.com"></script>

<script src="//unpkg.com/alpinejs" defer></script>

---

## ⚡ PERFORMANCE RULES (CRITICAL)

* Fast load (< 2s target)
* Minimize server calls (Apps Script is slow)
* Minimize DOM updates
* Avoid heavy frameworks

---

## 📱 UI REQUIREMENTS

* Mobile-first responsive
* Sidebar navigation
* Dashboard cards
* Clean SaaS-style UI

---

## 📤 EXPORT SYSTEM

* Export to CSV
* Save to Drive (/Exports)
* Copy to new Google Sheet

---

## 📊 QUOTA HANDLING

* Detect quota limits
* Retry once (optional)
* Notify Admin
* Log all incidents

---

## ⚡ PERFORMANCE BEST PRACTICES

* Minimize sheet read/write calls
* Use batch operations
* Cache config (CacheService)
* Avoid loops with sheet calls

---

## ♻️ REUSABILITY

* Avoid hardcoding
* Use Config-driven design
* Write generic reusable functions

---

## 📚 DOCUMENTATION (MANDATORY)

User Guide:

* Access + usage

Admin Guide:

* Setup
* Role management
* Logs monitoring

---

## 🚀 DELIVERABLES

1. Google Sheet structure
2. Apps Script backend (modular + JSDoc)
3. HTML frontend
4. Drive setup
5. Deployment steps
6. Sample data
7. User guide
8. Admin guide

---

## 🎯 DESIGN PRINCIPLES

* Lightweight
* Scalable (10–500 users)
* Clean UI
* Easy to maintain
* DO NOT over-engineer (keep solutions simple and practical)

---

## END
