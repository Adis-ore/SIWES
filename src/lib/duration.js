// SIWES duration maths. All dates are ISO "YYYY-MM-DD" strings, handled in UTC so time zones can't shift a day.
// The same rules are repeated in apps-script/Code.gs; keep them in step.

export const DURATION_LIMITS = { weeks: 13, months: 3 }
export const TOLERANCE_DAYS = 4

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY = 86400000

function toUTC(iso) {
  const m = ISO_RE.exec(iso || '')
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null
}
function toISO(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Number of days from start to end, counting both days. */
export function daysInclusive(start, end) {
  const a = toUTC(start)
  const b = toUTC(end)
  return a == null || b == null ? null : Math.round((b - a) / DAY) + 1
}

/** A valid { n, unit } from the answers, or null. */
export function parseDuration(answers) {
  const unit = answers.durationUnit
  const n = Number(answers.durationValue)
  if (!DURATION_LIMITS[unit] || !/^\d+$/.test(String(answers.durationValue || '').trim())) return null
  if (n < 1 || n > DURATION_LIMITS[unit]) return null
  return { n, unit }
}

/** End date implied by start + duration. Weeks: start + 7n − 1 days. Months: same day n months later − 1 day. */
export function expectedEnd(start, { n, unit }) {
  const s = toUTC(start)
  if (s == null) return null
  if (unit === 'weeks') return toISO(s + (n * 7 - 1) * DAY)
  const d = new Date(s)
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + n
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate() // clamp e.g. 31 Oct + 1 month -> 30 Nov
  return toISO(Date.UTC(y, m, Math.min(d.getUTCDate(), lastDay)) - DAY)
}

export function expectedDays(start, duration) {
  return duration.unit === 'weeks' ? duration.n * 7 : daysInclusive(start, expectedEnd(start, duration))
}

/** End date to suggest when a start date and duration are known, kept inside the allowed window. */
export function suggestEnd(answers, min, max) {
  const duration = parseDuration(answers)
  if (!duration || !answers.startDate || answers.startDate < min || answers.startDate > max) return null
  const end = expectedEnd(answers.startDate, duration)
  return end && end > max ? max : end
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function describeSpan(days, unit) {
  if (unit === 'weeks') {
    const w = Math.floor(days / 7)
    const d = days % 7
    if (w === 0) return plural(d, 'day')
    return d ? `${plural(w, 'week')} and ${plural(d, 'day')}` : plural(w, 'week')
  }
  const months = Math.round((days / 30.44) * 10) / 10
  return `about ${months} month${months === 1 ? '' : 's'}`
}

/**
 * Compares the dates with the stated duration.
 * Returns null when it can't check yet, otherwise { days, expected, mismatch, message }.
 */
export function checkDuration(answers) {
  const duration = parseDuration(answers)
  const days = daysInclusive(answers.startDate, answers.endDate)
  if (!duration || days == null || days < 1) return null
  const expected = expectedDays(answers.startDate, duration)
  const mismatch = Math.abs(days - expected) > TOLERANCE_DAYS
  const said = plural(duration.n, duration.unit.slice(0, -1))
  return {
    days,
    expected,
    mismatch,
    message: mismatch ? `You said ${said}, but these dates are ${describeSpan(days, duration.unit)} apart. Please fix the dates or the duration.` : '',
  }
}
