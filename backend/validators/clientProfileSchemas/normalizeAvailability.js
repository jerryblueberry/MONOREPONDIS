/**
 * Normalize client preference availability to one row per day,
 * unique slots in canonical order, empty days dropped.
 */

const { DAYS, TIME_SLOTS } = require('./constants');

function normalizeAvailability(value) {
  if (value == null) return undefined;
  if (!Array.isArray(value)) return value;

  const byDay = new Map();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const day = entry.day;
    if (!DAYS.includes(day)) continue;

    const incoming = Array.isArray(entry.timeSlots) ? entry.timeSlots : [];
    const bucket = byDay.get(day) || new Set();
    for (const slot of incoming) {
      if (TIME_SLOTS.includes(slot)) bucket.add(slot);
    }
    byDay.set(day, bucket);
  }

  return DAYS.map((day) => {
    const slots = byDay.get(day);
    if (!slots || slots.size === 0) return null;
    return {
      day,
      timeSlots: TIME_SLOTS.filter((slot) => slots.has(slot)),
    };
  }).filter(Boolean);
}

module.exports = {
  normalizeAvailability,
  DAYS,
  TIME_SLOTS,
};
