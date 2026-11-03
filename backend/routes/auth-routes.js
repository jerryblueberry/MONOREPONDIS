const express = require('express');
const authController = require('../controllers/auth-controller');
const authMiddleware = require('../middlewares/authMiddleware');
const clientOnboarding = require('../controllers/client-controllers/clientOnboarding');
const validate = require('../middlewares/validate');
const AuthSchemas = require('../validators/authSchemas');

const router = express.Router();

// Public routes with rate limiting
router.post('/signup', validate(AuthSchemas.signup), authController.signup);
// Client-specific registration
router.post('/signup/client', validate(AuthSchemas.clientSignup), clientOnboarding.registerClient);
router.post('/login', authController.loginLimiter, validate(AuthSchemas.login), authController.login);
router.get('/verify-email/:token', authController.emailVerificationLimiter, authController.verifyEmail);
router.post('/refresh-token', authController.refreshTokenLimiter, authController.refreshToken);
router.post('/forgot-password', authController.otpLimiter, authController.forgotPassword);
router.post('/verify-otp', authController.otpLimiter, authController.verifyOTP);
router.patch('/reset-password', authController.resetPassword);
router.post('/resend-verification', authController.emailVerificationLimiter, authController.resendVerificationEmail);


// For Google Realted Routes
router.post('/google', validate(AuthSchemas.google), authController.googleAuth);
// Client-specific Google registration/login
router.post('/google/client', validate(AuthSchemas.googleClient), clientOnboarding.googleClientAuth);
router.get('/google/callback',authController.googleAuthCallback);
// Routes that require authentication
router.use(authMiddleware.protect);

// Authenticated routes
router.post('/logout', authController.logout);
router.get('/me', authController.getMe);
router.patch('/update-password', authController.updatePassword);

// Token revocation management (authenticated)
router.post('/revoke-token/:tokenId', authController.revokeToken);
router.post('/revoke-all-tokens/:userId?', authController.revokeAllTokens);
router.get('/revocation-history/:userId?', authController.getRevocationHistory);
router.get('/token-status/:tokenId', authController.checkTokenStatus);

// Debug routes (remove in production)
router.get('/debug/tokens/:userId', authController.debugTokens);
router.get('/debug/current-token', authController.debugCurrentTokens);
router.get('/test-cookie', authController.testCookie);

// Admin-only route example
router.get(
  '/admin',
  authMiddleware.restrictTo('admin'),
  (req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Welcome admin'
    });
  }
);

// Employer-only route example
router.get(
  '/employer-dashboard',
  authMiddleware.restrictTo('employer'),
  (req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Welcome to employer dashboard'
    });
  }
);

// Worker-only route example
router.get(
  '/worker-dashboard',
  authMiddleware.restrictTo('worker'),
  (req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'Welcome to worker dashboard'
    });
  }
);

module.exports = router;