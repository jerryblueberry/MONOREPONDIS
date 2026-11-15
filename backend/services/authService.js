const User = require('../models/user-model');
const TokenService = require('./tokenService');
const { authLogger } = require('../config/logger');
const AppError = require('../utils/appError');
const { sendRegistrationMail, forgotPasswordMail } = require('../utils/mailer');
const { verificationLink } = require('../utils/verificationLink');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const {
  logLoginSuccess,
  logLoginFailure,
  logTokenGenerated,
  logTokenRefresh,
  logTokenReuse,
  logTokenRevocation,
  AUTH_EVENT_TYPES,
} = require('./authTelemetryService');
const {
  TokenRevocationService,
  REVOCATION_REASONS,
} = require('./tokenRevocationService');

class AuthService {
  static async signup(userData) {
    try {
      authLogger.info('Starting signup process', { email: userData.email });

      // Optimized: Use indexed email lookup (case-insensitive via lowercase)
      const normalizedEmail = userData.email.toLowerCase().trim();
      const existingUser = await User.findOne({ email: normalizedEmail });
      
      if (existingUser) {
        authLogger.warn('Signup attempt with existing email', { email: userData.email });
        throw new AppError('Email already in use', 409);
      }

      // Create new user
      const newUser = await User.create({
        email: normalizedEmail,
        password: userData.password,
        firstName: userData.firstName.trim(),
        lastName: userData.lastName.trim(),
        phone: userData.phone ? userData.phone.trim() : undefined,
        role: ['worker', 'employer', 'client'].includes(userData.role) ? userData.role : 'worker',
        termsAndConditionsAccepted: userData.termsAndConditionsAccepted
      });

      // Generate verification token
      const verificationToken = newUser.createEmailVerificationToken();
      await newUser.save({ validateBeforeSave: false });

      // Generate verification URL. The hash tells the app which portal to open.
      const verificationUrl = verificationLink(verificationToken, newUser.role);
      
      // ✅ VERCEL-SERVERLESS OPTIMIZED: Fast response with email guarantee
      // Wait briefly to ensure email completes, but return response quickly
      const isProduction = process.env.NODE_ENV === 'production';
      // Increased to 5s - email send timeout is 8s, so this gives time for completion
      // Most emails complete in 2-3s, so response is still fast
      const emailWaitTimeout = isProduction ? 5000 : 10000; // 5s prod (fast response), 10s dev
      
      try {
        // Start email send (non-blocking promise)
        const emailPromise = sendRegistrationMail({
          email: newUser.email,
          subject: "Verify your email",
          message: verificationUrl
        });
        
        // ✅ Ensure email promise continues even if we return early (background completion)
        emailPromise
          .then((result) => {
            if (result && result.success === false) {
              authLogger.error('Email sending failed (background)', {
                userId: newUser._id,
                email: newUser.email,
                error: result.error || 'Unknown error',
                errorCode: result.errorCode
              });
            } else if (result && !result.timeout) {
              authLogger.info('Verification email sent successfully (background)', {
                userId: newUser._id,
                email: newUser.email
              });
            }
          })
          .catch((err) => {
            authLogger.error('Email send exception (background)', {
              userId: newUser._id,
              email: newUser.email,
              error: err.message || err,
              stack: err.stack
            });
          });
        
        // Wait max 5s for email to complete (usually finishes in 2-3s)
        const timeoutPromise = new Promise((resolve) => 
          setTimeout(() => resolve({ timeout: true }), emailWaitTimeout)
        );
        
        // Race: email completes quickly OR timeout after 5s
        const emailResult = await Promise.race([emailPromise, timeoutPromise]);
        
        if (emailResult && emailResult.timeout) {
          // Email still sending after 5s - return response but email continues in background
          // Email has up to 8s total to complete (email send timeout)
          console.log('⏱️  Email send in progress - returning response (email will complete in background)');
          authLogger.info('Email send in progress (response returned, email continues)', {
            userId: newUser._id,
            email: newUser.email,
            waitTimeout: emailWaitTimeout
          });
          // Response returns now, email continues in background
        } else if (emailResult && emailResult.success === false) {
          // Email failed - log detailed error
          authLogger.error('Email sending failed', {
            userId: newUser._id,
            email: newUser.email,
            error: emailResult.error || 'Unknown error',
            errorCode: emailResult.errorCode
          });
        } else {
          // Email sent successfully
          authLogger.info('Verification email sent successfully', {
            userId: newUser._id,
            email: newUser.email
          });
          console.log('✅ Verification email sent successfully');
        }
      } catch (emailErr) {
        // Log error but don't fail signup (graceful degradation)
        authLogger.error('Failed to send verification email (exception)', { 
          userId: newUser._id,
          email: newUser.email,
          error: emailErr.message || emailErr,
          stack: emailErr.stack,
          errorCode: emailErr.code || emailErr.responseCode
        });
        console.error('🚨 EMAIL SEND EXCEPTION:', emailErr.message || emailErr);
        // User can request resend later if email fails
      }

      authLogger.info('Signup successful', { 
        userId: newUser._id,
        email: newUser.email 
      });

      // Return user data for better UX (excluding sensitive fields)
      return {
        status: 'success',
        message: 'Account created! Please check your email to verify your account.',
        data: {
          user: {
            id: newUser._id,
            email: newUser.email,
            firstName: newUser.firstName,
            lastName: newUser.lastName,
            role: newUser.role,
            isVerified: newUser.isVerified
          },
          verificationUrl: verificationUrl
        }
      };
    } catch (error) {
      authLogger.error('Signup failed', { 
        error: error.message,
        email: userData.email,
        stack: error.stack
      });
      throw error;
    }
  }

