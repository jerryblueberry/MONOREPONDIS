import api from './axios'
import { buildOcrProcessPayload } from './documentOcr'

/**
 * Admin Document Intelligence — host proxy only (never call :8001 from the browser).
 *
 * Cleaner admin approach (both buttons use LLM):
 * - Extract           → `use_llm: true`, `use_llm_rag: true`, `force: false` (cache OK)
 * - Enhance with AI   → `use_llm: true`, `use_llm_rag: true`, `force: true`  (fresh run)
 *
 * Target worker identity is filled by the Node admin proxy.
 */

export const processWorkerDocument = async (workerId, payload = {}, options = {}) => {
  const forceFresh = Boolean(
    options.force
    ?? options.enhanceWithAi
    ?? payload.enhanceWithAi
    ?? payload.force,
  )
  const {
    enhanceWithAi: _e,
    enhance_with_ai: _e2,
    ...rest
  } = payload

  const body = {
    ...buildOcrProcessPayload(rest, {
      useLlm: true,
      force: forceFresh,
    }),
    enhanceWithAi: forceFresh,
  }

  const { data } = await api.post(
    `/admin/workers/${workerId}/documents/process`,
    body,
    { timeout: 90000 },
  )
  return data
}

export const listWorkerDocumentReviews = async (workerId, params = {}) => {
  const { data } = await api.get(`/admin/workers/${workerId}/document-reviews`, { params })
  return data
}

export const getDocumentReview = async (reviewId) => {
  const { data } = await api.get(`/admin/document-reviews/${reviewId}`)
  return data
}

export const submitDocumentReview = async (reviewId, body) => {
  const { data } = await api.post(`/admin/document-reviews/${reviewId}/submit`, body)
  return data
}
