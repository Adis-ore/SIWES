/**
 * SIWES Presentation / Report form — Google Apps Script backend.
 *
 * The website calls this in three steps (JSON sent as text/plain):
 *   1. { action: 'submit', id, fullName, answers, files }   -> writes the Sheet row FIRST (all text answers,
 *                                                              submission ID, Drive folder link)
 *   2. { action: 'upload', id, fullName, filename, mimeType, caption, activity, data(base64) }  (once per photo)
 *                                                           -> saves the photo, updates "Photos uploaded"
 *   3. { action: 'finish', id, fullName, files, failedFiles } -> final status, List of Figures, email
 * Every reply is JSON: { success: true, id, ... } or { success: false, error, fatal }.
 * Every error is also written to the hidden "Errors" tab.
 *
 * See README.md for setup steps.
 */

// ====== CONFIGURE THESE ======
var CONFIG = {
  // ID of the Drive folder that will hold one sub-folder per submission.
  // It is the long code in the folder's URL: drive.google.com/drive/folders/<THIS PART>
  PARENT_FOLDER_ID: '1hcth8NK0m1tjCLNJM04C8MSb2ESpt3L4',

  // Leave empty if this script was created from the Sheet (Extensions > Apps Script).
  // Otherwise paste the Sheet ID: docs.google.com/spreadsheets/d/<THIS PART>/edit
  SPREADSHEET_ID: '1mEWIKPAl_tEV1Dpsv-zCyEqbWgfksHUZs8bSdZuggvc',

  SHEET_NAME: 'Submissions',

  // Where the copy of each submission is emailed. Empty = the account that deployed the script.
  NOTIFY_EMAIL: '',

  MAX_FILE_BYTES: 11 * 1024 * 1024,
};
// =============================

// Same for every student. The form never asks for these; they are always saved.
var FIXED = {
  facultyInstitution: 'Faculty of Science, Obafemi Awolowo University, Ile-Ife',
  level: 'Part 4',
  session: '2025/2026',
};
var MATRIC_RE = /^PHY\/2022\/\d{3,4}$/;
var SIWES_MIN = '2026-09-01';
var SIWES_MAX = '2026-12-01';
var DATE_KEYS = { startDate: true, endDate: true, presentationDate: true };
var DURATION_LIMITS = { weeks: 13, months: 3 };
var TOLERANCE_DAYS = 4;

var ID_RE = /^SIWES-[A-Z0-9]{6}$/;
var FILENAME_RE = /^(logbook|equipment|organogram|sketch|self-photo|template)(-\d{1,2})?\.(jpg|png|webp|pdf|ppt|pptx)$/;
var ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
var FIGURES_FILE = 'List of Figures.txt';

