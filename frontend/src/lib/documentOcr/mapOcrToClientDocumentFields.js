import { flattenOcrFields } from './mapOcrToCertFields'

/** Default FE request list — backend still scopes by client document type. */
const CLIENT_OCR_TARGETS = [
  'licenseNo',
  'number',
  'issuer',
  'issuedDate',
  'expiryDate',
  'country',
]

const CLIENT_TYPE_OCR_TARGETS = {
  Driving_Licence: CLIENT_OCR_TARGETS,
  ID: CLIENT_OCR_TARGETS,
  Insurance: ['number', 'issuer', 'insuranceType', 'issuedDate', 'expiryDate', 'country'],
  ABN_Certificate: ['number', 'issuer', 'issuedDate', 'expiryDate'],
  NDIS_Plan: ['number', 'issuedDate', 'expiryDate'],
  Consent_Form: ['issuedDate', 'expiryDate'],
  Other: ['number', 'issuer', 'issuedDate', 'expiryDate', 'country'],
}

export const resolveClientOcrTargetFieldsForType = (clientType) => (
  CLIENT_TYPE_OCR_TARGETS[String(clientType || '').trim()] || CLIENT_OCR_TARGETS
)

/** OCR slug → client document `type` enum (only when classification is confident). */
const OCR_SLUG_TO_CLIENT_TYPE = {
  drivers_licence: 'Driving_Licence',
  driver_licence: 'Driving_Licence',
  drivers_license: 'Driving_Licence',
  passport: 'ID',
  national_id: 'ID',
  insurance_policy: 'Insurance',
  vehicle_insurance: 'Insurance',
  abn_certificate: 'ABN_Certificate',
  ndis_plan: 'NDIS_Plan',
}

const CLIENT_TYPE_LABEL = {
  ID: 'ID',
  Driving_Licence: 'Driving Licence',
  NDIS_Plan: 'NDIS Plan',
  ABN_Certificate: 'ABN Certificate',
  Insurance: 'Insurance',
  Consent_Form: 'Consent Form',
  Medical_Records: 'Medical Records',
  Other: 'Other',
}

const IDENTITY_TYPES = new Set(['Driving_Licence', 'ID'])

const firstText = (...candidates) => {
  for (const value of candidates) {
    if (value == null) continue
    const text = String(value).trim()
    if (text) return text
  }
  return ''
}

const looksLikeCountryHeader = (value) => {
  const text = String(value || '').trim()
  if (!text) return false
  return /jamhuri|republic|kenya|australia|government|commonwealth/i.test(text)
}

