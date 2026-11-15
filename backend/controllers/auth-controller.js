const User = require('../models/user-model');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const AppError = require('../utils/appError');
const { sendRegistrationMail, forgotPasswordMail } = require('../utils/mailer');
const { verificationLink } = require('../utils/verificationLink');
const rateLimit = require('express-rate-limit');
const { promisify } = require('util');
const { v4: uuidv4 } = require('uuid');
const AuthService = require('../services/authService');
const GoogleAuthService = require('../services/googleAuthService');
const TokenService = require('../services/tokenService');
const { authLogger } = require('../config/logger');
// const {verifyGoogleToken,handleGoogleAuth} = require('../config/googleStrategy')
// Promisify JWT functions for better async/await support
const signToken = promisify(jwt.sign);
const verifyToken = promisify(jwt.verify);

// IP-based rate limiter
const createIpLimiter = (windowMs, max, message) => {
  return rateLimit({
    windowMs,
    max,
    message: { status: 'error', message },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.ip,
  });
};

// Create rate limiters for different operations
const loginLimiter = createIpLimiter(
  15 * 60 * 1000, // 15 minutes
  50, // Max 40 attempts per window
  'Too many login attempts. Please try again later.'
);

const emailVerificationLimiter = createIpLimiter(
  60 * 60 * 1000, // 1 hour
  60, // Max 5 attempts per hour
  'Too many verification attempts. Please try again later.'
);

const otpLimiter = createIpLimiter(
  15 * 60 * 1000, // 15 minutes
  60, // Max 5 attempts
  'Too many OTP requests. Please try again after 15 minutes.'
);

// Rate limiter for refresh token endpoint (prevent abuse)
const refreshTokenLimiter = createIpLimiter(
  15 * 60 * 1000, // 15 minutes
  30, // Max 30 refresh attempts per 15 minutes
  'Too many token refresh attempts. Please try again later.'
);

// Generate JWT Token with better error handling
const generateToken = async (payload, secret, expiresIn) => {
  try {
    if (!secret) {
      throw new Error('JWT secret is not configured');
    }
    return await signToken(payload, secret, { expiresIn });
  } catch (err) {
    throw new AppError('Error generating token', 500);
  }
};

// Generate access token
const generateAccessToken = async (userId) => {
   // Make sure you're using a consistent property name for the user ID
   return jwt.sign(
    { id: userId }, // Using 'id' consistently here
    process.env.JWT_ACCESS_SECRET,
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '7d' // Default: 7 days
    }
  );
};

// Generate Refresh Token with device fingerprint
const generateRefreshToken = (req) => {
  const deviceId = req.headers['x-device-id'] || 
                  req.fingerprint?.hash || 
                  crypto.createHash('sha256')
                    .update(`${req.ip}-${req.headers['user-agent']}-${Date.now()}`)
                    .digest('hex');
  
  return {
    token: crypto.randomBytes(40).toString('hex'), // Increased from 32 to 40 bytes
    deviceId,
    expires: new Date(Date.now() + parseInt(process.env.JWT_REFRESH_EXPIRES_IN_DAYS || 7) * 24 * 60 * 60 * 1000)
  };
};

// Set secure cookies based on environment
const setCookies = (res, accessToken, refreshToken) => {
  const cookieOptions = {
    httpOnly: true,
    secure: true, // Always use secure in production
    sameSite: 'none', // Required for cross-domain cookies
    path: '/', // Ensure cookies are accessible across the site
  };

  // In production (Vercel), we need to handle the domain differently
  if (process.env.NODE_ENV === 'production') {
    // Remove any protocol and www from the domain
    const cleanDomain = process.env.COOKIE_DOMAIN
      ? process.env.COOKIE_DOMAIN.replace(/^(https?:\/\/)?(www\.)?/, '')
      : null;

    if (cleanDomain) {
      cookieOptions.domain = cleanDomain;
    }
  }

  try {
    // Set access token cookie
    res.cookie('accessToken', accessToken, {
      ...cookieOptions,
      maxAge: process.env.JWT_ACCESS_COOKIE_EXPIRES_IN 
        ? parseInt(process.env.JWT_ACCESS_COOKIE_EXPIRES_IN) * 60 * 1000 
        : 7 * 24 * 60 * 60 * 1000 // Default: 7 days (if not set in minutes)
    });

    // Set refresh token cookie
    res.cookie('refreshToken', refreshToken, {
      ...cookieOptions,
      maxAge: parseInt(process.env.JWT_REFRESH_EXPIRES_IN_DAYS || 7) * 24 * 60 * 60 * 1000
    });
  } catch (error) {
    console.error('Error setting cookies:', error);
    // Continue without cookies if there's an error
    // The tokens will still be sent in the response body
  }
};

