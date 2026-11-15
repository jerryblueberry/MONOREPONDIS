/**
 * Missing-note reminders with single-run lock and quiet hours.
 */

const mongoose = require('mongoose');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const CareRecordNotificationService = require('./careRecordNotificationService');
const { getActivePolicy } = require('./careRecordPolicyService');
const { LOCKED_NOTE_STATUSES } = require('./careRecordIntegrityService');

const JobLock = mongoose.models.CareRecordJobLock
  || mongoose.model(
    'CareRecordJobLock',
    new mongoose.Schema(
      {
        key: { type: String, unique: true },
        lockedUntil: Date,
        holder: String,
      },
      { collection: 'care_record_job_locks' },
    ),
  );

async function acquireLock(key, ttlMs = 55_000) {
  const now = new Date();
  const lockedUntil = new Date(now.getTime() + ttlMs);
  const holder = `${process.pid}-${Date.now()}`;
  const doc = await JobLock.findOneAndUpdate(
    {
      key,
      $or: [{ lockedUntil: { $lte: now } }, { lockedUntil: null }, { lockedUntil: { $exists: false } }],
    },
    { $set: { lockedUntil, holder } },
    { upsert: true, new: true },
  ).catch(async () => {
    // race on upsert unique — treat as not acquired
    return null;
  });
  if (!doc || doc.holder !== holder) return null;
  return holder;
}

async function releaseLock(key, holder) {
  await JobLock.deleteOne({ key, holder });
}

function inQuietHours(date, quietHours, timeZone) {
  try {
    const hour = Number(
      new Intl.DateTimeFormat('en-AU', {
        hour: 'numeric',
        hour12: false,
        timeZone: timeZone || 'Australia/Sydney',
      }).format(date),
    );
    const start = quietHours?.startHour ?? 21;
    const end = quietHours?.endHour ?? 7;
    if (start === end) return false;
    if (start > end) return hour >= start || hour < end;
    return hour >= start && hour < end;
  } catch {
    return false;
  }
}

/**
 * Scan clocked-out timesheets missing locked notes and send deduped reminders.
 */
async function runMissingNoteReminders({ now = new Date() } = {}) {
  const holder = await acquireLock('missing_note_reminders');
  if (!holder) return { skipped: true, reason: 'lock' };

  try {
    const policy = await getActivePolicy();
    if (inQuietHours(now, policy.quietHours)) {
      return { skipped: true, reason: 'quiet_hours' };
    }

    const intervals = policy.reminderIntervalsHours?.length
      ? policy.reminderIntervalsHours
      : [0, 12, 24];

    const since = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    const candidates = await Timesheet.find({
      clockOut: { $gte: since, $lte: now },
      status: { $in: ['draft', 'submitted', 'returned', 'pending_review'] },
    })
      .select('workerId clockOut clientName')
      .limit(200)
      .lean();

    let sent = 0;
    for (const ts of candidates) {
      const locked = await ProgressNote.countDocuments({
        timesheetId: ts._id,
        status: { $in: [...LOCKED_NOTE_STATUSES] },
      });
      if (locked > 0) continue;

      const hoursSince = (now - new Date(ts.clockOut)) / 3600_000;
      const dueInterval = [...intervals].sort((a, b) => b - a).find((h) => hoursSince >= h);
      if (dueInterval == null) continue;

      const dedupeKey = `missing_note:${ts._id}:${dueInterval}`;
      const result = await CareRecordNotificationService.onMissingNoteReminder?.(ts, {
        hours: dueInterval,
        dedupeKey,
      });
      if (result !== false) sent += 1;
    }

    return { sent, scanned: candidates.length };
  } finally {
    await releaseLock('missing_note_reminders', holder);
  }
}

module.exports = {
  runMissingNoteReminders,
  acquireLock,
  releaseLock,
  inQuietHours,
};
