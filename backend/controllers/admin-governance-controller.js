const asyncHandler = require('express-async-handler');
const AppError = require('../utils/appError');
const { sendAdminSuccess } = require('../utils/adminResponse');
const platformSettingsService = require('../services/platformSettingsService');
const complianceRequirementService = require('../services/complianceRequirementService');
const incidentService = require('../services/incidentService');
const consentVersionService = require('../services/consentVersionService');
const platformAuditService = require('../services/platformAuditService');

exports.getPlatformSettings = asyncHandler(async (req, res) => {
  const settings = await platformSettingsService.getSettings();
  return sendAdminSuccess(res, { settings });
});

exports.updatePlatformSettings = asyncHandler(async (req, res) => {
  const settings = await platformSettingsService.updateSettings(
    req.user._id,
    req.body || {},
    req,
  );
  return sendAdminSuccess(res, { settings }, { message: 'Platform settings updated' });
});

exports.listComplianceRequirements = asyncHandler(async (req, res) => {
  const items = await complianceRequirementService.listRequirements({
    activeOnly: req.query.activeOnly === 'true',
    serviceType: req.query.serviceType,
    jurisdiction: req.query.jurisdiction,
  });
  return sendAdminSuccess(res, { items });
});

exports.createComplianceRequirement = asyncHandler(async (req, res) => {
  const { code, name, serviceType, jurisdiction } = req.body || {};
  if (!code || !name || !serviceType || !jurisdiction) {
    throw new AppError('code, name, serviceType, and jurisdiction are required', 400);
  }
  const item = await complianceRequirementService.createRequirement(
    req.user._id,
    req.body,
    req,
  );
  return sendAdminSuccess(res, { item }, { statusCode: 201 });
});

exports.updateComplianceRequirement = asyncHandler(async (req, res) => {
  const item = await complianceRequirementService.updateRequirement(
    req.params.id,
    req.user._id,
    req.body || {},
    req,
  );
  if (!item) throw new AppError('Requirement not found', 404);
  return sendAdminSuccess(res, { item });
});

exports.listIncidents = asyncHandler(async (req, res) => {
  const data = await incidentService.listIncidents({
    status: req.query.status,
    severity: req.query.severity,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

exports.getIncident = asyncHandler(async (req, res) => {
  const item = await incidentService.getIncident(req.params.id);
  if (!item) throw new AppError('Incident not found', 404);
  return sendAdminSuccess(res, { item });
});

exports.createIncident = asyncHandler(async (req, res) => {
  const { title, description } = req.body || {};
  if (!title || !description) throw new AppError('title and description are required', 400);
  const item = await incidentService.createIncident(req.user._id, req.body, req);
  return sendAdminSuccess(res, { item }, { statusCode: 201 });
});

exports.updateIncidentStatus = asyncHandler(async (req, res) => {
  const item = await incidentService.updateIncidentStatus(
    req.params.id,
    req.user._id,
    req.body || {},
    req,
  );
  return sendAdminSuccess(res, { item });
});

exports.listConsentVersions = asyncHandler(async (req, res) => {
  const items = await consentVersionService.listConsentVersions();
  const current = await consentVersionService.getCurrentConsentVersion();
  return sendAdminSuccess(res, { items, current });
});

exports.createConsentVersion = asyncHandler(async (req, res) => {
  const { version, title } = req.body || {};
  if (!version || !title) throw new AppError('version and title are required', 400);
  const item = await consentVersionService.createConsentVersion(
    req.user._id,
    req.body,
    req,
  );
  return sendAdminSuccess(res, { item }, { statusCode: 201 });
});

exports.publishConsentVersion = asyncHandler(async (req, res) => {
  const item = await consentVersionService.publishConsentVersion(
    req.params.id,
    req.user._id,
    req,
  );
  return sendAdminSuccess(res, { item }, { message: 'Consent version published' });
});

exports.listPlatformAudit = asyncHandler(async (req, res) => {
  const data = await platformAuditService.listPlatformAudit({
    domain: req.query.domain,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});
