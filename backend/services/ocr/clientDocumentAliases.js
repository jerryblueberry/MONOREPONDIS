/**
 * Client document `type` enum → OCR document_type slug.
 * Keep aligned with worker aliases where the same artefact exists.
 * Unknown types return null → FE/host should use Way 2 (Enhance) for gap-fill.
 */

const CLIENT_TYPE_TO_SLUG = {
  ID: 'drivers_licence',
  Driving_Licence: 'drivers_licence',
  Insurance: 'insurance_policy',
  // No specialised OCR slug yet — enhance / unseen path
  NDIS_Plan: null,
  ABN_Certificate: null,
  Consent_Form: null,
  Medical_Records: null,
  Other: null,
};

const CLIENT_TYPE_LABEL = {
  ID: 'ID',
  Driving_Licence: 'Driving Licence',
  NDIS_Plan: 'NDIS Plan',
  ABN_Certificate: 'ABN Certificate',
  Insurance: 'Insurance',
  Consent_Form: 'Consent Form',
  Medical_Records: 'Medical Records',
  Other: 'Other',
};

/** Types that should not call Document Intelligence (privacy / low value). */
const OCR_SKIP_TYPES = new Set(['Medical_Records']);

/**
 * @param {string|null|undefined} clientType
 * @returns {string|null}
 */
function resolveClientDocumentType(clientType) {
  if (!clientType || typeof clientType !== 'string') return null;
  const key = clientType.trim();
  if (!(key in CLIENT_TYPE_TO_SLUG)) return null;
  return CLIENT_TYPE_TO_SLUG[key];
}

/**
 * @param {string|null|undefined} clientType
 * @returns {string}
 */
function clientDocumentTypeLabel(clientType) {
  if (!clientType) return 'Document';
  return CLIENT_TYPE_LABEL[clientType] || String(clientType).replace(/_/g, ' ');
}

/**
 * @param {string|null|undefined} clientType
 * @returns {boolean}
 */
function shouldSkipClientOcr(clientType) {
  return OCR_SKIP_TYPES.has(String(clientType || '').trim());
}

module.exports = {
  CLIENT_TYPE_TO_SLUG,
  CLIENT_TYPE_LABEL,
  OCR_SKIP_TYPES,
  resolveClientDocumentType,
  clientDocumentTypeLabel,
  shouldSkipClientOcr,
};
