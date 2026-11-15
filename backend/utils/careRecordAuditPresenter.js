/**
 * Admin-facing care-record audit shaping.
 * Defense-in-depth redaction + industry-standard labels (who / what / when / which record).
 */

const SENSITIVE_FIELDS = new Set([
  'content',
  'notes',
  'structuredData',
  'customFields',
  'body',
  'narrative',
  'clinicalNotes',
]);

const FIELD_LABELS = {
  status: 'Status',
  isLateEntry: 'Late entry',
  lateReason: 'Late reason',
  rejectionReason: 'Rejection reason',
  reviewNotes: 'Review notes',
  correctionReason: 'Correction reason',
  reason: 'Reason',
  workType: 'Work type',
  billable: 'Billable',
  hourlyRate: 'Hourly rate',
  totalHours: 'Total hours',
  totalPay: 'Total pay',
  clockIn: 'Clock in',
  clockOut: 'Clock out',
  clientName: 'Client name',
  clientId: 'Client',
  supportCategory: 'Support category',
  supportItemCode: 'Support item',
  participantAcknowledgement: 'Participant acknowledgment',
  version: 'Version',
  content: 'Clinical content',
  notes: 'Notes',
  structuredData: 'Structured data',
  customFields: 'Custom fields',
};

const ACTION_LABELS = {
  created: 'Created',
  updated: 'Updated',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  returned: 'Returned',
  shared: 'Shared',
  status_changed: 'Status changed',
  deleted: 'Deleted',
  restored: 'Restored',
  archived: 'Archived',
  addendum: 'Addendum',
  read: 'Viewed',
  exported: 'Exported',
  acknowledged: 'Acknowledged',
  reviewed: 'Reviewed',
};

const ENTITY_LABELS = {
  Timesheet: 'Timesheet',
  ProgressNote: 'Progress note',
};

const formatScalar = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const isSensitiveKey = (key) => SENSITIVE_FIELDS.has(String(key || ''));

const redactValue = (key, value) => {
  if (value === undefined) return undefined;
  if (isSensitiveKey(key)) return '[redacted]';
  if (value && typeof value === 'object' && !Array.isArray(value) && ('from' in value || 'to' in value)) {
    if (isSensitiveKey(key)) {
      return {
        from: value.from === undefined ? undefined : '[redacted]',
        to: value.to === undefined ? undefined : '[redacted]',
      };
    }
    return {
      from: formatScalar(value.from),
      to: formatScalar(value.to),
    };
  }
  return formatScalar(value);
};

/**
 * Strip clinical payloads from stored change objects before admin response.
 */
const sanitizeChanges = (changes) => {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return null;
  const safe = {};
  Object.entries(changes).forEach(([key, value]) => {
    if (isSensitiveKey(key)) {
      if (value && typeof value === 'object' && ('from' in value || 'to' in value)) {
        safe[key] = {
          from: value.from === undefined ? undefined : '[redacted]',
          to: value.to === undefined ? undefined : '[redacted]',
        };
      } else if (value === true || value?.changed === true) {
        safe[key] = { changed: true };
      } else {
        safe[key] = '[redacted]';
      }
      return;
    }
    safe[key] = redactValue(key, value);
  });
  return Object.keys(safe).length ? safe : null;
};

const toChangeRows = (changes) => {
  const safe = sanitizeChanges(changes);
  if (!safe) return [];
  return Object.entries(safe).map(([field, value]) => {
    const label = FIELD_LABELS[field] || String(field).replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
    if (value && typeof value === 'object' && !Array.isArray(value) && ('from' in value || 'to' in value || value.changed === true)) {
      if (value.changed === true) {
        return {
          field,
          label,
          from: undefined,
          to: 'Changed (content redacted)',
          redacted: true,
        };
      }
      return {
        field,
        label,
        from: value.from,
        to: value.to,
        redacted: isSensitiveKey(field),
      };
    }
    return {
      field,
      label,
      from: undefined,
      to: value,
      redacted: isSensitiveKey(field),
    };
  });
};

/**
 * Prefer id-only descriptions; strip quoted clinical titles if present in legacy rows.
 */
const sanitizeDescription = (description, { entityType, entityId, action } = {}) => {
  const fallback = [
    ENTITY_LABELS[entityType] || entityType || 'Record',
    entityId ? String(entityId) : null,
    ACTION_LABELS[action] || action || 'updated',
  ]
    .filter(Boolean)
    .join(' · ');

  if (!description || typeof description !== 'string') return fallback;
  // Drop quoted titles: Progress note 'Morning support' approved…
  const withoutQuotes = description.replace(/\s+'[^']*'/g, '').replace(/\s+"[^"]*"/g, '');
  const cleaned = withoutQuotes.replace(/\s{2,}/g, ' ').trim();
  return cleaned || fallback;
};

const mapPerson = (user) => {
  if (!user) return null;
  return {
    id: String(user._id || user.id || ''),
    name:
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.name ||
      null,
    email: user.email || null,
    role: user.role || null,
  };
};

const presentCareRecordAuditLog = (log) => {
  const changeRows = toChangeRows(log.changes);
  const createdAtIso = log.createdAt ? new Date(log.createdAt).toISOString() : null;
  return {
    id: String(log._id),
    entityType: log.entityType,
    entityTypeLabel: ENTITY_LABELS[log.entityType] || log.entityType,
    entityId: String(log.entityId),
    action: log.action,
    actionLabel: ACTION_LABELS[log.action] || String(log.action || '').replace(/_/g, ' '),
    description: sanitizeDescription(log.description, {
      entityType: log.entityType,
      entityId: log.entityId,
      action: log.action,
    }),
    changes: sanitizeChanges(log.changes),
    changeRows,
    createdAt: log.createdAt,
    createdAtIso,
    ipAddress: log.ipAddress || null,
    userAgent: log.userAgent || null,
    actor: mapPerson(log.createdBy),
    subject: mapPerson(log.subjectUserId),
  };
};

const CARE_RECORD_AUDIT_POLICY = {
  standard: 'NDIS / AU care-record audit: who, what, when, which record; clinical bodies excluded.',
  content: 'Clinical note bodies, narratives, and structured clinical payloads are never returned.',
  retention: 'Events are append-only. Soft-deleted care records keep their audit history.',
  identity: 'Actor performed the action; subject is the worker or client the record concerns.',
  integrity: 'Sensitive fields are redacted at write and again at read before admin display.',
};

module.exports = {
  presentCareRecordAuditLog,
  CARE_RECORD_AUDIT_POLICY,
  sanitizeChanges,
  toChangeRows,
  FIELD_LABELS,
  ACTION_LABELS,
};