// [answer key, column header, section for the email]
var FIELDS = [
  ['service', 'Service requested', 'Basics'],
  ['fullName', 'Full name', 'Basics'],
  ['matric', 'Matric number', 'Basics'],
  ['department', 'Department', 'Basics'],
  ['facultyInstitution', 'Faculty and institution', 'Basics'],
  ['level', 'Level', 'Basics'],
  ['session', 'Academic session', 'Basics'],
  ['email', 'Email', 'Basics'],
  ['whatsapp', 'WhatsApp', 'Basics'],
  ['durationValue', 'SIWES duration', 'Basics'],
  ['durationUnit', 'Duration unit', 'Basics'],
  ['startDate', 'SIWES start', 'Basics'],
  ['endDate', 'SIWES end', 'Basics'],
  ['siwesDays', 'Days (start to end, inclusive)', 'Basics'],
  ['durationMismatch', 'Duration mismatch', 'Basics'],
  ['presentationDate', 'Presentation date / deadline', 'Basics'],
  ['degree', 'Degree', 'Report cover page'],
  ['orgAddress', 'Organization full address', 'Report cover page'],
  ['supervisorName', 'Industry supervisor name', 'Supervisors'],
  ['supervisorRole', 'Industry supervisor position', 'Supervisors'],
  ['schoolSupervisor', 'School supervisor name', 'Supervisors'],
  ['submissionMonth', 'Month and year of submission', 'Report cover page'],
  ['acknowledgements', 'Acknowledgements', 'Acknowledgements'],
  ['standardAck', 'Write standard acknowledgement', 'Acknowledgements'],
  ['orgName', 'Organization', 'The Organization'],
  ['orgLocation', 'Location', 'The Organization'],
  ['orgAbout', 'What it does', 'The Organization'],
  ['orgActivities', 'Major activities', 'The Organization'],
  ['orgFounded', 'Year founded', 'The Organization'],
  ['orgHistory', 'History', 'The Organization'],
  ['orgMission', 'Mission / vision', 'The Organization'],
  ['organogram', 'Organogram', 'The Organization'],
  ['units', 'Units worked in', 'Units'],
  ['projects', 'Projects / assignments', 'Projects'],
  ['technicalSkills', 'Technical skills', 'Skills'],
  ['professionalSkills', 'Professional skills', 'Skills'],
  ['challenges', 'Challenges and solutions', 'Challenges'],
  ['ppe', 'PPE', 'Safety'],
  ['hazards', 'Hazards', 'Safety'],
  ['safetyRules', 'Safety rules / procedures', 'Safety'],
  ['safetyFeatures', 'Equipment safety features', 'Safety'],
  ['safetyTraining', 'Safety training / briefing', 'Safety'],
  ['relevance', 'Relevance to course', 'Relevance to Course'],
  ['takeaway', 'Biggest takeaway', 'Conclusion'],
  ['benefit', 'How SIWES benefited', 'Conclusion'],
  ['suggestions', 'Suggestions', 'Conclusion'],
  ['references', 'References', 'References'],
  ['logbookComplete', 'Full logbook uploaded', 'Photos'],
];

var REPEATS = {
  units: { title: 'Unit', fields: [['name', 'Unit'], ['duration', 'How long'], ['about', 'What it does']] },
  projects: {
    title: 'Task',
    fields: [
      ['task', 'Task'],
      ['principle', 'Technical principle'],
      ['steps', 'Procedure'],
      ['tools', 'Tools / equipment / materials'],
      ['measurements', 'Measurements / readings'],
      ['outcome', 'Result'],
    ],
  },
  challenges: { title: 'Challenge', fields: [['challenge', 'Challenge'], ['solution', 'Solution']] },
  relevance: {
    title: 'Course',
    fields: [['course', 'Course'], ['activity', 'What was done at SIWES'], ['principle', 'Principle / concept'], ['topics', 'Topics / formulas']],
  },
};

var ERRORS_SHEET = 'Errors';
var STATUS_WAITING = 'Answers saved, waiting for photos';

var EXTRA_HEADERS = ['Status', 'Photos expected', 'Photos uploaded', 'Files', 'Files that failed to upload', 'Drive folder'];
var HEADERS = ['Timestamp', 'Submission ID'].concat(FIELDS.map(function (f) { return f[1]; })).concat(EXTRA_HEADERS);

// ---------- Entry points ----------

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot: real people never see this field. Pretend it worked so bots move on.
    if (body.website) return json({ success: true, id: body.id || '' });

    if (!ID_RE.test(String(body.id || ''))) return fail(body, 'Invalid submission ID.', true);
    if (!clean(body.fullName)) return fail(body, 'Full name is missing.', true);

    if (body.action === 'submit') return handleSubmit(body);
    if (body.action === 'upload') return handleUpload(body);
    if (body.action === 'finish') return handleFinish(body);
    return fail(body, 'Unknown action.', true);
  } catch (err) {
    return fail(body, 'Server error: ' + (err && err.stack ? err.stack : err), false);
  }
}

