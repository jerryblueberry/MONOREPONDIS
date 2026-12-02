/**
 * Consistent read of Document Intelligence process responses for the host UI.
 * Aligns with the AecusCare OCR process guide (llm_assist, issues, extraction_context).
 */

const AI_SOURCES = new Set(['groq', 'local_llm'])

/** Meta / noisy codes — never show these as user-facing issues. */
const META_ISSUE_CODES = new Set([
  'TEXT_SOURCE',
  'PAGES',
  'DATE_UNPARSEABLE',
  'LOW_OCR_QUALITY',
])

/**
 * Host projection often requests every boost field — missing insurance/visa keys
 * on an ID card are not useful client messaging.
 */
const NOISY_HOST_FIELD_CODES = new Set([
  'insuranceType',
  'state',
  'country',
  'degree',
  'subclass',
  'workerScreeningId',
  'policeRefNo',
  'qualification_title',
  'date_of_birth',
])

const softenClientIssueMessage = (message, audience) => {
  if (audience !== 'client' || !message) return message
  return String(message)
    .replace(/correct worker is selected/gi, 'profile name is correct')
    .replace(/\bworker registered name\b/gi, 'registered name')
    .replace(/\bworker\b/gi, 'profile')
    .replace(/current certificate/gi, 'current document')
}

const severityRank = (severity) => {
  const key = String(severity || '').toLowerCase()
  if (key === 'fail' || key === 'error') return 0
  if (key === 'warn' || key === 'warning') return 1
  return 2
}

export const getFieldSource = (envelope) => {
  if (!envelope || typeof envelope !== 'object') return null
  return envelope.source || null
}

export const getAiSuggestedFieldKeys = (ocrResponse) => {
  const fields = ocrResponse?.fields
  const internal = ocrResponse?.extras?.fields_internal
  const keys = new Set()

  const collect = (bag) => {
    if (!bag || typeof bag !== 'object') return
    Object.entries(bag).forEach(([key, envelope]) => {
      if (AI_SOURCES.has(getFieldSource(envelope))) keys.add(key)
    })
  }

  collect(fields)
  collect(internal)
  return [...keys]
}

const issueCode = (item) => {
  if (typeof item === 'string') return item.toUpperCase()
  return String(item?.code || item?.type || '').toUpperCase()
}

const issueUserMessage = (item) => {
  if (typeof item === 'string') return null
  const message = item?.user_message || item?.message || null
  if (!message) return null
  const text = String(message).trim()
  if (!text) return null
  // Drop messages that are just the raw code / meta token
  if (META_ISSUE_CODES.has(text.toUpperCase())) return null
  if (text === item?.code) return null
  return text
}

export const getIssueMessages = (ocrResponse, options = {}) => {
  const audience = options.audience || 'worker'
  const issues = Array.isArray(ocrResponse?.issues) ? ocrResponse.issues : []
  const warnings = Array.isArray(ocrResponse?.warnings) ? ocrResponse.warnings : []
  const complianceChecks = Array.isArray(ocrResponse?.compliance?.checks)
    ? ocrResponse.compliance.checks.filter((item) => item && item.passed === false)
    : []

  const rows = [...issues, ...warnings, ...complianceChecks]
    .filter((item) => {
      const code = issueCode(item)
      if (META_ISSUE_CODES.has(code)) return false
      // Info-only LLM candidate noise — covered by llm_assist.user_hint
      if (code === 'LOCAL_LLM_CANDIDATE') return false
      // Duplicate expiry wording — keep DOC_EXPIRED only
      if (code === 'EXPIRED') return false
      const field = String(item?.field || '').trim()
      if (code === 'FIELD_MISSING' && NOISY_HOST_FIELD_CODES.has(field)) return false
      return Boolean(issueUserMessage(item))
    })
    .sort((a, b) => severityRank(a?.severity) - severityRank(b?.severity))

  const seen = new Set()
  const messages = []
  for (const item of rows) {
    const message = softenClientIssueMessage(issueUserMessage(item), audience)
    if (!message || seen.has(message)) continue
    seen.add(message)
    messages.push(message)
  }
  return messages
}

export const hasNameMismatch = (ocrResponse) => {
  if (ocrResponse?.compliance?.name_matches_worker === false) return true

  const warningsAndIssues = [
    ...(Array.isArray(ocrResponse?.warnings) ? ocrResponse.warnings : []),
    ...(Array.isArray(ocrResponse?.issues) ? ocrResponse.issues : []),
  ]
  if (warningsAndIssues.some((item) => issueCode(item).includes('NAME_MISMATCH'))) {
    return true
  }

  // Only failed compliance checks — NAME_MATCHES_WORKER is also present when passed.
  const failedChecks = Array.isArray(ocrResponse?.compliance?.checks)
    ? ocrResponse.compliance.checks.filter((item) => item && item.passed === false)
    : []
  return failedChecks.some((item) => {
    const code = issueCode(item)
    return code.includes('NAME_MISMATCH') || code === 'NAME_MATCHES_WORKER'
  })
}

export const getExtractedFullName = (ocrResponse) => {
  const fields = ocrResponse?.fields || {}
  const internal = ocrResponse?.extras?.fields_internal || {}
  const envelope = fields.fullName
    || fields.full_name
    || internal.full_name
    || internal.fullName
  if (!envelope) return null
  const raw = typeof envelope === 'object' && 'value' in envelope ? envelope.value : envelope
  if (raw == null || raw === '') return null
  const text = String(raw).trim()
  if (!text) return null
  // Country headers are not personal names — skip side-by-side compare noise
  if (/jamhuri|republic of|government of|commonwealth/i.test(text)) return null
  return text
}

