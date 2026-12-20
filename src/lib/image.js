export const MAX_LONG_SIDE = 1600
export const JPEG_QUALITY = 0.75

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read image'))
    }
    img.src = url
  })
}

/** Resize so the long side is at most 1600 px and re-encode as JPEG (~0.75). */
export async function compressImage(file) {
  let source
  let width
  let height
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' })
    width = source.width
    height = source.height
  } catch {
    source = await loadImageElement(file)
    width = source.naturalWidth
    height = source.naturalHeight
  }
  if (!width || !height) throw new Error('Empty image')

  const scale = Math.min(1, MAX_LONG_SIDE / Math.max(width, height))
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // transparent PNGs become white, not black
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(source, 0, 0, w, h)
  if (source.close) source.close()

  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Compression failed'))), 'image/jpeg', JPEG_QUALITY),
  )
  canvas.width = canvas.height = 0 // free memory on low-end phones

  // A small JPEG that needed no resizing may already be smaller than our re-encode.
  if (file.type === 'image/jpeg' && scale === 1 && file.size <= blob.size) return file
  return blob
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