  static async login(email, password, portal = 'worker', req) {
    try {
      req.log?.info('Login attempt', { email, portal });

      const user = await User.findOne({ 
        email: { $regex: new RegExp(`^${email.trim()}$`, 'i') } 
      })
      .select('+password +refreshTokens +isVerified +accountLocked +lockUntil +role');

      if (user && user.isLocked()) {
        const waitMinutes = Math.ceil((user.lockUntil - Date.now()) / (60 * 1000));
        req.log?.warn('Login attempt for locked account');
        throw new AppError(`Account temporarily locked. Please try again in ${waitMinutes} minutes.`, 403);
      }

      const passwordCorrect = user ? await user.correctPassword(password, user.password) : false;

      if (!user || !passwordCorrect) {
        req.log?.warn('Invalid login attempt');
        // Log telemetry
        logLoginFailure(email, 'invalid_credentials', req);
        throw new AppError('Incorrect email or password', 401);
      }

      // Role-Portal Validation (Production Security Best Practice)
      // Prevents role confusion attacks and improves UX
      // Admin can login from any portal (universal access)
      if (user.role !== 'admin') {
        const rolePortalMap = {
          'worker': ['worker', 'employer'],
          'client': ['client'],
          'admin': ['admin']
        };

        const allowedRoles = rolePortalMap[portal] || ['worker'];
        
        if (!allowedRoles.includes(user.role)) {
          req.log?.warn('Role-portal mismatch', { 
            userRole: user.role, 
            attemptedPortal: portal,
            userId: user._id 
          });
          
          // Log failed login due to role mismatch
          logLoginFailure(email, 'role_portal_mismatch', req);
          
          // User-friendly error messages based on context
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
        req.log?.info('Admin user - bypassing portal validation', { userId: user._id, portal });
      }

      if (!user.isVerified) {
        const verificationToken = user.createEmailVerificationToken();
        await user.save({ validateBeforeSave: false });

        const verificationUrl = verificationLink(verificationToken, user.role);

        sendRegistrationMail({
          email: user.email,
          subject: "Verify your email",
          message: verificationUrl
        }).catch((emailErr) => {
          req.log?.error('Failed to send verification email', {
            userId: user._id,
            error: emailErr.message
          });
        });

        throw new AppError('Please verify your email first. A new verification email has been sent.', 403);
      }

      // Generate tokens
      const accessToken = await TokenService.generateAccessToken(user._id);
      const refreshTokenData = await TokenService.generateRefreshToken(req);

      // Clean up expired tokens first
      user.cleanupRefreshTokens();
      
      // Limit to maximum 5 active sessions (for security)
      const MAX_REFRESH_TOKENS = 5;
      if (user.refreshTokens.length >= MAX_REFRESH_TOKENS) {
        // Remove oldest tokens if limit exceeded
        user.refreshTokens = user.refreshTokens
          .sort((a, b) => b.expires - a.expires) // Sort by expiration (newest first)
          .slice(0, MAX_REFRESH_TOKENS - 1); // Keep newest tokens, make room for 1 more
        
        console.log(`Removed old refresh tokens for user ${user._id}. Keeping newest ${MAX_REFRESH_TOKENS - 1} tokens.`);
      }

      // Save refresh token (hashed, with metadata)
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

      // Update last active timestamp
      user.lastActiveAt = Date.now();
      await user.save({ validateBeforeSave: false });

      req.log?.info('Login successful', { userId: user._id, deviceId: refreshTokenData.deviceId });

      // Client engagement: login counters (best-effort)
      if (user.role === 'client') {
        try {
          const ClientProfile = require('../models/client-profile-model');
          await ClientProfile.updateOne(
            { user: user._id },
            {
              $inc: { 'engagementMetrics.totalLogins': 1 },
              $set: { 'engagementMetrics.lastLogin': new Date() },
            },
          );
        } catch (metricErr) {
          req.log?.warn('Client login metric bump failed', { error: metricErr.message });
        }
      }

      // Log telemetry
      logLoginSuccess(user._id, refreshTokenData.deviceId, req);
      logTokenGenerated(user._id, 'access', null, req); // jti not available here, will be in token
      logTokenGenerated(user._id, 'refresh', refreshTokenData.tokenId, req);

      return {
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          permissions: Array.isArray(user.permissions) ? user.permissions : [],
          isVerified: user.isVerified,
          onboardingStep: user.onboardingStep
        },
        accessToken,
        refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`,
        expiresIn: process.env.JWT_ACCESS_EXPIRES_IN 
          ? (process.env.JWT_ACCESS_EXPIRES_IN.includes('d') 
              ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 24 * 60 * 60 
              : process.env.JWT_ACCESS_EXPIRES_IN.includes('m')
              ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 60
              : parseInt(process.env.JWT_ACCESS_EXPIRES_IN))
          : 7 * 24 * 60 * 60 // Default: 7 days in seconds (604800)
      };
    } catch (error) {
      authLogger.error('Login failed', { 
        error: error.message,
        email 
      });
      throw error;
    }
  }

  static async refreshToken(refreshCookieValue, req) {
    try {
      if (!refreshCookieValue || !refreshCookieValue.includes('.')) {
        throw new AppError('Invalid refresh token', 401);
      }

      const [tokenId, rawToken] = refreshCookieValue.split('.');
      req.log?.info('Refresh token attempt', { tokenId });

      // Find user with this tokenId
      const user = await User.findOne({
        'refreshTokens.tokenId': tokenId
      }).select('+refreshTokens');

      if (!user) {
        req.log?.warn('Refresh token not found - possibly cleaned up');
        throw new AppError('Session expired. Please log in again.', 401);
      }

      // Find the entry by tokenId
      const tokenIndex = user.refreshTokens.findIndex(t => t.tokenId === tokenId);
      
      if (tokenIndex === -1) {
        req.log?.warn('Refresh token not found in user tokens');
        throw new AppError('Invalid refresh token', 401);
      }

      const tokenEntry = user.refreshTokens[tokenIndex];

      // Check expiry or revocation
      if (tokenEntry.revokedAt || tokenEntry.expires <= Date.now()) {
        req.log?.warn('Refresh token expired or revoked');
        throw new AppError('Invalid or expired refresh token', 401);
      }

      // Compare raw token to hashed
      const valid = await TokenService.compareRefreshToken(rawToken, tokenEntry.tokenHash);
      if (!valid) {
        // Reuse detected: revoke entire family using revocation service
        const { familyId } = tokenEntry;
        
        // Use revocation service for proper tracking
        await TokenRevocationService.revokeTokenFamily(
          familyId,
          REVOCATION_REASONS.TOKEN_REUSE,
          req
        );
        
        // Log security event
        logTokenReuse(user._id, tokenId, familyId, req);
        
        req.log?.warn('Refresh token reuse detected, family revoked', { familyId });
        throw new AppError('Session invalidated. Please log in again.', 401);
      }

      // Generate new tokens
      const newAccessToken = await TokenService.generateAccessToken(user._id);
      const newRefresh = await TokenService.generateRefreshToken(req, tokenEntry.familyId);

      // Rotate: revoke old entry using revocation service
      await TokenRevocationService.revokeToken(
        tokenId,
        'rotation',
        req
      );
      
      // Update lastUsedAt before revoking
      user.refreshTokens[tokenIndex] = {
        ...user.refreshTokens[tokenIndex].toObject?.() || user.refreshTokens[tokenIndex],
        lastUsedAt: new Date(),
        rotatedTo: newRefresh.tokenId
      };

      user.refreshTokens.push({
        tokenId: newRefresh.tokenId,
        tokenHash: newRefresh.tokenHash,
        familyId: newRefresh.familyId,
        createdAt: new Date(),
        lastUsedAt: null,
        rotatedFrom: tokenEntry.tokenId,
        expires: newRefresh.expires,
        deviceInfo: {
          ip: req.ip,
          userAgent: req.headers['user-agent'],
          deviceId: tokenEntry.deviceInfo.deviceId
        }
      });

      await user.save({ validateBeforeSave: false });

      req.log?.info('Token refresh successful', { userId: user._id });

      // Log telemetry
      logTokenRefresh(user._id, tokenId, true, req);
      logTokenGenerated(user._id, 'access', null, req);
      logTokenGenerated(user._id, 'refresh', newRefresh.tokenId, req);
      
      // Log old token revocation (rotation) - using revocation service already handles this

      return {
        accessToken: newAccessToken,
        refreshToken: `${newRefresh.tokenId}.${newRefresh.rawToken}`,
        expiresIn: process.env.JWT_ACCESS_EXPIRES_IN 
          ? (process.env.JWT_ACCESS_EXPIRES_IN.includes('d') 
              ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 24 * 60 * 60 
              : process.env.JWT_ACCESS_EXPIRES_IN.includes('m')
              ? parseInt(process.env.JWT_ACCESS_EXPIRES_IN) * 60
              : parseInt(process.env.JWT_ACCESS_EXPIRES_IN))
          : 7 * 24 * 60 * 60 // Default: 7 days in seconds (604800)
      };
    } catch (error) {
      authLogger.error('Token refresh failed', { error: error.message });
      throw error;
    }
  }

  static async logout(refreshCookieValue, userId = null, req = null, allDevices = false) {
    try {
      if (req && req.log) {
        req.log.info('Logout attempt', { userId, allDevices });
      } else {
        authLogger.info('Logout attempt', { userId, allDevices });
      }

      let revokedCount = 0;

      if (allDevices && userId) {
        // Revoke all user tokens using revocation service
        const result = await TokenRevocationService.revokeAllUserTokens(
          userId,
          REVOCATION_REASONS.LOGOUT_ALL,
          req
        );
        revokedCount = result.activeTokensRevoked;
      } else if (refreshCookieValue && refreshCookieValue.includes('.')) {
        // Revoke single token using revocation service
        const [tokenId] = refreshCookieValue.split('.');
        await TokenRevocationService.revokeToken(
          tokenId,
          REVOCATION_REASONS.LOGOUT,
          req
        );
        revokedCount = 1;
      } else if (userId) {
        // Fallback: revoke all tokens if userId provided but no token
        const result = await TokenRevocationService.revokeAllUserTokens(
          userId,
          REVOCATION_REASONS.LOGOUT_ALL,
          req
        );
        revokedCount = result.activeTokensRevoked;
      }

      // Log telemetry
      const { logLogout } = require('./authTelemetryService');
      logLogout(userId, allDevices, revokedCount, req);

      if (req && req.log) {
        req.log.info('Logout successful', { userId, revokedCount });
      } else {
        authLogger.info('Logout successful', { userId, revokedCount });
      }
      return { message: 'Logged out successfully', tokensRevoked: revokedCount };
    } catch (error) {
      if (req && req.log) {
        req.log.error('Logout failed', { error: error.message, userId });
      } else {
        authLogger.error('Logout failed', { error: error.message, userId });
      }
      throw error;
    }
  }
}

module.exports = AuthService; 