export const hasHintMismatch = (ocrResponse) => {
  const rows = [
    ...(Array.isArray(ocrResponse?.warnings) ? ocrResponse.warnings : []),
    ...(Array.isArray(ocrResponse?.issues) ? ocrResponse.issues : []),
  ]
  if (rows.some((item) => issueCode(item) === 'HINT_MISMATCH')) return true

  const context = ocrResponse?.extras?.extraction_context || {}
  const hinted = String(context.hinted_document_type || '').trim()
  const classified = String(context.classified_document_type || '').trim()
  return Boolean(hinted && classified && hinted !== classified)
}

export const getDetectedDocumentLabel = (ocrResponse) => {
  const title = String(ocrResponse?.document_title_detected || '').trim()
  if (title) return title
  const top = Array.isArray(ocrResponse?.top_candidate_types)
    ? ocrResponse.top_candidate_types[0]
    : null
  if (top && typeof top === 'object' && top.display_name) {
    return String(top.display_name).trim() || null
  }
  const context = ocrResponse?.extras?.extraction_context || {}
  const slug = String(context.classified_document_type || '').trim()
  if (!slug) return null
  return slug.replace(/_/g, ' ')
}

/**
 * Single review model for drawers / toasts — never invent PII beyond response fields.
 */
export const summarizeOcrReview = (ocrResponse, options = {}) => {
  const {
    fallbackHint = '',
    workerDisplayName = null,
    aiSuggestedKeys: patchAiKeys = null,
    extractedSummary = null,
    audience = 'worker',
  } = options

  if (!ocrResponse) {
    return {
      status: 'unavailable',
      needsReview: true,
      canAutoApprove: false,
      hint: fallbackHint || 'Automatic extraction was unavailable. You can enter the details manually.',
      issueMessages: [],
      aiSuggestedKeys: [],
      nameMismatch: false,
      hintMismatch: false,
      workerDisplayName: workerDisplayName || null,
      extractedFullName: null,
      detectedDocumentLabel: null,
      nameMatchScore: null,
      llmAssist: null,
      extractionContext: null,
      complianceOverall: null,
      unseenDocument: false,
      topCandidateTypes: [],
      extractedSummary: null,
    }
  }

  const status = ocrResponse.extraction_status || 'completed'
  const llmAssist = ocrResponse.extras?.llm_assist || null
  const extractionContext = ocrResponse.extras?.extraction_context || null
  const complianceOverall = ocrResponse.compliance?.overall || null
  const aiSuggestedKeys = Array.isArray(patchAiKeys)
    ? patchAiKeys
    : getAiSuggestedFieldKeys(ocrResponse)
  const issueMessages = getIssueMessages(ocrResponse, { audience })
  const nameMismatch = hasNameMismatch(ocrResponse)
  const hintMismatch = hasHintMismatch(ocrResponse)
  const extractedFullName = getExtractedFullName(ocrResponse)
  const detectedDocumentLabel = getDetectedDocumentLabel(ocrResponse)
  const nameMatchScore = typeof ocrResponse.name_match_score === 'number'
    ? ocrResponse.name_match_score
    : (typeof ocrResponse.compliance?.name_match_score === 'number'
      ? ocrResponse.compliance.name_match_score
      : null)
  const unseenDocument = Boolean(extractionContext?.unseen_document)
  const topCandidateTypes = Array.isArray(extractionContext?.top_candidate_types)
    ? extractionContext.top_candidate_types
    : (Array.isArray(ocrResponse.top_candidate_types)
      ? ocrResponse.top_candidate_types.map((item) => (
        typeof item === 'string' ? item : item?.document_type
      )).filter(Boolean)
      : [])

  const needsReview = status === 'needs_review'
    || status === 'failed'
    || complianceOverall === 'fail'
    || nameMismatch
    || hintMismatch
    || unseenDocument
    || aiSuggestedKeys.length > 0

  // Prefer fail-level compliance / issues over LLM marketing copy.
  let hint = fallbackHint
  if (issueMessages[0]) {
    hint = issueMessages[0]
  } else if (hintMismatch && detectedDocumentLabel) {
    hint = `This looks like a ${detectedDocumentLabel}. Confirm the document type before saving.`
  } else if (ocrResponse.status_user_message) {
    hint = String(ocrResponse.status_user_message)
  } else if (llmAssist?.user_hint) {
    hint = String(llmAssist.user_hint)
  } else if (aiSuggestedKeys.length) {
    hint = 'Some fields are AI-suggested — please confirm before saving.'
  } else if (!hint) {
    hint = 'Document details updated from your file. Please review before saving.'
  }

  return {
    status,
    needsReview,
    canAutoApprove: !needsReview && status === 'completed' && complianceOverall !== 'fail',
    hint,
    issueMessages,
    aiSuggestedKeys,
    nameMismatch,
    hintMismatch,
    workerDisplayName: workerDisplayName || null,
    extractedFullName,
    detectedDocumentLabel,
    nameMatchScore,
    llmAssist,
    extractionContext,
    complianceOverall,
    unseenDocument,
    topCandidateTypes,
    extractedSummary: extractedSummary || null,
  }
}
