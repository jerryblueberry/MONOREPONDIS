/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE ROUTES
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready routes for client profile management:
 * - Onboarding (Step 1 & 2)
 * - Profile Management (Basic, Preferences, Care Plan, Communication)
 * - Documents Management (CRUD operations)
 * - Billing & Payments
 * - Team Management (Organizations only)
 * - Analytics & Insights (Read-only)
 * - Settings (Consents, Locale)
 * 
 * Design Philosophy:
 * - Minimal API calls with PATCH support for partial updates
 * - Optimized queries (select only needed fields)
 * - Field-level change tracking
 * - Efficient validation (only validate changed fields)
 * 
 * @module routes/client-profile-routes
 */

const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const { 
  rateLimitProfileUpdates, 
  requireActiveProfile,
  requireEditableProfile,
  requireOrgPermission,
} = require('../middlewares/clientProfileValidation');
const { validateClientProfileStep } = require('../middlewares/zodValidate');

// ────────────────────────────────────────────────────────────
// CONTROLLER IMPORTS
// ────────────────────────────────────────────────────────────

const clientOnboarding = require('../controllers/client-controllers/clientOnboarding');
const profileManagement = require('../controllers/client-controllers/clientProfileManagement');
const documents = require('../controllers/client-controllers/clientDocuments');
const clientDocumentOcr = require('../controllers/client-controllers/clientDocumentOcr');
const billing = require('../controllers/client-controllers/clientBilling');
const team = require('../controllers/client-controllers/clientTeam');
const analytics = require('../controllers/client-controllers/clientAnalytics');
const settings = require('../controllers/client-controllers/clientSettings');

// ═══════════════════════════════════════════════════════════════════════════════
// ONBOARDING ROUTES (Existing - Minimal Onboarding)
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/client/onboarding/resume - Get current onboarding progress
router.get('/onboarding/resume', authMiddleware.protect, clientOnboarding.resumeOnboarding);

// POST /api/client/onboarding/step/basic-information - Step 1
router.post(
  '/onboarding/step/basic-information',
  authMiddleware.protect,
  rateLimitProfileUpdates,
  validateClientProfileStep(1),
  clientOnboarding.saveBasicInformationStep
);

// POST /api/client/onboarding/step/preferences - Step 2
router.post(
  '/onboarding/step/preferences',
  authMiddleware.protect,
  rateLimitProfileUpdates,
  validateClientProfileStep(2),
  clientOnboarding.savePreferencesStep
);

// POST /api/client/onboarding/submit - Manually submit profile for review
router.post(
  '/onboarding/submit',
  authMiddleware.protect,
  clientOnboarding.submitProfileForReview
);

// ═══════════════════════════════════════════════════════════════════════════════
// PROFILE MANAGEMENT ROUTES (PATCH Support for Partial Updates)
// ═══════════════════════════════════════════════════════════════════════════════

// Basic Information
router.get('/profile/basic', authMiddleware.protect, requireActiveProfile, profileManagement.getBasicInfo);
// Basic info route: Field-level permissions handled in controller (some fields always editable, some restricted)
router.patch('/profile/basic', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, profileManagement.updateBasicInfo);

// Preferences
router.get('/profile/preferences', authMiddleware.protect, requireActiveProfile, profileManagement.getPreferences);
// Preferences route: Always editable (no status restrictions)
router.patch('/profile/preferences', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, profileManagement.updatePreferences);

// Care Plan Summary
router.get('/profile/care-plan', authMiddleware.protect, requireActiveProfile, profileManagement.getCarePlan);
// Care plan route: Always editable (no status restrictions)
router.patch('/profile/care-plan', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, profileManagement.updateCarePlan);

// Communication Preferences
router.get('/profile/communication', authMiddleware.protect, requireActiveProfile, profileManagement.getCommunication);
// Communication preferences route: Always editable (no status restrictions)
router.patch('/profile/communication', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, profileManagement.updateCommunication);

