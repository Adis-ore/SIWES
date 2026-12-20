import { GROUP_BY_KEY, isReportMode, isVisible, needsFigureInfo, normalizeNigerianPhone } from '../config/form.js'
import { DURATION_LIMITS, checkDuration } from './duration.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i

const REQUIRED_MESSAGES = {
  service: 'Please choose what you need.',
  fullName: 'Please enter your full name.',
  matric: 'Please enter the last digits of your matric number.',
  department: 'Please choose your department.',
  email: 'Please enter your email address.',
  startDate: 'Please choose your SIWES start date.',
  endDate: 'Please choose your SIWES end date.',
  whatsapp: 'Please enter your WhatsApp number.',
  supervisorName: "Please enter your industry supervisor's name.",
}

/** Text fields. Returns { fieldName: message }; empty object means OK. */
export function validateStep(step, answers) {
  const report = isReportMode(answers)
  const errors = {}
  for (const f of step.items || []) {
    if (f.kind || !isVisible(f, report)) continue
    const value = String(answers[f.name] ?? '').trim()
    if (f.required && !value) {
      errors[f.name] = REQUIRED_MESSAGES[f.name] || `Please fill in "${f.label}".`
      continue
    }
    if (!value) continue
    if (f.type === 'date') {
      if (!DATE_RE.test(value)) errors[f.name] = 'Please choose a date from the calendar.'
      else if ((f.min && value < f.min) || (f.max && value > f.max)) errors[f.name] = 'Choose a date between 1 September 2026 and 1 December 2026.'
    }
    if (f.type === 'matric') {
      if (!/^\d+$/.test(value)) errors[f.name] = 'Use digits only, e.g. 16 or 016. Don\'t type "PHY/2022/".'
      else if (value.length > 4) errors[f.name] = 'Enter 1 to 4 digits.'
    }
    if (f.type === 'email' && !EMAIL_RE.test(value)) errors[f.name] = "That email doesn't look right. Check for typos."
    if (f.type === 'tel' && !normalizeNigerianPhone(value)) {
      errors[f.name] = 'Enter a Nigerian number: 11 digits starting with 080, 081, 070, 090 or 091 (e.g. 08031234567), or +234 followed by 10 digits.'
    }
  }
  if (step.id === 'basics') {
    Object.assign(errors, validateDuration(answers))
    if (!errors.startDate && !errors.endDate && answers.startDate && answers.endDate && answers.endDate < answers.startDate) {
      errors.endDate = "The end date can't be before the start date."
    }
    // Dates are fine on their own: compare them with the stated duration.
    if (!errors.startDate && !errors.endDate && !errors.durationValue && !errors.durationUnit) {
      const check = checkDuration(answers)
      if (check?.mismatch && answers.datesConfirmed !== 'Yes') {
        errors.datesConfirmed = 'Fix the dates or the duration, or tick "These dates are correct" to continue.'
      }
    }
  }
  return errors
}

function validateDuration(answers) {
  const value = String(answers.durationValue ?? '').trim()
  const unit = answers.durationUnit
  if (!value) return { durationValue: 'Please enter how long your SIWES was.' }
  if (!/^\d+$/.test(value)) return { durationValue: 'Use a whole number, e.g. 12.' }
  if (!DURATION_LIMITS[unit]) return { durationUnit: 'Choose weeks or months.' }
  const n = Number(value)
  if (n < 1 || n > DURATION_LIMITS[unit]) return { durationValue: unit === 'weeks' ? 'For weeks, enter 1 to 13.' : 'For months, enter 1 to 3.' }
  return {}
}

/**
 * Photos step (report mode only has rules).
 * Returns { 'group:<key>': msg, 'caption:<id>': msg, 'activity:<id>': msg, logbookComplete: msg }.
 */
export function validatePhotos(files, answers) {
  const report = isReportMode(answers)
  const errors = {}
  if (!report) return errors
  if (!files.some((f) => f.group === 'logbook')) errors['group:logbook'] = 'Your report needs your logbook. Please add photos of all its pages.'
  else if (answers.logbookComplete !== 'Yes') errors.logbookComplete = 'Please confirm you have added every page of your logbook.'
  for (const f of files) {
    const group = GROUP_BY_KEY[f.group]
    if (!group || !needsFigureInfo(group, report)) continue
    if (!String(f.caption || '').trim()) errors[`caption:${f.id}`] = 'Add a caption for this photo.'
    if (!f.activity) errors[`activity:${f.id}`] = 'Choose which activity this photo shows.'
  }
  return errors
}
