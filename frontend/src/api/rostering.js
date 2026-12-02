import api from './axios';

const unwrap = (payload) => {
  if (!payload || typeof payload !== 'object') return { data: payload };
  if (payload.data !== undefined) return payload;
  return { ...payload, data: payload };
};

export const isRosteringUiEnabled = () => {
  const flag = import.meta.env.VITE_ROSTERING_ENABLED;
  return flag === '1' || flag === 'true' || flag === 'yes';
};

export async function fetchAdminShifts(params = {}) {
  const { data } = await api.get('/admin/roster/shifts', { params });
  return unwrap(data);
}

export async function fetchAdminShift(id) {
  const { data } = await api.get(`/admin/roster/shifts/${id}`);
  return unwrap(data);
}

export async function createAdminShift(body) {
  const { data } = await api.post('/admin/roster/shifts', body);
  return unwrap(data);
}

export async function matchAdminShift(id, body = {}) {
  const { data } = await api.post(`/admin/roster/shifts/${id}/match`, body);
  return unwrap(data);
}

export async function offerAdminShift(id, workerIds) {
  const { data } = await api.post(`/admin/roster/shifts/${id}/offers`, { workerIds });
  return unwrap(data);
}

export async function fetchApprovals() {
  const { data } = await api.get('/admin/roster/approvals');
  return unwrap(data);
}

export async function approveAssignment(id, body = {}) {
  const { data } = await api.post(`/admin/roster/assignments/${id}/approve`, body);
  return unwrap(data);
}

export async function rejectAssignment(id, body) {
  const { data } = await api.post(`/admin/roster/assignments/${id}/reject`, body);
  return unwrap(data);
}

export async function fetchRosterRisk() {
  const { data } = await api.get('/admin/roster/risk');
  return unwrap(data);
}

export async function cancelAdminShift(id, body) {
  const { data } = await api.post(`/admin/roster/shifts/${id}/cancel`, body);
  return unwrap(data);
}

export async function fetchWorkerOffers() {
  const { data } = await api.get('/worker/roster/offers');
  return unwrap(data);
}

export async function respondWorkerOffer(id, body) {
  const { data } = await api.post(`/worker/roster/offers/${id}/respond`, body);
  return unwrap(data);
}

export async function fetchWorkerRoster(params = {}) {
  const { data } = await api.get('/worker/roster', { params });
  return unwrap(data);
}

export async function workerCheckIn(shiftId) {
  const { data } = await api.post(`/worker/roster/shifts/${shiftId}/check-in`);
  return unwrap(data);
}

export async function workerCheckOut(shiftId) {
  const { data } = await api.post(`/worker/roster/shifts/${shiftId}/check-out`);
  return unwrap(data);
}

export async function fetchClientRoster(params = {}) {
  const { data } = await api.get('/client/roster', { params });
  return unwrap(data);
}

export async function createClientChangeRequest(body) {
  const { data } = await api.post('/client/roster/change-requests', body);
  return unwrap(data);
}
