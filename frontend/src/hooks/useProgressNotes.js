import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import {
  createProgressNote,
  updateProgressNote,
  archiveProgressNote,
  submitProgressNote,
  addProgressNoteAddendum,
  fetchProgressNotes,
  getProgressNoteById,
  getProgressNoteAuditLogs,
  fetchProgressNoteTemplates,
  createProgressNoteTemplate,
  updateProgressNoteTemplate,
  deactivateProgressNoteTemplate,
  addProgressNoteAttachment,
  removeProgressNoteAttachment,
} from '../api/progressNote';
import { plainTextLength } from '../components/ui/rich-text/RichTextField';

export const progressNoteKeys = {
  all: ['progressNotes'],
  lists: () => [...progressNoteKeys.all, 'list'],
  list: (filters) => [...progressNoteKeys.lists(), filters],
  details: () => [...progressNoteKeys.all, 'detail'],
  detail: (id) => [...progressNoteKeys.details(), id],
  byTimesheet: (timesheetId, page = 1, limit = 10, includeAuditLogs) => [
    ...progressNoteKeys.all,
    'timesheet',
    timesheetId,
    page,
    limit,
    includeAuditLogs === true ? 'audits' : 'no-audits',
  ],
  audit: (id) => [...progressNoteKeys.all, 'audit', id],
  templates: (filters = {}) => [...progressNoteKeys.all, 'templates', filters],
};

const timesheetIdOf = (value) => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return value._id || value.id || null;
};

export const useProgressNotesByTimesheet = (timesheetId, options = {}) => {
  const {
    page = 1,
    limit = 10,
    enabled = true,
    includeAuditLogs,
    ...queryOptions
  } = options;

  return useQuery({
    queryKey: progressNoteKeys.byTimesheet(timesheetId, page, limit, includeAuditLogs),
    queryFn: async () => {
      const response = await fetchProgressNotes({
        timesheetId,
        page,
        limit,
        includeAuditLogs,
      });
      return response?.data ?? { items: [], total: 0, page: 1, limit, totalPages: 0, auditLogs: [] };
    },
    enabled: Boolean(timesheetId) && enabled,
    staleTime: 2 * 60 * 1000,
    placeholderData: (previous) => previous,
    ...queryOptions,
  });
};

export const useProgressNote = (noteId, options = {}) => {
  const { includeAuditLogs = false, enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: progressNoteKeys.detail(noteId),
    queryFn: async () => {
      const response = await getProgressNoteById(noteId, { includeAuditLogs });
      return response?.data ?? null;
    },
    enabled: Boolean(noteId) && enabled,
    staleTime: 2 * 60 * 1000,
    ...queryOptions,
  });
};

export const useProgressNoteTemplates = (options = {}) => {
  const { enabled = true, includeInactive = false, ...queryOptions } = options;
  return useQuery({
    queryKey: progressNoteKeys.templates({ includeInactive }),
    queryFn: async () => {
      const response = await fetchProgressNoteTemplates({ includeInactive });
      const payload = response?.data ?? response;
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.data)) return payload.data;
      return [];
    },
    enabled,
    staleTime: 10 * 60 * 1000,
    ...queryOptions,
  });
};

