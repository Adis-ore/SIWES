// Text answers live in localStorage; photo blobs live in IndexedDB (localStorage is too small).

const DRAFT_KEY = 'siwes-draft-v1'
const LAST_KEY = 'siwes-last-submission'

function readJson(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const loadDraft = () => readJson(DRAFT_KEY)
export const loadLastSubmission = () => readJson(LAST_KEY)

export function saveDraft(draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

export function saveLastSubmission(info) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(info))
  } catch {
    /* ignore */
  }
}

// ---- IndexedDB ----
const DB_NAME = 'siwes-files'
const STORE = 'files'
let dbPromise = null

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB not available'))
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    dbPromise.catch(() => (dbPromise = null))
  }
  return dbPromise
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const req = fn(tx.objectStore(STORE))
        tx.oncomplete = () => resolve(req ? req.result : undefined)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

export const putFile = (id, blob) => run('readwrite', (s) => s.put(blob, id))
export const getFile = (id) => run('readonly', (s) => s.get(id))
export const deleteFile = (id) => run('readwrite', (s) => s.delete(id)).catch(() => {})
export const clearFiles = () => run('readwrite', (s) => s.clear()).catch(() => {})
