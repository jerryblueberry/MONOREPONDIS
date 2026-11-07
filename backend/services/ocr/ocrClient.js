const { logger } = require('../../config/logger');

const DEFAULT_OCR_URL = 'http://127.0.0.1:8001';
const DEFAULT_TIMEOUT_MS = 90000;

/**
 * Call the AecusCare Document Intelligence service.
 * Never logs field values or full file URLs.
 *
 * @param {object} payload - ProcessDocumentRequest body
 * @returns {Promise<object>} DocumentExtractionResponse
 */
async function processDocument(payload) {
  const baseUrl = (process.env.OCR_SERVER_URL || DEFAULT_OCR_URL).replace(/\/$/, '');
  const apiKey = process.env.OCR_INTERNAL_API_KEY || process.env.INTERNAL_API_KEY;

  if (!apiKey) {
    const err = new Error('OCR_INTERNAL_API_KEY is not configured');
    err.statusCode = 503;
    throw err;
  }

  if (!payload?.file_url) {
    const err = new Error('file_url is required');
    err.statusCode = 400;
    throw err;
  }

  const body = { ...payload };
  if (!Array.isArray(body.target_fields) || body.target_fields.length === 0) {
    delete body.target_fields;
  }

  const url = `${baseUrl}/api/v1/documents/process`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      logger.warn('OCR processDocument failed', {
        status: response.status,
        extractionStatus: data?.extraction_status || null,
        documentType: data?.document_type || payload.expected_document_type || null,
      });
      const err = new Error(
        data?.detail
          ? (typeof data.detail === 'string' ? data.detail : 'OCR request validation failed')
          : `OCR service returned ${response.status}`
      );
      err.statusCode = response.status >= 500 ? 502 : response.status;
      err.ocrBody = data;
      throw err;
    }

    logger.info('OCR processDocument ok', {
      documentId: data?.document_id,
      documentType: data?.document_type,
      extractionStatus: data?.extraction_status,
      hostFieldMode: Boolean(data?.host_field_mode),
      fieldCount: data?.fields ? Object.keys(data.fields).length : 0,
      cacheHit: Boolean(data?.cache_hit),
    });

    return data;
  } catch (error) {
    if (error.name === 'AbortError') {
      const err = new Error('OCR service timed out');
      err.statusCode = 504;
      throw err;
    }
    if (error.statusCode) throw error;

    logger.warn('OCR processDocument network error', {
      message: error.message,
      expectedType: payload.expected_document_type || null,
    });
    const err = new Error('OCR service unavailable');
    err.statusCode = 503;
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  processDocument,
};
