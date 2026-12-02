import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

const DATE_FIELDS = new Set(['issuedDate', 'expiryDate', 'dateOfCompletion']);

/** Matches onboarding RenderInsuranceField presets. */
const PREDEFINED_INSURANCE_TYPES = [
  'Comprehensive',
  'Third Party Property',
  'CTP (Compulsory Third Party)',
];

const INSURANCE_ALIASES = [
  { match: /comprehensive/i, value: 'Comprehensive' },
  { match: /third\s*party\s*property|tppd|third\s*party(?!\s*bodily)/i, value: 'Third Party Property' },
  { match: /\bctp\b|compulsory\s*third\s*party/i, value: 'CTP (Compulsory Third Party)' },
];

const isEmptyValue = (value) => {
  if (value == null) return true;
  if (typeof value === 'string' && !value.trim()) return true;
  if (Array.isArray(value) && value.length === 0) return true;
  if (dayjs.isDayjs(value) && !value.isValid()) return true;
  if (value instanceof Date && Number.isNaN(value.getTime())) return true;
  return false;
};

const firstNonEmptyString = (raw) => {
  if (Array.isArray(raw)) {
    const hit = raw.map((item) => String(item ?? '').trim()).find(Boolean);
    return hit || '';
  }
  if (typeof raw === 'string') return raw.trim();
  if (raw == null) return '';
  return String(raw).trim();
};

/**
 * Map OCR cover-type text onto the insurance select / Other|custom form value.
 * Onboarding insurance field is a string, not an array.
 */
export const normalizeInsuranceTypeForForm = (raw, predefined = PREDEFINED_INSURANCE_TYPES) => {
  const text = firstNonEmptyString(raw);
  if (!text) return null;

  const exact = predefined.find((option) => option.toLowerCase() === text.toLowerCase());
  if (exact) return exact;

  for (const alias of INSURANCE_ALIASES) {
    if (alias.match.test(text) && predefined.includes(alias.value)) {
      return alias.value;
    }
  }

  // Already stored as custom
  if (text.startsWith('Other|')) return text;

  return `Other|${text}`;
};

/**
 * Degree drawer also stores a string (option or Other|custom), not an array.
 */
export const normalizeDegreeForForm = (raw, degreeOptions = []) => {
  const text = firstNonEmptyString(raw);
  if (!text) return null;
  if (text.startsWith('Other|')) return text;
  const exact = degreeOptions.find((option) => option.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  if (degreeOptions.length === 0) {
    // Keep array-compatible hosts working when options are unknown
    return text;
  }
  return `Other|${text}`;
};

/**
 * Parse OCR date values (canonical dd/mm/yyyy) into dayjs or Date.
 * @param {unknown} raw
 * @param {'dayjs'|'date'} as
 */
const parseOcrDate = (raw, as = 'dayjs') => {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return as === 'date' ? raw : dayjs(raw);
  }
  if (dayjs.isDayjs(raw) && raw.isValid()) {
    return as === 'date' ? raw.toDate() : raw;
  }

  const text = String(raw).trim();
  const parsed = dayjs(
    text,
    [
      'DD/MM/YYYY',
      'D/M/YYYY',
      'DD-MM-YYYY',
      'D-M-YYYY',
      'DD.MM.YYYY',
      'D.M.YYYY',
      'YYYY-MM-DD',
      'YYYY-MM-DDTHH:mm:ssZ',
      'YYYY-MM-DDTHH:mm:ss.SSSZ',
    ],
    true,
  );
  if (!parsed.isValid()) {
    // Last resort: native Date for ISO-like strings OCR may emit
    const fallback = new Date(text);
    if (Number.isNaN(fallback.getTime())) return null;
    return as === 'date' ? fallback : dayjs(fallback);
  }
  return as === 'date' ? parsed.toDate() : parsed;
};

/**
 * Flatten OCR `fields` envelopes into form-ready values.
 * @param {Record<string, { value?: unknown }>|null|undefined} fields
 * @param {{
 *   dateAs?: 'dayjs'|'date',
 *   targetFields?: string[],
 *   insuranceOptions?: string[],
 *   degreeOptions?: string[],
 *   extras?: Record<string, unknown>,
 * }} [options]
 * @returns {Record<string, unknown>}
 */
