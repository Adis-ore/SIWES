// Single source of truth for every step and field in the form.
// Field `name`s must match the keys used in apps-script/Code.gs.
//
// Visibility:
//   show: 'report'  -> only when the student picks Technical Report or Both
//   show: 'pptOnly' -> only when the student picks PowerPoint (or hasn't picked yet)
//   reportLabel / reportHint -> wording used in report mode

import { checkDuration } from '../lib/duration.js'

export const SERVICES = ['PowerPoint', 'Technical Report', 'Both']

// Same for every student: never asked, always saved.
export const FIXED = {
  facultyInstitution: 'Faculty of Science, Obafemi Awolowo University, Ile-Ife',
  level: 'Part 4',
  session: '2025/2026',
}
export const FIXED_LINE = `${FIXED.facultyInstitution} | ${FIXED.level} | ${FIXED.session}`

// SIWES dates must fall in this window (inclusive).
export const SIWES_MIN = '2026-09-01'
export const SIWES_MAX = '2026-12-01'

export const MATRIC_PREFIX = 'PHY/2022/'
/** Digits typed by the student -> full matric number, e.g. "16" -> "PHY/2022/016". */
// Degree follows the department; never asked, always sent.
export const DEGREE_BY_DEPARTMENT = { Physics: 'B.Sc. Physics', 'Engineering Physics': 'B.Sc. Engineering Physics' }

/** Nigerian WhatsApp number -> "+234XXXXXXXXXX", or '' if it isn't one.
 *  Accepts 080/081/070/090/091 + 8 digits, or +234 + 10 digits (spaces, dashes and brackets ignored). */
export function normalizeNigerianPhone(value) {
  const v = String(value ?? '').replace(/[\s\-().]/g, '')
  if (/^0(80|81|70|90|91)\d{8}$/.test(v)) return '+234' + v.slice(1)
  if (/^\+234\d{10}$/.test(v)) return v
  return ''
}

/** "2026-09-01" -> "01/09/2026" */
export const toDDMMYYYY = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '').trim()
}

export const fullMatric = (digits) => {
  const d = String(digits ?? '').trim()
  return /^\d{1,4}$/.test(d) ? MATRIC_PREFIX + d.padStart(3, '0') : ''
}
export const isReportMode = (answers) => answers.service === 'Technical Report' || answers.service === 'Both'
export const isVisible = (item, report) => !item.show || (item.show === 'report' ? report : !report)
export const labelOf = (item, report) => (report && item.reportLabel) || item.label
export const hintOf = (item, report) => (report && item.reportHint) || item.hint

export const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB, checked before compression
export const maxFiles = (report) => (report ? 60 : 25) // a full logbook needs more room