// Signup with improved validation and security
exports.signup = async (req, res, next) => {
  try {
      const result = await AuthService.signup(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

// Login with enhanced security and role-portal validation
exports.login = async (req, res, next) => {
  try {
    // REMOVED: Verbose "started" logging (httpLogger already captures request start)
    const { email, password, portal } = req.body;
    
    // Validate portal type
    const validPortals = ['worker', 'client', 'admin'];
    const loginPortal = validPortals.includes(portal) ? portal : 'worker';
    
    req.log?.info('Login attempt', { email, portal: loginPortal });
    
    // Authenticate and validate role-portal match
    const result = await AuthService.login(email, password, loginPortal, req);
    
    // Set cookies
    TokenService.setCookies(res, result.accessToken, result.refreshToken);
    
    // Log cookie event
    const { logCookieEvent, AUTH_EVENT_TYPES } = require('../services/authTelemetryService');
    logCookieEvent(AUTH_EVENT_TYPES.COOKIE_SET, {
      userId: result.user.id,
      hasAccessToken: !!result.accessToken,
      hasRefreshToken: !!result.refreshToken,
    }, req);
    
    req.log?.info('Auth login success', { 
      userId: result.user.id, 
      role: result.user.role,
      portal: loginPortal 
    });
    
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (error) {
    req.log?.error('Auth login failed', { error: error.message });
    next(error);
  }
};

// Verify Email with enhanced security
// Verify Email with enhanced security
exports.verifyEmail = async (req, res, next) => {
  try {
    const hashedToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    // Find user with valid token
    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpires: { $gt: Date.now() }
    });

    // If no active token found, check if a user was recently verified with this token
    if (!user) {
      // Check for recently verified users
      const recentlyVerifiedUser = await User.findOne({
        isVerified: true,
        // Using the email from query param if available
        ...(req.query.email && { email: req.query.email }),
        // User verified in the last hour
        updatedAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) }
      });

      if (recentlyVerifiedUser) {
        return res.status(200).json({
          status: 'success', 
          message: 'Email is already verified. Please proceed to login'
        });
      }

      return next(new AppError('Token is invalid or has expired', 400));
    }

    // Mark as verified and clear token
    user.isVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    
    // Generate access token for auto-login
    const accessToken = await generateAccessToken(user._id);
    
    // Generate hashed refresh token entry
    const refreshTokenData = await TokenService.generateRefreshToken(req);
    
    // Save refresh token (hashed)
    user.refreshTokens = user.refreshTokens || [];
    user.refreshTokens.push({
      tokenId: refreshTokenData.tokenId,
      tokenHash: refreshTokenData.tokenHash,
      familyId: refreshTokenData.familyId,
      createdAt: new Date(),
      expires: refreshTokenData.expires,
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        deviceId: refreshTokenData.deviceId
      }
    });
    
    await user.save({ validateBeforeSave: false });
    
    // Set cookies for auto-login
    TokenService.setCookies(res, accessToken, `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`);

    res.status(200).json({
      status: 'success',
      message: 'Email verified successfully',
      data: {
        accessToken,
        refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`,
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          onboardingStep: user.onboardingStep
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

// Refresh Token with device validation
exports.refreshToken = async (req, res, next) => {
  let refreshToken; // Declare at function scope for catch block access
  try {
    // REMOVED: Verbose "started" logging (httpLogger already captures request start)
    // Only log in debug mode if needed for troubleshooting
    if (process.env.LOG_LEVEL === 'debug') {
      req.log?.debug('Auth token refresh started', {
        origin: req.headers.origin,
        hasCookies: !!req.cookies,
      });
    }
    
    refreshToken = req.cookies?.refreshToken; // cookie-only refresh
    
    if (!refreshToken) {
      // Enhanced debugging for cookie issues
      const cookieDebugInfo = {
        hasCookies: !!req.cookies,
        cookieKeys: req.cookies ? Object.keys(req.cookies) : [],
        cookieHeader: req.headers.cookie ? 'present' : 'missing',
        cookieHeaderLength: req.headers.cookie?.length || 0,
        cookieHeaderValue: req.headers.cookie ? req.headers.cookie.substring(0, 100) : null,
        origin: req.headers.origin,
        referer: req.headers.referer,
        userAgent: req.headers['user-agent']?.substring(0, 100),
        requestUrl: req.url,
        requestMethod: req.method,
        // Check if cookies are being sent but not parsed
        rawCookieHeader: req.headers.cookie ? req.headers.cookie.substring(0, 200) : null,
        // Check CORS headers
        hasCredentials: req.headers['access-control-allow-credentials'] || 'not in request',
        // Environment info
        nodeEnv: process.env.NODE_ENV,
        cookieSameSite: process.env.COOKIE_SAMESITE,
        hasCookieDomain: !!process.env.COOKIE_DOMAIN
      };
      
      req.log?.warn('No refresh token cookie found', cookieDebugInfo);
      
      // Provide helpful error message for debugging
      return res.status(401).json({
        status: 'error',
        message: 'Session expired. Please log in again.',
        code: 'NO_REFRESH_TOKEN',
        debug: process.env.NODE_ENV === 'development' ? cookieDebugInfo : {
          // In production, show more debug info to help diagnose
          hasCookies: !!req.cookies,
          cookieKeys: req.cookies ? Object.keys(req.cookies) : [],
          cookieHeader: req.headers.cookie ? 'present' : 'missing',
          cookieHeaderLength: req.headers.cookie?.length || 0,
          origin: req.headers.origin ? 'present' : 'missing',
          // Help identify if cookie was never set or not being sent
          hint: req.headers.cookie ? 'Cookie header present but refreshToken not found' : 'No cookie header in request'
        }
      });
    }

    // Validate token format (should be tokenId.rawToken)
    if (!refreshToken.includes('.')) {
      req.log?.warn('Invalid refresh token format', {
        tokenLength: refreshToken.length,
        hasDot: refreshToken.includes('.'),
        tokenPreview: refreshToken.substring(0, 20) + '...'
      });
      
      return res.status(401).json({
        status: 'error',
        message: 'Invalid session. Please log in again.',
        code: 'INVALID_TOKEN_FORMAT'
      });
    }

    req.log?.debug('Attempting to refresh token via cookie', {
      tokenId: refreshToken.split('.')[0]?.substring(0, 10) + '...'
    });
    
    const result = await AuthService.refreshToken(refreshToken, req);
    
    // Set cookies
    TokenService.setCookies(res, result.accessToken, result.refreshToken);
    
    // Log cookie event
    const { logCookieEvent, AUTH_EVENT_TYPES } = require('../services/authTelemetryService');
    logCookieEvent(AUTH_EVENT_TYPES.COOKIE_SET, {
      userId: result.user?.id,
      tokenRefreshed: true,
    }, req);
    
    req.log?.info('Auth token refresh success', { userId: result.user?.id });
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (error) {
    // Log refresh failure
    const { logTokenRefresh } = require('../services/authTelemetryService');
    const tokenId = refreshToken?.split('.')[0];
    logTokenRefresh(null, tokenId, false, req, error);
    
    req.log?.warn('Auth token refresh failed', { 
      error: error.message,
      code: error.code,
      statusCode: error.statusCode
    });
    next(error);
  }
};

// Debug endpoint to check user's refresh tokens (remove in production)
exports.debugTokens = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const now = Date.now();
    const tokens = user.refreshTokens.map(token => ({
      token: token.token.substring(0, 10) + '...',
      expires: token.expires,
      isExpired: token.expires <= now,
      deviceId: token.deviceId,
      expiresIn: Math.round((token.expires - now) / (1000 * 60 * 60 * 24)) + ' days'
    }));

    res.json({
      userId: user._id,
      totalTokens: user.refreshTokens.length,
      tokens
    });
  } catch (error) {
    next(error);
  }
};

// Debug endpoint to check current user's tokens from request
exports.debugCurrentTokens = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refreshToken || req.body.refreshToken;
    
    if (!refreshToken) {
      return res.json({
        error: 'No refresh token in request',
        cookies: Object.keys(req.cookies || {}),
        bodyKeys: Object.keys(req.body || {}),
        cookieHeader: req.headers.cookie ? 'present' : 'missing',
        cookieHeaderValue: req.headers.cookie ? req.headers.cookie.substring(0, 200) : null,
        allHeaders: Object.keys(req.headers),
        origin: req.headers.origin,
        referer: req.headers.referer
      });
    }

    // Find user with this token
    const user = await User.findOne({
      'refreshTokens.tokenId': (refreshToken?.split?.('.') || [])[0]
    });

    const response = {
      tokenPreview: refreshToken.substring(0, 10) + '...',
      tokenLength: refreshToken.length,
      tokenSource: req.cookies.refreshToken ? 'cookie' : 'body',
      userFound: !!user,
      userId: user?._id
    };

    if (user) {
      const now = Date.now();
      const tokenData = user.refreshTokens.find(t => t.tokenId === (refreshToken?.split?.('.') || [])[0]);
      response.tokenData = {
        exists: !!tokenData,
        expires: tokenData?.expires,
        isExpired: tokenData ? tokenData.expires <= now : null,
        deviceId: tokenData?.deviceId
      };
    }

    res.json(response);
  } catch (error) {
    next(error);
  }
};

// Test endpoint to verify cookie setting
exports.testCookie = async (req, res, next) => {
  try {
    // Set a test cookie
    const testCookieValue = `test-${Date.now()}`;
    
    const isProduction = process.env.NODE_ENV === 'production';
    const hasCookieDomain = !!process.env.COOKIE_DOMAIN;
    
    let sameSiteValue = process.env.COOKIE_SAMESITE;
    if (!sameSiteValue) {
      if (hasCookieDomain) {
        sameSiteValue = 'lax';
      } else {
        sameSiteValue = isProduction ? 'none' : 'lax';
      }
    }
    
    const mustBeSecure = sameSiteValue === 'none' || isProduction;
    
    const cookieOptions = {
      httpOnly: true,
      secure: mustBeSecure,
      sameSite: sameSiteValue,
      path: '/',
      maxAge: 60 * 60 * 1000, // 1 hour
      ...(hasCookieDomain ? { domain: process.env.COOKIE_DOMAIN } : {})
    };
    
    res.cookie('testCookie', testCookieValue, cookieOptions);
    
    // Return info about what was set
    res.json({
      status: 'success',
      message: 'Test cookie set',
      cookieOptions: {
        ...cookieOptions,
        value: testCookieValue
      },
      receivedCookies: req.cookies,
      cookieHeader: req.headers.cookie ? 'present' : 'missing',
      cookieHeaderValue: req.headers.cookie ? req.headers.cookie.substring(0, 200) : null,
      origin: req.headers.origin,
      environment: {
        nodeEnv: process.env.NODE_ENV,
        cookieSameSite: process.env.COOKIE_SAMESITE,
        hasCookieDomain: !!process.env.COOKIE_DOMAIN,
        cookieDomain: process.env.COOKIE_DOMAIN || 'not set'
      }
    });
  } catch (error) {
    next(error);
  }
};

// Logout with device-specific token invalidation
// Logout with token revocation
exports.logout = async (req, res, next) => {
  try {
    // REMOVED: Verbose "started" logging (httpLogger already captures request start)
    const refreshToken = req.cookies?.refreshToken;
    const { allDevices = false } = req.body; // Allow logout from all devices
    const result = await AuthService.logout(refreshToken, req.user?._id, req, allDevices);
    
    // Clear cookies
    TokenService.clearCookies(res);
    
    // Log cookie clearing event
    const { logCookieEvent, AUTH_EVENT_TYPES } = require('../services/authTelemetryService');
    logCookieEvent(AUTH_EVENT_TYPES.COOKIE_CLEARED, {
      userId: req.user?._id,
      allDevices,
      tokensRevoked: result.tokensRevoked,
    }, req);
    
    req.log?.info('Auth logout success', { userId: req.user?._id, tokensRevoked: result.tokensRevoked });
    res.status(200).json({
      status: 'success',
      message: result.message,
      tokensRevoked: result.tokensRevoked
    });
  } catch (error) {
    req.log?.error('Auth logout failed', { error: error.message });
    next(error);
  }
};

// Forgot Password with OTP rate limiting
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return next(new AppError('Please provide an email address', 400));
    }

    // Case-insensitive email search
    const user = await User.findOne({ 
      email: { $regex: new RegExp(`^${email.trim()}$`, 'i') },
      isVerified: true // Only send OTP to verified users
    })
    .select('+otp +otpExpires +accountLocked +lockUntil');
    
    if (!user) {
      // Don't reveal whether user exists for security
      return res.status(200).json({
        status: 'success',
        message: 'If an account exists with this email, an OTP has been sent'
      });
    }
    
    // Check if account is locked
    if (user.isLocked()) {
      // Don't reveal account is locked, just show the same message
      return res.status(200).json({
        status: 'success',
        message: 'If an account exists with this email, an OTP has been sent'
      });
    }

    // Check if there's a recent OTP request (throttling)
    if (user.otp && user.otpExpires > Date.now() - 60000) {
      return res.status(200).json({
        status: 'success',
        message: 'If an account exists with this email, an OTP has been sent'
      });
    }

    // Generate OTP and set expiration
    const otp = user.createPasswordResetOTP();
    await user.save({ validateBeforeSave: false });

    // Send OTP via email
    try {
      await forgotPasswordMail({
        email: user.email,
        subject: 'Your password reset OTP',
        otp
      });

      res.status(200).json({
        status: 'success',
        message: 'If an account exists with this email, an OTP has been sent'
      });
    } catch (err) {
      console.error('Email sending error:', err);
      
      // Reset OTP if email fails
      user.otp = undefined;
      user.otpExpires = undefined;
      await user.save({ validateBeforeSave: false });

      return next(new AppError('There was an error sending the OTP. Please try again later.', 500));
    }
  } catch (err) {
    next(err);
  }
};

// Verify OTP with brute-force protection
exports.verifyOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    
    if (!email || !otp) {
      return next(new AppError('Please provide email and OTP', 400));
    }

    // Case-insensitive email search
    const user = await User.findOne({ 
      email: { $regex: new RegExp(`^${email.trim()}$`, 'i') }
    }).select('+otp +otpExpires +otpAttempts +accountLocked +lockUntil');

    if (!user) {
      return next(new AppError('Invalid email or OTP', 400));
    }
    
    // Check if account is locked
    if (user.isLocked()) {
      const waitMinutes = Math.ceil((user.lockUntil - Date.now()) / (60 * 1000));
      return next(new AppError(`Account temporarily locked. Please try again in ${waitMinutes} minutes.`, 403));
    }
    
    // Verify OTP
    if (!user.otpExpires || user.otpExpires <= Date.now()) {
      return next(new AppError('OTP has expired. Please request a new one.', 400));
    }
    
    // Check OTP and track attempts
    if (!user.verifyPasswordResetOTP(otp)) {
      // Save the updated attempts count
      await user.save({ validateBeforeSave: false });
      
      // If account got locked during verification
      if (user.accountLocked) {
        return next(new AppError('Too many failed attempts. Account locked for 30 minutes.', 403));
      }
      
      return next(new AppError('Invalid OTP', 400));
    }

    // Generate a temporary token for password reset
    const tempToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetToken = crypto
      .createHash('sha256')
      .update(tempToken)
      .digest('hex');
    user.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
    
    // Clear OTP after successful verification
    user.otp = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    
    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      status: 'success',
      message: 'OTP verified successfully',
      resetToken: tempToken
    });
  } catch (err) {
    next(err);
  }
};

// Reset Password with security checks
exports.resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword, confirmPassword } = req.body;
    if (!token || !newPassword || !confirmPassword) {
      return next(new AppError('Please provide token, new password and confirmation', 400));
    }

    if (newPassword !== confirmPassword) {
      return next(new AppError('Passwords do not match', 400));
    }

    // Validate password strength
    if (newPassword.length < 8 || 
        !/[A-Z]/.test(newPassword) || 
        !/[a-z]/.test(newPassword) || 
        !/[0-9]/.test(newPassword) || 
        !/[^A-Za-z0-9]/.test(newPassword)) {
      return next(new AppError('Password must be at least 8 characters and include uppercase, lowercase, number, and special character', 400));
    }

    // Get user based on the token
    const hashedToken = crypto
      .createHash('sha256')
      .update(token)
      .digest('hex');

    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: Date.now() }
    }).select('+password');

    if (!user) {
      return next(new AppError('Token is invalid or has expired', 400));
    }

    // Check if new password is different from current
    if (await user.correctPassword(newPassword, user.password)) {
      return next(new AppError('New password must be different from current password', 400));
    }

    // Update password and clear reset fields
    user.password = newPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    user.passwordChangedAt = Date.now();
    
    // Invalidate all refresh tokens for security
    user.refreshTokens = [];
    
    await user.save();
    try {
      require('../utils/authUserCache').invalidateAuthUser(user._id);
    } catch (_) {
      // Cache miss is fine
    }

    // Generate new tokens for auto-login
    const accessToken = await generateAccessToken(user._id);
    const refreshTokenData = await TokenService.generateRefreshToken(req);
    
    // Save new refresh token
    user.refreshTokens.push({
      tokenId: refreshTokenData.tokenId,
      tokenHash: refreshTokenData.tokenHash,
      familyId: refreshTokenData.familyId,
      createdAt: new Date(),
      expires: refreshTokenData.expires,
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        deviceId: refreshTokenData.deviceId
      }
    });
    
    await user.save({ validateBeforeSave: false });
    
    // Set cookies
    TokenService.setCookies(res, accessToken, `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`);

    res.status(200).json({
      status: 'success',
      message: 'Password updated successfully',
      data: {
        accessToken,
        refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`,
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

// Send the verification email again
exports.resendVerificationEmail = async (req, res, next) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return next(new AppError('Please provide an email address', 400));
    }
    
    // Optimized: Use indexed email lookup (case-insensitive via lowercase)
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ 
      email: normalizedEmail,
      isVerified: false
    });
    
    if (!user) {
      // Don't reveal if user exists or is already verified (security best practice)
      return res.status(200).json({
        status: 'success',
        message: 'If an unverified account exists with this email, a verification link has been sent'
      });
    }
    
    // Generate new verification token
    const verificationToken = user.createEmailVerificationToken();
    await user.save({ validateBeforeSave: false });
    
    // Generate verification URL
    const verificationUrl = verificationLink(verificationToken, user.role);
    
    // Send verification email asynchronously (don't block response)
    // Fire and forget - email will be sent in background
    sendRegistrationMail({
      email: user.email,
      subject: "Verify your email",
      message: verificationUrl
    }).catch((emailErr) => {
      // Log error but don't fail the request
      req.log?.error('Failed to send verification email (non-blocking)', { 
        userId: user._id,
        email: user.email,
        error: emailErr.message,
        stack: emailErr.stack
      });
      // User can request resend later if email fails
    });
    
    // Return success immediately (email is being sent in background)
    res.status(200).json({
      status: 'success',
      message: 'If an unverified account exists with this email, a verification link has been sent'
    });
  } catch (err) {
    next(err);
  }
};