export const flattenOcrFields = (fields, options = {}) => {
  const {
    dateAs = 'dayjs',
    targetFields,
    insuranceOptions = PREDEFINED_INSURANCE_TYPES,
    degreeOptions = [],
    extras,
  } = options;

  const sourceFields = { ...(fields && typeof fields === 'object' ? fields : {}) };

  // Gap-fill from OCR internals when host projection omitted a mapped key
  const internal = extras?.fields_internal;
  if (internal && typeof internal === 'object') {
    const internalFallbacks = {
      number: ['document_number', 'policy_number', 'certificate_number'],
      issuer: ['issuing_body'],
      issuedDate: ['issue_date', 'grant_date'],
      expiryDate: ['expiry_date'],
      dateOfCompletion: ['completion_date', 'issue_date'],
      insuranceType: ['cover_type'],
      degree: ['qualification_title'],
      licenseNo: ['document_number', 'licence_number'],
      workerScreeningId: ['worker_screening_id'],
      policeRefNo: ['afp_reference'],
      state: ['state_or_territory'],
      subclass: ['visa_subclass'],
    };
    for (const [hostKey, sources] of Object.entries(internalFallbacks)) {
      const existing = sourceFields[hostKey];
      const existingValue = existing && typeof existing === 'object' && 'value' in existing
        ? existing.value
        : existing;
      if (!isEmptyValue(existingValue)) continue;
      for (const sourceKey of sources) {
        const candidate = internal[sourceKey];
        const candidateValue = candidate && typeof candidate === 'object' && 'value' in candidate
          ? candidate.value
          : candidate;
        if (!isEmptyValue(candidateValue)) {
          sourceFields[hostKey] = candidate;
          break;
        }
      }
    }
  }

  if (!sourceFields || typeof sourceFields !== 'object') return {};

  // Prefer requested host keys, but always include anything we gap-filled from
  // fields_internal (dates/issuer/name) even when Mongo requiredFields were thin.
  const requested = Array.isArray(targetFields) ? targetFields.filter(Boolean) : []
  const keys = requested.length > 0
    ? [...new Set([...requested, ...Object.keys(sourceFields)])]
    : Object.keys(sourceFields);

  const result = {};
  for (const key of keys) {
    // Uploaded files are owned by the host form — never map OCR into documents.
    if (key === 'documents') continue;

    const envelope = sourceFields[key];
    let raw = envelope && typeof envelope === 'object' && 'value' in envelope
      ? envelope.value
      : envelope;
    // Host projection sometimes returns insuranceType as ["Third party…"]
    if (Array.isArray(raw)) {
      raw = firstNonEmptyString(raw)
    }
    if (raw == null || raw === '') continue;

    if (DATE_FIELDS.has(key)) {
      const dateValue = parseOcrDate(raw, dateAs);
      if (dateValue) result[key] = dateValue;
      continue;
    }

    if (key === 'insuranceType') {
      const normalized = normalizeInsuranceTypeForForm(raw, insuranceOptions);
      if (normalized) result[key] = normalized;
      continue;
    }

    if (key === 'degree') {
      const normalized = normalizeDegreeForForm(raw, degreeOptions);
      if (normalized) result[key] = normalized;
      continue;
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed) result[key] = trimmed;
      continue;
    }

    result[key] = raw;
  }

  return result;
};

/**
 * True when the current form value is a real user/select value we must not overwrite.
 * Arrays / raw OCR leftovers are treated as empty so we can remap them for the dropdown.
 */
export const hasUsableFormValue = (key, value, options = {}) => {
  if (isEmptyValue(value)) return false;

  if (key === 'insuranceType') {
    const predefined = options.insuranceOptions?.length
      ? options.insuranceOptions
      : PREDEFINED_INSURANCE_TYPES;
    if (Array.isArray(value)) return false;
    if (typeof value !== 'string') return false;
    if (value === 'Other') return false;
    if (value.startsWith('Other|')) return value.length > 6;
    return predefined.some((option) => option.toLowerCase() === value.toLowerCase());
  }

  if (key === 'degree') {
    const degreeOptions = options.degreeOptions || [];
    if (Array.isArray(value)) return false;
    if (typeof value !== 'string') return false;
    if (value === 'Other') return false;
    if (value.startsWith('Other|')) return value.length > 6;
    if (degreeOptions.length === 0) return true;
    return degreeOptions.some((option) => option.toLowerCase() === value.toLowerCase());
  }

  return true;
};