export const STEPS = [
  {
    id: 'basics',
    title: 'Basics',
    intro: "Let's start with you.",
    items: [
      { kind: 'fixed', label: 'Filled in for you', text: FIXED_LINE },
      {
        name: 'service',
        label: 'What do you need?',
        type: 'choice',
        required: true,
        options: SERVICES,
        hint: 'You can change this later.',
        optionDetails: {
          PowerPoint: { icon: 'slides', desc: 'Slides for your 5 to 10 minute presentation' },
          'Technical Report': { icon: 'report', desc: 'A written SIWES report, ready to submit' },
          Both: { icon: 'both', desc: 'Presentation slides and the written report' },
        },
      },
      { name: 'fullName', label: 'Full name', required: true, autoComplete: 'name', hint: 'As it should appear on your title slide or cover page.' },
      { name: 'matric', label: 'Matric number', type: 'matric', required: true, prefix: MATRIC_PREFIX, inputMode: 'numeric', hint: 'Type only the last digits, e.g. 16 for PHY/2022/016.' },
      {
        name: 'department',
        label: 'Department',
        type: 'select',
        required: true,
        options: ['Physics', 'Engineering Physics'],
        preview: (v) => DEGREE_BY_DEPARTMENT[v] && `Degree: ${DEGREE_BY_DEPARTMENT[v]}`,
      },
      { name: 'email', label: 'Email address', type: 'email', required: true, autoComplete: 'email', inputMode: 'email' },
      { name: 'whatsapp', label: 'WhatsApp number', type: 'tel', required: true, autoComplete: 'tel', inputMode: 'tel', hint: "A Nigerian number. I'll use this to reach you. e.g. 0803 123 4567",
        preview: (v) => normalizeNigerianPhone(v) && `Saved as ${normalizeNigerianPhone(v)}`,
      },
      {
        kind: 'duration',
        names: ['durationValue', 'durationUnit'],
        label: 'How long was your SIWES?',
        required: true,
        hint: 'Weeks (1 to 13) or months (1 to 3). We use this to check your dates.',
      },
      { name: 'startDate', label: 'SIWES start date', type: 'date', required: true, half: true, min: SIWES_MIN, max: SIWES_MAX, hint: 'Between 1 Sep and 1 Dec 2026.' },
      { name: 'endDate', label: 'SIWES end date', type: 'date', required: true, half: true, min: SIWES_MIN, max: SIWES_MAX, minFrom: 'startDate', hint: 'Not before your start date.' },
      { kind: 'dateCheck', name: 'datesConfirmed', label: 'These dates are correct' },
      { name: 'presentationDate', label: 'Presentation date or deadline', type: 'date', hint: 'When do you need it by?' },

      { kind: 'heading', show: 'report', label: 'Report cover page', hint: 'These go on the cover and title pages of your report.' },
      { name: 'orgAddress', show: 'report', label: "Organization's full address", type: 'textarea', rows: 2 },
      { name: 'supervisorName', show: 'report', label: 'Industry-based supervisor: name', required: true },
      { name: 'supervisorRole', show: 'report', label: 'Industry-based supervisor: position', hint: 'e.g. Senior Technician' },
      { name: 'schoolSupervisor', show: 'report', label: 'Institution-based (school) supervisor: name' },
      { name: 'submissionMonth', show: 'report', label: 'Month and year of submission', hint: 'e.g. March 2026' },
    ],
  },
  {
    id: 'acknowledgements',
    show: 'report',
    title: 'Acknowledgements',
    intro: 'Who would you like to thank in your report?',
    items: [
      {
        name: 'acknowledgements',
        label: 'Names and roles of people and organizations to thank',
        type: 'textarea',
        rows: 5,
        hint: 'Supervisors, staff, family, friends. One per line.',
        placeholder: 'Engr. A. Bello – industry supervisor\nDr. (Mrs.) O. Adeyemi – school supervisor\nMy parents',
      },
      { name: 'standardAck', label: 'Write a standard acknowledgement for me', type: 'checkbox' },
    ],
  },
  {
    id: 'organization',
    title: 'The Organization',
    intro: 'Tell me about the place where you did your SIWES.',
    items: [
      { name: 'orgName', label: 'Name of the organization' },
      { name: 'orgLocation', label: 'Location', hint: 'Town or city.' },
      { name: 'orgAbout', label: 'What does it do?', type: 'textarea', hint: 'One or two sentences is fine.' },
      { name: 'orgActivities', label: 'Its major activities', type: 'textarea', hint: 'List them, one per line.' },
      { name: 'orgFounded', show: 'report', label: 'Year founded', inputMode: 'numeric', hint: 'e.g. 1998' },
      { name: 'orgHistory', show: 'report', label: 'Brief history', type: 'textarea', rows: 4 },
      { name: 'orgMission', show: 'report', label: 'Mission or vision', type: 'textarea' },
      {
        name: 'organogram',
        label: 'Organogram',
        type: 'textarea',
        rows: 4,
        hint: 'Who heads the organization, and who reports to whom, down to your unit. Or skip this and upload a photo in the Photos step.',
        reportHint: 'Who heads the organization, and who reports to whom, down to your unit.',
        placeholder: 'Managing Director → Head of Engineering → Maintenance Supervisor → My unit',
      },
      { kind: 'upload', group: 'organogram', show: 'report', label: 'Organogram photo (strongly encouraged)', hint: 'A clear photo of the chart, if the organization has one.' },
    ],
  },
  {
    id: 'units',
    title: 'Units You Worked In',
    intro: 'Add each unit or department you worked in.',
    items: [
      {
        kind: 'repeat',
        name: 'units',
        itemTitle: 'Unit',
        addLabel: 'Add another unit',
        max: 8,
        fields: [
          { name: 'name', label: 'Unit or department name' },
          { name: 'duration', label: 'How long you were there', hint: 'e.g. 2 months' },
          { name: 'about', label: 'What the unit does', type: 'textarea' },
        ],
      },
      // In report mode these are asked on the cover-page part of Basics instead.
      { name: 'supervisorName', show: 'pptOnly', label: "Industry supervisor's name", required: true },
      { name: 'supervisorRole', show: 'pptOnly', label: "Supervisor's role or title", hint: 'e.g. Senior Technician' },
    ],
  },
  {
    id: 'projects',
    title: 'Projects or Assignments',
    intro: 'Describe up to 4 tasks you worked on.',
    items: [
      {
        kind: 'repeat',
        name: 'projects',
        itemTitle: 'Task',
        addLabel: 'Add another task',
        max: 4,
        fields: [
          { name: 'task', label: 'What was the task?', type: 'textarea' },
          { name: 'principle', show: 'report', label: 'Technical principle behind the task', type: 'textarea', hint: 'In plain words, e.g. "series connection adds voltages".' },
          {
            name: 'steps',
            label: 'How did you do it? (step by step)',
            reportLabel: 'Procedure (numbered steps)',
            type: 'textarea',
            rows: 5,
            placeholder: '1. …\n2. …\n3. …',
          },
          {
            name: 'tools',
            label: 'Tools, equipment or software used',
            reportLabel: 'Equipment and materials list',
            type: 'textarea',
            hint: 'Add names and ratings if you know them, e.g. "Digital multimeter (Fluke 117)", "5 kVA generator".',
            reportHint: 'One per line, with ratings or models, e.g. "Digital multimeter (Fluke 117)", "2.5 mm² copper cable".',
          },
          { name: 'measurements', show: 'report', label: 'Measurements, readings or calculations (if any)', type: 'textarea', hint: 'e.g. "Measured 228 V across the terminals".' },
          { name: 'outcome', label: 'Result or outcome', type: 'textarea' },
          { kind: 'upload', group: 'sketch', show: 'report', label: 'Sketch or diagram (optional)', hint: 'A photo of a hand-drawn sketch is fine.' },
        ],
      },
    ],
  },
  {
    id: 'skills',
    title: 'Skills and Knowledge Gained',
    items: [
      { name: 'technicalSkills', label: 'Technical or practical skills', type: 'textarea', hint: 'e.g. soldering, wiring, using an oscilloscope, data analysis.' },
      { name: 'professionalSkills', label: 'Professional skills', type: 'textarea', hint: 'e.g. teamwork, punctuality, report writing, communication.' },
    ],
  },
  {
    id: 'challenges',
    title: 'Challenges and Solutions',
    intro: 'Up to 3 challenges you faced, and how they were solved.',
    items: [
      {
        kind: 'repeat',
        name: 'challenges',
        itemTitle: 'Challenge',
        addLabel: 'Add another challenge',
        max: 3,
        fields: [
          { name: 'challenge', label: 'The challenge', type: 'textarea' },
          { name: 'solution', label: 'How it was solved', type: 'textarea' },
        ],
      },
    ],
  },
  {
    id: 'safety',
    title: 'Safety Practices',
    items: [
      { name: 'ppe', label: 'Protective gear (PPE) worn or seen', type: 'textarea', hint: 'e.g. safety boots, helmet, gloves, goggles, lab coat.' },
      { name: 'hazards', label: 'Hazards at the workplace', type: 'textarea', hint: 'e.g. electric shock, noise, hot surfaces, chemicals.' },
      { name: 'safetyRules', label: 'Safety rules, signs or procedures followed', type: 'textarea' },
      { name: 'safetyFeatures', show: 'report', label: 'Equipment with safety features', type: 'textarea', hint: 'e.g. circuit breakers, surge protection, earthing.' },
      { name: 'safetyTraining', show: 'report', label: 'Safety training or briefing you received', type: 'textarea' },
    ],
  },
  {
    id: 'relevance',
    title: 'Relevance to Your Course',
    highlight: 'This is the most important part of the presentation.',
    reportHighlight: 'This is the most important part of your presentation and report.',
    intro: 'Link what you did at SIWES to courses you have taken. Add up to 6.',
    example: 'Electromagnetism: used it to understand how a transformer steps down voltage.',
    items: [
      {
        kind: 'repeat',
        name: 'relevance',
        itemTitle: 'Course',
        addLabel: 'Add another course',
        max: 6,
        fields: [
          { name: 'course', label: 'Course title and code', hint: 'e.g. Electromagnetism (PHY 301)' },
          { name: 'activity', label: 'What you did at SIWES that used it', type: 'textarea' },
          { name: 'principle', label: 'Principle or concept involved', hint: "e.g. Faraday's law of induction" },
          { name: 'topics', show: 'report', label: 'Specific topics or formulas that applied', type: 'textarea', hint: 'e.g. "Vp/Vs = Np/Ns"' },
        ],
      },
    ],
  },
  {
    id: 'conclusion',
    title: 'Conclusion and Recommendations',
    items: [
      { name: 'takeaway', label: 'Your biggest takeaway', type: 'textarea' },
      { name: 'benefit', label: 'How SIWES benefited you', type: 'textarea' },
      { name: 'suggestions', label: 'Suggestions to improve SIWES', type: 'textarea', hint: 'For your school, ITF or the organization.' },
    ],
  },
  {
    id: 'references',
    show: 'report',
    title: 'References',
    intro: 'Optional. Anything you read or used during the training.',
    items: [
      {
        name: 'references',
        label: 'Manuals, datasheets, books or websites',
        type: 'textarea',
        rows: 5,
        hint: 'One per line. Include the title and author or website if you can.',
      },
    ],
  },
  {
    id: 'photos',
    title: 'Photos and Files',
    kind: 'photos',
    intro: 'Photos make your work much better. Add what you have; you can come back later for the rest.',
    // Rendered by PhotosStep under the logbook group.
    items: [{ name: 'logbookComplete', show: 'report', type: 'checkbox', label: 'I have added every page of my logbook' }],
  },
  { id: 'review', title: 'Review and Submit', kind: 'review', intro: 'Check your answers. Tap "Edit" to change anything.' },
]

