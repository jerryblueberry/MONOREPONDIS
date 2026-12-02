/**
 * Role-aware deep links for in-app notifications.
 * Prefer relatedResource + metadata.action; fall back by notification.type.
 */

const withQuery = (path, params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value));
    }
  });
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
};

const resourceIdOf = (notification) => {
  const id = notification?.relatedResource?.resourceId;
  return id ? String(id) : '';
};

const meta = (notification) => notification?.metadata || {};

const isTimesheetEvent = (notification) => {
  const type = notification?.type;
  const resourceType = notification?.relatedResource?.resourceType;
  const action = String(meta(notification).action || '');
  return (
    type === 'timesheet-update' ||
    resourceType === 'timesheet' ||
    action.startsWith('timesheet_')
  );
};

const isProgressNoteEvent = (notification) => {
  const type = notification?.type;
  const resourceType = notification?.relatedResource?.resourceType;
  const action = String(meta(notification).action || '');
  return (
    type === 'progress-note-update' ||
    resourceType === 'progressNote' ||
    action.startsWith('progress_note_')
  );
};

const careRecordLink = (notification, role) => {
  const resourceId = resourceIdOf(notification);
  const timesheetId = meta(notification).timesheetId
    ? String(meta(notification).timesheetId)
    : isTimesheetEvent(notification)
      ? resourceId
      : '';
  const noteId = isProgressNoteEvent(notification) ? resourceId : '';
  const action = String(meta(notification).action || '');

  if (role === 'client') {
    return withQuery('/client/workforce/sessions', {
      timesheetId: timesheetId || undefined,
      noteId: noteId || undefined,
      intent: isProgressNoteEvent(notification)
        ? 'progress-notes'
        : action === 'timesheet_submitted'
          ? 'acknowledge'
          : undefined,
    });
  }

  if (role === 'admin') {
    if (isProgressNoteEvent(notification)) {
      if (
        action === 'progress_note_submitted' ||
        action === 'progress_note_correction_requested'
      ) {
        return withQuery('/time-sheets', {
          view: 'progress-notes',
          noteId: noteId || undefined,
        });
      }
      if (noteId) {
        return withQuery('/admin/care-record-logs', {
          entityId: noteId,
          entityType: 'ProgressNote',
        });
      }
      return '/time-sheets?view=progress-notes';
    }

    if (isTimesheetEvent(notification)) {
      if (action === 'timesheet_submitted' || action === 'timesheet_acknowledged') {
        return withQuery('/time-sheets', { timesheetId: timesheetId || undefined });
      }
      if (timesheetId) {
        return withQuery('/admin/care-record-logs', {
          entityId: timesheetId,
          entityType: 'Timesheet',
        });
      }
      return '/time-sheets';
    }
  }

  // worker
  return withQuery('/worker/timesheets', {
    timesheetId: timesheetId || undefined,
    noteId: noteId || undefined,
    intent: isProgressNoteEvent(notification) ? 'progress-notes' : undefined,
  });
};

const byType = {
  'timesheet-update': careRecordLink,
  'progress-note-update': careRecordLink,

  'certificate-status': (_n, role) => {
    if (role === 'admin') return '/certification-types';
    if (role === 'client') return '/client/documents';
    return '/my-certifications';
  },
  'certificate-expiry': (_n, role) => {
    if (role === 'admin') return '/certification-types';
    if (role === 'client') return '/client/documents/expiring';
    return '/my-certifications';
  },
  'document-verification': (_n, role) => {
    if (role === 'admin') return '/admin/cleanup-documents';
    if (role === 'client') return '/client/documents/pending';
    return '/my-certifications';
  },

  'application-status': (notification, role) => {
    const resourceType = notification?.relatedResource?.resourceType;
    if (role === 'client') {
      return resourceType === 'profile' ? '/client/profile' : '/client-dashboard';
    }
    if (role === 'admin') {
      if (resourceType === 'profile') {
        const id = resourceIdOf(notification);
        return id ? `/admin/clients/${id}` : '/admin/clients';
      }
      return '/admin/workers';
    }
    return resourceType === 'profile' ? '/my-profile' : '/overview';
  },

  'job-update': (_n, role) => {
    if (role === 'client') return '/client/workforce/requests';
    if (role === 'admin') return '/admin/workers';
    return '/available-jobs';
  },

  payment: (_n, role) => {
    if (role === 'client') return '/client/billing/invoices';
    if (role === 'admin') return '/admin-dashboard';
    return '/work-history';
  },

  message: (_n, role) => {
    // Direct client↔worker chat is off — fall back to role home
    if (role === 'client') return '/client-dashboard';
    if (role === 'admin') return '/admin-dashboard';
    if (role === 'worker') return '/overview';
    return '/notifications';
  },

  system: (_n, role) => {
    if (role === 'client') return '/client-dashboard';
    if (role === 'admin') return '/admin-dashboard';
    return '/overview';
  },
};

const homeForRole = (role) => {
  if (role === 'client') return '/client-dashboard';
  if (role === 'admin') return '/admin-dashboard';
  return '/overview';
};

/**
 * @param {object} notification
 * @param {'worker'|'client'|'admin'|string} role
 * @returns {string} absolute app path (may include query)
 */
export function getNotificationDeepLink(notification, role = 'worker') {
  if (!notification) return homeForRole(role);

  if (isTimesheetEvent(notification) || isProgressNoteEvent(notification)) {
    return careRecordLink(notification, role);
  }

  const resolver = byType[notification.type];
  if (typeof resolver === 'function') {
    return resolver(notification, role) || homeForRole(role);
  }

  const resourceType = notification?.relatedResource?.resourceType;
  if (resourceType === 'timesheet' || resourceType === 'progressNote') {
    return careRecordLink(notification, role);
  }
  if (resourceType === 'job') return byType['job-update'](notification, role);
  if (resourceType === 'payment') return byType.payment(notification, role);
  if (resourceType === 'message') return byType.message(notification, role);
  if (resourceType === 'profile') return byType['application-status'](notification, role);

  return homeForRole(role);
}

export default getNotificationDeepLink;