export const useCreateProgressNoteTemplate = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;
  return useMutation({
    mutationFn: (payload) => createProgressNoteTemplate(payload),
    onSuccess: (response, variables, context) => {
      toast.success('Template saved');
      queryClient.invalidateQueries({ queryKey: [...progressNoteKeys.all, 'templates'] });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to save template');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useUpdateProgressNoteTemplate = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;
  return useMutation({
    mutationFn: ({ templateId, updateData }) => updateProgressNoteTemplate(templateId, updateData),
    onSuccess: (response, variables, context) => {
      toast.success('Template updated');
      queryClient.invalidateQueries({ queryKey: [...progressNoteKeys.all, 'templates'] });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to update template');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useDeactivateProgressNoteTemplate = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;
  return useMutation({
    mutationFn: (templateId) => deactivateProgressNoteTemplate(templateId),
    onSuccess: (response, variables, context) => {
      toast.success('Template deactivated');
      queryClient.invalidateQueries({ queryKey: [...progressNoteKeys.all, 'templates'] });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to deactivate template');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useAddProgressNoteAttachment = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;
  return useMutation({
    mutationFn: ({ noteId, attachment }) => addProgressNoteAttachment(noteId, attachment),
    onSuccess: (response, variables, context) => {
      if (!variables?.silent) toast.success('Attachment added');
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      if (!variables?.silent) {
        toast.error(error.response?.data?.message || 'Failed to add attachment');
      }
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useRemoveProgressNoteAttachment = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;
  return useMutation({
    mutationFn: ({ noteId, attachmentId }) => removeProgressNoteAttachment(noteId, attachmentId),
    onSuccess: (response, variables, context) => {
      if (!variables?.silent) toast.success('Attachment removed');
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      if (!variables?.silent) {
        toast.error(error.response?.data?.message || 'Failed to remove attachment');
      }
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useProgressNoteAuditLogs = (noteId, options = {}) => {
  const { page = 1, limit = 20, enabled = true, ...queryOptions } = options;

  return useQuery({
    queryKey: [...progressNoteKeys.audit(noteId), page, limit],
    queryFn: async () => {
      const response = await getProgressNoteAuditLogs(noteId, { page, limit });
      return response?.data ?? { logs: [], pagination: { total: 0 } };
    },
    enabled: Boolean(noteId) && enabled,
    staleTime: 60 * 1000,
    ...queryOptions,
  });
};

export const useCreateProgressNote = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;

  return useMutation({
    mutationFn: ({ silent: _silent, ...payload }) => createProgressNote(payload),
    onSuccess: (response, variables, context) => {
      if (!variables?.silent) {
        toast.success(
          variables?.submit || variables?.status === 'submitted'
            ? 'Progress note submitted and locked'
            : 'Draft saved',
        );
      }
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      const timesheetId = timesheetIdOf(variables.timesheetId);
      if (timesheetId) {
        queryClient.invalidateQueries({
          queryKey: [...progressNoteKeys.all, 'timesheet', timesheetId],
        });
      }
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      if (!variables?.silent) {
        toast.error(error.response?.data?.message || 'Failed to create progress note');
      }
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useUpdateProgressNote = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;

  return useMutation({
    mutationFn: ({ noteId, updateData }) => updateProgressNote(noteId, updateData),
    onSuccess: (response, variables, context) => {
      if (!variables?.silent) {
        toast.success('Progress note updated');
      }
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      if (variables.noteId) {
        queryClient.invalidateQueries({ queryKey: progressNoteKeys.detail(variables.noteId) });
      }
      const timesheetId = timesheetIdOf(
        response?.data?.timesheetId || variables.updateData?.timesheetId,
      );
      if (timesheetId) {
        queryClient.invalidateQueries({
          queryKey: [...progressNoteKeys.all, 'timesheet', timesheetId],
        });
      }
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      const code =
        error.response?.data?.code || error.response?.data?.data?.code;
      if (code !== 'VERSION_CONFLICT' && !variables?.silent) {
        toast.error(error.response?.data?.message || 'Failed to update progress note');
      }
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useSubmitProgressNote = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;

  return useMutation({
    mutationFn: ({ noteId, lateReason } = {}) => submitProgressNote(noteId, { lateReason }),
    onSuccess: (response, variables, context) => {
      toast.success('Progress note submitted and locked');
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      if (variables?.noteId) {
        queryClient.invalidateQueries({ queryKey: progressNoteKeys.detail(variables.noteId) });
      }
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to submit progress note');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useAddProgressNoteAddendum = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;

  return useMutation({
    mutationFn: ({ noteId, reason, body }) => addProgressNoteAddendum(noteId, { reason, body }),
    onSuccess: (response, variables, context) => {
      toast.success('Addendum added');
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      if (variables?.noteId) {
        queryClient.invalidateQueries({ queryKey: progressNoteKeys.detail(variables.noteId) });
      }
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to add addendum');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

export const useArchiveProgressNote = (options = {}) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...mutationOptions } = options;

  return useMutation({
    mutationFn: (input) => {
      if (typeof input === 'string') return archiveProgressNote(input);
      return archiveProgressNote(input.noteId, { reason: input.reason });
    },
    onSuccess: (response, variables, context) => {
      const outcome = response?.data?.outcome;
      toast.success(outcome === 'discarded' ? 'Draft discarded' : 'Progress note archived');
      const noteId = typeof variables === 'string' ? variables : variables?.noteId;
      if (noteId) queryClient.removeQueries({ queryKey: progressNoteKeys.detail(noteId) });
      queryClient.invalidateQueries({ queryKey: progressNoteKeys.all });
      onSuccess?.(response, variables, context);
    },
    onError: (error, variables, context) => {
      toast.error(error.response?.data?.message || 'Failed to remove progress note');
      onError?.(error, variables, context);
    },
    ...mutationOptions,
  });
};

/** @deprecated use useArchiveProgressNote */
export const useDeleteProgressNote = useArchiveProgressNote;

const emptyStructuredData = () => ({
  behaviors: [],
  goals: [],
  incident: {
    incidentType: '',
    severity: 'low',
    witnesses: [],
    actionsTaken: [],
    followUpRequired: false,
  },
  medical: {
    vitalSigns: {
      temperature: '',
      bloodPressure: '',
      heartRate: '',
      respiratoryRate: '',
    },
    symptoms: [],
    medications: [],
    concerns: [],
  },
});

export const useProgressNoteForm = (initialData = {}) => {
  const [form, setForm] = useState({
    title: '',
    content: '',
    clientName: '',
    category: 'daily_activities',
    priority: 'medium',
    confidentialityLevel: 'internal',
    tags: [],
    structuredData: emptyStructuredData(),
    customFields: [],
    lateReason: '',
    templateId: null,
    attachments: [],
    ...initialData,
  });
  const [errors, setErrors] = useState({});

  const updateForm = useCallback((path, value) => {
    setForm((prev) => {
      const clone = { ...prev };
      const keys = path.split('.');
      let cursor = clone;
      for (let i = 0; i < keys.length - 1; i += 1) {
        const key = keys[i];
        cursor[key] = Array.isArray(cursor[key]) ? [...cursor[key]] : { ...cursor[key] };
        cursor = cursor[key];
      }
      cursor[keys[keys.length - 1]] = value;
      return clone;
    });

    setErrors((prev) => {
      if (!prev[path]) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
  }, []);

  const addArrayItem = useCallback((path, item) => {
    setForm((prev) => {
      const clone = { ...prev };
      const keys = path.split('.');
      let cursor = clone;
      for (let i = 0; i < keys.length - 1; i += 1) {
        const key = keys[i];
        cursor[key] = Array.isArray(cursor[key]) ? [...cursor[key]] : { ...cursor[key] };
        cursor = cursor[key];
      }
      const lastKey = keys[keys.length - 1];
      const arr = Array.isArray(cursor[lastKey]) ? [...cursor[lastKey]] : [];
      arr.push(item);
      cursor[lastKey] = arr;
      return clone;
    });
  }, []);

  const removeArrayItem = useCallback((path, index) => {
    setForm((prev) => {
      const clone = { ...prev };
      const keys = path.split('.');
      let cursor = clone;
      for (let i = 0; i < keys.length - 1; i += 1) {
        const key = keys[i];
        cursor[key] = Array.isArray(cursor[key]) ? [...cursor[key]] : { ...cursor[key] };
        cursor = cursor[key];
      }
      const lastKey = keys[keys.length - 1];
      const arr = Array.isArray(cursor[lastKey]) ? [...cursor[lastKey]] : [];
      arr.splice(index, 1);
      cursor[lastKey] = arr;
      return clone;
    });
  }, []);

  const validate = useCallback((options = {}) => {
    const { requireLateReason = false } = options;
    const nextErrors = {};
    if (!form.title?.trim()) nextErrors.title = 'Title is required';
    if (plainTextLength(form.content) < 1) nextErrors.content = 'Content is required';
    if (!form.category) nextErrors.category = 'Category is required';
    if (form.tags?.some((tag) => tag.length > 50)) nextErrors.tags = 'Each tag must be 50 characters or fewer';

    if (form.category === 'incidents') {
      const severity = form.structuredData?.incident?.severity;
      if (!severity || !String(severity).trim()) {
        nextErrors['structuredData.incident.severity'] = 'Severity is required for incident notes';
      }
      if (typeof form.structuredData?.incident?.followUpRequired !== 'boolean') {
        nextErrors['structuredData.incident.followUpRequired'] = 'Set whether follow-up is required';
      }
    }

    if (form.category === 'goals_progress') {
      const goals = form.structuredData?.goals || [];
      if (goals.length > 0) {
        const hasGoalText = goals.some((g) => (g.notes && String(g.notes).trim()) || g.goalId);
        if (!hasGoalText) {
          nextErrors['structuredData.goals'] = 'Each goal needs notes or a goal reference';
        }
      }
    }

    if (requireLateReason && !String(form.lateReason || '').trim()) {
      nextErrors.lateReason = 'Explain why this note is being recorded late';
    }

    if (form.lateReason && String(form.lateReason).length > 500) {
      nextErrors.lateReason = 'Late reason must be 500 characters or fewer';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [form]);

  const resetForm = useCallback((newData = {}) => {
    const structured = newData.structuredData
      ? {
          ...emptyStructuredData(),
          ...newData.structuredData,
          incident: {
            ...emptyStructuredData().incident,
            ...(newData.structuredData.incident || {}),
          },
          medical: {
            ...emptyStructuredData().medical,
            ...(newData.structuredData.medical || {}),
            vitalSigns: {
              ...emptyStructuredData().medical.vitalSigns,
              ...(newData.structuredData.medical?.vitalSigns || {}),
            },
          },
        }
      : emptyStructuredData();

    setForm({
      title: '',
      content: '',
      clientName: '',
      category: 'daily_activities',
      priority: 'medium',
      confidentialityLevel: 'internal',
      tags: [],
      structuredData: structured,
      customFields: [],
      lateReason: '',
      templateId: null,
      attachments: [],
      ...newData,
      structuredData: structured,
    });
    setErrors({});
  }, []);

  return {
    form,
    errors,
    updateForm,
    addArrayItem,
    removeArrayItem,
    validate,
    resetForm,
    setErrors,
  };
};
