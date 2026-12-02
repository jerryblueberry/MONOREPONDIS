/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT DOCUMENTS CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for managing client documents:
 * - Upload documents (Cloudinary integration)
 * - List documents with filters
 * - Update document metadata (title, notes, expiresAt)
 * - Delete documents
 * - Filter by status (pending, verified, expiring)
 * 
 * Features:
 * - Cloudinary integration for file storage
 * - Document verification workflow
 * - Expiry tracking and notifications
 * - Change tracking for audit trail
 * 
 * @module controllers/client-controllers/clientDocuments
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');
const AppError = require('../../utils/appError');
const { deleteOwnedAsset } = require('../../utils/cloudinary');
const { 
  documentUploadSchema,
  documentUpdateSchema 
} = require('../../validators/clientProfileSchemas/documentsSchema');

const profileIdFor = (req) => req.clientProfile?._id || null;

const loadWritableProfile = async (req) => {
  if (req.clientProfile?._id) {
    return ClientProfile.findById(req.clientProfile._id);
  }
  return ClientProfile.findOne({ user: req.user._id });
};

// ═══════════════════════════════════════════════════════════════════════════════
// LIST DOCUMENTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/documents
 * List all documents with optional filters
 */
const buildDocumentStats = (documents = []) => {
  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  let pending = 0;
  let verified = 0;
  let expiring = 0;
  let expired = 0;

  for (const doc of documents) {
    if (doc.verified) verified += 1;
    else pending += 1;

    if (!doc.expiresAt) continue;
    const expiresAt = new Date(doc.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) continue;
    if (expiresAt < now) expired += 1;
    else if (expiresAt <= thirtyDaysFromNow) expiring += 1;
  }

  return {
    all: documents.length,
    pending,
    verified,
    expiring,
    expired,
  };
};

const filterDocumentsByStatus = (documents, status) => {
  if (!status) return documents;

  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  if (status === 'pending') {
    return documents.filter((doc) => !doc.verified);
  }
  if (status === 'verified') {
    return documents.filter((doc) => doc.verified);
  }
  if (status === 'expiring') {
    // Future expiry within 30 days — expired docs live under status=expired
    return documents.filter((doc) => {
      if (!doc.expiresAt) return false;
      const expiresAt = new Date(doc.expiresAt);
      return !Number.isNaN(expiresAt.getTime())
        && expiresAt > now
        && expiresAt <= thirtyDaysFromNow;
    });
  }
  if (status === 'expired') {
    return documents.filter((doc) => {
      if (!doc.expiresAt) return false;
      const expiresAt = new Date(doc.expiresAt);
      return !Number.isNaN(expiresAt.getTime()) && expiresAt < now;
    });
  }
  return documents;
};