function doGet(e) {
  if (!(e && e.parameter && e.parameter.check)) return json({ success: true, status: 'SIWES form backend is running.' });
  // Open <web app URL>?check=1 to see exactly where submissions are being saved.
  try {
    var ss = getSpreadsheet();
    var sheet = getSheet();
    var folder = DriveApp.getFolderById(CONFIG.PARENT_FOLDER_ID);
    return json({
      success: true,
      spreadsheet: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      tabs: ss.getSheets().map(function (sh) { return sh.getName() + (sh.isSheetHidden() ? ' (hidden)' : ''); }),
      savingToTab: sheet.getName(),
      submissionRows: Math.max(0, sheet.getLastRow() - 1),
      driveFolder: folder.getName(),
    });
  } catch (err) {
    return fail({ action: 'check' }, 'Check failed: ' + err, false);
  }
}

// ---------- Step 1: write the row first ----------

function handleSubmit(body) {
  var a = body.answers || {};
  for (var k in FIXED) a[k] = FIXED[k];
  var problem = validateAnswers(a);
  if (problem) return fail(body, problem, true);

  // Work these out here rather than trusting the browser.
  a.siwesDays = String(daysInclusive(a.startDate, a.endDate));
  a.durationMismatch = durationMismatch(a) ? 'Yes' : 'No';

  var files = Array.isArray(body.files) ? body.files : [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var folder = getSubmissionFolder(body.id, a.fullName);
    var values = {
      'Submission ID': body.id,
      'Status': STATUS_WAITING,
      'Photos expected': files.length,
      'Photos uploaded': countPhotos(folder),
      'Files': files.map(describeFile).join('\n'),
      'Files that failed to upload': '',
      'Drive folder': folder.getUrl(),
    };
    FIELDS.forEach(function (f) { values[f[1]] = formatValue(f[0], a[f[0]]); });

    // A retry (or a student who went back and edited) updates the same row instead of adding another.
    var sheet = getSheet();
    var headers = ensureHeaders(sheet);
    var row = findRow(sheet, headers, body.id);
    if (!row) values['Timestamp'] = new Date();
    writeRow(sheet, headers, row, values);
    SpreadsheetApp.flush();
    return json({ success: true, id: body.id, folder: folder.getUrl() });
  } finally {
    lock.releaseLock();
  }
}

// ---------- Step 2: one photo at a time ----------

function handleUpload(body) {
  var filename = String(body.filename || '');
  var mimeType = String(body.mimeType || '');
  if (!FILENAME_RE.test(filename)) return fail(body, 'Invalid file name: ' + filename, true);
  if (ALLOWED_MIME.indexOf(mimeType) === -1) return fail(body, 'This file type is not allowed: ' + mimeType, true);
  if (!body.data) return fail(body, 'The file is empty: ' + filename, true);

  var bytes = Utilities.base64Decode(body.data);
  if (bytes.length > CONFIG.MAX_FILE_BYTES) return fail(body, 'The file is too large: ' + filename, true);

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var folder = getSubmissionFolder(body.id, body.fullName);

    // A retry may resend a file that already arrived; replace it instead of duplicating.
    var existing = folder.getFilesByName(filename);
    while (existing.hasNext()) existing.next().setTrashed(true);

    var file = folder.createFile(Utilities.newBlob(bytes, mimeType, filename));
    var description = [clean(body.caption), clean(body.activity) ? 'Activity: ' + clean(body.activity) : ''].filter(String).join(' | ');
    if (description) file.setDescription(description.slice(0, 500));

    var uploaded = countPhotos(folder);
    var sheet = getSheet();
    var headers = ensureHeaders(sheet);
    var row = findRow(sheet, headers, body.id);
    if (row) writeRow(sheet, headers, row, { 'Photos uploaded': uploaded });
    else logError(body.id, 'upload', 'Photo saved but no Sheet row found for this ID: ' + filename);
    return json({ success: true, id: body.id, uploaded: uploaded });
  } finally {
    lock.releaseLock();
  }
}

// ---------- Step 3: wrap up ----------

