/**
 * Type-scoped OCR target_fields for client documents.
 * Do NOT reuse worker expandOcrTargetFields kitchen-sink boost —
 * that bleeds DL numbers into WWCC / police / degree host keys.
 *
 * Keep aligned with OCR contract examples for drivers_licence:
 * licenseNo, issuedDate, expiryDate, country, issuer (+ number for host form).
 */

const CLIENT_TYPE_TARGET_FIELDS = {
  Driving_Licence: [
    'licenseNo',
    'number',
    'issuer',
    'issuedDate',
    'expiryDate',
    'country',
  ],
  ID: [
    'licenseNo',
    'number',
    'issuer',
    'issuedDate',
    'expiryDate',
    'country',
  ],
  Insurance: [
    'number',
    'issuer',
    'insuranceType',
    'issuedDate',
    'expiryDate',
    'country',
  ],
  ABN_Certificate: ['number', 'issuer', 'issuedDate', 'expiryDate'],
  NDIS_Plan: ['number', 'issuedDate', 'expiryDate'],
  Consent_Form: ['issuedDate', 'expiryDate'],
  Other: ['number', 'issuer', 'issuedDate', 'expiryDate', 'country'],
}

const DEFAULT_CLIENT_TARGETS = ['number', 'issuer', 'issuedDate', 'expiryDate', 'country']

/**
 * @param {string|null|undefined} clientType
 * @param {string[]|null|undefined} requested
 * @returns {string[]}
 */
function resolveClientOcrTargetFields(clientType, requested) {
  const fromType = CLIENT_TYPE_TARGET_FIELDS[String(clientType || '').trim()]
    || DEFAULT_CLIENT_TARGETS

  const allowed = new Set(fromType)
  const extras = Array.isArray(requested)
    ? requested.map((key) => String(key || '').trim()).filter((key) => allowed.has(key))
    : []

  return [...new Set([...fromType, ...extras])]
}

module.exports = {
  CLIENT_TYPE_TARGET_FIELDS,
  DEFAULT_CLIENT_TARGETS,
  resolveClientOcrTargetFields,
}
