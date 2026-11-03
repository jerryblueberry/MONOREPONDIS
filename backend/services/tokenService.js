const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { tokenLogger } = require('../config/logger');
const AppError = require('../utils/appError');

class TokenService {
  static async generateAccessToken(userId) {
    try {
      tokenLogger.info('Generating access token', { userId });
      
      // Generate JWT ID (jti) for token tracking and invalidation
      const jti = uuidv4();
      
      const token = jwt.sign(
        { 
          id: userId,
          jti // JWT ID for session tracking and invalidation
        },
        process.env.JWT_ACCESS_SECRET,
        {
          expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '7d' // Default: 7 days
        }
      );
      
      tokenLogger.debug('Access token generated successfully', { userId, jti });
      return token;
    } catch (error) {
      tokenLogger.error('Error generating access token', { 
        userId, 
        error: error.message 
      });
      throw new AppError('Failed to generate access token', 500);
    }
  }

  static async generateRefreshToken(req, familyId = null) {
    try {
      tokenLogger.info('Generating refresh token', { 
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });

      const deviceId = req.headers['x-device-id'] || 
                      req.fingerprint?.hash || 
                      crypto.createHash('sha256')
                        .update(`${req.ip}-${req.headers['user-agent']}-${Date.now()}`)
                        .digest('hex');

      const rawToken = crypto.randomBytes(40).toString('hex');
      const tokenId = uuidv4();
      const tokenHash = await bcrypt.hash(rawToken, 12);
      const finalFamilyId = familyId || uuidv4();
      const expiryDays = parseInt(process.env.JWT_REFRESH_EXPIRES_IN_DAYS || 7);
      const expires = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);
      
      console.log('Refresh token expires in', expiryDays, 'days, at:', expires);

      tokenLogger.debug('Refresh token generated successfully', { deviceId });
      
      return {
        tokenId,
        familyId: finalFamilyId,
        tokenHash,
        rawToken,
        deviceId,
        expires
      };
    } catch (error) {
      tokenLogger.error('Error generating refresh token', { 
        error: error.message,
        ip: req.ip
      });
      throw new AppError('Failed to generate refresh token', 500);
    }
  }

  static async verifyToken(token, secret) {
    try {
      tokenLogger.debug('Verifying token');
      const decoded = await jwt.verify(token, secret);
      tokenLogger.debug('Token verified successfully', { userId: decoded.id });
      return decoded;
    } catch (error) {
      tokenLogger.error('Token verification failed', { 
        error: error.message,
        name: error.name
      });
      
      if (error.name === 'TokenExpiredError') {
        throw new AppError('Token has expired', 401);
      }
      if (error.name === 'JsonWebTokenError') {
        throw new AppError('Invalid token', 401);
      }
      throw error;
    }
  }

  static setCookies(res, accessToken, refreshTokenValue) {
    try {
      tokenLogger.debug('Setting auth cookies', {
        hasAccessToken: !!accessToken,
        hasRefreshToken: !!refreshTokenValue,
        nodeEnv: process.env.NODE_ENV,
        origin: res.req?.headers?.origin
      });
      
      const isProduction = process.env.NODE_ENV === 'production';
      
      // Determine cookie strategy based on COOKIE_DOMAIN
      // If COOKIE_DOMAIN is set (e.g., '.yourdomain.com'), use subdomain strategy (first-party cookies)
      // If COOKIE_DOMAIN is NOT set, use cross-domain strategy (third-party cookies)
      const hasCookieDomain = !!process.env.COOKIE_DOMAIN;
      
      // CRITICAL: For cross-domain cookies (Vercel backend + Netlify frontend):
      // - sameSite MUST be 'none' for third-party cookies
      // - secure MUST be true (required when sameSite is 'none')
      // - domain MUST NOT be set (browser will set it automatically)
      // Subdomain strategy: Use 'lax' for first-party cookies (better security, more reliable)
      // Cross-domain strategy: Use 'none' for third-party cookies (required for different domains)
      let sameSiteValue = process.env.COOKIE_SAMESITE;
      
      // If COOKIE_SAMESITE is not explicitly set, determine based on strategy
      if (!sameSiteValue) {
        if (hasCookieDomain) {
          // Subdomain strategy: first-party cookies
          sameSiteValue = 'lax';
        } else {
          // Cross-domain strategy: third-party cookies
          sameSiteValue = isProduction ? 'none' : 'lax';
        }
      }
      
      // CRITICAL: Ensure 'none' requires 'secure: true' (browser requirement)
      // Browsers will REJECT cookies with SameSite=None if Secure is not true
      const mustBeSecure = sameSiteValue === 'none' || isProduction;
      
      // Validate: SameSite=None MUST have Secure=true (browser requirement)
      if (sameSiteValue === 'none' && !mustBeSecure) {
        tokenLogger.error('Invalid cookie configuration: SameSite=None requires Secure=true');
        throw new AppError('Invalid cookie configuration: SameSite=None requires Secure=true', 500);
      }
      
      const cookieOptions = {
        httpOnly: true,
        secure: mustBeSecure, // Required for HTTPS and when sameSite is 'none'
        sameSite: sameSiteValue,
        path: '/',
        // Set domain only if COOKIE_DOMAIN is provided (subdomain strategy)
        // Leading dot (e.g., '.yourdomain.com') allows cookies to be shared across subdomains
        // DO NOT set domain for cross-domain cookies (Vercel + Netlify)
        // If domain is set incorrectly, browser will reject the cookie
        ...(hasCookieDomain ? { domain: process.env.COOKIE_DOMAIN } : {})
      };
      
      // Enhanced logging for debugging cookie issues
      tokenLogger.debug('Cookie configuration details', {
        sameSite: sameSiteValue,
        secure: cookieOptions.secure,
        domain: cookieOptions.domain || 'not set (browser will use request domain)',
        hasCookieDomain,
        isProduction,
        origin: res.req?.headers?.origin,
        cookieDomainEnv: process.env.COOKIE_DOMAIN || 'not set'
      });

      // Access token cookie: 7 days (10080 minutes)
      // If JWT_ACCESS_COOKIE_EXPIRES_IN is set in minutes, use it; otherwise default to 7 days
      const accessTokenMaxAge = process.env.JWT_ACCESS_COOKIE_EXPIRES_IN 
        ? parseInt(process.env.JWT_ACCESS_COOKIE_EXPIRES_IN) * 60 * 1000 
        : 7 * 24 * 60 * 60 * 1000; // Default: 7 days
      const refreshTokenMaxAge = parseInt(process.env.JWT_REFRESH_EXPIRES_IN_DAYS || 7) * 24 * 60 * 60 * 1000;

      res.cookie('accessToken', accessToken, {
        ...cookieOptions,
        maxAge: accessTokenMaxAge
      });

      // refreshTokenValue should be a composite value including tokenId and rawToken to support lookup + verify
      res.cookie('refreshToken', refreshTokenValue, {
        ...cookieOptions,
        maxAge: refreshTokenMaxAge
      });

      tokenLogger.info('Auth cookies set successfully', {
        strategy: hasCookieDomain ? 'subdomain' : 'cross-domain',
        sameSite: sameSiteValue,
        secure: cookieOptions.secure,
        domain: cookieOptions.domain || 'not set (cross-domain)',
        path: cookieOptions.path,
        accessTokenMaxAge: `${Math.round(accessTokenMaxAge / 1000 / 60)} minutes`,
        refreshTokenMaxAge: `${Math.round(refreshTokenMaxAge / 1000 / 60 / 60 / 24)} days`,
        origin: res.req?.headers?.origin
      });
    } catch (error) {
      tokenLogger.error('Error setting auth cookies', { error: error.message });
      throw new AppError('Failed to set authentication cookies', 500);
    }
  }

  static clearCookies(res) {
    try {
      tokenLogger.debug('Clearing auth cookies', {
        origin: res.req?.headers?.origin
      });
      
      // Use same cookie options as setting to ensure proper clearing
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
        ...(hasCookieDomain ? { domain: process.env.COOKIE_DOMAIN } : {})
      };
      
      // Explicitly set maxAge: 0 for Safari compatibility
      // Some browsers (especially Safari) require maxAge: 0 to properly clear cookies
      res.clearCookie('accessToken', { ...cookieOptions, maxAge: 0 });
      res.clearCookie('refreshToken', { ...cookieOptions, maxAge: 0 });
      
      tokenLogger.debug('Auth cookies cleared successfully', {
        strategy: hasCookieDomain ? 'subdomain' : 'cross-domain',
        domain: cookieOptions.domain || 'not set'
      });
    } catch (error) {
      tokenLogger.error('Error clearing auth cookies', { error: error.message });
      throw new AppError('Failed to clear authentication cookies', 500);
    }
  }

  static async compareRefreshToken(rawToken, tokenHash) {
    return bcrypt.compare(rawToken, tokenHash);
  }
}

module.exports = TokenService; 