// Get current user profile
exports.getMe = async (req, res, next) => {
  try {
    // Lean + strip secrets. Auth middleware already validated the user exists.
    const user = await User.findById(req.user.id)
      .select('-password -refreshTokens -passwordResetToken -passwordResetExpires -__v')
      .lean();

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const now = Date.now();
    const lastActive = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (now - lastActive > 60 * 1000) {
      User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date(now) } }).catch((error) => {
        req.log?.warn('Failed to update last active', { error: error.message });
      });
    }

    res.status(200).json({
      status: 'success',
      data: {
        user: {
          ...user,
          id: String(user._id),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// Update password for logged-in user
exports.updatePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    
    if (!currentPassword || !newPassword || !confirmPassword) {
      return next(new AppError('Please provide current password, new password and confirmation', 400));
    }
    
    // Get current user with password
    const user = await User.findById(req.user.id).select('+password');
    
    // Verify current password
    if (!(await user.correctPassword(currentPassword, user.password))) {
      return next(new AppError('Current password is incorrect', 401));
    }
    
    // Validate password strength
    if (newPassword.length < 8 || 
        !/[A-Z]/.test(newPassword) || 
        !/[a-z]/.test(newPassword) || 
        !/[0-9]/.test(newPassword) || 
        !/[^A-Za-z0-9]/.test(newPassword)) {
      return next(new AppError('Password must be at least 8 characters and include uppercase, lowercase, number, and special character', 400));
    }
    
    // Update password
    user.password = newPassword;
    await user.save();
    
    // Generate new tokens
    const accessToken = await generateAccessToken(user._id);
    const refreshTokenData = await TokenService.generateRefreshToken(req);
    
    // Optional: invalidate other sessions
    if (req.body.logoutOtherDevices) {
      user.refreshTokens = [];
    } else {
      // Clean up expired tokens
      user.cleanupRefreshTokens();
    }
    
    // Save new refresh token
    user.refreshTokens.push({
      tokenId: refreshTokenData.tokenId,
      tokenHash: refreshTokenData.tokenHash,
      familyId: refreshTokenData.familyId,
      createdAt: new Date(),
      expires: refreshTokenData.expires,
      deviceInfo: {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        deviceId: refreshTokenData.deviceId
      }
    });
    
    await user.save({ validateBeforeSave: false });

    try {
      const AuditLog = require('../models/AuditLog/audit-log-model');
      const { logger } = require('../config/logger');
      await AuditLog.create({
        entityType: 'User',
        entityId: user._id,
        subjectUserId: user._id,
        action: 'updated',
        description: 'Password changed from account settings',
        changes: {
          source: 'security',
          section: 'password',
          logoutOtherDevices: Boolean(req.body.logoutOtherDevices),
          timestamp: new Date(),
        },
        createdBy: user._id,
      });
      logger.info('Password updated via account settings', {
        userId: String(user._id),
        logoutOtherDevices: Boolean(req.body.logoutOtherDevices),
      });
    } catch (auditError) {
      const { logger } = require('../config/logger');
      logger.warn('Password change audit write failed', {
        userId: String(user._id),
        error: auditError.message,
      });
    }
    
    // Set cookies
    TokenService.setCookies(res, accessToken, `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`);
    
    res.status(200).json({
      status: 'success',
      message: 'Password updated successfully',
      data: {
        accessToken,
        refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`
      }
    });
  } catch (err) {
    next(err);
  }
};


// For the GOolgeAuth

// Verify token from Google
exports.verifyGoogleToken = async (token) => {
  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    
    return ticket.getPayload();
  } catch (err) {
    throw new AppError('Invalid Google token', 401);
  }
};

// Common handler for Google authentication
// Updated handleGoogleAuth with additional error handling
exports.handleGoogleAuth = async (googleUser, req, res) => {
  try {
    console.log('=== HANDLE GOOGLE AUTH STARTED ===');
    const { email, given_name, family_name, picture, sub } = googleUser;
    
    if (!email) {
      console.log('ERROR: Missing email in Google user data');
      throw new AppError('Email is required from Google authentication', 400);
    }
    
    if (!sub) {
      console.log('ERROR: Missing sub (Google ID) in Google user data');
      throw new AppError('Google ID is required from Google authentication', 400);
    }
    
    console.log(`Processing Google auth for email: ${email}, Google ID: ${sub.substring(0, 5)}...`);
    
    // Verify dependencies
    if (!User) {
      console.error('ERROR: User model is not defined');
      throw new AppError('Server configuration error', 500);
    }
    
    // Check if user exists with this Google ID or email (including inactive users)
    try {
      console.log('Searching for existing user (including inactive)...');
      // Bypass query middleware by using collection directly or explicitly including inactive users
      // The middleware filters out inactive users, so we need to query the collection directly
      let user = null;
      
      // First try normal query (will find active users)
      user = await User.findOne({ 
        $or: [
          { googleId: sub },
          { email: email.toLowerCase() }
        ]
      }).select('+active');
      
      // If not found, check for inactive users by querying collection directly (bypasses middleware)
      if (!user) {
        const inactiveUserDoc = await User.collection.findOne({
          $or: [
            { googleId: sub },
            { email: email.toLowerCase() }
          ],
          active: false
        });
        
        if (inactiveUserDoc) {
          // Reactivate the user first, then load it
          await User.updateOne(
            { _id: inactiveUserDoc._id },
            { $set: { active: true, lastActiveAt: new Date() } }
          );
          
          // Now load the user (should work since it's active now)
          user = await User.findById(inactiveUserDoc._id);
          
          if (user) {
            console.log(`Found and reactivated inactive user ${user._id}`);
            
            // Also reactivate associated ClientProfile if it exists and is soft-deleted
            // Set status to 'unverified' so admin needs to verify again
            if (user.role === 'client') {
              const ClientProfile = require('../models/client-profile-model');
              const clientProfile = await ClientProfile.findOne({ user: user._id })
                .select('+isDeleted');
              
              if (clientProfile && clientProfile.isDeleted) {
                console.log(`Reactivating soft-deleted client profile ${clientProfile._id}`);
                
                // Use updateOne directly to ensure isDeleted field is properly updated
                // (save() might not work reliably for fields with select: false)
                await ClientProfile.updateOne(
                  { _id: clientProfile._id },
                  {
                    $set: {
                      isDeleted: false,
                      status: 'unverified',
                      lastModifiedAt: new Date()
                    },
                    $unset: {
                      deletedAt: '',
                      deletedBy: '',
                      verifiedBy: '',
                      verifiedAt: ''
                    }
                  }
                );
                console.log('Client profile reactivated with unverified status - requires admin verification');
              }
            }
          }
        }
      }
      
      console.log('User search result:', user ? `Found user ${user._id}, active: ${user?.active}` : 'User not found');
      
      // If user exists but is inactive (soft-deleted), reactivate them
      if (user && user.active === false) {
        console.log(`Reactivating soft-deleted user ${user._id}`);
        try {
          user.active = true;
          user.googleId = user.googleId || sub;
          user.profilePicture = user.profilePicture || picture;
          user.lastActiveAt = new Date();
          await user.save({ validateBeforeSave: false });
          console.log('User reactivated successfully');
          
          // Also reactivate associated ClientProfile if it exists and is soft-deleted
          // Set status to 'unverified' so admin needs to verify again
          if (user.role === 'client') {
            const ClientProfile = require('../models/client-profile-model');
            const clientProfile = await ClientProfile.findOne({ user: user._id })
              .select('+isDeleted');
            
            if (clientProfile && clientProfile.isDeleted) {
              console.log(`Reactivating soft-deleted client profile ${clientProfile._id}`);
              
              // Use updateOne directly to ensure isDeleted field is properly updated
              // (save() might not work reliably for fields with select: false)
              await ClientProfile.updateOne(
                { _id: clientProfile._id },
                {
                  $set: {
                    isDeleted: false,
                    status: 'unverified',
                    lastModifiedAt: new Date()
                  },
                  $unset: {
                    deletedAt: '',
                    deletedBy: '',
                    verifiedBy: '',
                    verifiedAt: ''
                  }
                }
              );
              console.log('Client profile reactivated with unverified status - requires admin verification');
            }
          }
        } catch (reactivateError) {
          console.error('Error reactivating user:', reactivateError);
          throw new AppError('Failed to reactivate user account', 500);
        }
      }
      
      // If user exists but doesn't have Google ID, update it
      if (user && !user.googleId) {
        console.log(`Updating existing user ${user._id} with Google ID`);
        try {
          user.googleId = sub;
          user.profilePicture = user.profilePicture || picture;
          user.lastActiveAt = new Date();
          await user.save({ validateBeforeSave: false });
          console.log('User updated successfully');
        } catch (saveError) {
          console.error('Error updating existing user:', saveError);
          throw new AppError('Failed to update user with Google ID', 500);
        }
      }
      
      // Create new user if doesn't exist
      if (!user) {
        console.log(`Creating new user for Google account: ${email}`);
        
        try {
          // Handle missing lastName - use part of email, "User", or first name if available
          const getLastName = () => {
            if (family_name && family_name.trim()) return family_name;
            
            // Try to extract username from email as fallback
            const emailParts = email.split('@');
            if (emailParts[0]) {
              // Use capitalized username from email
              const username = emailParts[0].replace(/[^a-zA-Z0-9]/g, '');
              if (username) return username.charAt(0).toUpperCase() + username.slice(1);
            }
            
            // If given_name exists, duplicate it as lastName
            if (given_name && given_name.trim()) return given_name;
            
            // Last resort
            return "User";
          };
          
          // Check if all required fields for User model are provided
          const userData = {
            email: email.toLowerCase(),
            firstName: given_name || email.split('@')[0] || 'Google',
            lastName: getLastName(),
            profilePicture: picture || '',
            googleId: sub,
            isVerified: true, // Google verified the email
            onboardingStep: 'profile', // Set initial onboarding step
            authProvider: 'google',
            termsAndConditionsAccepted: req.termsAndConditionsAccepted === true,
            // If this flow is for client onboarding, force role to client
            ...(req.desiredRole ? { role: req.desiredRole } : {})
          };
          
          console.log('Creating user with data:', userData);
          
          user = await User.create(userData);
          console.log(`Successfully created new user with ID: ${user._id}`);
        } catch (createError) {
          console.error('Failed to create user:', createError);
          
          // Handle duplicate key error (E11000) - user exists but is inactive
          if (createError.code === 11000 || createError.message?.includes('duplicate key')) {
            console.log('Duplicate key error detected, attempting to find and reactivate user...');
            
            try {
              // Find the inactive user directly via collection (bypasses middleware)
              const inactiveUserDoc = await User.collection.findOne({
                email: email.toLowerCase()
              });
              
              if (inactiveUserDoc) {
                console.log(`Found inactive user ${inactiveUserDoc._id}, reactivating...`);
                
                // Reactivate user using updateOne (bypasses find middleware)
                const updateData = {
                  active: true,
                  lastActiveAt: new Date(),
                  isVerified: true, // Google verified the email
                };
                
                // Add Google ID if not present
                if (!inactiveUserDoc.googleId) {
                  updateData.googleId = sub;
                }
                
                // Update profile picture if not present
                if (!inactiveUserDoc.profilePicture && picture) {
                  updateData.profilePicture = picture;
                }
                
                // Update terms acceptance if provided
                if (req.termsAndConditionsAccepted) {
                  updateData.termsAndConditionsAccepted = true;
                }
                
                await User.updateOne(
                  { _id: inactiveUserDoc._id },
                  { $set: updateData }
                );
                
                console.log('User reactivated successfully');
                
                // Now load the user (should work since it's active now)
                user = await User.findById(inactiveUserDoc._id);
                
                if (!user) {
                  throw new AppError('User reactivated but could not be loaded', 500);
                }
                
                // Also reactivate associated ClientProfile if it exists and is soft-deleted
                // Set status to 'unverified' so admin needs to verify again
                if (user.role === 'client') {
                  const ClientProfile = require('../models/client-profile-model');
                  const clientProfile = await ClientProfile.findOne({ user: user._id })
                    .select('+isDeleted');
                  
                  if (clientProfile && clientProfile.isDeleted) {
                    console.log(`Reactivating soft-deleted client profile ${clientProfile._id}`);
                    
                    // Use updateOne directly to ensure isDeleted field is properly updated
                    // (save() might not work reliably for fields with select: false)
                    await ClientProfile.updateOne(
                      { _id: clientProfile._id },
                      {
                        $set: {
                          isDeleted: false,
                          status: 'unverified',
                          lastModifiedAt: new Date()
                        },
                        $unset: {
                          deletedAt: '',
                          deletedBy: '',
                          verifiedBy: '',
                          verifiedAt: ''
                        }
                      }
                    );
                    console.log('Client profile reactivated with unverified status - requires admin verification');
                  }
                }
              } else {
                throw new AppError(`Failed to create user account: ${createError.message}`, 500);
              }
            } catch (reactivateError) {
              console.error('Error reactivating user from duplicate key:', reactivateError);
              throw new AppError(`Failed to reactivate user account: ${reactivateError.message}`, 500);
            }
          } else if (createError.name === 'ValidationError') {
            // Log specific validation errors
            console.error('Validation errors:', createError.errors);
            throw new AppError(`Failed to create user account: ${createError.message}`, 500);
          } else {
            throw new AppError(`Failed to create user account: ${createError.message}`, 500);
          }
        }
      }
      
      // Role-Portal Validation (Production Security Best Practice)
      // Admin can login from any portal
      const portal = req.portal || 'worker';
      console.log(`Validating role-portal match: user role=${user.role}, portal=${portal}`);
      
      if (user.role !== 'admin') {
        const rolePortalMap = {
          'worker': ['worker', 'employer'],
          'client': ['client'],
          'admin': ['admin']
        };

        const allowedRoles = rolePortalMap[portal] || ['worker'];
        
        if (!allowedRoles.includes(user.role)) {
          console.log('Role-portal mismatch detected', { 
            userRole: user.role, 
            attemptedPortal: portal,
            userId: user._id 
          });
          
          // User-friendly error messages
          let errorMessage;
          
          if (portal === 'worker' && user.role === 'client') {
            errorMessage = 'Account type mismatch. Please use the Client Portal to sign in with this account.';
          } else if (portal === 'client' && (user.role === 'worker' || user.role === 'employer')) {
            errorMessage = 'Account type mismatch. Please use the Worker Portal to sign in with this account.';
          } else {
            errorMessage = `Please confirm your account type and use the appropriate login portal.`;
          }
          
          throw new AppError(errorMessage, 403);
        }
      } else {
        console.log('Admin user - bypassing portal validation');
      }
      
      // Verify token generation functions exist
      if (typeof generateAccessToken !== 'function') {
        console.error('ERROR: generateAccessToken is not a function');
        throw new AppError('Server configuration error: Missing token generator', 500);
      }
      
      if (typeof generateRefreshToken !== 'function') {
        console.error('ERROR: generateRefreshToken is not a function');
        throw new AppError('Server configuration error: Missing token generator', 500);
      }
      
      // Generate tokens
      console.log('Generating tokens...');
      
      let accessToken;
      try {
        accessToken = await generateAccessToken(user._id);
        console.log('Access token generated successfully');
      } catch (tokenError) {
        console.error('Error generating access token:', tokenError);
        throw new AppError('Failed to generate access token', 500);
      }
      
      let refreshTokenData;
      try {
        refreshTokenData = await TokenService.generateRefreshToken(req);
        console.log('Refresh token generated successfully');
      } catch (tokenError) {
        console.error('Error generating refresh token:', tokenError);
        throw new AppError('Failed to generate refresh token', 500);
      }
      
      // Clean up expired tokens first
      user.cleanupRefreshTokens();
      
      // Limit to maximum 5 active sessions (for security)
      const MAX_REFRESH_TOKENS = 5;
      if (user.refreshTokens.length >= MAX_REFRESH_TOKENS) {
        // Remove oldest tokens if limit exceeded
        user.refreshTokens = user.refreshTokens
          .sort((a, b) => b.expires - a.expires) // Sort by expiration (newest first)
          .slice(0, MAX_REFRESH_TOKENS - 1); // Keep newest tokens, make room for 1 more
      }
      
      // Save refresh token (hashed, with metadata) - using new format
      try {
        // Make sure refreshTokens array exists
        if (!user.refreshTokens) {
          user.refreshTokens = [];
        }
        
        user.refreshTokens.push({
          tokenId: refreshTokenData.tokenId,
          tokenHash: refreshTokenData.tokenHash,
          familyId: refreshTokenData.familyId,
          createdAt: new Date(),
          expires: refreshTokenData.expires,
          deviceInfo: {
            ip: req.ip || 'unknown',
            userAgent: req.headers['user-agent'] || 'unknown',
            deviceId: refreshTokenData.deviceId || 'unknown'
          }
        });
        
        await user.save({ validateBeforeSave: false });
        console.log('Refresh token saved to user');
      } catch (saveError) {
        console.error('Error saving refresh token:', saveError);
        throw new AppError('Failed to save refresh token', 500);
      }
      
      // Set cookies using TokenService
      try {
        TokenService.setCookies(res, accessToken, `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`);
        console.log('Auth cookies set successfully');
      } catch (cookieError) {
        console.error('Error setting cookies:', cookieError);
        // Don't fail if cookies can't be set, continue with token response
      }
      
      // Prepare response
      const userData = {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role || 'user',
        isVerified: user.isVerified,
        onboardingStep: user.onboardingStep,
        profilePicture: user.profilePicture
      };
      
      console.log('Authentication successful, returning user data');
      
      return {
        status: 'success',
        data: {
          user: userData,
          accessToken,
          refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`,
          expiresIn: process.env.JWT_ACCESS_EXPIRES_IN 
            ? (process.env.JWT_ACCESS_EXPIRES_IN.includes('d') 
                ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 24 * 60 * 60 
                : process.env.JWT_ACCESS_EXPIRES_IN.includes('m')
                ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 60
                : parseInt(process.env.JWT_ACCESS_EXPIRES_IN))
            : 7 * 24 * 60 * 60 // Default: 7 days in seconds (604800)
        }
      };
    } catch (dbError) {
      console.error('Database operation error:', dbError);
      // Don't wrap AppError (like role-portal validation errors) - just re-throw them
      if (dbError instanceof AppError) {
        throw dbError;
      }
      throw new AppError(`Database error: ${dbError.message}`, 500);
    }
  } catch (error) {
    console.error('Error in handleGoogleAuth:', error);
    throw error; // Re-throw to be caught by the outer handler
  }
};

// Handle frontend Google login with access token and role-portal validation
// Updated googleAuth handler with role validation
exports.googleAuth = async (req, res, next) => {
  try {
    console.log('=== GOOGLE AUTH STARTED ===');
    
    // Log request details
    console.log('Request body:', req.body);
    
    const { access_token, termsAndConditionsAccepted, portal } = req.body;
    
    if (!access_token) {
      console.log('ERROR: Missing access_token in request');
      return next(new AppError('Google token is required', 400));
    }
    
    // Validate portal type
    const validPortals = ['worker', 'client', 'admin'];
    const loginPortal = validPortals.includes(portal) ? portal : 'worker';
    
    console.log('Access token received (first few chars):', access_token.substring(0, 10) + '...');
    console.log('Login portal:', loginPortal);
    
    // Get user info from Google using access token
    try {
      console.log('Fetching user info from Google API...');
      const googleApiUrl = `https://www.googleapis.com/oauth2/v3/userinfo?access_token=${access_token}`;
      console.log('Google API URL:', googleApiUrl);
      
      const response = await fetch(googleApiUrl);
      
      console.log('Google API response status:', response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Google API error response:', errorText);
        return next(new AppError(`Failed to verify Google token: ${response.statusText}`, 401));
      }
      
      const googleUser = await response.json();
      console.log('Google user info retrieved:', {
        email: googleUser.email,
        sub: googleUser.sub,
        name: googleUser.name,
        has_picture: !!googleUser.picture
      });
      
      // Check if we have all required fields
      if (!googleUser.email || !googleUser.sub) {
        console.error('Missing required fields in Google response:', googleUser);
        return next(new AppError('Incomplete user data from Google', 400));
      }
      
      console.log('Proceeding to handleGoogleAuth with portal validation...');
      
      // Handle authentication
      try {
        // Pass terms acceptance and portal via req
        req.termsAndConditionsAccepted = !!termsAndConditionsAccepted;
        req.portal = loginPortal;
        const result = await exports.handleGoogleAuth(googleUser, req, res);
        console.log('Google auth successful for user:', result.data.user.email);
        res.status(200).json(result);
      } catch (handleError) {
        console.error('Error in handleGoogleAuth:', handleError);
        if (handleError.stack) console.error(handleError.stack);
        return next(handleError); // Pass the original error
      }
    } catch (fetchErr) {
      console.error('Google userinfo fetch error:', fetchErr);
      if (fetchErr.stack) console.error(fetchErr.stack);
      return next(new AppError('Failed to fetch user info from Google', 500));
    }
  } catch (err) {
    console.error('Google auth outer error:', err);
    if (err.stack) console.error(err.stack);
    next(new AppError('Google authentication failed: ' + (err.message || 'Unknown error'), 500));
  }
};

// Handle Google OAuth callback
exports.googleAuthCallback = async (req, res, next) => {
  try {
    const result = await GoogleAuthService.handleGoogleCallback(req.query.code, req);
    
    // Set cookies
    TokenService.setCookies(res, result.accessToken, result.refreshToken);
    
    // Redirect with tokens
    res.redirect(
      `${process.env.FRONTEND_URL}/auth/success?token=${result.accessToken}`
    );
  } catch (error) {
    authLogger.error('Google callback failed', { error: error.message });
    res.redirect(`${process.env.FRONTEND_URL}/login?error=google_auth_failed`);
  }
};


// Token revocation management endpoints
const { TokenRevocationService, REVOCATION_REASONS } = require('../services/tokenRevocationService');

// Revoke a specific token (admin or self)
exports.revokeToken = async (req, res, next) => {
  try {
    const { tokenId } = req.params;
    const { reason } = req.body;
    const userId = req.user?._id;
    
    // Check if user owns the token or is admin
    const tokenStatus = await TokenRevocationService.checkTokenStatus(tokenId);
    
    if (!tokenStatus.exists) {
      return res.status(404).json({
        status: 'error',
        message: 'Token not found'
      });
    }
    
    if (tokenStatus.userId.toString() !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to revoke this token'
      });
    }
    
    const result = await TokenRevocationService.revokeToken(
      tokenId,
      reason || REVOCATION_REASONS.MANUAL,
      req
    );
    
    res.status(200).json({
      status: 'success',
      message: 'Token revoked successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Revoke all user tokens (admin or self)
exports.revokeAllTokens = async (req, res, next) => {
  try {
    const { userId: targetUserId } = req.params;
    const userId = req.user?._id;
    const { reason } = req.body;
    
    // Check if user is revoking their own tokens or is admin
    if (targetUserId && targetUserId !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to revoke tokens for this user'
      });
    }
    
    const actualUserId = targetUserId || userId;
    const result = await TokenRevocationService.revokeAllUserTokens(
      actualUserId,
      reason || REVOCATION_REASONS.MANUAL,
      req
    );
    
    res.status(200).json({
      status: 'success',
      message: 'All tokens revoked successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Get revocation history
exports.getRevocationHistory = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { limit, startDate, endDate } = req.query;
    
    // Users can only see their own history unless admin
    if (req.params.userId && req.params.userId !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to view this history'
      });
    }
    
    const targetUserId = req.params.userId || userId;
    const result = await TokenRevocationService.getRevocationHistory(targetUserId, {
      limit: limit ? parseInt(limit) : 50,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
    });
    
    res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

// Check token status
exports.checkTokenStatus = async (req, res, next) => {
  try {
    const { tokenId } = req.params;
    const userId = req.user?._id;
    
    const status = await TokenRevocationService.checkTokenStatus(tokenId);
    
    // Users can only check their own tokens unless admin
    if (status.exists && status.userId.toString() !== userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to check this token'
      });
    }
    
    res.status(200).json({
      status: 'success',
      data: status
    });
  } catch (error) {
    next(error);
  }
};

// Export rate limiters for use in routes
exports.loginLimiter = loginLimiter;
exports.emailVerificationLimiter = emailVerificationLimiter;
exports.otpLimiter = otpLimiter;
exports.refreshTokenLimiter = refreshTokenLimiter;