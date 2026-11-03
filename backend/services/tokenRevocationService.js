/**
 * ═══════════════════════════════════════════════════════════════
 * TOKEN REVOCATION SERVICE
 * ═══════════════════════════════════════════════════════════════
 * 
 * Enterprise-grade token revocation with persistence.
 * Provides comprehensive token management for security and compliance.
 * 
 * Features:
 * - Token revocation with persistence
 * - Family-based revocation (revoke all tokens in a session)
 * - User-wide revocation (revoke all user tokens)
 * - Revocation reason tracking
 * - Revocation audit trail
 * - Token status checking
 * 
 * @module services/tokenRevocationService
 */

const User = require('../models/user-model');
const { authLogger } = require('../config/logger');
const AppError = require('../utils/appError');
const { logTokenRevocation, logTokenReuse } = require('./authTelemetryService');

/**
 * Revocation reasons
 */
const REVOCATION_REASONS = {
  LOGOUT: 'logout',
  LOGOUT_ALL: 'logout_all',
  TOKEN_REUSE: 'token_reuse',
  PASSWORD_CHANGE: 'password_change',
  MANUAL: 'manual',
  SECURITY_BREACH: 'security_breach',
  ACCOUNT_DEACTIVATED: 'account_deactivated',
};

class TokenRevocationService {
  /**
   * Revoke a specific refresh token
   * 
   * @param {string} tokenId - Token ID to revoke
   * @param {string} reason - Reason for revocation
   * @param {Object} req - Express request object (for telemetry)
   * @returns {Promise<Object>} Revocation result
   */
  static async revokeToken(tokenId, reason = REVOCATION_REASONS.MANUAL, req = null) {
    try {
      authLogger.info('Revoking token', { tokenId: tokenId?.substring(0, 10) + '...', reason });

      const user = await User.findOne({
        'refreshTokens.tokenId': tokenId
      }).select('+refreshTokens');

      if (!user) {
        authLogger.warn('Token not found for revocation', { tokenId: tokenId?.substring(0, 10) + '...' });
        throw new AppError('Token not found', 404);
      }

      const tokenIndex = user.refreshTokens.findIndex(t => t.tokenId === tokenId);
      
      if (tokenIndex === -1) {
        throw new AppError('Token not found', 404);
      }

      const tokenEntry = user.refreshTokens[tokenIndex];

      // Check if already revoked
      if (tokenEntry.revokedAt) {
        authLogger.debug('Token already revoked', { tokenId: tokenId?.substring(0, 10) + '...' });
        return {
          success: true,
          alreadyRevoked: true,
          tokenId,
          userId: user._id,
        };
      }

      // Revoke the token
      user.refreshTokens[tokenIndex] = {
        ...tokenEntry.toObject?.() || tokenEntry,
        revokedAt: new Date(),
      };

      await user.save({ validateBeforeSave: false });

      // Log telemetry
      logTokenRevocation(user._id, tokenId, reason, tokenEntry.familyId, req);

      authLogger.info('Token revoked successfully', {
        tokenId: tokenId?.substring(0, 10) + '...',
        userId: user._id,
        reason,
      });

      return {
        success: true,
        tokenId,
        userId: user._id,
        revokedAt: new Date(),
        reason,
      };
    } catch (error) {
      authLogger.error('Token revocation failed', {
        error: error.message,
        tokenId: tokenId?.substring(0, 10) + '...',
      });
      throw error;
    }
  }

  /**
   * Revoke all tokens in a token family (session)
   * 
   * @param {string} familyId - Family ID to revoke
   * @param {string} reason - Reason for revocation
   * @param {Object} req - Express request object
   * @returns {Promise<Object>} Revocation result
   */
  static async revokeTokenFamily(familyId, reason = REVOCATION_REASONS.MANUAL, req = null) {
    try {
      authLogger.info('Revoking token family', { familyId, reason });

      const user = await User.findOne({
        'refreshTokens.familyId': familyId
      }).select('+refreshTokens');

      if (!user) {
        throw new AppError('Token family not found', 404);
      }

      const revokedCount = user.refreshTokens.filter(t => 
        t.familyId === familyId && !t.revokedAt
      ).length;

      // Revoke all tokens in the family
      user.refreshTokens = user.refreshTokens.map(t => {
        if (t.familyId === familyId && !t.revokedAt) {
          // Log each revocation
          logTokenRevocation(user._id, t.tokenId, reason, familyId, req);
          
          return {
            ...t.toObject?.() || t,
            revokedAt: new Date(),
          };
        }
        return t;
      });

      await user.save({ validateBeforeSave: false });

      authLogger.info('Token family revoked successfully', {
        familyId,
        userId: user._id,
        tokensRevoked: revokedCount,
        reason,
      });

      return {
        success: true,
        familyId,
        userId: user._id,
        tokensRevoked: revokedCount,
        revokedAt: new Date(),
        reason,
      };
    } catch (error) {
      authLogger.error('Token family revocation failed', {
        error: error.message,
        familyId,
      });
      throw error;
    }
  }

