import api from './axios';

export async function createJob(payload) {
  const { data } = await api.post('/jobs', payload);
  return data;
}

export async function listMyJobs() {
  const { data } = await api.get('/jobs/mine');
  return data;
}

export async function publishJob(jobId) {
  const { data } = await api.post(`/jobs/${jobId}/publish`);
  return data;
}

export async function cancelJob(jobId) {
  const { data } = await api.post(`/jobs/${jobId}/cancel`);
  return data;
}

export async function fillJob(jobId, payload = {}) {
  const { data } = await api.post(`/jobs/${jobId}/fill`, payload);
  return data;
}

export async function fetchJobMatches(jobId, params = {}) {
  const { data } = await api.get(`/jobs/${jobId}/matches`, { params });
  return data;
}

export async function fetchAvailableJobs() {
  const { data } = await api.get('/jobs/available');
  return data;
}

export async function applyToJob(jobId) {
  const { data } = await api.post(`/jobs/${jobId}/apply`);
  return data;
}
