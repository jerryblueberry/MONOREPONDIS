import api from './axios';

/**
 * Normalize admin envelopes to always expose `.data`.
 * Supports both { status: 'success', data } and legacy { success, data }.
 */
function unwrapAdmin(payload) {
  if (!payload || typeof payload !== 'object') return { data: payload };
  if (payload.data !== undefined) return payload;
  return { ...payload, data: payload };
}

export async function fetchWorkerComplianceSummary() {
  const { data } = await api.get('/admin/compliance/workers/summary');
  return unwrapAdmin(data);
}

export async function fetchComplianceDocuments(params = {}) {
  const { data } = await api.get('/admin/compliance/documents', { params });
  return unwrapAdmin(data);
}

export async function fetchExpiringCredentials(days = 30) {
  const { data } = await api.get('/admin/compliance/expiring', { params: { days } });
  return unwrapAdmin(data);
}

export async function fetchDocumentExpiryOverview() {
  const { data } = await api.get('/admin/document-expiry/overview');
  return unwrapAdmin(data);
}

export async function fetchDocumentExpiryList(params = {}) {
  const { data } = await api.get('/admin/document-expiry', { params });
  return unwrapAdmin(data);
}

export async function fetchDocumentExpiryDetail(profileId, certId) {
  const { data } = await api.get(`/admin/document-expiry/${profileId}/${certId}`);
  return unwrapAdmin(data);
}

export async function remindDocumentExpiry(profileId, certId, body = {}) {
  const { data } = await api.post(`/admin/document-expiry/${profileId}/${certId}/remind`, body);
  return unwrapAdmin(data);
}

export async function patchDocumentExpiryDate(profileId, certId, body) {
  const { data } = await api.patch(`/admin/document-expiry/${profileId}/${certId}/date`, body);
  return unwrapAdmin(data);
}

export async function fetchNotificationDeliveries(params = {}) {
  const { data } = await api.get('/admin/notifications/delivery', { params });
  return unwrapAdmin(data);
}

export async function fetchWorkerEligibility(workerProfileId, params = {}) {
  const { data } = await api.get(`/admin/compliance/workers/${workerProfileId}/eligibility`, {
    params,
  });
  return unwrapAdmin(data);
}

export async function fetchOperationalQueues() {
  const { data } = await api.get('/admin/queues');
  return unwrapAdmin(data);
}

export async function fetchCorrectionQueue(params = {}) {
  const { data } = await api.get('/progress-note/correction-queue', { params });
  return unwrapAdmin(data);
}

export async function resolveCorrectionRequest(noteId, requestId, body) {
  const { data } = await api.post(
    `/progress-note/${noteId}/correction-request/${requestId}/resolve`,
    body,
  );
  return unwrapAdmin(data);
}

/** Phase 3 — marketplace */
export async function fetchMatchingAssignments(params = {}) {
  const { data } = await api.get('/admin/matching/assignments', { params });
  return unwrapAdmin(data);
}

export async function fetchMatchingAssignment(jobId) {
  const { data } = await api.get(`/admin/matching/assignments/${jobId}`);
  return unwrapAdmin(data);
}

export async function refreshAssignmentSnapshot(jobId, body = {}) {
  const { data } = await api.post(`/admin/matching/assignments/${jobId}/snapshot`, body);
  return unwrapAdmin(data);
}

export async function fetchUnmatchedClients(params = {}) {
  const { data } = await api.get('/admin/matching/unmatched-clients', { params });
  return unwrapAdmin(data);
}

export async function fetchMatchingUtilization() {
  const { data } = await api.get('/admin/matching/utilization');
  return unwrapAdmin(data);
}

export async function fetchMatchingAvailability(params = {}) {
  const { data } = await api.get('/admin/matching/availability', { params });
  return unwrapAdmin(data);
}

/** Phase 4 — governance */
export async function fetchPlatformSettings() {
  const { data } = await api.get('/admin/platform/settings');
  return unwrapAdmin(data);
}

export async function updatePlatformSettings(payload) {
  const { data } = await api.patch('/admin/platform/settings', payload);
  return unwrapAdmin(data);
}

export async function fetchComplianceRequirements(params = {}) {
  const { data } = await api.get('/admin/platform/compliance-requirements', { params });
  return unwrapAdmin(data);
}

export async function createComplianceRequirement(payload) {
  const { data } = await api.post('/admin/platform/compliance-requirements', payload);
  return unwrapAdmin(data);
}

export async function updateComplianceRequirement(id, payload) {
  const { data } = await api.patch(`/admin/platform/compliance-requirements/${id}`, payload);
  return unwrapAdmin(data);
}

export async function fetchIncidents(params = {}) {
  const { data } = await api.get('/admin/platform/incidents', { params });
  return unwrapAdmin(data);
}

export async function fetchIncident(id) {
  const { data } = await api.get(`/admin/platform/incidents/${id}`);
  return unwrapAdmin(data);
}

export async function createIncident(payload) {
  const { data } = await api.post('/admin/platform/incidents', payload);
  return unwrapAdmin(data);
}

export async function updateIncidentStatus(id, payload) {
  const { data } = await api.patch(`/admin/platform/incidents/${id}/status`, payload);
  return unwrapAdmin(data);
}

export async function fetchConsentVersions() {
  const { data } = await api.get('/admin/platform/consent-versions');
  return unwrapAdmin(data);
}

export async function createConsentVersion(payload) {
  const { data } = await api.post('/admin/platform/consent-versions', payload);
  return unwrapAdmin(data);
}

export async function publishConsentVersion(id) {
  const { data } = await api.post(`/admin/platform/consent-versions/${id}/publish`);
  return unwrapAdmin(data);
}

export async function fetchPlatformAudit(params = {}) {
  const { data } = await api.get('/admin/platform/audit', { params });
  return unwrapAdmin(data);
}

/** Phase 5 — advanced insights */
export async function fetchInsightsOverview(params = {}) {
  const { data } = await api.get('/admin/insights/overview', { params });
  return unwrapAdmin(data);
}

export async function fetchInsightsForecast(params = {}) {
  const { data } = await api.get('/admin/insights/forecast', { params });
  return unwrapAdmin(data);
}

export async function fetchInsightsQuality() {
  const { data } = await api.get('/admin/insights/quality');
  return unwrapAdmin(data);
}

export async function fetchInsightsGeo(params = {}) {
  const { data } = await api.get('/admin/insights/geo', { params });
  return unwrapAdmin(data);
}
