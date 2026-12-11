export const textTypes = new Set(['txt', 'md', 'csv'])
export const mimeTypes: Record<string, readonly string[]> = {
  txt: ['text/plain'],
  md: ['text/plain', 'text/markdown'],
  csv: ['text/plain', 'text/csv'],
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  bmp: ['image/bmp', 'image/x-ms-bmp']
}
// Mirror the shared loader's directory normalization; never mount it for absent or external configuration.
export const trustedEngine = () => {
  const base = import.meta.env.VITE_FILE_VIEWER_ASSET_BASE_URL?.trim()
  if (!base || /[\\?#\s]/.test(base)) return false
  try {
    const resolved = new URL(base.endsWith('/') ? base : `${base}/`, document.baseURI)
    return (
      ['http:', 'https:'].includes(resolved.protocol) &&
      resolved.origin === location.origin &&
      !resolved.username &&
      !resolved.password &&
      !resolved.search &&
      !resolved.hash &&
      resolved.pathname !== '/' &&
      resolved.pathname.endsWith('/')
    )
  } catch {
    return false
  }
}

/** Source projections do not expose file metadata; choose only a verified MIME-supported renderer. */
export const sourcePreviewExtension = (blob: Blob, name: string) => {
  const mime = blob.type.toLowerCase().split(';')[0].trim()
  const ext = name.split('.').pop()?.toLowerCase() || ''
  if (Object.hasOwn(mimeTypes, ext) && mimeTypes[ext].includes(mime)) return ext
  return Object.keys(mimeTypes).find((key) => mimeTypes[key].includes(mime)) || ''
}
