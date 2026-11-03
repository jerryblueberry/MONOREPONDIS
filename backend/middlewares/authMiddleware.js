const TokenService = require('../services/tokenService');
const User = require('../models/user-model');
const AppError = require('../utils/appError');
const { authLogger } = require('../config/logger');
const { getAuthUser, setAuthUser } = require('../utils/authUserCache');

const passwordChangedAfter = (passwordChangedAt, jwtTimestamp) => {
  if (!passwordChangedAt || jwtTimestamp == null) return false;
  const changedTimestamp = Math.floor(new Date(passwordChangedAt).getTime() / 1000);
  return jwtTimestamp < changedTimestamp;
};

const loadAuthUser = async (userId) => {
  const cached = getAuthUser(userId);
  if (cached) return cached;

  const currentUser = await User.findById(userId)
    .select('_id email role firstName lastName active passwordChangedAt')
    .select('+passwordChangedAt +active')
    .lean();

  if (currentUser) {
    // Preserve mongoose-style .id for controllers that use req.user.id
    currentUser.id = String(currentUser._id);
    setAuthUser(currentUser);
  }
  return currentUser;
};

/**
 * Authentication middleware to protect routes
 */
exports.protect = async (req, res, next) => {
  try {
    // 1) Get the token from request
    let token;
    
    if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      authLogger.warn('Access attempt without token');
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    try {
      // 2) Verify the token
      const decoded = await TokenService.verifyToken(token, process.env.JWT_ACCESS_SECRET);
      
      // 3) Check if user still exists and is active (cached ~30s to avoid N× DB RTT)
      const currentUser = await loadAuthUser(decoded.id);
        
      if (!currentUser) {
        authLogger.warn('Token valid but user not found', { userId: decoded.id });
        return next(new AppError('User no longer exists. Please log in again.', 401));
      }

      // 4) Check if user account is active
      if (currentUser.active === false) {
        authLogger.warn('Access attempt with inactive user account', { userId: currentUser._id });
        return next(new AppError('Your account has been deactivated. Please contact support.', 403));
      }

      // 5) Check if user changed password after token was issued
      if (passwordChangedAfter(currentUser.passwordChangedAt, decoded.iat)) {
        authLogger.warn('Token invalidated by password change', { userId: currentUser._id });
        return next(new AppError('Password recently changed. Please log in again.', 401));
      }

      // 6) Grant access to protected route
      req.user = currentUser;
      res.locals.user = currentUser;
      
      authLogger.debug('Access granted to protected route', { 
        userId: currentUser._id,
        path: req.originalUrl
      });
      
      next();
    } catch (err) {
      authLogger.error('Token verification failed', { 
        error: err.message,
        name: err.name
      });
      
      if (err.name === 'TokenExpiredError') {
        return next(new AppError('Your session has expired. Please log in again.', 401));
      }
      if (err.name === 'JsonWebTokenError') {
        return next(new AppError('Invalid token. Please log in again.', 401));
      }
      return next(err);
    }
  } catch (err) {
    authLogger.error('Protect middleware error', { error: err.message });
    return next(err);
  }
};

/**
 * Authorization middleware to restrict access based on user role
 */
exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    authLogger.debug('Checking role access', { 
      userId: req.user._id,
      userRole: req.user.role,
      requiredRoles: roles
    });
    
    if (!roles.includes(req.user.role)) {
      authLogger.warn('Role access denied', { 
        userId: req.user._id,
        userRole: req.user.role,
        requiredRoles: roles
      });
      return next(new AppError('You do not have permission to perform this action', 403));
    }
    
    authLogger.debug('Role access granted', { 
      userId: req.user._id,
      role: req.user.role
    });
    
    next();
  };
};

/**
 * Optional auth middleware that doesn't require authentication
 * but attaches user to request if token is valid
 */
exports.optionalAuth = async (req, res, next) => {
  try {
    let token;
    
    if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // If no token, just continue without authentication
    if (!token) {
      return next();
    }

    try {
      const decoded = await TokenService.verifyToken(token, process.env.JWT_ACCESS_SECRET);
      const currentUser = await User.findById(decoded.id);
      
      if (currentUser) {
        req.user = currentUser;
        res.locals.user = currentUser;
        
        authLogger.debug('Optional auth: User attached to request', { 
          userId: currentUser._id 
        });
      }
    } catch (err) {
      authLogger.debug('Optional auth: Invalid token, continuing without user', { 
        error: err.message 
      });
    }
    
    next();
  } catch (err) {
    authLogger.error('Optional auth middleware error', { error: err.message });
    next(err);
  }
};