/**
 * Normalize + compare onboarding step payloads so Continue can skip
 * redundant POSTs when a completed step has no edits.
 */

const normalize = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    // ISO date strings → date-only for stable job date compares
    if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
    return trimmed;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === 'object') {
    const out = {};
    Object.keys(value)
      .sort()
      .forEach((key) => {
        // Skip ephemeral UI-only keys
        if (key === 'phoneCountry') return;
        out[key] = normalize(value[key]);
      });
    return out;
  }
  return value;
};

export const stableSerialize = (value) => JSON.stringify(normalize(value));

export const payloadsEqual = (left, right) =>
  stableSerialize(left) === stableSerialize(right);