// ═══════════════════════════════════════════════════════════════════════════════
// DOCUMENTS MANAGEMENT ROUTES (CRUD Operations)
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/documents', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canViewDocuments'), documents.listDocuments);
router.post(
  '/documents/process',
  authMiddleware.protect,
  requireActiveProfile,
  requireOrgPermission('canEditProfile'),
  clientDocumentOcr.processClientDocument,
);
router.post('/documents', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canEditProfile'), rateLimitProfileUpdates, documents.uploadDocument);
router.get('/documents/status/:status', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canViewDocuments'), documents.getDocumentsByStatus);
router.get('/documents/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canViewDocuments'), documents.getDocument);
router.patch('/documents/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canEditProfile'), rateLimitProfileUpdates, documents.updateDocument);
router.delete('/documents/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canEditProfile'), rateLimitProfileUpdates, documents.deleteDocument);

// ═══════════════════════════════════════════════════════════════════════════════
// BILLING & PAYMENTS ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/billing/preferences', authMiddleware.protect, requireActiveProfile, billing.getPreferences);
// Billing preferences are always editable (non-critical fields) - no requireEditableProfile middleware
router.patch('/billing/preferences', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, billing.updatePreferences);
router.get('/billing/invoices', authMiddleware.protect, requireActiveProfile, billing.listInvoices);
router.get('/billing/invoices/:id', authMiddleware.protect, requireActiveProfile, billing.getInvoice);
router.get('/billing/invoices/:id/download', authMiddleware.protect, requireActiveProfile, billing.downloadInvoice);

// ═══════════════════════════════════════════════════════════════════════════════
// TEAM MANAGEMENT ROUTES (Organizations Only)
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/team/members', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canViewDocuments'), team.listMembers);
router.post('/team/members', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), rateLimitProfileUpdates, team.addMember);
router.patch('/team/members/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), rateLimitProfileUpdates, team.updateMember);
router.delete('/team/members/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), rateLimitProfileUpdates, team.removeMember);
router.get('/team/permissions', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canViewDocuments'), team.getPermissions);
router.get('/team/my-memberships', authMiddleware.protect, team.listMyMemberships);
router.get('/team/invitations', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), team.listInvitations);
router.post('/team/invitations', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), rateLimitProfileUpdates, team.createInvitation);
router.post('/team/invitations/accept-token', authMiddleware.protect, team.acceptEmailInviteToken);
router.post('/team/invitations/:id/accept', authMiddleware.protect, team.acceptInvitation);
router.delete('/team/invitations/:id', authMiddleware.protect, requireActiveProfile, requireOrgPermission('canManageTeam'), rateLimitProfileUpdates, team.cancelInvitation);

// ═══════════════════════════════════════════════════════════════════════════════
// ANALYTICS & INSIGHTS ROUTES (Read-Only)
// ═══════════════════════════════════════════════════════════════════════════════

router.get('/analytics/engagement', authMiddleware.protect, requireActiveProfile, analytics.getEngagement);
router.get('/analytics/activity', authMiddleware.protect, requireActiveProfile, analytics.getActivity);
router.get('/analytics/audit-log', authMiddleware.protect, requireActiveProfile, analytics.getAuditLog);

// ═══════════════════════════════════════════════════════════════════════════════
// SETTINGS ROUTES (PATCH Support)
// ═══════════════════════════════════════════════════════════════════════════════

// General summary — works before ClientProfile exists (account-only)
router.get('/settings/general', authMiddleware.protect, settings.getGeneral);

// Consents
router.get('/settings/consents', authMiddleware.protect, requireActiveProfile, settings.getConsents);
router.patch('/settings/consents', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, settings.updateConsents);

// Locale Settings
router.get('/settings/locale', authMiddleware.protect, requireActiveProfile, settings.getLocale);
router.patch('/settings/locale', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, settings.updateLocale);

// Notification preferences
router.get('/settings/notifications', authMiddleware.protect, requireActiveProfile, settings.getNotifications);
router.patch('/settings/notifications', authMiddleware.protect, requireActiveProfile, rateLimitProfileUpdates, settings.updateNotifications);

// ═══════════════════════════════════════════════════════════════════════════════
// LEGACY ROUTES (Backward Compatibility)
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/client/profile - Fetch current user's client profile (full profile)
router.get('/profile', authMiddleware.protect, clientOnboarding.getClientProfile);

module.exports = router;