// figure: true -> in report mode needs a caption and an activity (for the List of Figures)
export const PHOTO_GROUPS = [
  {
    key: 'logbook',
    label: 'Logbook pages',
    hint: 'Tip: upright, well lit, one page per photo.',
    reportHint: 'Upload ALL pages of your logbook. Tip: upright, well lit, one page per photo.',
    multiple: true,
    prefix: 'logbook',
  },
  {
    key: 'equipment',
    label: 'Equipment, work areas and the work itself',
    hint: 'Only what your organization permits you to photograph. Add a one-line caption to each photo.',
    multiple: true,
    caption: true,
    figure: true,
    prefix: 'equipment',
  },
  { key: 'organogram', label: 'Organogram image', optional: true, multiple: false, figure: true, prefix: 'organogram' },
  { key: 'sketch', label: 'Sketches and diagrams', show: 'report', optional: true, multiple: true, figure: true, prefix: 'sketch', hint: 'You can also add these under each task in the Projects step.' },
  { key: 'self', label: 'Photo of yourself', optional: true, hint: 'For the title slide. You can skip this.', multiple: false, prefix: 'self-photo' },
  {
    key: 'template',
    label: 'School or department slide template or logo',
    optional: true,
    multiple: true,
    max: 3,
    allowDocs: true,
    accept: 'image/*,.pdf,.ppt,.pptx',
    hint: 'A photo, PDF or PowerPoint file.',
    prefix: 'template',
  },
]

