/**
 * Keep in sync with frontend/src/lib/documentOcr/expandOcrTargetFields.js
 * Thin Mongo requiredFields must still request dates/issuer for host projection.
 */
const OCR_HOST_FIELD_BOOST = [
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
];

function expandOcrTargetFields(requiredFields = []) {
  const base = Array.isArray(requiredFields)
    ? requiredFields.map((key) => String(key || '').trim()).filter(Boolean)
    : [];
  return [...new Set([...base, ...OCR_HOST_FIELD_BOOST])];
}

module.exports = {
  OCR_HOST_FIELD_BOOST,
  expandOcrTargetFields,
};
