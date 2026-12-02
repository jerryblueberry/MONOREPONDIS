const {
  DEFAULT_TIMEZONE,
  DEFAULT_OFFER_DEADLINE_HOURS,
  OFFER_DEADLINE_BUFFER_BEFORE_SHIFT_HOURS,
} = require('../../constants/rostering');

const pad = (n) => String(n).padStart(2, '0');

/**
 * Format a Date as local YYYY-MM-DDTHH:mm in the given IANA timezone.
 */
const formatLocalDateTime = (date, timeZone = DEFAULT_TIMEZONE) => {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};

const localStartKey = (date, timeZone = DEFAULT_TIMEZONE) => formatLocalDateTime(date, timeZone);

const rangesOverlap = (aStart, aEnd, bStart, bEnd) => {
  const as = new Date(aStart).getTime();
  const ae = new Date(aEnd).getTime();
  const bs = new Date(bStart).getTime();
  const be = new Date(bEnd).getTime();
  if (![as, ae, bs, be].every(Number.isFinite)) return false;
  return as < be && bs < ae;
};

const computeOfferDeadline = (shiftStartAt, now = new Date()) => {
  const startMs = new Date(shiftStartAt).getTime();
  const nowMs = new Date(now).getTime();
  const twentyFour = nowMs + DEFAULT_OFFER_DEADLINE_HOURS * 60 * 60 * 1000;
  const capped =
    startMs - OFFER_DEADLINE_BUFFER_BEFORE_SHIFT_HOURS * 60 * 60 * 1000;
  const deadlineMs = Math.min(twentyFour, capped);
  if (deadlineMs <= nowMs) {
    return new Date(nowMs + 15 * 60 * 1000);
  }
  return new Date(deadlineMs);
};

const isLateCancel = (shiftStartAt, now = new Date(), hours = 24) => {
  const startMs = new Date(shiftStartAt).getTime();
  const nowMs = new Date(now).getTime();
  return startMs - nowMs < hours * 60 * 60 * 1000;
};

const durationMinutes = (startAt, endAt) => {
  const ms = new Date(endAt).getTime() - new Date(startAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round(ms / 60000);
};

/** Build UTC Date from local YMD + HH:mm in timezone using iterative offset estimate. */
const zonedLocalToUtc = (ymd, hm, timeZone = DEFAULT_TIMEZONE) => {
  const [year, month, day] = ymd.split('-').map(Number);
  const [hour, minute] = hm.split(':').map(Number);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0);
  const asLocal = formatLocalDateTime(new Date(utcGuess), timeZone);
  const [ly, lmo, ld] = asLocal.slice(0, 10).split('-').map(Number);
  const [lh, lmi] = asLocal.slice(11, 16).split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
  const actual = Date.UTC(ly, lmo - 1, ld, lh, lmi, 0);
  const delta = desired - actual;
  return new Date(utcGuess + delta);
};

module.exports = {
  DEFAULT_TIMEZONE,
  formatLocalDateTime,
  localStartKey,
  rangesOverlap,
  computeOfferDeadline,
  isLateCancel,
  durationMinutes,
  zonedLocalToUtc,
  pad,
};
