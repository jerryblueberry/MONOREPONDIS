/**
 * Shared secondary line for client documents after save.
 * Prefer extracted identity fields; fall back to file name.
 */

const formatShortDate = (value) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * @param {object|null|undefined} doc
 * @returns {string}
 */
export const formatClientDocumentMeta = (doc) => {
  if (!doc || typeof doc !== 'object') return ''

  const parts = [
    String(doc.holderName || '').trim(),
    String(doc.number || '').trim(),
    String(doc.issuer || '').trim(),
    String(doc.country || '').trim(),
  ].filter(Boolean)

  const issued = formatShortDate(doc.issuedAt)
  if (issued) parts.push(`issued ${issued}`)

  if (parts.length) return parts.join(' · ')

  return String(doc.fileName || '').trim()
}