/**
 * Only fill keys that are currently empty so manual entry wins.
 * @param {Record<string, unknown>} currentValues
 * @param {Record<string, unknown>} ocrValues
 * @param {{ insuranceOptions?: string[], degreeOptions?: string[] }} [options]
 * @returns {Record<string, unknown>}
 */
export const mergeOcrIntoEmptyFields = (currentValues = {}, ocrValues = {}, options = {}) => {
  const next = {};
  for (const [key, value] of Object.entries(ocrValues)) {
    if (isEmptyValue(value)) continue;
    if (hasUsableFormValue(key, currentValues[key], options)) continue;
    next[key] = value;
  }
  return next;
};

/**
 * Apply every usable OCR value from the newest document (replaces prior suggestions).
 * @param {Record<string, unknown>} ocrValues
 * @returns {Record<string, unknown>}
 */
export const mergeOcrFromNewestDocument = (ocrValues = {}) => {
  const next = {};
  for (const [key, value] of Object.entries(ocrValues)) {
    if (key === 'documents') continue;
    if (isEmptyValue(value)) continue;
    next[key] = value;
  }
  return next;
};

/**
 * @param {object|null|undefined} ocrResponse - DocumentExtractionResponse (or axios `data.data`)
 * @param {{
 *   dateAs?: 'dayjs'|'date',
 *   targetFields?: string[],
 *   currentValues?: Record<string, unknown>,
 *   insuranceOptions?: string[],
 *   degreeOptions?: string[],
 *   overwrite?: 'empty'|'newest',
 * }} [options]
 *   overwrite:
 *   - 'newest' (default for new uploads) — apply OCR values from this image onto the form
 *   - 'empty' — only fill blank fields so prior manual entry wins
 */
export const mapOcrResponseToFormPatch = (ocrResponse, options = {}) => {
  const status = ocrResponse?.extraction_status;
  if (status === 'failed') {
    return { patch: {}, filledKeys: [], status, warnings: ocrResponse?.warnings || [] };
  }

  const insuranceOptions = options.insuranceOptions?.length
    ? options.insuranceOptions
    : PREDEFINED_INSURANCE_TYPES;
  const degreeOptions = options.degreeOptions || [];
  const overwrite = options.overwrite === 'empty' ? 'empty' : 'newest';

  // Newest-document mode: include required targets plus any host keys OCR returned
  // so a re-upload can refresh issuer/dates/etc. that were not empty before.
  const responseFieldKeys = Object.keys(
    ocrResponse?.fields && typeof ocrResponse.fields === 'object'
      ? ocrResponse.fields
      : {},
  );
  const baseTargets = Array.isArray(options.targetFields) ? options.targetFields : [];
  const targetFields = overwrite === 'newest'
    ? [...new Set([...baseTargets, ...responseFieldKeys])]
    : options.targetFields;

  const flattened = flattenOcrFields(ocrResponse?.fields, {
    dateAs: options.dateAs || 'dayjs',
    targetFields,
    insuranceOptions,
    degreeOptions,
    extras: ocrResponse?.extras,
  });

  const patch = overwrite === 'empty'
    ? mergeOcrIntoEmptyFields(options.currentValues || {}, flattened, {
      insuranceOptions,
      degreeOptions,
    })
    : mergeOcrFromNewestDocument(flattened);

  const aiSuggestedKeys = Object.entries(
    ocrResponse?.fields && typeof ocrResponse.fields === 'object'
      ? ocrResponse.fields
      : {},
  )
    .filter(([, envelope]) => {
      const source = envelope && typeof envelope === 'object' ? envelope.source : null
      return source === 'groq' || source === 'local_llm'
    })
    .map(([key]) => key)
    .filter((key) => Object.prototype.hasOwnProperty.call(patch, key))

  const llmAssist = ocrResponse?.extras?.llm_assist || null
  const extractionContext = ocrResponse?.extras?.extraction_context || null

  return {
    patch,
    filledKeys: Object.keys(patch),
    aiSuggestedKeys,
    llmAssist,
    extractionContext,
    status,
    warnings: ocrResponse?.warnings || [],
    documentId: ocrResponse?.document_id || null,
    hostFieldMode: Boolean(ocrResponse?.host_field_mode),
    overwrite,
  };
};
