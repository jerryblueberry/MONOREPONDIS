const mongoose = require('mongoose');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const TimeSheet = require('../models/TimeSheet/time-sheet-model');
const AuditService = require('./auditService');
const CareRecordNotificationService = require('./careRecordNotificationService');
const AppError = require('../utils/appError');
const access = require('../utils/careRecordAccess');
const {
  NOTE_TRANSITIONS,
  assertTransition,
} = require('../constants/careRecordTransitions');

const POPULATE = [
  { path: 'workerId', select: 'firstName lastName email' },
  { path: 'createdBy', select: 'firstName lastName email' },
  { path: 'updatedBy', select: 'firstName lastName email' },
  { path: 'timesheetId', select: 'clientName clockIn clockOut status workType' },
];

/** Heavy / rarely needed on list rows — keep payloads and hydrate cost down. */
const LIST_SELECT =
  '-definitionSnapshot -structuredData -customFields -sharedWith -statusHistory';

const LOCKED_NOTE_STATUSES = ProgressNote.LOCKED_STATUSES || [
  'submitted',
  'reviewed',
  'approved',
  'archived',
];

const withListFlags = (note) => {
  if (!note || typeof note !== 'object') return note;
  const locked =
    Boolean(note.lockedAt) ||
    Boolean(note.archivedAt) ||
    Boolean(note.discardedAt) ||
    LOCKED_NOTE_STATUSES.includes(note.status);
  return { ...note, isContentLocked: locked };
};

const DRAFT_EDITABLE_FIELDS = [
  'title',
  'content',
  'category',
  'priority',
  'confidentialityLevel',
  'tags',
  'clientName',
  'structuredData',
  'customFields',
  'isLateEntry',
  'lateReason',
  'templateId',
  'attachments',
];

const STARTER_TEMPLATES = [
  {
    slug: 'quick-note',
    name: 'Quick note',
    description: 'Short session summary for routine support.',
    category: 'daily_activities',
    definition: {
      titleHint: 'Session summary',
      contentHint: 'What support was provided and how the participant responded.',
      sections: [],
    },
  },
  {
    slug: 'daily-support',
    name: 'Daily support',
    description: 'Daily activities and observations.',
    category: 'daily_activities',
    definition: {
      titleHint: 'Daily support — {date}',
      contentHint: 'Activities, mood, meals, and any follow-up needed.',
      sections: [],
    },
  },
  {
    slug: 'incident-report',
    name: 'Incident report',
    description: 'Structured incident capture with severity and follow-up.',
    category: 'incidents',
    definition: {
      titleHint: 'Incident — {date}',
      contentHint: 'Describe what happened, who was involved, and immediate actions.',
      sections: [
        {
          key: 'incident',
          title: 'Incident details',
          fields: [
            { key: 'incidentType', label: 'Incident type', type: 'text', required: true },
            {
              key: 'severity',
              label: 'Severity',
              type: 'select',
              required: true,
              options: ['low', 'medium', 'high', 'critical'],
            },
            { key: 'followUpRequired', label: 'Follow-up required', type: 'boolean', required: true },
          ],
        },
      ],
    },
  },
  {
    slug: 'medical-notes',
    name: 'Medical notes',
    description: 'Symptoms, vitals, and medication observations.',
    category: 'medical_notes',
    definition: {
      titleHint: 'Medical observation — {date}',
      contentHint: 'Clinical observations and any concerns to escalate.',
      sections: [],
    },
  },
  {
    slug: 'goals-progress',
    name: 'Goals progress',
    description: 'Track progress against participant goals.',
    category: 'goals_progress',
    definition: {
      titleHint: 'Goals update — {date}',
      contentHint: 'What progress was made toward goals this session.',
      sections: [],
    },
  },
];

const {
  isAdmin,
  isWorker,
  isClient,
  userIdOf,
  canReadProgressNote,
  canMutateProgressNote,
  canReviewProgressNote,
} = access;
const canAccessNote = canReadProgressNote;
const canMutateNote = canMutateProgressNote;
const { resolveClientSubject } = require('../utils/careRecordSubject');

const assertStructuredForSubmit = (category, structuredData = {}) => {
  if (category === 'goals_progress') {
    const goals = structuredData.goals || [];
    // If structured goals are supplied, each entry must be meaningful
    if (goals.length > 0) {
      const hasGoalText = goals.some((g) => (g.notes && String(g.notes).trim()) || g.goalId);
      if (!hasGoalText) {
        throw new AppError(
          'Goals progress entries need notes or a goalId',
          400,
          undefined,
          true,
          'VALIDATION_FAILED',
        );
      }
    }
  }
  if (category === 'incidents') {
    const incident = structuredData.incident || {};
    if (!incident.severity || !String(incident.severity).trim()) {
      throw new AppError(
        'Incident notes require a severity',
        400,
        undefined,
        true,
        'VALIDATION_FAILED',
      );
    }
    if (typeof incident.followUpRequired !== 'boolean') {
      throw new AppError(
        'Incident notes require followUpRequired (escalate flag)',
        400,
        undefined,
        true,
        'VALIDATION_FAILED',
      );
    }
  }
};

const assertValidObjectId = (id, label = 'id') => {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(`Invalid ${label}`, 400, undefined, true, 'VALIDATION_FAILED');
  }
};

const ProgressNoteTemplate = () =>
  require('../models/ProgressNote/progress-note-template-model');

const slugifyTemplateName = (name) =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'template';

const CATEGORY_SET = new Set([
  'daily_activities',
  'behavioral_observations',
  'medical_notes',
  'goals_progress',
  'incidents',
  'medications',
  'appointments',
  'other',
]);

const normalizeTemplateDefinition = (definition = {}) => ({
  sections: Array.isArray(definition.sections) ? definition.sections : [],
  titleHint: definition.titleHint ? String(definition.titleHint).slice(0, 200) : undefined,
  contentHint: definition.contentHint ? String(definition.contentHint).slice(0, 500) : undefined,
});

const templateVisibleToUser = (template, user) => {
  if (!template) return false;
  if (template.scope === 'personal') {
    return String(template.ownerId) === String(userIdOf(user));
  }
  // shared (or legacy without scope)
  return true;
};

