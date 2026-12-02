import api from './axios';

export const fetchProgressNotes = async ({
  timesheetId,
  workerId,
  page = 1,
  limit = 10,
  includeAuditLogs,
} = {}) => {
  const response = await api.get(`/progress-note/get/${timesheetId}`, {
    params: {
      ...(workerId ? { workerId } : {}),
      page,
      limit,
      ...(includeAuditLogs === true ? { includeAuditLogs: 'true' } : {}),
      ...(includeAuditLogs === false ? { includeAuditLogs: 'false' } : {}),
    },
  });
  return response.data;
};

export const createProgressNote = async (payload) => {
  const response = await api.post('/progress-note', payload);
  return response.data;
};

export const updateProgressNote = async (id, payload) => {
  const response = await api.put(`/progress-note/${id}`, payload);
  return response.data;
};

export const submitProgressNote = async (id, payload = {}) => {
  const response = await api.post(`/progress-note/${id}/submit`, payload);
  return response.data;
};

export const addProgressNoteAddendum = async (id, { reason, body }) => {
  const response = await api.post(`/progress-note/${id}/addenda`, { reason, body });
  return response.data;
};

/** Soft-discard draft or soft-archive locked note. */
export const archiveProgressNote = async (id, { reason } = {}) => {
  const response = await api.delete(`/progress-note/${id}`, {
    data: reason ? { reason } : undefined,
    params: reason ? { reason } : undefined,
  });
  return response.data;
};

/** @deprecated Prefer archiveProgressNote — hard delete removed. */
export const deleteProgressNote = archiveProgressNote;

export const getProgressNoteById = async (id, { includeAuditLogs = false } = {}) => {
  const response = await api.get(`/progress-note/${id}`, {
    params: { includeAuditLogs },
  });
  return response.data;
};

export const getProgressNoteAuditLogs = async (id, { page = 1, limit = 20 } = {}) => {
  const response = await api.get(`/progress-note/${id}/audit-logs`, {
    params: { page, limit },
  });
  return response.data;
};

export const fetchProgressNoteVersions = async (id, { limit = 20 } = {}) => {
  const response = await api.get(`/progress-note/${id}/versions`, {
    params: { limit },
  });
  return response.data;
};

export const fetchProgressNoteReviewQueue = async ({
  page = 1,
  limit = 20,
  clientName,
  startDate,
  endDate,
  status,
} = {}) => {
  const response = await api.get('/progress-note/review-queue', {
    params: {
      page,
      limit,
      ...(clientName ? { clientName } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(status ? { status } : {}),
    },
  });
  return response.data;
};

export const reviewProgressNote = async (id, { decision, comment } = {}) => {
  const response = await api.post(`/progress-note/${id}/review`, { decision, comment });
  return response.data;
};

export const requestProgressNoteCorrection = async (id, { reason } = {}) => {
  const response = await api.post(`/progress-note/${id}/correction-request`, { reason });
  return response.data;
};

export const fetchProgressNoteTemplates = async ({ includeInactive = false } = {}) => {
  const response = await api.get('/progress-note/templates', {
    params: includeInactive ? { includeInactive: true } : undefined,
  });
  return response.data;
};

export const createProgressNoteTemplate = async (payload) => {
  const response = await api.post('/progress-note/templates', payload);
  return response.data;
};

export const updateProgressNoteTemplate = async (id, payload) => {
  const response = await api.put(`/progress-note/templates/${id}`, payload);
  return response.data;
};

export const deactivateProgressNoteTemplate = async (id) => {
  const response = await api.delete(`/progress-note/templates/${id}`);
  return response.data;
};

export const addProgressNoteAttachment = async (id, payload) => {
  const response = await api.post(`/progress-note/${id}/attachments`, payload);
  return response.data;
};

export const removeProgressNoteAttachment = async (id, attachmentId) => {
  const response = await api.delete(`/progress-note/${id}/attachments/${attachmentId}`);
  return response.data;
};