export const GROUP_BY_KEY = Object.fromEntries(PHOTO_GROUPS.map((g) => [g.key, g]))

/** Files in this group need a caption + activity in the current mode. */
export const needsFigureInfo = (group, report) => report && group.figure
export const showsCaption = (group, report) => group.caption || needsFigureInfo(group, report)

export const visibleSteps = (report) => STEPS.filter((s) => isVisible(s, report))

const allItems = STEPS.flatMap((s) => s.items || [])
const REPEATS = allItems.filter((i) => i.kind === 'repeat')
const SIMPLE_FIELDS = allItems.filter((i) => !i.kind && i.name)
// Answer keys owned by special items (duration picker, mismatch checkbox).
const EXTRA_KEYS = ['durationValue', 'durationUnit', 'datesConfirmed']

const key = () => Math.random().toString(36).slice(2, 10)

export function newItem(repeatName) {
  const spec = REPEATS.find((r) => r.name === repeatName)
  const item = { _key: key() }
  spec.fields.forEach((f) => f.name && (item[f.name] = ''))
  return item
}

/** Builds a complete answers object, filling anything missing from a saved draft. */
export function normalizeAnswers(saved = {}) {
  const out = {}
  SIMPLE_FIELDS.forEach((f) => (out[f.name] = typeof saved?.[f.name] === 'string' ? saved[f.name] : ''))
  // Older drafts stored the whole matric number; keep only the digits after the last "/".
  EXTRA_KEYS.forEach((k) => (out[k] = typeof saved?.[k] === 'string' ? saved[k] : ''))
  if (!out.durationUnit) out.durationUnit = 'weeks'
  if (out.matric.includes('/')) out.matric = out.matric.split('/').pop().replace(/\D/g, '').slice(0, 4)
  REPEATS.forEach((r) => {
    const list = Array.isArray(saved?.[r.name]) ? saved[r.name].slice(0, r.max) : []
    out[r.name] = list.length ? list.map((it) => ({ ...newItem(r.name), ...it, _key: it._key || key() })) : [newItem(r.name)]
  })
  return out
}