const CLINICAL_CHANGE_KEYS = new Set([
  'content',
  'notes',
  'structuredData',
  'customFields',
  'body',
  'narrative',
  'clinicalNotes',
  'title',
]);

const redactChanges = (changes) => {
  if (!changes || typeof changes !== 'object') return null;
  const safe = { ...changes };
  Object.keys(safe).forEach((key) => {
    const value = safe[key];
    if (!CLINICAL_CHANGE_KEYS.has(key)) return;
    if (value && typeof value === 'object' && (value.from !== undefined || value.to !== undefined)) {
      safe[key] = {
        from: value.from === undefined ? undefined : '[redacted]',
        to: value.to === undefined ? undefined : '[redacted]',
      };
      return;
    }
    safe[key] = { changed: true };
  });
  return safe;
};

const computeLateEntry = (timesheet, recordedAt = new Date()) => {
  if (!timesheet?.clockOut) {
    return { isLateEntry: false, lateReason: undefined };
  }
  const clockOut = new Date(timesheet.clockOut).getTime();
  const recorded = new Date(recordedAt).getTime();
  const hours = (recorded - clockOut) / (1000 * 60 * 60);
  if (hours > 24) {
    return {
      isLateEntry: true,
      lateReason: 'Recorded more than 24 hours after timesheet clock-out',
    };
  }
  return { isLateEntry: false, lateReason: undefined };
};

const withTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    session.endSession();
  }
};

const populateNote = (query) => query.populate(POPULATE);

class ProgressNoteService {
  static canAccessNote = canAccessNote;

