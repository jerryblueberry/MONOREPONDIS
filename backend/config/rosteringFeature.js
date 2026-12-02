/**
 * Rostering module feature flag.
 * ROSTERING_ENABLED=true|1|yes enables routes.
 * Optional ROSTERING_PILOT_USER_IDS=comma-separated ObjectIds for pilot allowlist.
 */

const isTruthy = (value) => {
  if (value == null) return false;
  const normalized = String(value).trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
};

const isRosteringEnabled = () => isTruthy(process.env.ROSTERING_ENABLED);

const getPilotUserIds = () => {
  const raw = process.env.ROSTERING_PILOT_USER_IDS || '';
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
};

const isRosteringAllowedForUser = (userId) => {
  if (!isRosteringEnabled()) return false;
  const pilots = getPilotUserIds();
  if (!pilots.length) return true;
  if (!userId) return false;
  return pilots.includes(String(userId));
};

module.exports = {
  isRosteringEnabled,
  isRosteringAllowedForUser,
  getPilotUserIds,
};
