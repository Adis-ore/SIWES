// The deployed Apps Script web app. VITE_APPS_SCRIPT_URL (e.g. in Vercel or .env.local) overrides it.
const DEFAULT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxVAhW6AumL6xLIJ35oJ092jUtMTvmrIp6l1eI_q-EDkfLK2bbLOUUHNLFKMxZgqgJ6/exec'
const ENDPOINT = import.meta.env.VITE_APPS_SCRIPT_URL || DEFAULT_ENDPOINT

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * POST JSON to the Apps Script web app.
 * Sent as text/plain so the browser makes a "simple" request with no CORS preflight
 * (Apps Script cannot answer preflight requests).
 */
export async function postJson(payload, { timeoutMs = 120000 } = {}) {
  if (!ENDPOINT) {
    const err = new Error('The form is not connected to the server yet (VITE_APPS_SCRIPT_URL is missing).')
    err.fatal = true
    throw err
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: controller.signal,
    })
    if (!res.ok) throw new Error(`Server error (${res.status})`)
    const data = await res.json()
    if (!data.success) {
      const err = new Error(data.error || 'The server could not save this.')
      err.fatal = !!data.fatal
      throw err
    }
    return data
  } finally {
    clearTimeout(timer)
  }
}

/** Try once, then retry up to `retries` times with backoff. Fatal (validation) errors are not retried. */
export async function withRetry(fn, { retries = 3, onAttempt } = {}) {
  let lastError
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      onAttempt?.(attempt)
      return await fn()
    } catch (err) {
      lastError = err
      if (err.fatal) break
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break
      if (attempt <= retries) await sleep(1500 * 2 ** (attempt - 1))
    }
  }
  throw lastError
}
