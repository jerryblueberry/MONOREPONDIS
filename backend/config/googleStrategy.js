const { OAuth2Client } = require('google-auth-library');
const User = require('../models/user-model');
const AppError = require('../utils/appError');
const { generateAccessToken } = require('../controllers/auth-controller');
const crypto = require('crypto');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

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
exports.handleGoogleAuth = async (googleUser, req, res) => {
  const { email, given_name, family_name, picture, sub } = googleUser;
  
  if (!email) {
    throw new AppError('Email is required from Google authentication', 400);
  }
  
  // Check if user exists with this Google ID or email
  let user = await User.findOne({ 
    $or: [
      { googleId: sub },
      { email: email.toLowerCase() }
    ]
  });
  
  // If user exists but doesn't have Google ID, update it
  if (user && !user.googleId) {
    user.googleId = sub;
    user.profilePicture = user.profilePicture || picture;
    await user.save({ validateBeforeSave: false });
  }
  
  // Create new user if doesn't exist
  if (!user) {
    user = await User.create({
      email: email.toLowerCase(),
      firstName: given_name || '',
      lastName: family_name || '',
      profilePicture: picture,
      googleId: sub,
      isVerified: true, // Google verified the email
      onboardingStep: 'profile' // Set initial onboarding step
    });
  }
  
  // Generate tokens
  const accessToken = await generateAccessToken(user._id);
  const refreshTokenData = await TokenService.generateRefreshToken(req);
  
  // Save refresh token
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
  
  return {
    status: 'success',
    data: {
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
    }
  };
};
