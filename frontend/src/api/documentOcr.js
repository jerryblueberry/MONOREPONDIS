import api from './axios'
import { summarizeOcrReview } from '../lib/documentOcr/ocrReview'

export {
  getAiSuggestedFieldKeys,
  getIssueMessages,
  summarizeOcrReview,
} from '../lib/documentOcr/ocrReview'

/**
 * Build the host → OCR `/documents/process` body.
 *
 * Way 1 (default): OCR only — `use_llm: false`, `force: false` (cache OK).
 * Way 2 (enhance): OCR + LLM gap-fill — `use_llm: true`, `force: true`, `use_llm_rag: true`.
 *
 * @param {object} payload - Domain fields (file_url, certification_type_name, …)
 * @param {{ useLlm?: boolean, enhanceWithAi?: boolean, force?: boolean }} [options]
 */
export const buildOcrProcessPayload = (payload = {}, options = {}) => {
  const enhance = Boolean(
    options.useLlm
    ?? options.enhanceWithAi
    ?? payload.use_llm,
  )
  const {
    use_llm: _useLlm,
    use_llm_rag: _useLlmRag,
    force: payloadForce,
    compliance_profile: complianceProfile,
    ...rest
  } = payload

  const forceOverride = options.force !== undefined
    ? Boolean(options.force)
    : payloadForce

  const withCompliance = {
    ...rest,
    compliance_profile: complianceProfile || 'aged_care',
  }

  if (enhance) {
    return {
      ...withCompliance,
      force: forceOverride === undefined ? true : Boolean(forceOverride),
      use_llm: true,
      use_llm_rag: true,
    }
  }

  return {
    ...withCompliance,
    force: forceOverride === undefined ? false : Boolean(forceOverride),
    use_llm: false,
    use_llm_rag: null,
  }
}

/**
 * Production helper — known type vs enhance / unseen.
 * Matches the OCR process guide `processBodyForUpload`.
 */
export const processBodyForUpload = ({
  file_url,
  expected_document_type = null,
  hinted_document_type = null,
  certification_type_name,
  worker_display_name,
  residency_status,
  target_fields,
  external_document_id,
  enhanceWithAi = false,
  compliance_profile = 'aged_care',
  ...rest
} = {}) => {
  const known = Boolean(expected_document_type || hinted_document_type)
  const enhance = Boolean(enhanceWithAi)
  const unseen = !known
  const useLlm = enhance || unseen
  const typeSlug = expected_document_type || hinted_document_type || undefined

  return buildOcrProcessPayload(
    {
      file_url,
      external_document_id,
      expected_document_type: typeSlug,
      hinted_document_type: typeSlug,
      certification_type_name: certification_type_name || undefined,
      worker_display_name: worker_display_name || undefined,
      residency_status: residency_status || undefined,
      target_fields,
      compliance_profile,
      ...rest,
    },
    { useLlm, force: useLlm },
  )
}

/**
 * Ask the Node host to run Document Intelligence OCR for a Cloudinary URL.
 * Soft-fails by returning null when OCR is unavailable — callers keep manual entry.
 */
export async function processCertificationDocument(payload, options = {}) {
  try {
    const body = buildOcrProcessPayload(payload, options)
    const response = await api.post('/documents/process', body, {
      timeout: 90000,
    })
    if (response?.data?.success && response.data.data) {
      return response.data.data
    }
    return null
  } catch (error) {
    console.warn('OCR process skipped:', error?.response?.data?.message || error.message)
    return null
  }
}

/**
 * Client document upload → host `/client/documents/process` → same OCR service.
 * Soft-fails to null (manual entry). `skipped: true` when type opts out (e.g. medical).
 */
export async function processClientDocument(payload, options = {}) {
  try {
    const body = buildOcrProcessPayload(payload, options)
    const response = await api.post('/client/documents/process', body, {
      timeout: 90000,
    })
    if (response?.data?.skipped) {
      return { skipped: true, message: response.data.message || '' }
    }
    if (response?.data?.success && response.data.data) {
      return response.data.data
    }
    return null
  } catch (error) {
    console.warn('Client OCR process skipped:', error?.response?.data?.message || error.message)
    return null
  }
}

/** Prefer server UI-safe hint when LLM ran / skipped. */
export const buildOcrReviewHint = (ocrResponse, fallback = '') => (
  summarizeOcrReview(ocrResponse, { fallbackHint: fallback }).hint
)