const looksLikePersonName = (value) => {
  const text = String(value || '').trim()
  if (!text || looksLikeCountryHeader(text)) return false
  const parts = text.split(/\s+/).filter(Boolean)
  return parts.length >= 2 && parts.every((part) => /^[\p{L}'.-]+$/u.test(part))
}

const parseDateValue = (raw) => {
  if (!raw) return null
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw
  const flattened = flattenOcrFields(
    { expiryDate: { value: raw } },
    { dateAs: 'date', targetFields: ['expiryDate'] },
  ).expiryDate
  return flattened instanceof Date && !Number.isNaN(flattened.getTime()) ? flattened : null
}

const uniqueSortedDates = (values) => {
  const byTime = new Map()
  for (const value of values) {
    const date = parseDateValue(value)
    if (!date) continue
    byTime.set(date.getTime(), date)
  }
  return [...byTime.values()].sort((a, b) => a.getTime() - b.getTime())
}

const resolveDetectedClientType = (ocrResponse) => {
  const context = ocrResponse?.extras?.extraction_context || {}
  const slug = firstText(
    context.classified_document_type,
    ocrResponse?.document_type,
    ocrResponse?.document_segments?.[0]?.document_type,
    Array.isArray(ocrResponse?.top_candidate_types)
      ? (typeof ocrResponse.top_candidate_types[0] === 'string'
        ? ocrResponse.top_candidate_types[0]
        : ocrResponse.top_candidate_types[0]?.document_type)
      : '',
  )
  if (!slug) return { slug: null, clientType: null, confidence: null }

  const top = Array.isArray(ocrResponse?.top_candidate_types)
    ? ocrResponse.top_candidate_types.find((item) => {
      const type = typeof item === 'string' ? item : item?.document_type
      return type === slug
    })
    : null
  const confidence = typeof top?.confidence === 'number'
    ? top.confidence
    : (typeof ocrResponse?.classification_confidence === 'number'
      ? ocrResponse.classification_confidence
      : (typeof context.classification_confidence === 'number'
        ? context.classification_confidence
        : null))

  return {
    slug,
    clientType: OCR_SLUG_TO_CLIENT_TYPE[slug] || null,
    confidence,
  }
}

/**
 * Licences often expose DOB + issue + expiry without roles.
 * Prefer the chronologically latest extras date as expiry when present.
 */
const resolveLicenceDates = (ocrResponse, flat) => {
  const internal = ocrResponse?.extras?.fields_internal || {}
  const internalValue = (key) => {
    const entry = internal[key]
    if (entry && typeof entry === 'object' && 'value' in entry) return entry.value
    return entry
  }

  const extrasDates = Array.isArray(ocrResponse?.extras?.dates)
    ? ocrResponse.extras.dates.map((item) => item?.value)
    : []
  const sorted = uniqueSortedDates([
    ...extrasDates,
    flat.expiryDate,
    flat.issuedDate,
    internalValue('expiry_date'),
    internalValue('issue_date'),
    internalValue('date_of_birth'),
  ])

  let expiresAt = flat.expiryDate instanceof Date && !Number.isNaN(flat.expiryDate.getTime())
    ? flat.expiryDate
    : parseDateValue(internalValue('expiry_date'))

  let issuedAt = flat.issuedDate instanceof Date && !Number.isNaN(flat.issuedDate.getTime())
    ? flat.issuedDate
    : parseDateValue(internalValue('issue_date'))

  if (sorted.length >= 2) {
    const latest = sorted[sorted.length - 1]
    if (!expiresAt || expiresAt.getTime() < latest.getTime()) {
      expiresAt = latest
    }
  }

  if (sorted.length >= 3) {
    const earliest = sorted[0]
    const middle = sorted[1]
    // Specialised OCR sometimes puts DOB into issuedDate — prefer the middle date.
    if (issuedAt && earliest && issuedAt.getTime() === earliest.getTime()) {
      issuedAt = middle
    } else if (!issuedAt) {
      issuedAt = middle
    }
  }

  return { expiresAt: expiresAt || null, issuedAt: issuedAt || null }
}

const buildCleanTitle = ({
  detectedTitle,
  typeLabel,
  cover,
}) => {
  // Keep title human-readable only — number/issuer live in their own form fields.
  const primary = firstText(detectedTitle, typeLabel)
  if (!primary) return ''
  if (cover && cover.toLowerCase() !== primary.toLowerCase()) {
    return `${primary} · ${cover}`.slice(0, 160)
  }
  return primary.slice(0, 160)
}

const assignPatchValue = (patch, filledKeys, key, value, { overwrite, current }) => {
  if (value == null || value === '') return
  if (!overwrite && current != null && String(current).trim()) return
  patch[key] = value
  filledKeys.push(key)
}

/**
 * Map OCR process response into client document drawer + save fields.
 */
export const mapOcrToClientDocumentFields = (
  ocrResponse,
  {
    typeLabel = 'Document',
    currentType = '',
    currentTitle = '',
    currentExpiresAt = null,
    currentNumber = '',
    currentIssuer = '',
    currentCountry = '',
    currentHolderName = '',
    currentIssuedAt = null,
    overwrite = true,
  } = {},
) => {
  if (!ocrResponse || typeof ocrResponse !== 'object') {
    return {
      patch: {},
      filledKeys: [],
      status: 'failed',
      extracted: null,
      suggestedType: null,
    }
  }

  const detected = resolveDetectedClientType(ocrResponse)
  const mapTargets = CLIENT_TYPE_OCR_TARGETS[String(currentType || '').trim()]
    || (detected.clientType ? CLIENT_TYPE_OCR_TARGETS[detected.clientType] : null)
    || CLIENT_OCR_TARGETS

  const flat = flattenOcrFields(ocrResponse.fields, {
    dateAs: 'date',
    targetFields: mapTargets,
    extras: ocrResponse.extras,
  })

  const internal = ocrResponse.extras?.fields_internal || {}
  const internalValue = (key) => {
    const entry = internal[key]
    if (entry && typeof entry === 'object' && 'value' in entry) return entry.value
    return entry
  }

  const number = firstText(
    flat.number,
    flat.licenseNo,
    internalValue('document_number'),
    internalValue('certificate_number'),
    internalValue('policy_number'),
    internalValue('abn'),
  )
  const issuer = firstText(flat.issuer, internalValue('issuing_body'))
  const country = firstText(flat.country, internalValue('country'))
  const cover = firstText(flat.insuranceType, internalValue('cover_type'))
  const holderNameRaw = firstText(
    internalValue('full_name'),
    ocrResponse.fields?.full_name?.value,
    ocrResponse.fields?.fullName?.value,
  )
  const holderName = looksLikePersonName(holderNameRaw) ? holderNameRaw : ''
  const detectedTitle = firstText(
    ocrResponse.document_title_detected,
    Array.isArray(ocrResponse.top_candidate_types)
      ? ocrResponse.top_candidate_types[0]?.display_name
      : '',
  )
  const isLicence = detected.slug === 'drivers_licence'
    || detected.clientType === 'Driving_Licence'
    || IDENTITY_TYPES.has(currentType)

  const { expiresAt, issuedAt } = isLicence
    ? resolveLicenceDates(ocrResponse, flat)
    : {
      expiresAt: flat.expiryDate instanceof Date && !Number.isNaN(flat.expiryDate.getTime())
        ? flat.expiryDate
        : null,
      issuedAt: flat.issuedDate instanceof Date && !Number.isNaN(flat.issuedDate.getTime())
        ? flat.issuedDate
        : null,
    }

  const suggestedTitle = buildCleanTitle({
    detectedTitle,
    typeLabel: detected.clientType
      ? (CLIENT_TYPE_LABEL[detected.clientType] || typeLabel)
      : typeLabel,
    cover,
  })

  const patch = {}
  const filledKeys = []
  const typeConfidenceOk = detected.confidence == null || detected.confidence >= 0.7

  if (
    detected.clientType
    && typeConfidenceOk
    && (overwrite || !String(currentType || '').trim() || currentType === 'Other')
  ) {
    patch.type = detected.clientType
    filledKeys.push('type')
  }

  assignPatchValue(patch, filledKeys, 'title', suggestedTitle, {
    overwrite,
    current: currentTitle,
  })
  assignPatchValue(patch, filledKeys, 'number', number, {
    overwrite,
    current: currentNumber,
  })
  assignPatchValue(
    patch,
    filledKeys,
    'issuer',
    issuer && !looksLikeCountryHeader(issuer) ? issuer : '',
    { overwrite, current: currentIssuer },
  )
  assignPatchValue(patch, filledKeys, 'country', country, {
    overwrite,
    current: currentCountry,
  })
  assignPatchValue(patch, filledKeys, 'holderName', holderName, {
    overwrite,
    current: currentHolderName,
  })
  assignPatchValue(patch, filledKeys, 'issuedAt', issuedAt, {
    overwrite,
    current: currentIssuedAt,
  })
  assignPatchValue(patch, filledKeys, 'expiresAt', expiresAt, {
    overwrite,
    current: currentExpiresAt,
  })

  const extracted = {
    detectedTitle: detectedTitle || null,
    detectedTypeSlug: detected.slug,
    suggestedClientType: detected.clientType,
    typeConfidence: detected.confidence,
    number: number || null,
    issuer: issuer && !looksLikeCountryHeader(issuer) ? issuer : null,
    country: country || null,
    holderName: holderName || null,
    cover: cover || null,
    issuedAt: issuedAt || null,
    expiresAt: expiresAt || null,
  }

  const status = ocrResponse.extraction_status
    || (filledKeys.length ? 'ok' : 'failed')

  return {
    patch,
    filledKeys,
    status,
    extracted,
    suggestedType: detected.clientType,
  }
}

export const CLIENT_OCR_TARGET_FIELDS = CLIENT_OCR_TARGETS
export const CLIENT_DOCUMENT_TYPE_LABEL = CLIENT_TYPE_LABEL
export { OCR_SLUG_TO_CLIENT_TYPE }
