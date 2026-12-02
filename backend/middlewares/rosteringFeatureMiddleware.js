const AppError = require('../utils/appError');
const { isRosteringAllowedForUser } = require('../config/rosteringFeature');

const requireRosteringEnabled = (req, res, next) => {
  const userId = req.user?._id || req.user?.id;
  if (!isRosteringAllowedForUser(userId)) {
    return next(new AppError('Rostering is not enabled for this account', 403));
  }
  return next();
};

module.exports = {
  requireRosteringEnabled,
};
