const { RESTRICTED_PAYLOAD_KEYS } = require('../../constants/rostering');

const stripRestrictedKeys = (value, seen = new WeakSet()) => {
  if (value == null) return value;
  if (typeof value !== 'object') return value;
  if (seen.has(value)) return undefined;
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => stripRestrictedKeys(item, seen));
  }

  const out = {};
  for (const [key, nested] of Object.entries(value)) {
    if (RESTRICTED_PAYLOAD_KEYS.includes(key)) continue;
    out[key] = stripRestrictedKeys(nested, seen);
  }
  return out;
};

const assertNoRestrictedFields = (payload, path = 'payload') => {
  if (payload == null || typeof payload !== 'object') return;
  if (Array.isArray(payload)) {
    payload.forEach((item, index) => assertNoRestrictedFields(item, `${path}[${index}]`));
    return;
  }
  for (const [key, nested] of Object.entries(payload)) {
    if (RESTRICTED_PAYLOAD_KEYS.includes(key)) {
      throw new Error(`Restricted field "${key}" present at ${path}.${key}`);
    }
    assertNoRestrictedFields(nested, `${path}.${key}`);
  }
};

const serializeWorkerOfferCard = (offer, shift) =>
  stripRestrictedKeys({
    id: String(offer._id || offer.id),
    status: offer.status,
    responseDeadline: offer.responseDeadline,
    shift: shift
      ? {
          id: String(shift._id || shift.id),
          startAt: shift.startAt,
          endAt: shift.endAt,
          timezone: shift.timezone,
          durationMinutes: shift.durationMinutes,
          suburb: shift.location?.suburb || shift.location?.address || null,
          serviceType: shift.serviceType,
          displayStatus: shift.displayStatus,
        }
      : null,
  });

const serializeClientRosterItem = (shift, { confirmedWorker } = {}) => {
  const base = {
    id: String(shift._id || shift.id),
    startAt: shift.startAt,
    endAt: shift.endAt,
    timezone: shift.timezone,
    serviceType: shift.serviceType,
    displayStatus: shift.displayStatus,
    status: shift.status,
  };
  if (shift.status === 'CONFIRMED' || shift.displayStatus === 'CONFIRMED') {
    if (confirmedWorker) {
      base.worker = {
        firstName: confirmedWorker.firstName || null,
        photoUrl: confirmedWorker.photoUrl || null,
      };
    }
  }
  return stripRestrictedKeys(base);
};

const serializeAdminShift = (shift) => stripRestrictedKeys(shift);

module.exports = {
  stripRestrictedKeys,
  assertNoRestrictedFields,
  serializeWorkerOfferCard,
  serializeClientRosterItem,
  serializeAdminShift,
  RESTRICTED_PAYLOAD_KEYS,
};
