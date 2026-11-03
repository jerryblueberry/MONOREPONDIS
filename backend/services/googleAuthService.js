const { OAuth2Client } = require('google-auth-library');
const User = require('../models/user-model');
const TokenService = require('./tokenService');
const { googleAuthLogger } = require('../config/logger');
const AppError = require('../utils/appError');

class GoogleAuthService {
  static client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  static async verifyGoogleToken(token) {
    try {
      googleAuthLogger.info('Verifying Google token');
      
      const ticket = await this.client.verifyIdToken({
        idToken: token,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      
      const payload = ticket.getPayload();
      googleAuthLogger.debug('Google token verified successfully', { 
        email: payload.email,
        sub: payload.sub 
      });
      
      return payload;
    } catch (error) {
      googleAuthLogger.error('Google token verification failed', { 
        error: error.message 
      });
      throw new AppError('Invalid Google token', 401);
    }
  }

  static async handleGoogleAuth(googleUser, req) {
    try {
      googleAuthLogger.info('Handling Google authentication', { 
        email: googleUser.email,
        sub: googleUser.sub 
      });

      const { email, given_name, family_name, picture, sub } = googleUser;
      
      if (!email || !sub) {
        googleAuthLogger.error('Missing required Google user data', { 
          hasEmail: !!email,
          hasSub: !!sub 
        });
        throw new AppError('Incomplete Google user data', 400);
      }

      // Find or create user
      let user = await User.findOne({ 
        $or: [
          { googleId: sub },
          { email: email.toLowerCase() }
        ]
      });

      if (user && !user.googleId) {
        googleAuthLogger.info('Updating existing user with Google ID', { 
          userId: user._id 
        });
        
        user.googleId = sub;
        user.profilePicture = user.profilePicture || picture;
        await user.save({ validateBeforeSave: false });
      }

      if (!user) {
        googleAuthLogger.info('Creating new user from Google auth', { 
          email: email.toLowerCase() 
        });

        // Generate secure random password
        const generateSecurePassword = () => {
          const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+';
          let password = '';
          for (let i = 0; i < 16; i++) {
            password += chars.charAt(Math.floor(Math.random() * chars.length));
          }
          return password;
        };

        user = await User.create({
          email: email.toLowerCase(),
          firstName: given_name || email.split('@')[0] || 'Google',
          lastName: family_name || email.split('@')[0] || 'User',
          profilePicture: picture,
          googleId: sub,
          password: generateSecurePassword(),
          isVerified: true,
          onboardingStep: 'profile'
        });

        googleAuthLogger.info('New user created from Google auth', { 
          userId: user._id 
        });
      }

      // Generate tokens
      const accessToken = await TokenService.generateAccessToken(user._id);
      const refreshTokenData = await TokenService.generateRefreshToken(req);

      // Save refresh token (hashed)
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

      googleAuthLogger.info('Google authentication successful', { 
        userId: user._id 
      });

      return {
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isVerified: user.isVerified,
          onboardingStep: user.onboardingStep,
          profilePicture: user.profilePicture
        },
        accessToken,
        refreshToken: `${refreshTokenData.tokenId}.${refreshTokenData.rawToken}`,
        expiresIn: process.env.JWT_EXPIRES_IN || '1h'
      };
    } catch (error) {
      googleAuthLogger.error('Google authentication failed', { 
        error: error.message,
        email: googleUser.email 
      });
      throw error;
    }
  }

  static async handleGoogleCallback(code, req) {
    try {
      googleAuthLogger.info('Handling Google OAuth callback');

      if (!code) {
        throw new AppError('Authorization code is required', 400);
      }

      const redirectUri = `${process.env.BACKEND_URL}/api/v1/auth/google/callback`;
      
      // Exchange code for tokens
      const { tokens } = await this.client.getToken({
        code,
        redirect_uri: redirectUri
      });

      // Verify ID token
      const googleUser = await this.verifyGoogleToken(tokens.id_token);
      
      // Handle authentication
      const result = await this.handleGoogleAuth(googleUser, req);

      googleAuthLogger.info('Google callback successful', { 
        userId: result.user.id 
      });

      return result;
    } catch (error) {
      googleAuthLogger.error('Google callback failed', { 
        error: error.message 
      });
      throw error;
    }
  }
}

module.exports = GoogleAuthService; 