  static async assertTimesheetAccess(user, timesheetId, { forMutate = false } = {}) {
    assertValidObjectId(timesheetId, 'timesheet ID');
    const timesheet = await TimeSheet.findById(timesheetId)
      .select('workerId clientId clientName ndisNumber clockIn clockOut status supportCategory')
      .lean();
    if (!timesheet) {
      throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
    }

    if (forMutate) {
      if (!access.canMutateTimesheet(user, timesheet) && !isAdmin(user)) {
        throw new AppError('Not authorized for this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
      }
      // Admin may create notes against any timesheet; workers must own it
      if (isWorker(user) && !access.canWorkerOwnTimesheet(user, timesheet)) {
        throw new AppError('Not authorized for this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
      }
      return timesheet;
    }

    if (!access.canReadTimesheet(user, timesheet)) {
      throw new AppError('Not authorized for this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    return timesheet;
  }

  static async create(user, payload) {
    if (!canMutateNote(user, null)) {
      throw new AppError('Not authorized to create progress notes', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const actorId = userIdOf(user);
    const {
      title,
      content,
      category,
      priority,
      confidentialityLevel,
      tags,
      timesheetId,
      clientName,
      structuredData,
      customFields,
      submit = false,
      lateReason,
      templateId: rawTemplateId,
    } = payload;

    let resolvedClientName = typeof clientName === 'string' ? clientName.trim() : '';
    let resolvedClientId = payload.clientId || null;
    let resolvedNdisNumber = payload.ndisNumber || undefined;
    let resolvedTimesheetId = timesheetId || null;
    let workerId = actorId;
    let timesheet = null;
    let lateMeta = { isLateEntry: false, lateReason: undefined };

    if (resolvedTimesheetId) {
      timesheet = await this.assertTimesheetAccess(user, resolvedTimesheetId, { forMutate: true });
      workerId = String(timesheet.workerId);
      if (!resolvedClientName && timesheet.clientName) {
        resolvedClientName = timesheet.clientName;
      }
      if (!resolvedClientId && timesheet.clientId) {
        resolvedClientId = timesheet.clientId;
      }
      if (!resolvedNdisNumber && timesheet.ndisNumber) {
        resolvedNdisNumber = timesheet.ndisNumber;
      }
      lateMeta = computeLateEntry(timesheet);
      if (lateMeta.isLateEntry) {
        if (!lateReason || !String(lateReason).trim()) {
          throw new AppError(
            'lateReason is required when recording a note more than 24 hours after clock-out',
            400,
            undefined,
            true,
            'LATE_REASON_REQUIRED',
          );
        }
        lateMeta.lateReason = String(lateReason).slice(0, 500);
      }
    } else if (isAdmin(user)) {
      throw new AppError(
        'Admins must create progress notes against a timesheet',
        400,
        undefined,
        true,
        'VALIDATION_FAILED',
      );
    }

    if (resolvedClientId) {
      const subject = await resolveClientSubject(resolvedClientId, { requireConsent: true });
      resolvedClientId = subject.clientId;
      resolvedClientName = resolvedClientName || subject.clientName;
      resolvedNdisNumber = resolvedNdisNumber || subject.ndisNumber;
    }

    const now = new Date();
    const willSubmit = Boolean(submit);

    if (willSubmit) {
      assertStructuredForSubmit(category, structuredData);
      if (lateMeta.isLateEntry && !lateMeta.lateReason) {
        throw new AppError(
          'lateReason is required for late entries',
          400,
          undefined,
          true,
          'LATE_REASON_REQUIRED',
        );
      }
    }

    let resolvedTemplateId = undefined;
    let createTemplateVersion = undefined;
    let createDefinitionSnapshot = undefined;
    if (rawTemplateId) {
      assertValidObjectId(rawTemplateId, 'template ID');
      const template = await ProgressNoteTemplate().findById(rawTemplateId).lean();
      if (!template || template.isActive === false) {
        throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
      }
      if (!templateVisibleToUser(template, user)) {
        throw new AppError('Not authorized to use this template', 403, undefined, true, 'NOT_AUTHORIZED');
      }
      resolvedTemplateId = template._id;
      createTemplateVersion = template.version || 1;
      createDefinitionSnapshot = template.definition || {
        name: template.name,
        category: template.category,
      };
    }

    if (willSubmit) {
      assertTransition(NOTE_TRANSITIONS, 'draft', 'submitted', AppError);
    }

    const note = await withTransaction(async (session) => {
      const [created] = await ProgressNote.create(
        [
          {
            title,
            content,
            category,
            priority,
            confidentialityLevel,
            tags,
            timesheetId: resolvedTimesheetId,
            clientId: resolvedClientId || undefined,
            clientName: resolvedClientName || undefined,
            ndisNumber: resolvedNdisNumber || undefined,
            structuredData,
            customFields,
            templateId: resolvedTemplateId,
            templateVersion: createTemplateVersion,
            definitionSnapshot: createDefinitionSnapshot,
            workerId,
            createdBy: actorId,
            status: willSubmit ? 'submitted' : 'draft',
            submittedAt: willSubmit ? now : undefined,
            lockedAt: willSubmit ? now : undefined,
            isLateEntry: lateMeta.isLateEntry,
            lateReason: lateMeta.isLateEntry ? lateMeta.lateReason : undefined,
            statusHistory: willSubmit
              ? [{ from: 'draft', to: 'submitted', by: actorId, at: now }]
              : [],
          },
        ],
        { session },
      );

      await AuditService.logProgressNoteAction({
        entityId: created._id,
        action: willSubmit ? 'submitted' : 'created',
        createdBy: actorId,
        subjectUserId: workerId,
        description: willSubmit
          ? `Progress note ${created._id} submitted`
          : `Progress note ${created._id} created as draft`,
        changes: redactChanges({
          status: willSubmit ? 'submitted' : 'draft',
          category: created.category,
          priority: created.priority,
          timesheetId: created.timesheetId,
          isLateEntry: created.isLateEntry,
        }),
        session,
        failClosed: true,
      });

      return created;
    });

    if (willSubmit) {
      void CareRecordNotificationService.onProgressNoteSubmitted(note, actorId);
    }

    return populateNote(ProgressNote.findById(note._id));
  }

  static async listByTimesheet(
    user,
    timesheetId,
    { page = 1, limit = 10, workerId, includeAuditLogs } = {},
  ) {
    assertValidObjectId(timesheetId, 'timesheet ID');
    const numericPage = Math.max(parseInt(page, 10) || 1, 1);
    const numericLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);

    // archivedAt/discardedAt already applied by ProgressNote pre('find') hook
    const filter = {
      timesheetId: new mongoose.Types.ObjectId(String(timesheetId)),
    };

    // Opt-in audits (clients rarely need Activity). Workers/admins default on for UI compat.
    const wantAudits =
      includeAuditLogs === true ||
      includeAuditLogs === 'true' ||
      (includeAuditLogs == null && (isWorker(user) || isAdmin(user)));

    const timesheetQuery = TimeSheet.findById(timesheetId)
      .select('workerId clientId clientName ndisNumber clockIn clockOut status supportCategory')
      .lean();

    // Worker/client filters are known up front — run timesheet auth + notes in parallel (Atlas RTT).
    // Admin without workerId needs the timesheet first to scope the worker.
    let timesheet;
    let rawItems;

    if (isAdmin(user) && !workerId) {
      timesheet = await timesheetQuery;
      if (!timesheet) {
        throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
      }
      if (!access.canReadTimesheet(user, timesheet)) {
        throw new AppError('Not authorized for this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
      }
      filter.workerId = new mongoose.Types.ObjectId(String(timesheet.workerId));
      rawItems = await ProgressNote.find(filter)
        .select(LIST_SELECT)
        .sort({ createdAt: -1 })
        .skip((numericPage - 1) * numericLimit)
        .limit(numericLimit)
        .lean();
    } else {
      if (isAdmin(user)) {
        assertValidObjectId(workerId, 'worker ID');
        filter.workerId = new mongoose.Types.ObjectId(String(workerId));
      } else if (isWorker(user)) {
        filter.workerId = new mongoose.Types.ObjectId(userIdOf(user));
      } else if (isClient(user)) {
        // Clients only see submitted+ care notes (never drafts / restricted / confidential)
        filter.status = { $in: [...access.CLIENT_VISIBLE_NOTE_STATUSES] };
        filter.confidentialityLevel = { $in: [...access.CLIENT_VISIBLE_CONFIDENTIALITY] };
      }

      // List UI does not use worker/createdBy names — skip populate (saves 1–2 Atlas round-trips).
      [timesheet, rawItems] = await Promise.all([
        timesheetQuery,
        ProgressNote.find(filter)
          .select(LIST_SELECT)
          .sort({ createdAt: -1 })
          .skip((numericPage - 1) * numericLimit)
          .limit(numericLimit)
          .lean(),
      ]);

      if (!timesheet) {
        throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
      }
      if (!access.canReadTimesheet(user, timesheet)) {
        throw new AppError('Not authorized for this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
      }
    }

    // Common case: one page with fewer than `limit` rows → total is items.length (skip count).
    let total = rawItems.length;
    if (numericPage > 1 || rawItems.length >= numericLimit) {
      total = await ProgressNote.countDocuments(filter);
    }

    const items = rawItems.map(withListFlags);
    const ids = items.map((item) => item._id);

    let auditLogs = [];
    if (wantAudits && ids.length) {
      const auditData = await AuditService.getProgressNotesAuditLogs(ids, {
        limit: 50,
        skipCount: true,
      });
      auditLogs = auditData.logs;
    }

    return {
      items,
      page: numericPage,
      limit: numericLimit,
      total,
      totalPages: Math.ceil(total / numericLimit) || 1,
      auditLogs,
    };
  }

  static async getById(user, id, { includeAuditLogs = false } = {}) {
    assertValidObjectId(id, 'progress note ID');
    const note = await populateNote(ProgressNote.findById(id));
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canAccessNote(user, note)) {
      throw new AppError('Not authorized to view this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    let auditLogs = null;
    if (includeAuditLogs) {
      const auditData = await AuditService.getAuditLogs('ProgressNote', id, { limit: 50 });
      auditLogs = auditData.logs;
    }

    return { progressNote: note, ...(auditLogs ? { auditLogs } : {}) };
  }

  /**
   * Update draft content only. Status transitions go through submit/archive/addendum.
   */
  static async updateDraft(user, id, payload) {
    assertValidObjectId(id, 'progress note ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized to update progress notes', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const original = await ProgressNote.findById(id);
    if (!original) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, original)) {
      throw new AppError('Not authorized to update this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (original.isContentLocked || original.status !== 'draft') {
      throw new AppError(
        'Submitted notes are locked. Add an addendum to correct them.',
        400,
        undefined,
        true,
        'NOTE_LOCKED',
      );
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'status')) {
      throw new AppError(
        'Use the submit endpoint to change status',
        400,
        undefined,
        true,
        'VALIDATION_FAILED',
      );
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'templateId') && payload.templateId) {
      assertValidObjectId(payload.templateId, 'template ID');
      const template = await ProgressNoteTemplate().findById(payload.templateId).lean();
      if (!template || template.isActive === false) {
        throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
      }
      if (!templateVisibleToUser(template, user)) {
        throw new AppError('Not authorized to use this template', 403, undefined, true, 'NOT_AUTHORIZED');
      }
      payload.templateVersion = template.version || 1;
      payload.definitionSnapshot = template.definition || template;
    }

    // Optimistic concurrency: client sends revision; mismatch → 409 VERSION_CONFLICT
    if (payload.revision != null && Number(payload.revision) !== Number(original.revision || 1)) {
      const err = new AppError(
        'This note was updated elsewhere. Keep yours or take theirs.',
        409,
        undefined,
        true,
        'VERSION_CONFLICT',
      );
      err.serverNote = original.toObject();
      throw err;
    }

    const updateData = { updatedBy: userIdOf(user) };
    const changes = {};

    DRAFT_EDITABLE_FIELDS.forEach((key) => {
      if (!Object.prototype.hasOwnProperty.call(payload, key)) return;
      const nextValue = payload[key];
      const previousValue = original[key];
      if (JSON.stringify(previousValue) !== JSON.stringify(nextValue)) {
        changes[key] = { from: previousValue, to: nextValue };
      }
      updateData[key] = nextValue;
    });

    if (payload.definitionSnapshot) {
      updateData.definitionSnapshot = payload.definitionSnapshot;
    }
    if (payload.templateVersion != null) {
      updateData.templateVersion = payload.templateVersion;
    }

    const expectedRevision = Number(original.revision || 1);

    const updated = await withTransaction(async (session) => {
      const note = await ProgressNote.findOneAndUpdate(
        { _id: id, status: 'draft', revision: expectedRevision },
        { $set: updateData, $inc: { revision: 1 } },
        {
          new: true,
          runValidators: true,
          session,
        },
      );

      if (!note) {
        const current = await ProgressNote.findById(id).session(session);
        const err = new AppError(
          'This note was updated elsewhere. Keep yours or take theirs.',
          409,
          undefined,
          true,
          'VERSION_CONFLICT',
        );
        err.serverNote = current?.toObject();
        throw err;
      }

      await AuditService.logProgressNoteAction({
        entityId: id,
        action: 'updated',
        createdBy: userIdOf(user),
        subjectUserId: note.workerId,
        description: `Progress note ${id} draft updated`,
        changes: redactChanges(Object.keys(changes).length ? changes : null),
        session,
        failClosed: true,
      });

      return note;
    });

    return populateNote(ProgressNote.findById(updated._id));
  }

  /**
   * Idempotent submit: draft → submitted + lock.
   */
  static async submit(user, id, { lateReason } = {}) {
    assertValidObjectId(id, 'progress note ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized to submit progress notes', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, note)) {
      throw new AppError('Not authorized to submit this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    if (note.status === 'submitted' && note.lockedAt) {
      return populateNote(ProgressNote.findById(note._id));
    }

    assertTransition(NOTE_TRANSITIONS, note.status, 'submitted', AppError);

    if (!note.title?.trim() || !note.content?.trim() || !note.category) {
      throw new AppError('Title, content and category are required to submit', 400, undefined, true, 'VALIDATION_FAILED');
    }

    assertStructuredForSubmit(note.category, note.structuredData);

    let lateMeta = { isLateEntry: note.isLateEntry, lateReason: note.lateReason };
    if (note.timesheetId) {
      const timesheet = await TimeSheet.findById(note.timesheetId).select('clockOut');
      lateMeta = computeLateEntry(timesheet);
      if (lateMeta.isLateEntry) {
        const reason = lateReason || note.lateReason;
        if (!reason || !String(reason).trim()) {
          throw new AppError(
            'lateReason is required when submitting more than 24 hours after clock-out',
            400,
            undefined,
            true,
            'LATE_REASON_REQUIRED',
          );
        }
        lateMeta.lateReason = String(reason).slice(0, 500);
      }
    }

    const now = new Date();
    let writeNoteVersion = null;
    try {
      // eslint-disable-next-line global-require
      writeNoteVersion = require('./progressNoteVersionService').writeNoteVersion;
    } catch {
      writeNoteVersion = null;
    }

    const updated = await withTransaction(async (session) => {
      const next = await ProgressNote.findOneAndUpdate(
        { _id: id, status: 'draft', lockedAt: null },
        {
          $set: {
            status: 'submitted',
            submittedAt: now,
            lockedAt: now,
            updatedBy: userIdOf(user),
            isLateEntry: lateMeta.isLateEntry,
            lateReason: lateMeta.isLateEntry ? lateMeta.lateReason : undefined,
          },
          $push: {
            statusHistory: {
              from: 'draft',
              to: 'submitted',
              by: userIdOf(user),
              at: now,
            },
          },
          $inc: { version: 1 },
        },
        { new: true, session, runValidators: true },
      );

      if (!next) {
        const current = await ProgressNote.findById(id).session(session);
        if (current?.status === 'submitted' && current.lockedAt) {
          return current;
        }
        throw new AppError('Unable to submit note', 409, undefined, true, 'CONFLICT');
      }

      if (writeNoteVersion) {
        await writeNoteVersion(next, {
          event: 'submitted',
          authorId: userIdOf(user),
          session,
        });
      }

      await AuditService.logProgressNoteAction({
        entityId: id,
        action: 'submitted',
        createdBy: userIdOf(user),
        subjectUserId: next.workerId,
        description: `Progress note ${id} submitted and locked`,
        changes: redactChanges({
          status: { from: 'draft', to: 'submitted' },
          isLateEntry: next.isLateEntry,
        }),
        session,
        failClosed: true,
      });

      return next;
    });

    if (updated.category === 'incidents') {
      try {
        // eslint-disable-next-line global-require
        const { ensureIncidentSla } = require('./incidentEscalationService');
        await ensureIncidentSla(updated);
      } catch {
        // non-fatal
      }
    }

    void CareRecordNotificationService.onProgressNoteSubmitted(updated, userIdOf(user));

    return populateNote(ProgressNote.findById(updated._id));
  }

  /**
   * Soft-discard draft OR soft-archive locked note. Never hard-deletes.
   */
  static async softRemove(user, id, { reason } = {}) {
    assertValidObjectId(id, 'progress note ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, note)) {
      throw new AppError('Not authorized to remove this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const actorId = userIdOf(user);
    const now = new Date();

    if (note.status === 'draft' && !note.lockedAt) {
      await withTransaction(async (session) => {
        await ProgressNote.findByIdAndUpdate(
          id,
          { discardedAt: now, discardedBy: actorId, updatedBy: actorId },
          { session },
        );
        await AuditService.logProgressNoteAction({
          entityId: id,
          action: 'deleted',
          createdBy: actorId,
          subjectUserId: note.workerId,
          description: `Progress note ${id} draft discarded`,
          changes: redactChanges({ status: note.status }),
          session,
          failClosed: true,
        });
      });
      return { id, outcome: 'discarded' };
    }

    if (!isAdmin(user) && ['approved'].includes(note.status)) {
      throw new AppError(
        'Approved notes can only be archived by an admin',
        400,
        undefined,
        true,
        'NOTE_LOCKED',
      );
    }

    await withTransaction(async (session) => {
      await ProgressNote.findByIdAndUpdate(
        id,
        {
          status: 'archived',
          archivedAt: now,
          archivedBy: actorId,
          archiveReason: reason ? String(reason).slice(0, 500) : 'Archived',
          lockedAt: note.lockedAt || now,
          updatedBy: actorId,
        },
        { session, runValidators: true },
      );
      await AuditService.logProgressNoteAction({
        entityId: id,
        action: 'archived',
        createdBy: actorId,
        subjectUserId: note.workerId,
        description: `Progress note ${id} archived`,
        changes: redactChanges({
          status: { from: note.status, to: 'archived' },
          reason: reason || 'Archived',
        }),
        session,
        failClosed: true,
      });
    });

    return { id, outcome: 'archived' };
  }

  static async addAddendum(user, id, { reason, body }) {
    assertValidObjectId(id, 'progress note ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const trimmedReason = String(reason || '').trim();
    const trimmedBody = String(body || '').trim();
    if (!trimmedReason || !trimmedBody) {
      throw new AppError('Addendum reason and body are required', 400, undefined, true, 'VALIDATION_FAILED');
    }
    if (trimmedReason.length > 500 || trimmedBody.length > 5000) {
      throw new AppError('Addendum exceeds allowed length', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, note)) {
      throw new AppError('Not authorized to add an addendum', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (!note.isContentLocked && note.status === 'draft') {
      throw new AppError(
        'Addenda apply to submitted notes. Edit the draft instead.',
        400,
        undefined,
        true,
        'INVALID_TRANSITION',
      );
    }
    if (note.archivedAt) {
      throw new AppError('Archived notes cannot receive addenda', 400, undefined, true, 'NOTE_LOCKED');
    }

    const actorId = userIdOf(user);
    const updated = await withTransaction(async (session) => {
      const next = await ProgressNote.findByIdAndUpdate(
        id,
        {
          $push: {
            addenda: {
              authorId: actorId,
              reason: trimmedReason,
              body: trimmedBody,
              createdAt: new Date(),
            },
          },
          updatedBy: actorId,
        },
        { new: true, session, runValidators: true },
      );

      await AuditService.logProgressNoteAction({
        entityId: id,
        action: 'addendum',
        createdBy: actorId,
        subjectUserId: note.workerId,
        description: `Progress note ${id} addendum added`,
        changes: { reason: trimmedReason },
        session,
        failClosed: true,
      });

      return next;
    });

    void CareRecordNotificationService.onProgressNoteAddendum(updated, actorId);

    return populateNote(ProgressNote.findById(updated._id));
  }

  static async getAuditLogs(user, id, { page = 1, limit = 20 } = {}) {
    assertValidObjectId(id, 'progress note ID');
    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canAccessNote(user, note)) {
      throw new AppError('Not authorized to view audit logs', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    return AuditService.getAuditLogs('ProgressNote', id, {
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  /**
   * Admin review: approve (→ approved) or return (→ draft unlocked for edit).
   */
  static async review(user, id, { decision, comment } = {}) {
    assertValidObjectId(id, 'progress note ID');
    if (!canReviewProgressNote(user)) {
      throw new AppError('Only admins can review progress notes', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (!['approve', 'return'].includes(decision)) {
      throw new AppError(
        "decision must be 'approve' or 'return'",
        400,
        undefined,
        true,
        'VALIDATION_FAILED',
      );
    }

    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    const nextStatus = decision === 'approve' ? 'approved' : 'draft';
    assertTransition(NOTE_TRANSITIONS, note.status, nextStatus, AppError);

    if (decision === 'return' && note.timesheetId) {
      const linked = await TimeSheet.findById(note.timesheetId).select('status');
      if (linked?.status === 'approved') {
        throw new AppError(
          'Cannot return a progress note after the linked timesheet is approved',
          400,
          undefined,
          true,
          'INVALID_TRANSITION',
        );
      }
    }

    const actorId = userIdOf(user);
    const now = new Date();
    const previous = note.status;

    // Lazy version snapshot (Phase 3) — soft-fail if module missing during partial deploy
    let writeNoteVersion = null;
    try {
      // eslint-disable-next-line global-require
      writeNoteVersion = require('./progressNoteVersionService').writeNoteVersion;
    } catch {
      writeNoteVersion = null;
    }

    const updated = await withTransaction(async (session) => {
      const reviewNotes =
        comment
          ? String(comment).slice(0, 500)
          : decision === 'return'
            ? 'Returned for revision'
            : undefined;

      const historyEntry = {
        from: previous,
        to: decision === 'approve' ? 'approved' : 'draft',
        by: actorId,
        at: now,
        reason: reviewNotes,
      };

      const update =
        decision === 'approve'
          ? {
              $set: {
                status: 'approved',
                reviewedBy: actorId,
                reviewedAt: now,
                reviewNotes,
                lockedAt: note.lockedAt || now,
                updatedBy: actorId,
              },
              $push: { statusHistory: historyEntry },
              $inc: { version: 1 },
            }
          : {
              $set: {
                status: 'draft',
                lockedAt: null,
                submittedAt: null,
                reviewedBy: actorId,
                reviewedAt: now,
                reviewNotes,
                updatedBy: actorId,
              },
              $push: { statusHistory: historyEntry },
              $inc: { version: 1 },
            };

      const next = await ProgressNote.findByIdAndUpdate(id, update, {
        new: true,
        session,
        runValidators: true,
      });

      if (writeNoteVersion) {
        await writeNoteVersion(next, {
          event: decision === 'approve' ? 'approved' : 'returned',
          authorId: actorId,
          reason: reviewNotes,
          session,
        });
      }

      await AuditService.logProgressNoteAction({
        entityId: id,
        action: decision === 'approve' ? 'approved' : 'returned',
        createdBy: actorId,
        subjectUserId: note.workerId,
        description:
          decision === 'approve'
            ? `Progress note ${id} approved`
            : `Progress note ${id} returned to draft`,
        changes: redactChanges({
          status: { from: previous, to: next.status },
          reviewNotes,
        }),
        session,
        failClosed: true,
      });

      return next;
    });

    if (decision === 'approve') {
      void CareRecordNotificationService.onProgressNoteApproved(updated, actorId);
    } else {
      void CareRecordNotificationService.onProgressNoteReturned(updated, actorId, comment);
    }

    return populateNote(ProgressNote.findById(updated._id));
  }

  static async listForReview(
    user,
    { page = 1, limit = 20, clientName, startDate, endDate, status } = {},
  ) {
    if (!canReviewProgressNote(user)) {
      throw new AppError('Only admins can list notes for review', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    const numericPage = Math.max(parseInt(page, 10) || 1, 1);
    const numericLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const allowedStatuses = ['submitted', 'returned', 'approved', 'reviewed'];
    const filter = {
      discardedAt: null,
      archivedAt: null,
      status: allowedStatuses.includes(String(status || '')) ? String(status) : 'submitted',
    };

    if (clientName && String(clientName).trim()) {
      filter.clientName = { $regex: String(clientName).trim(), $options: 'i' };
    }

    if (startDate || endDate) {
      filter.submittedAt = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) filter.submittedAt.$gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
          if (String(endDate).length <= 10) end.setHours(23, 59, 59, 999);
          filter.submittedAt.$lte = end;
        }
      }
    }

    const [items, total] = await Promise.all([
      populateNote(
        ProgressNote.find(filter)
          .sort({ submittedAt: 1 })
          .skip((numericPage - 1) * numericLimit)
          .limit(numericLimit),
      ),
      ProgressNote.countDocuments(filter),
    ]);

    return {
      items,
      page: numericPage,
      limit: numericLimit,
      total,
      totalPages: Math.ceil(total / numericLimit) || 1,
    };
  }

  /**
   * Admin queue: progress notes with at least one open correction request.
   */
  static async listOpenCorrectionRequests(user, { page = 1, limit = 20 } = {}) {
    if (!isAdmin(user)) {
      throw new AppError('Admin only', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    const numericPage = Math.max(1, Number(page) || 1);
    const numericLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const filter = { 'correctionRequests.status': 'open' };
    const [total, notes] = await Promise.all([
      ProgressNote.countDocuments(filter),
      ProgressNote.find(filter)
        .sort({ updatedAt: -1 })
        .skip((numericPage - 1) * numericLimit)
        .limit(numericLimit)
        .select(
          'title status clientName workerId clientId timesheetId correctionRequests updatedAt createdAt',
        )
        .populate('workerId', 'firstName lastName email')
        .lean(),
    ]);

    const items = notes.map((note) => {
      const open = (note.correctionRequests || []).filter((c) => c.status === 'open');
      return {
        noteId: String(note._id),
        title: note.title,
        status: note.status,
        clientName: note.clientName,
        timesheetId: note.timesheetId ? String(note.timesheetId) : null,
        worker: note.workerId,
        openRequests: open,
        deepLink: `/time-sheets?view=progress-notes&noteId=${note._id}`,
        updatedAt: note.updatedAt,
      };
    });

    return {
      items,
      total,
      page: numericPage,
      limit: numericLimit,
      totalPages: Math.ceil(total / numericLimit) || 1,
    };
  }

  /**
   * Resolve or decline an open correction request (admin).
   */
  static async resolveCorrectionRequest(user, noteId, requestId, { decision, note: adminNote } = {}) {
    if (!isAdmin(user)) {
      throw new AppError('Admin only', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    assertValidObjectId(noteId, 'progress note ID');
    if (!['resolve', 'decline'].includes(decision)) {
      throw new AppError("decision must be 'resolve' or 'decline'", 400, undefined, true, 'VALIDATION_FAILED');
    }

    const note = await ProgressNote.findById(noteId);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }

    const reqEntry = (note.correctionRequests || []).id(requestId);
    if (!reqEntry) {
      throw new AppError('Correction request not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (reqEntry.status !== 'open') {
      throw new AppError('Correction request is not open', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const actorId = userIdOf(user);
    reqEntry.status = decision === 'resolve' ? 'resolved' : 'declined';
    reqEntry.resolvedAt = new Date();
    reqEntry.resolvedBy = actorId;
    if (adminNote) reqEntry.resolutionNotes = String(adminNote).slice(0, 500);
    note.updatedBy = actorId;

    await withTransaction(async (session) => {
      await note.save({ session });
      await AuditService.logProgressNoteAction({
        entityId: noteId,
        action: 'updated',
        createdBy: actorId,
        subjectUserId: note.workerId,
        description: `Correction request ${decision}d on progress note ${noteId}`,
        changes: { correctionRequestId: String(requestId), decision },
        session,
        failClosed: true,
      });
    });

    return populateNote(ProgressNote.findById(noteId));
  }

  /**
   * APP 13 style correction request — does not rewrite locked content.
   */
  static async requestCorrection(user, id, { reason } = {}) {
    assertValidObjectId(id, 'progress note ID');
    if (!isClient(user) && !isAdmin(user)) {
      throw new AppError(
        'Only the client (or admin) can request a correction',
        403,
        undefined,
        true,
        'NOT_AUTHORIZED',
      );
    }

    const trimmed = String(reason || '').trim();
    if (!trimmed) {
      throw new AppError('Correction reason is required', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const note = await ProgressNote.findById(id);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canAccessNote(user, note)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (isClient(user) && String(note.clientId) !== userIdOf(user) && !namesMatchFallback(user, note)) {
      throw new AppError('Not authorized for this note', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const actorId = userIdOf(user);
    const updated = await withTransaction(async (session) => {
      const next = await ProgressNote.findByIdAndUpdate(
        id,
        {
          $push: {
            correctionRequests: {
              requestedBy: actorId,
              reason: trimmed.slice(0, 1000),
              status: 'open',
              createdAt: new Date(),
            },
          },
          updatedBy: actorId,
        },
        { new: true, session, runValidators: true },
      );

      await AuditService.logProgressNoteAction({
        entityId: id,
        action: 'updated',
        createdBy: actorId,
        subjectUserId: note.workerId,
        description: `Correction requested on progress note ${id}`,
        changes: { correctionReason: trimmed.slice(0, 200) },
        session,
        failClosed: true,
      });

      return next;
    });

    void CareRecordNotificationService.onProgressNoteCorrectionRequested(
      updated,
      actorId,
      trimmed,
    );

    return populateNote(ProgressNote.findById(updated._id));
  }

  /** Backfill legacy rows + seed starters when the catalog is empty. */
  static async ensureTemplatesCatalog(user) {
    const Model = ProgressNoteTemplate();

    // Drop legacy global unique slug index so personal + shared can share slug text.
    try {
      await Model.collection.dropIndex('slug_1');
    } catch (error) {
      if (error?.code !== 27 && error?.codeName !== 'IndexNotFound') {
        // ignore missing index; rethrow unexpected failures only in non-production debug
      }
    }

    await Model.updateMany(
      { $or: [{ scope: { $exists: false } }, { scope: null }] },
      { $set: { scope: 'shared', ownerId: null } },
    );

    const count = await Model.countDocuments({ scope: 'shared' });
    if (count === 0) {
      await Model.insertMany(
        STARTER_TEMPLATES.map((tpl) => ({
          ...tpl,
          scope: 'shared',
          ownerId: null,
          isSystem: true,
          version: 1,
          isActive: true,
          createdBy: userIdOf(user),
        })),
      );
      return;
    }

    // Mark known starters as system if they already exist without the flag
    await Model.updateMany(
      {
        scope: 'shared',
        slug: { $in: STARTER_TEMPLATES.map((t) => t.slug) },
        isSystem: { $ne: true },
      },
      { $set: { isSystem: true } },
    );
  }

  /**
   * Picker list: active shared + caller's personal.
   * Admin manage: includeInactive=true returns all shared (any status) + own personal.
   */
  static async listTemplates(user, { includeInactive = false } = {}) {
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized to list note templates', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    await this.ensureTemplatesCatalog(user);
    const Model = ProgressNoteTemplate();
    const actorId = userIdOf(user);
    const showInactiveShared = Boolean(includeInactive) && isAdmin(user);

    const sharedFilter = showInactiveShared
      ? { scope: 'shared' }
      : { scope: 'shared', isActive: true };

    const personalFilter = {
      scope: 'personal',
      ownerId: actorId,
      ...(showInactiveShared ? {} : { isActive: true }),
    };

    return Model.find({ $or: [sharedFilter, personalFilter] })
      .sort({ scope: -1, name: 1 })
      .lean();
  }

  static async getTemplate(user, templateId) {
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    assertValidObjectId(templateId, 'template ID');
    const template = await ProgressNoteTemplate().findById(templateId).lean();
    if (!template) {
      throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!templateVisibleToUser(template, user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (!template.isActive && !(isAdmin(user) && template.scope === 'shared')) {
      throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
    }
    return template;
  }

  static async createTemplate(user, payload = {}) {
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized to create templates', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const name = String(payload.name || '').trim();
    if (!name || name.length > 120) {
      throw new AppError('Name is required (max 120 characters)', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const category = payload.category || 'daily_activities';
    if (!CATEGORY_SET.has(category)) {
      throw new AppError('Invalid category', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const actorId = userIdOf(user);
    // Role forces scope — never trust client spoofing.
    // Workers always personal; admins default shared unless they ask for personal.
    const forcedScope = isAdmin(user)
      ? (payload.scope === 'personal' ? 'personal' : 'shared')
      : 'personal';

    const slugBase = slugifyTemplateName(payload.slug || name);
    let slug = slugBase;
    const Model = ProgressNoteTemplate();

    if (forcedScope === 'shared') {
      const clash = await Model.findOne({ scope: 'shared', slug }).lean();
      if (clash) {
        slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;
      }
    } else {
      const clash = await Model.findOne({ scope: 'personal', ownerId: actorId, slug }).lean();
      if (clash) {
        slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;
      }
    }

    const doc = await Model.create({
      name,
      slug,
      description: String(payload.description || '').slice(0, 500),
      category,
      scope: forcedScope,
      ownerId: forcedScope === 'personal' ? actorId : null,
      isSystem: false,
      version: 1,
      isActive: payload.isActive === false ? false : true,
      definition: normalizeTemplateDefinition(payload.definition),
      createdBy: actorId,
      updatedBy: actorId,
    });

    return doc.toObject();
  }

  static async updateTemplate(user, templateId, payload = {}) {
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    assertValidObjectId(templateId, 'template ID');

    const Model = ProgressNoteTemplate();
    const template = await Model.findById(templateId);
    if (!template) {
      throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
    }

    const scope = template.scope || 'shared';
    if (scope === 'shared') {
      if (!isAdmin(user)) {
        throw new AppError('Only admins can edit shared templates', 403, undefined, true, 'NOT_AUTHORIZED');
      }
    } else if (String(template.ownerId) !== String(userIdOf(user))) {
      throw new AppError('Not authorized to edit this template', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    let bumped = false;
    if (payload.name !== undefined) {
      const name = String(payload.name || '').trim();
      if (!name || name.length > 120) {
        throw new AppError('Name is required (max 120 characters)', 400, undefined, true, 'VALIDATION_FAILED');
      }
      if (name !== template.name) bumped = true;
      template.name = name;
    }
    if (payload.description !== undefined) {
      template.description = String(payload.description || '').slice(0, 500);
    }
    if (payload.category !== undefined) {
      if (!CATEGORY_SET.has(payload.category)) {
        throw new AppError('Invalid category', 400, undefined, true, 'VALIDATION_FAILED');
      }
      if (payload.category !== template.category) bumped = true;
      template.category = payload.category;
    }
    if (payload.definition !== undefined) {
      template.definition = normalizeTemplateDefinition(payload.definition);
      bumped = true;
    }
    if (payload.isActive !== undefined) {
      template.isActive = Boolean(payload.isActive);
    }
    if (bumped) {
      template.version = (template.version || 1) + 1;
    }
    template.updatedBy = userIdOf(user);
    await template.save();
    return template.toObject();
  }

  /** Soft-deactivate. System shared templates may only be deactivated, never removed. */
  static async deactivateTemplate(user, templateId) {
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    assertValidObjectId(templateId, 'template ID');

    const Model = ProgressNoteTemplate();
    const template = await Model.findById(templateId);
    if (!template) {
      throw new AppError('Template not found', 404, undefined, true, 'NOT_FOUND');
    }

    const scope = template.scope || 'shared';
    if (scope === 'shared') {
      if (!isAdmin(user)) {
        throw new AppError('Only admins can deactivate shared templates', 403, undefined, true, 'NOT_AUTHORIZED');
      }
    } else if (String(template.ownerId) !== String(userIdOf(user))) {
      throw new AppError('Not authorized to deactivate this template', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    template.isActive = false;
    template.updatedBy = userIdOf(user);
    await template.save();
    return template.toObject();
  }

  static async addAttachment(user, noteId, attachment) {
    assertValidObjectId(noteId, 'progress note ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const url = String(attachment?.url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      throw new AppError('A valid attachment URL is required', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const note = await ProgressNote.findById(noteId);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, note)) {
      throw new AppError('Not authorized to update this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (note.isContentLocked || note.status !== 'draft') {
      throw new AppError(
        'Attachments can only be added to draft notes',
        400,
        undefined,
        true,
        'NOTE_LOCKED',
      );
    }
    const activeAttachments = (note.attachments || []).filter((a) => !a.discardedAt);
    if (activeAttachments.length >= 10) {
      throw new AppError('Maximum of 10 attachments per note', 400, undefined, true, 'VALIDATION_FAILED');
    }

    const entry = {
      filename: String(attachment.filename || attachment.originalName || 'attachment').slice(0, 200),
      originalName: String(attachment.originalName || attachment.filename || 'attachment').slice(0, 200),
      mimeType: String(attachment.mimeType || 'application/octet-stream').slice(0, 120),
      size: Math.max(0, Number(attachment.size) || 0),
      url,
      publicId: attachment.publicId ? String(attachment.publicId).slice(0, 300) : undefined,
      uploadedAt: new Date(),
      discardedAt: null,
    };

    const updated = await withTransaction(async (session) => {
      note.attachments.push(entry);
      note.updatedBy = userIdOf(user);
      await note.save({ session });

      await AuditService.logProgressNoteAction({
        entityId: note._id,
        action: 'updated',
        createdBy: userIdOf(user),
        subjectUserId: note.workerId,
        description: `Attachment added to progress note ${note._id}`,
        changes: { attachment: entry.originalName },
        session,
        failClosed: true,
      });

      return note;
    });

    return populateNote(ProgressNote.findById(updated._id));
  }

  static async removeAttachment(user, noteId, attachmentId) {
    assertValidObjectId(noteId, 'progress note ID');
    assertValidObjectId(attachmentId, 'attachment ID');
    if (!isWorker(user) && !isAdmin(user)) {
      throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
    }

    const note = await ProgressNote.findById(noteId);
    if (!note) {
      throw new AppError('Progress note not found', 404, undefined, true, 'NOT_FOUND');
    }
    if (!canMutateNote(user, note)) {
      throw new AppError('Not authorized to update this progress note', 403, undefined, true, 'NOT_AUTHORIZED');
    }
    if (note.isContentLocked || note.status !== 'draft') {
      throw new AppError(
        'Attachments can only be removed from draft notes',
        400,
        undefined,
        true,
        'NOTE_LOCKED',
      );
    }

    const target = (note.attachments || []).find(
      (item) => String(item._id) === String(attachmentId) && !item.discardedAt,
    );
    if (!target) {
      throw new AppError('Attachment not found', 404, undefined, true, 'NOT_FOUND');
    }
    // Soft-delete so historical note versions keep publicId/url references
    target.discardedAt = new Date();

    const updated = await withTransaction(async (session) => {
      note.updatedBy = userIdOf(user);
      await note.save({ session });

      await AuditService.logProgressNoteAction({
        entityId: note._id,
        action: 'updated',
        createdBy: userIdOf(user),
        subjectUserId: note.workerId,
        description: `Attachment soft-deleted on progress note ${note._id}`,
        changes: { attachmentId, softDeleted: true },
        session,
        failClosed: true,
      });

      return note;
    });

    return populateNote(ProgressNote.findById(updated._id));
  }
}

function namesMatchFallback(user, note) {
  if (note.clientId) return false;
  const a = access.displayNameOf(user);
  const b = String(note.clientName || '').trim().toLowerCase();
  return Boolean(a && b && a === b);
}

module.exports = ProgressNoteService;