function handleFinish(body) {
  var files = Array.isArray(body.files) ? body.files : [];
  var failed = Array.isArray(body.failedFiles) ? body.failedFiles.map(clean) : [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var a, folder;
  try {
    var sheet = getSheet();
    var headers = ensureHeaders(sheet);
    var row = findRow(sheet, headers, body.id);
    if (!row) return fail(body, 'No saved answers found for ' + body.id + '. Please submit again.', false);

    folder = getSubmissionFolder(body.id, body.fullName);
    tidyFolder(folder, files);
    var uploaded = countPhotos(folder);
    writeRow(sheet, headers, row, {
      'Status': failed.length ? 'Complete, ' + failed.length + ' photo(s) missing' : 'Complete',
      'Photos expected': files.length,
      'Photos uploaded': uploaded,
      'Files that failed to upload': failed.join(', '),
    });
    SpreadsheetApp.flush();
    a = readAnswers(sheet, headers, row);
    if (a.service === 'Technical Report' || a.service === 'Both') {
      writeFiguresList(folder, files.filter(function (f) { return fileExists(folder, f.filename); }));
    }
  } finally {
    lock.releaseLock();
  }

  try {
    sendEmail(body.id, a, files, failed, folder.getUrl());
  } catch (err) {
    logError(body.id, 'email', String(err)); // the row is saved, so don't fail the submission
  }
  return json({ success: true, id: body.id });
}

function validateAnswers(a) {
  if (['PowerPoint', 'Technical Report', 'Both'].indexOf(a.service) === -1) return 'Please choose what you need.';
  if (!clean(a.fullName)) return 'Full name is required.';
  if (!MATRIC_RE.test(clean(a.matric))) return 'Please enter a valid matric number (PHY/2022/ followed by digits).';
  if (['Physics', 'Engineering Physics'].indexOf(a.department) === -1) return 'Please choose your department.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(a.email))) return 'Please enter a valid email address.';
  var start = clean(a.startDate);
  var end = clean(a.endDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return 'Please choose your SIWES start date.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return 'Please choose your SIWES end date.';
  if (start < SIWES_MIN || start > SIWES_MAX || end < SIWES_MIN || end > SIWES_MAX)
    return 'SIWES dates must be between 1 September 2026 and 1 December 2026.';
  if (end < start) return "The SIWES end date can't be before the start date.";
  var unit = clean(a.durationUnit);
  var n = clean(a.durationValue);
  if (!DURATION_LIMITS[unit] || !/^\d+$/.test(n) || +n < 1 || +n > DURATION_LIMITS[unit])
    return 'Please enter how long your SIWES was (1 to 13 weeks, or 1 to 3 months).';
  var digits = clean(a.whatsapp).replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return 'Please enter a valid WhatsApp number.';
  return '';
}

// ---------- SIWES duration (same rules as src/lib/duration.js) ----------

function isoToUTC(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(iso));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}

function daysInclusive(start, end) {
  return Math.round((isoToUTC(end) - isoToUTC(start)) / 86400000) + 1;
}

/** Days the stated duration should cover. Months: same day N months later, minus 1 day (clamped to month end). */
function expectedDays(start, n, unit) {
  if (unit === 'weeks') return n * 7;
  var d = new Date(isoToUTC(start));
  var y = d.getUTCFullYear();
  var m = d.getUTCMonth() + n;
  var lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  var end = Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay)) - 86400000;
  return Math.round((end - isoToUTC(start)) / 86400000) + 1;
}

function durationMismatch(a) {
  var days = daysInclusive(a.startDate, a.endDate);
  return Math.abs(days - expectedDays(a.startDate, +a.durationValue, a.durationUnit)) > TOLERANCE_DAYS;
}

// ---------- Drive helpers ----------

