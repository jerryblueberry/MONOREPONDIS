import api from './axios';

/**
 * Client talent-pool browse — GET /client/matching/workers
 * Supports page, limit, search, location, skills, maxHourlyRate,
 * requireNdisScreening, sortBy (relevance|rating|rate|newest), sortOrder.
 */
export async function fetchMatchingWorkers(params = {}) {
  const { data } = await api.get('/client/matching/workers', { params });
  return data;
}

export async function fetchMatchingWorker(workerId) {
  const { data } = await api.get(`/client/matching/workers/${workerId}`);
  return data;
}

export async function fetchMatchingStats() {
  const { data } = await api.get('/client/matching/stats');
  return data;
}

export async function fetchMatchingSkills() {
  const { data } = await api.get('/client/matching/skills');
  return data;
}
