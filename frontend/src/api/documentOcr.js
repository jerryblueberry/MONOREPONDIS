import api from './axios';

/**
 * Ask the Node host to run Document Intelligence OCR for a Cloudinary URL.
 * Soft-fails by returning null when OCR is unavailable — callers keep manual entry.
 *
 * @param {object} payload
 * @returns {Promise<object|null>} DocumentExtractionResponse or null
 */
export async function processCertificationDocument(payload) {
  try {
    const response = await api.post('/documents/process', payload, {
      timeout: 90000,
    });
    if (response?.data?.success && response.data.data) {
      return response.data.data;
    }
    return null;
  } catch (error) {
    console.warn('OCR process skipped:', error?.response?.data?.message || error.message);
    return null;
  }
}