exports.listDocuments = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { status, type, limit = 50, skip = 0 } = req.query;

    const profile = profileIdFor(req)
      ? await ClientProfile.findById(profileIdFor(req)).select('documents').lean()
      : await ClientProfile.findOne({ user: userId }).select('documents').lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    const allDocuments = profile.documents || [];
    const stats = buildDocumentStats(allDocuments);

    let documents = filterDocumentsByStatus(allDocuments, status);
    
    // Filter by type
    if (type) {
      documents = documents.filter(doc => doc.type === type);
    }
    
    // Sort by uploadedAt (newest first)
    documents.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
    
    // Pagination
    const total = documents.length;
    const paginated = documents.slice(parseInt(skip), parseInt(skip) + parseInt(limit));
    
    res.status(200).json({
      success: true,
      data: {
        documents: paginated,
        stats,
        pagination: {
          total,
          limit: parseInt(limit),
          skip: parseInt(skip),
          hasMore: parseInt(skip) + parseInt(limit) < total,
        },
      },
    });
  } catch (error) {
    logger.error('Error listing documents', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/documents/status/:status
 * Get documents by status (pending, verified, expiring, expired)
 */
exports.getDocumentsByStatus = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { status } = req.params;
    
    const validStatuses = ['pending', 'verified', 'expiring', 'expired'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      });
    }
    
    // Reuse listDocuments logic
    req.query.status = status;
    return exports.listDocuments(req, res, next);
  } catch (error) {
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// UPLOAD DOCUMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/client/documents
 * Upload a new document
 * Note: File upload should be handled by multer/cloudinary middleware before this
 */
exports.uploadDocument = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    // Extract document data from request
    // Assuming file upload middleware sets req.file or req.body with Cloudinary data
    const documentData = {
      type: req.body.type,
      title: req.body.title,
      url: req.body.url || req.file?.url, // From Cloudinary
      publicId: req.body.publicId || req.file?.public_id, // From Cloudinary
      fileName: req.body.fileName || req.file?.originalname,
      fileSize: req.body.fileSize || req.file?.size,
      mimeType: req.body.mimeType || req.file?.mimetype,
      number: req.body.number,
      issuer: req.body.issuer,
      country: req.body.country,
      holderName: req.body.holderName,
      issuedAt: req.body.issuedAt ? new Date(req.body.issuedAt) : undefined,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : undefined,
      notes: req.body.notes,
    };
    
    // Validate document data (single document, not array)
    // The schema expects { documents: [...] } but we're uploading one at a time
    const singleDocumentSchema = require('../../validators/clientProfileSchemas/documentsSchema').documentSchema;
    const validated = singleDocumentSchema.parse(documentData);

    const profile = await loadWritableProfile(req);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Create document object
    const newDocument = {
      ...validated,
      verified: false,
      uploadedAt: new Date(),
      uploadedBy: userId,
    };
    
    // Add to documents array
    if (!profile.documents) {
      profile.documents = [];
    }
    profile.documents.push(newDocument);
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: 'documents',
      oldValue: null,
      newValue: newDocument,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'create',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    // Save
    await profile.save();
    
    // Get the added document (with _id)
    const addedDocument = profile.documents[profile.documents.length - 1];
    
    logger.info('Document uploaded', {
      userId,
      profileId: profile._id,
      documentId: addedDocument._id,
      documentType: validated.type,
    });
    
    res.status(201).json({
      success: true,
      data: {
        document: addedDocument,
      },
      message: 'Document uploaded successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error uploading document', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// GET SINGLE DOCUMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/documents/:id
 * Get a single document by ID
 */
exports.getDocument = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    
    const profile = profileIdFor(req)
      ? await ClientProfile.findById(profileIdFor(req)).select('documents').lean()
      : await ClientProfile.findOne({ user: userId }).select('documents').lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    const document = profile.documents?.find(
      doc => doc._id.toString() === id
    );
    
    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        document,
      },
    });
  } catch (error) {
    logger.error('Error fetching document', {
      error: error.message,
      userId: req.user._id,
      documentId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// UPDATE DOCUMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * PATCH /api/client/documents/:id
 * Update document metadata (title, notes, expiresAt)
 */
exports.updateDocument = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const updates = req.body;
    
    // Validate updates (partial update schema for single document)
    const { singleDocumentUpdateSchema } = require('../../validators/clientProfileSchemas/documentsSchema');
    const validated = singleDocumentUpdateSchema.parse(updates);

    const profile = await loadWritableProfile(req);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Find document
    const documentIndex = profile.documents?.findIndex(
      doc => doc._id.toString() === id
    );
    
    if (documentIndex === -1 || !profile.documents) {
      return res.status(404).json({
        success: false,
        message: 'Document not found',
      });
    }
    
    const oldDocument = JSON.parse(JSON.stringify(profile.documents[documentIndex]));
    
    // Apply updates
    Object.keys(validated).forEach(key => {
      if (validated[key] !== undefined) {
        profile.documents[documentIndex][key] = validated[key];
      }
    });
    
    // Handle date conversions from ISO strings
    if (validated.expiresAt) {
      profile.documents[documentIndex].expiresAt = new Date(validated.expiresAt);
    }
    if (validated.issuedAt) {
      profile.documents[documentIndex].issuedAt = new Date(validated.issuedAt);
    }
    
    const newDocument = profile.documents[documentIndex];
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: `documents.${id}`,
      oldValue: oldDocument,
      newValue: newDocument,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'update',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    // Save
    await profile.save();
    
    logger.info('Document updated', {
      userId,
      profileId: profile._id,
      documentId: id,
      fieldsUpdated: Object.keys(validated),
    });
    
    res.status(200).json({
      success: true,
      data: {
        document: newDocument,
      },
      message: 'Document updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error updating document', {
      error: error.message,
      userId: req.user._id,
      documentId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// DELETE DOCUMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * DELETE /api/client/documents/:id
 * Delete a document
 * Note: Should also delete from Cloudinary (implement in middleware)
 */
exports.deleteDocument = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;

    const profile = await loadWritableProfile(req);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Find document
    const documentIndex = profile.documents?.findIndex(
      doc => doc._id.toString() === id
    );
    
    if (documentIndex === -1 || !profile.documents) {
      return res.status(404).json({
        success: false,
        message: 'Document not found',
      });
    }
    
    const deletedDocument = profile.documents[documentIndex];
    
    // Remove from array
    profile.documents.splice(documentIndex, 1);
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: 'documents',
      oldValue: deletedDocument,
      newValue: null,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'delete',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    // Save
    await profile.save();

    // Best-effort Cloudinary cleanup (DB delete already succeeded)
    if (deletedDocument.publicId) {
      try {
        await deleteOwnedAsset(deletedDocument.publicId, deletedDocument.url);
      } catch (cloudErr) {
        logger.warn('Cloudinary delete failed after document remove', {
          publicId: deletedDocument.publicId,
          error: cloudErr.message,
        });
      }
    }
    
    logger.info('Document deleted', {
      userId,
      profileId: profile._id,
      documentId: id,
      publicId: deletedDocument.publicId,
    });
    
    res.status(200).json({
      success: true,
      message: 'Document deleted successfully',
      data: {
        deletedDocumentId: id,
        publicId: deletedDocument.publicId,
      },
    });
  } catch (error) {
    logger.error('Error deleting document', {
      error: error.message,
      userId: req.user._id,
      documentId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

