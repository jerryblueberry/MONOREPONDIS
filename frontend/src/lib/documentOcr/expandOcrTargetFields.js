/**
 * Host Mongo requiredFields are often thin (e.g. number + insuranceType).
 * Always request the common extractable host keys so dates/issuer/name land in
 * `fields` (not only extras.fields_internal).
 */
export const OCR_HOST_FIELD_BOOST = [
  'number',
  'issuer',
  'issuedDate',
  'expiryDate',
  'dateOfCompletion',
  'insuranceType',
  'state',
  'country',
  'licenseNo',
  'workerScreeningId',
  'policeRefNo',
  'degree',
  'subclass',
]

export const expandOcrTargetFields = (requiredFields = []) => {
  const base = Array.isArray(requiredFields)
    ? requiredFields.map((key) => String(key || '').trim()).filter(Boolean)
    : []
  return [...new Set([...base, ...OCR_HOST_FIELD_BOOST])]
}