const hasContent = (item) => Object.entries(item).some(([k, v]) => k !== '_key' && String(v).trim())

/** Only the answers that are visible for the chosen service, trimmed, with internal keys removed. */
export function cleanAnswers(answers) {
  const report = isReportMode(answers)
  const out = {}
  for (const step of visibleSteps(report)) {
    for (const item of step.items || []) {
      if (!isVisible(item, report)) continue
      if (item.kind === 'repeat') {
        out[item.name] = answers[item.name].filter(hasContent).map((it) => {
          const row = {}
          item.fields.forEach((f) => f.name && isVisible(f, report) && (row[f.name] = String(it[f.name] ?? '').trim()))
          return row
        })
      } else if (item.name && item.kind !== 'dateCheck') {
        out[item.name] = String(answers[item.name] ?? '').trim()
      }
    }
  }
  out.matric = fullMatric(answers.matric)
  out.email = String(answers.email ?? '').trim().toLowerCase()
  out.whatsapp = normalizeNigerianPhone(answers.whatsapp)
  out.degree = DEGREE_BY_DEPARTMENT[answers.department] || ''
  // The live Apps Script requires start/end as yyyy-mm-dd and converts them to DD/MM/YYYY itself.
  // The presentation date isn't checked there, so it is sent already formatted.
  out.presentationDate = toDDMMYYYY(answers.presentationDate)
  out.durationValue = String(answers.durationValue ?? '').trim()
  out.durationUnit = answers.durationUnit
  const check = checkDuration(answers)
  out.siwesDays = check ? String(check.days) : ''
  out.durationMismatch = check?.mismatch ? 'Yes' : 'No'
  return { ...out, ...FIXED }
}

/** Options for the "which activity or project is this?" dropdown. Values are stable keys. */
export function activityOptions(answers) {
  const opts = []
  answers.projects.forEach((p, i) => {
    const t = p.task.trim()
    opts.push({ value: `project:${p._key}`, label: `Task ${i + 1}${t ? `: ${t.length > 50 ? t.slice(0, 50) + '…' : t}` : ''}` })
  })
  answers.units.forEach((u) => {
    if (u.name.trim()) opts.push({ value: `unit:${u._key}`, label: `Unit: ${u.name.trim()}` })
  })
  opts.push({ value: 'general', label: 'General / the organization' })
  return opts
}

export function activityLabel(answers, value) {
  return activityOptions(answers).find((o) => o.value === value)?.label || ''
}