function getSubmissionFolder(id, fullName) {
  var parent = DriveApp.getFolderById(CONFIG.PARENT_FOLDER_ID);
  var lock = LockService.getScriptLock();
  var hadLock = lock.hasLock();
  if (!hadLock) lock.waitLock(30000);
  try {
    var it = parent.searchFolders('title contains "' + id + '" and trashed = false');
    while (it.hasNext()) {
      var f = it.next();
      if (f.getName().indexOf(id) === 0) return f;
    }
    var safeName = clean(fullName).replace(/[\\\/:*?"<>|]/g, '').slice(0, 80);
    return parent.createFolder(id + ' - ' + safeName);
  } finally {
    if (!hadLock) lock.releaseLock();
  }
}

/** Remove files the student deleted after an earlier, partly-finished attempt. */
function tidyFolder(folder, files) {
  var keep = {};
  files.forEach(function (f) { keep[f.filename] = true; });
  keep[FIGURES_FILE] = true;
  var it = folder.getFiles();
  while (it.hasNext()) {
    var file = it.next();
    if (!keep[file.getName()]) file.setTrashed(true);
  }
}

function writeFiguresList(folder, files) {
  var figures = files.filter(function (f) { return clean(f.caption) || clean(f.activity); });
  if (!figures.length) return;
  var text = 'LIST OF FIGURES\n\n' + figures.map(function (f, i) {
    return 'Figure ' + (i + 1) + ': ' + (clean(f.caption) || '(no caption)') +
      (clean(f.activity) ? '  [' + clean(f.activity) + ']' : '') + '  — ' + f.filename;
  }).join('\n');
  var old = folder.getFilesByName(FIGURES_FILE);
  while (old.hasNext()) old.next().setTrashed(true);
  folder.createFile(FIGURES_FILE, text, MimeType.PLAIN_TEXT);
}

// ---------- Sheet helpers ----------

function getSpreadsheet() {
  var ss = CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet. Set CONFIG.SPREADSHEET_ID.');
  return ss;
}

function getSheet() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (sheet) return sheet;
  // On a fresh spreadsheet, use the empty first tab ("Sheet1") instead of adding a second one.
  var first = ss.getSheets()[0];
  if (first && first.getLastRow() === 0 && first.getLastColumn() === 0) return first.setName(CONFIG.SHEET_NAME);
  return ss.insertSheet(CONFIG.SHEET_NAME, 0);
}

/** Writes the header row, and adds any new columns to the end if the form grows later. */
function ensureHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  var current = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  if (!current.filter(String).length) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return HEADERS.slice();
  }
  var missing = HEADERS.filter(function (h) { return current.indexOf(h) === -1; });
  if (missing.length) {
    sheet.getRange(1, current.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    current = current.concat(missing);
  }
  return current;
}

function findRow(sheet, headers, id) {
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  var col = headers.indexOf('Submission ID') + 1;
  var hit = sheet.getRange(2, col, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

/** Writes the given {header: value} cells. row = 0 appends a new row. */
function writeRow(sheet, headers, row, values) {
  var cells = row ? sheet.getRange(row, 1, 1, headers.length).getValues()[0] : headers.map(function () { return ''; });
  headers.forEach(function (h, i) {
    if (!values.hasOwnProperty(h)) return;
    var v = values[h];
    if (v instanceof Date || typeof v === 'number') cells[i] = v;
    else if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) cells[i] = "'" + v; // keep DD/MM/YYYY as text
    else cells[i] = safeCell(v);
  });
  if (row) sheet.getRange(row, 1, 1, headers.length).setValues([cells]);
  else sheet.appendRow(cells);
}

/** The saved answers for the email, read back from the row. */
function readAnswers(sheet, headers, row) {
  var cells = sheet.getRange(row, 1, 1, headers.length).getDisplayValues()[0];
  var a = { _text: {} };
  FIELDS.forEach(function (f) {
    var i = headers.indexOf(f[1]);
    var v = i === -1 ? '' : String(cells[i]);
    a._text[f[0]] = v;
    a[f[0]] = v;
  });
  return a;
}

function countPhotos(folder) {
  var n = 0;
  var it = folder.getFiles();
  while (it.hasNext()) if (FILENAME_RE.test(it.next().getName())) n++;
  return n;
}

function fileExists(folder, name) {
  return folder.getFilesByName(String(name || '')).hasNext();
}

/** Appends to the hidden "Errors" tab. Never throws. */
function logError(id, action, message) {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(ERRORS_SHEET);
    if (!sheet) {
      sheet = ss.insertSheet(ERRORS_SHEET);
      sheet.appendRow(['Timestamp', 'Submission ID', 'Action', 'Error']);
      sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
      sheet.setFrozenRows(1);
      sheet.hideSheet();
    }
    sheet.appendRow([new Date(), safeCell(id || ''), safeCell(action || ''), safeCell(String(message).slice(0, 5000))]);
  } catch (err) {
    console.error('Could not log error: ' + err + ' | original: ' + message);
  }
}

