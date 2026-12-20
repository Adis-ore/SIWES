import { PHOTO_GROUPS } from '../config/form.js'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I to avoid confusion

export function makeSubmissionId() {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  return 'SIWES-' + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
const EXT_BY_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'application/vnd.ms-powerpoint': 'ppt', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx' }

export const extOf = (name) => (name.split('.').pop() || '').toLowerCase()
export const mimeFromName = (name) => MIME_BY_EXT[extOf(name)] || ''
export const extForMime = (mime) => EXT_BY_MIME[mime] || 'jpg'
export const isDocMime = (mime) => !!mime && !mime.startsWith('image/')

export function formatBytes(n) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/**
 * Gives every file its Drive name (logbook-1.jpg, equipment-3.jpg, self-photo.jpg…).
 * Files already uploaded keep the name they were uploaded under, so a retry never shuffles names.
 */
export function assignNames(files, uploaded) {
  const used = new Set(Object.values(uploaded))
  const list = []
  for (const group of PHOTO_GROUPS) {
    for (const meta of files.filter((f) => f.group === group.key)) {
      if (uploaded[meta.id]) {
        list.push({ meta, filename: uploaded[meta.id] })
        continue
      }
      const ext = extForMime(meta.mime)
      let filename = group.multiple ? null : `${group.prefix}.${ext}`
      for (let n = group.multiple ? 1 : 2; !filename || used.has(filename); n++) filename = `${group.prefix}-${n}.${ext}`
      used.add(filename)
      list.push({ meta, filename })
    }
  }
  return list
}
