/**
 * SIWES Presentation / Report form — Google Apps Script backend.
 *
 * Receives two kinds of POST requests from the website (JSON sent as text/plain):
 *   { action: 'upload', id, fullName, filename, mimeType, caption, activity, data(base64), website }
 *   { action: 'submit', id, fullName, answers, files, failedFiles, website }
 * and always answers with JSON: { success: true, id } or { success: false, error, fatal }.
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

var EXTRA_HEADERS = ['Files', 'Files that failed to upload', 'Drive folder'];
var HEADERS = ['Timestamp', 'Submission ID'].concat(FIELDS.map(function (f) { return f[1]; })).concat(EXTRA_HEADERS);

// ---------- Entry points ----------

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot: real people never see this field. Pretend it worked so bots move on.
    if (body.website) return json({ success: true, id: body.id || '' });

    if (!ID_RE.test(String(body.id || ''))) return fail('Invalid submission ID.', true);
    if (!clean(body.fullName)) return fail('Full name is missing.', true);

    if (body.action === 'upload') return handleUpload(body);
    if (body.action === 'submit') return handleSubmit(body);
    return fail('Unknown action.', true);
  } catch (err) {
    console.error(err);
    return fail('Server error: ' + (err && err.message ? err.message : err), false);
  }
}

function doGet() {
  return json({ success: true, status: 'SIWES form backend is running.' });
}

// ---------- Upload one file ----------

function handleUpload(body) {
  var filename = String(body.filename || '');
  var mimeType = String(body.mimeType || '');
  if (!FILENAME_RE.test(filename)) return fail('Invalid file name.', true);
  if (ALLOWED_MIME.indexOf(mimeType) === -1) return fail('This file type is not allowed.', true);
  if (!body.data) return fail('The file is empty.', true);

  var bytes = Utilities.base64Decode(body.data);
  if (bytes.length > CONFIG.MAX_FILE_BYTES) return fail('The file is too large.', true);

  var folder = getSubmissionFolder(body.id, body.fullName);

  // A retry may resend a file that already arrived; replace it instead of duplicating.
  var existing = folder.getFilesByName(filename);
  while (existing.hasNext()) existing.next().setTrashed(true);

  var file = folder.createFile(Utilities.newBlob(bytes, mimeType, filename));
  var description = [clean(body.caption), clean(body.activity) ? 'Activity: ' + clean(body.activity) : ''].filter(String).join(' | ');
  if (description) file.setDescription(description.slice(0, 500));

  return json({ success: true, id: body.id });
}

// ---------- Save the answers ----------

function handleSubmit(body) {
  var a = body.answers || {};
  for (var k in FIXED) a[k] = FIXED[k];
  var problem = validateAnswers(a);
  if (problem) return fail(problem, true);

  // Work these out here rather than trusting the browser.
  a.siwesDays = String(daysInclusive(a.startDate, a.endDate));
  a.durationMismatch = durationMismatch(a) ? 'Yes' : 'No';

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = getSheet();
    var headers = ensureHeaders(sheet);

    // Already saved (the first response was lost on a bad connection)? Don't add it twice.
    var found = sheet.getRange(1, headers.indexOf('Submission ID') + 1, Math.max(sheet.getLastRow(), 1), 1)
      .createTextFinder(body.id).matchEntireCell(true).findNext();
    if (found) return json({ success: true, id: body.id });

    var folder = getSubmissionFolder(body.id, a.fullName);
    var files = Array.isArray(body.files) ? body.files : [];
    var failed = Array.isArray(body.failedFiles) ? body.failedFiles.map(clean) : [];
    tidyFolder(folder, files);
    var isReport = a.service === 'Technical Report' || a.service === 'Both';
    if (isReport) writeFiguresList(folder, files);

    var values = { 'Timestamp': new Date(), 'Submission ID': body.id };
    FIELDS.forEach(function (f) { values[f[1]] = formatValue(f[0], a[f[0]]); });
    values['Files'] = files.map(describeFile).join('\n');
    values['Files that failed to upload'] = failed.join(', ');
    values['Drive folder'] = folder.getUrl();

    var row = headers.map(function (h) {
      var v = values.hasOwnProperty(h) ? values[h] : '';
      if (v instanceof Date) return v;
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return "'" + v; // keep DD/MM/YYYY as text
      return safeCell(v);
    });
    sheet.appendRow(row);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  try {
    sendEmail(body.id, a, files, failed, folder.getUrl());
  } catch (err) {
    console.error('Email failed: ' + err); // the row is saved, so don't fail the submission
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

function getSheet() {
  var ss = CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet. Set CONFIG.SPREADSHEET_ID.');
  return ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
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
    var v = formatValue(f[0], a[f[0]]);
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

function fail(message, fatal) {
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
  MailApp.getRemainingDailyQuota();
  console.log('OK. Folder: ' + folder.getName() + ' | Sheet: ' + sheet.getName() + ' | Email to: ' + (CONFIG.NOTIFY_EMAIL || Session.getEffectiveUser().getEmail()));
}