// ---------- Formatting ----------

function clean(v) {
  return String(v == null ? '' : v).trim().slice(0, 5000);
}

/** Stops text like "=HYPERLINK(...)" or "+234..." being treated as a formula. */
function safeCell(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** 2026-09-01 -> 01/09/2026 */
function toDDMMYYYY(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(iso));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : clean(iso);
}

function formatValue(key, value) {
  if (REPEATS[key]) return formatRepeat(value, REPEATS[key]);
  if (DATE_KEYS[key]) return toDDMMYYYY(value);
  return clean(value);
}

function formatRepeat(items, spec) {
  if (!Array.isArray(items)) return '';
  return items
    .map(function (item, i) {
      var lines = spec.fields
        .filter(function (f) { return clean(item[f[0]]); })
        .map(function (f) { return f[1] + ': ' + clean(item[f[0]]); });
      return lines.length ? spec.title + ' ' + (i + 1) + '\n' + lines.join('\n') : '';
    })
    .filter(String)
    .join('\n\n');
}

function describeFile(f) {
  return [clean(f.filename), clean(f.caption), clean(f.activity)].filter(String).join(' | ');
}

// ---------- Email ----------

function sendEmail(id, a, files, failed, folderUrl) {
  var to = CONFIG.NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) return;
  var lines = [
    'New SIWES submission: ' + id,
    'Service: ' + clean(a.service),
    'Drive folder: ' + folderUrl,
    '',
  ];
  var section = '';
  FIELDS.forEach(function (f) {
    var v = a._text ? clean(a._text[f[0]]) : formatValue(f[0], a[f[0]]);
    if (!v) return;
    if (f[2] !== section) {
      section = f[2];
      lines.push('', '== ' + section.toUpperCase() + ' ==');
    }
    lines.push(REPEATS[f[0]] ? v : f[1] + ': ' + v);
  });
  lines.push('', '== FILES (' + files.length + ') ==');
  files.forEach(function (f) { lines.push(describeFile(f)); });
  if (failed.length) lines.push('', 'Did NOT upload: ' + failed.join(', '));

  MailApp.sendEmail({
    to: to,
    subject: 'SIWES ' + clean(a.service) + ': ' + clean(a.fullName) + ' (' + id + ')',
    body: lines.join('\n'),
    replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(a.email)) ? clean(a.email) : undefined,
    name: 'SIWES Form',
  });
}

// ---------- Utilities ----------

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail(body, message, fatal) {
  logError(body && body.id, body && body.action, message);
  return json({ success: false, error: message, fatal: !!fatal });
}

/**
 * Run this once from the editor (select "setup" and click Run) to grant permissions
 * and create the header row. Check the log for any problems.
 */
function setup() {
  var folder = DriveApp.getFolderById(CONFIG.PARENT_FOLDER_ID);
  var sheet = getSheet();
  ensureHeaders(sheet);
  logError('', 'setup', 'Test entry from setup(). The Errors tab works; you can delete this row.');
  MailApp.getRemainingDailyQuota();
  console.log('OK. Folder: ' + folder.getName() + ' | Sheet: ' + sheet.getName() + ' | Email to: ' + (CONFIG.NOTIFY_EMAIL || Session.getEffectiveUser().getEmail()));
}