  /**
   * Revoke all tokens for a user
   * 
   * @param {string} userId - User ID
   * @param {string} reason - Reason for revocation
   * @param {Object} req - Express request object
   * @returns {Promise<Object>} Revocation result
   */
  static async revokeAllUserTokens(userId, reason = REVOCATION_REASONS.LOGOUT_ALL, req = null) {
    try {
      authLogger.info('Revoking all user tokens', { userId, reason });

      const user = await User.findById(userId).select('+refreshTokens');

      if (!user) {
        throw new AppError('User not found', 404);
      }

      const totalTokens = user.refreshTokens.length;
      const activeTokens = user.refreshTokens.filter(t => !t.revokedAt).length;

      // Revoke all active tokens
      user.refreshTokens = user.refreshTokens.map(t => {
        if (!t.revokedAt) {
          // Log each revocation
          logTokenRevocation(userId, t.tokenId, reason, t.familyId, req);
          
          return {
            ...t.toObject?.() || t,
            revokedAt: new Date(),
          };
        }
        return t;
      });

      await user.save({ validateBeforeSave: false });

      authLogger.info('All user tokens revoked successfully', {
        userId,
        totalTokens,
        activeTokensRevoked: activeTokens,
        reason,
      });

      return {
        success: true,
        userId,
        totalTokens,
        activeTokensRevoked: activeTokens,
        revokedAt: new Date(),
        reason,
      };
    } catch (error) {
      authLogger.error('User token revocation failed', {
        error: error.message,
        userId,
      });
      throw error;
    }
  }

  /**
   * Check if a token is revoked
   * 
   * @param {string} tokenId - Token ID to check
   * @returns {Promise<Object>} Token status
   */
  static async checkTokenStatus(tokenId) {
    try {
      const user = await User.findOne({
        'refreshTokens.tokenId': tokenId
      }).select('+refreshTokens');

      if (!user) {
        return {
          exists: false,
          revoked: false,
          expired: false,
        };
      }

      const tokenEntry = user.refreshTokens.find(t => t.tokenId === tokenId);

      if (!tokenEntry) {
        return {
          exists: false,
          revoked: false,
          expired: false,
        };
      }

      const isRevoked = !!tokenEntry.revokedAt;
      const isExpired = tokenEntry.expires <= Date.now();

      return {
        exists: true,
        revoked: isRevoked,
        expired: isExpired,
        revokedAt: tokenEntry.revokedAt,
        expires: tokenEntry.expires,
        familyId: tokenEntry.familyId,
        userId: user._id,
      };
    } catch (error) {
      authLogger.error('Token status check failed', {
        error: error.message,
        tokenId: tokenId?.substring(0, 10) + '...',
      });
      throw error;
    }
  }

  /**
   * Get revocation history for a user
   * 
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Revocation history
   */
  static async getRevocationHistory(userId, options = {}) {
    try {
      const user = await User.findById(userId).select('+refreshTokens');

      if (!user) {
        throw new AppError('User not found', 404);
      }

      const { limit = 50, startDate, endDate } = options;

      let revokedTokens = user.refreshTokens
        .filter(t => t.revokedAt)
        .map(t => ({
          tokenId: t.tokenId.substring(0, 10) + '...', // Partial for security
          familyId: t.familyId,
          revokedAt: t.revokedAt,
          createdAt: t.createdAt,
          lastUsedAt: t.lastUsedAt,
          deviceInfo: t.deviceInfo,
        }));

      // Filter by date range if provided
      if (startDate) {
        revokedTokens = revokedTokens.filter(t => t.revokedAt >= startDate);
      }
      if (endDate) {
        revokedTokens = revokedTokens.filter(t => t.revokedAt <= endDate);
      }

      // Sort by revocation date (newest first)
      revokedTokens.sort((a, b) => b.revokedAt - a.revokedAt);

      // Limit results
      revokedTokens = revokedTokens.slice(0, limit);

      return {
        userId,
        totalRevoked: user.refreshTokens.filter(t => t.revokedAt).length,
        history: revokedTokens,
      };
    } catch (error) {
      authLogger.error('Failed to get revocation history', {
        error: error.message,
        userId,
      });
      throw error;
    }
  }

  /**
   * Clean up expired revoked tokens (maintenance)
   * 
   * @param {string} userId - User ID (optional, if not provided cleans all users)
   * @returns {Promise<Object>} Cleanup result
   */
  static async cleanupExpiredTokens(userId = null) {
    try {
      const query = userId ? { _id: userId } : {};
      const users = await User.find(query).select('+refreshTokens');

      let totalCleaned = 0;
      const now = Date.now();

      for (const user of users) {
        const beforeCount = user.refreshTokens.length;
        
        // Remove tokens that are both revoked and expired (older than 30 days)
        const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
        user.refreshTokens = user.refreshTokens.filter(t => {
          // Keep if not revoked, or if revoked but recent (within 30 days)
          if (!t.revokedAt) return true;
          if (t.revokedAt.getTime() > thirtyDaysAgo) return true;
          // Remove if revoked and older than 30 days
          return false;
        });

        const afterCount = user.refreshTokens.length;
        const cleaned = beforeCount - afterCount;
        
        if (cleaned > 0) {
          await user.save({ validateBeforeSave: false });
          totalCleaned += cleaned;
        }
      }

      authLogger.info('Expired token cleanup completed', {
        usersProcessed: users.length,
        tokensCleaned: totalCleaned,
      });

      return {
        success: true,
        usersProcessed: users.length,
        tokensCleaned: totalCleaned,
      };
    } catch (error) {
      authLogger.error('Token cleanup failed', { error: error.message });
      throw error;
    }
  }
}

module.exports = {
  TokenRevocationService,
  REVOCATION_REASONS,
};

