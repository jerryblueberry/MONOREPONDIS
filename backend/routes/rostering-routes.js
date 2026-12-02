const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const { requireRosteringEnabled } = require('../middlewares/rosteringFeatureMiddleware');
const ctrl = require('../controllers/rostering-controller');

const adminRouter = express.Router();
adminRouter.use(authMiddleware.protect, authMiddleware.restrictTo('admin'), requireRosteringEnabled);

adminRouter.get('/reason-codes', ctrl.listReasonCodes);
adminRouter.get('/risk', ctrl.riskDashboard);
adminRouter.get('/approvals', ctrl.listApprovals);
adminRouter.get('/events/export', ctrl.exportEvents);

adminRouter.get('/shifts', ctrl.listShifts);
adminRouter.post('/shifts', ctrl.createShift);
adminRouter.get('/shifts/:id', ctrl.getShift);
adminRouter.patch('/shifts/:id', ctrl.patchShift);
adminRouter.post('/shifts/:id/match', ctrl.matchShift);
adminRouter.post('/shifts/:id/offers', ctrl.createOffers);
adminRouter.post('/shifts/:id/cancel', ctrl.cancelShift);
adminRouter.post('/shifts/:id/no-show', ctrl.markNoShow);

adminRouter.post('/assignments/:id/approve', ctrl.approveAssignment);
adminRouter.post('/assignments/:id/reject', ctrl.rejectAssignment);

adminRouter.get('/support-requirements', ctrl.listSupportRequirements);
adminRouter.post('/participants/:participantId/support-requirements', ctrl.upsertSupportRequirement);

adminRouter.get('/relationships', ctrl.listRelationships);
adminRouter.post('/relationships', ctrl.createRelationship);

adminRouter.get('/do-not-match', ctrl.listDoNotMatch);
adminRouter.post('/do-not-match', ctrl.createDoNotMatch);

adminRouter.post('/recurring-templates', ctrl.createRecurringTemplate);
adminRouter.post('/recurring-templates/:id/generate', ctrl.generateRecurring);

adminRouter.patch('/change-requests/:id', ctrl.resolveChangeRequest);

const workerRouter = express.Router();
workerRouter.use(authMiddleware.protect, authMiddleware.restrictTo('worker'), requireRosteringEnabled);

workerRouter.get('/offers', ctrl.workerListOffers);
workerRouter.post('/offers/:id/respond', ctrl.workerRespondOffer);
workerRouter.get('/', ctrl.workerRoster);
workerRouter.post('/shifts/:id/check-in', ctrl.workerCheckIn);
workerRouter.post('/shifts/:id/check-out', ctrl.workerCheckOut);
workerRouter.get('/leave', ctrl.workerLeaveList);
workerRouter.post('/leave', ctrl.workerLeaveCreate);
workerRouter.post('/change-requests', ctrl.workerChangeRequest);

const clientRouter = express.Router();
clientRouter.use(authMiddleware.protect, authMiddleware.restrictTo('client'), requireRosteringEnabled);

clientRouter.get('/', ctrl.clientRoster);
clientRouter.post('/change-requests', ctrl.clientChangeRequest);

module.exports = {
  adminRouter,
  workerRouter,
  clientRouter,
  cronExpireOffers: ctrl.cronExpireOffers,
  cronComplianceRecheck: ctrl.cronComplianceRecheck,
  cronReminders: ctrl.cronReminders,
  cronGenerateRecurring: ctrl.cronGenerateRecurring,
};
