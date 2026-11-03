const { cloudinary, deleteResource, extractCloudinaryPublicId, getResourceTypeFromUrl } = require('../utils/cloudinary');
const { logger } = require('../config/logger');
const WorkerProfile = require('../models/worker-profile-model');
const DocumentTracking = require('../models/documets-tracking-model');

function escapeSearchValue(value) {
  if (!value || typeof value !== 'string') return '';
  // Escape backslashes and double quotes for Cloudinary search expression
  return value.replace(/\\/g, '\\\\').replace(/\"/g, '\\"');
}

async function listAllAssetsInFolder(folder, resourceType = 'raw') {
  const results = [];
  let nextCursor = undefined;
  const escapedFolder = escapeSearchValue(folder);
  const expr = `folder=\"${escapedFolder}\"`;
  do {
    // Cloudinary search API is robust for folder queries; use resource_type to match PDFs and other docs
    const res = await cloudinary.search
      .expression(expr)
      .with_field('context')
      .with_field('tags')
      .max_results(500)
      .next_cursor(nextCursor)
      .execute();
    results.push(...(res.resources || []));
    nextCursor = res.next_cursor;
  } while (nextCursor);
  return results;
}

function buildUsedPublicIdSetFromWorkerProfiles(profiles) {
  const used = new Set();
  for (const profile of profiles) {
    // Process regular certifications
    const certs = Array.isArray(profile.certifications) ? profile.certifications : [];
    for (const cert of certs) {
      const docs = Array.isArray(cert.documents) ? cert.documents : [];
      for (const d of docs) {
        if (d?.publicId) used.add(d.publicId);
        else if (d?.url) {
          const pid = extractCloudinaryPublicId(d.url);
          if (pid) used.add(pid);
        }
      }
    }

    // Process other certifications
    const otherCerts = Array.isArray(profile.otherCertifications) ? profile.otherCertifications : [];
    for (const otherCert of otherCerts) {
      const docs = Array.isArray(otherCert.documents) ? otherCert.documents : [];
      for (const d of docs) {
        if (d?.publicId) used.add(d.publicId);
        else if (d?.url) {
          const pid = extractCloudinaryPublicId(d.url);
          if (pid) used.add(pid);
        }
      }
    }

    // Process CV
    if (profile.CV) {
      if (typeof profile.CV === 'string') {
        const pid = extractCloudinaryPublicId(profile.CV);
        if (pid) used.add(pid);
      } else if (profile.CV?.publicId) {
        used.add(profile.CV.publicId);
      } else if (profile.CV?.url) {
        const pid = extractCloudinaryPublicId(profile.CV.url);
        if (pid) used.add(pid);
      }
    }

    // Process profile image
    if (profile.profileImage) {
      if (typeof profile.profileImage === 'string') {
        const pid = extractCloudinaryPublicId(profile.profileImage);
        if (pid) used.add(pid);
      } else if (profile.profileImage?.publicId) {
        used.add(profile.profileImage.publicId);
      } else if (profile.profileImage?.url) {
        const pid = extractCloudinaryPublicId(profile.profileImage.url);
        if (pid) used.add(pid);
      }
    }
  }
  return used;
}

function buildUsedPublicIdSetFromDocumentTracking(trackings) {
  // Document tracking documents are NOT automatically considered "used"
  // They are only "used" if they are referenced in worker profiles, certifications, etc.
  // This function should return an empty set since document tracking is just a storage mechanism
  // The actual usage is determined by checking if the public ID exists in worker profiles
  return new Set();
}

function buildUsedPublicIdSetFromProgressNotes(progressNotes) {
  const used = new Set();
  for (const note of progressNotes) {
    const attachments = Array.isArray(note.attachments) ? note.attachments : [];
    for (const attachment of attachments) {
      if (attachment?.url) {
        const pid = extractCloudinaryPublicId(attachment.url);
        if (pid) used.add(pid);
      }
    }
  }
  return used;
}

async function cleanupDocumentTrackingRecords(orphans, summary, requestId) {
  const DocumentTracking = require('../models/documets-tracking-model');
  const orphanedPublicIds = new Set(orphans.map(o => o.publicId));
  
  logger.info('🧹 Starting document tracking cleanup', { 
    requestId, 
    orphanedCount: orphanedPublicIds.size 
  });

  try {
    // Get all document tracking records
    const trackingRecords = await DocumentTracking.find({}).lean();
    
    for (const record of trackingRecords) {
      if (!Array.isArray(record.overAlldocuments) || record.overAlldocuments.length === 0) {
        continue;
      }

      const originalDocumentCount = record.overAlldocuments.length;
      const remainingDocuments = [];
      const removedDocuments = [];

      // Filter out orphaned documents
      for (const doc of record.overAlldocuments) {
        const docPublicId = extractCloudinaryPublicId(doc.documentUrl);
        if (docPublicId && orphanedPublicIds.has(docPublicId)) {
          // This document was orphaned and deleted from Cloudinary
          removedDocuments.push({
            documentName: doc.documentName,
            documentType: doc.documentType,
            documentUrl: doc.documentUrl,
            publicId: docPublicId
          });
          summary.documentTrackingCleanup.documentsRemoved.push({
            recordId: record._id,
            userId: record.userId,
            document: doc
          });
        } else {
          // Keep this document
          remainingDocuments.push(doc);
        }
      }

      // Update the record if documents were removed
      if (removedDocuments.length > 0) {
        if (remainingDocuments.length === 0) {
          // No documents left, remove the entire record
          await DocumentTracking.findByIdAndDelete(record._id);
          summary.counts.documentTrackingRecordsRemoved += 1;
          summary.documentTrackingCleanup.recordsRemoved.push({
            recordId: record._id,
            userId: record.userId,
            removedDocuments: removedDocuments.length,
            originalDocuments: originalDocumentCount
          });
          
          logger.info('🗑️ Removed empty document tracking record', {
            requestId,
            recordId: record._id,
            userId: record.userId,
            removedDocuments: removedDocuments.length
          });
        } else {
          // Update the record with remaining documents
          await DocumentTracking.findByIdAndUpdate(
            record._id,
            { 
              overAlldocuments: remainingDocuments,
              isUsed: remainingDocuments.length > 0
            }
          );
          summary.counts.documentTrackingCleaned += 1;
          summary.documentTrackingCleanup.recordsUpdated.push({
            recordId: record._id,
            userId: record.userId,
            removedDocuments: removedDocuments.length,
            remainingDocuments: remainingDocuments.length,
            originalDocuments: originalDocumentCount
          });
          
          logger.info('📝 Updated document tracking record', {
            requestId,
            recordId: record._id,
            userId: record.userId,
            removedDocuments: removedDocuments.length,
            remainingDocuments: remainingDocuments.length
          });
        }
      }
    }

    logger.info('✅ Document tracking cleanup completed', {
      requestId,
      recordsUpdated: summary.counts.documentTrackingCleaned,
      recordsRemoved: summary.counts.documentTrackingRecordsRemoved,
      totalDocumentsRemoved: summary.documentTrackingCleanup.documentsRemoved.length
    });

  } catch (error) {
    logger.error('💥 Error during document tracking cleanup', {
      requestId,
      error: error.message,
      stack: error.stack
    });
    throw error;
  }
}

async function deleteOrphanAssets({ folder, dryRun = false }) {
  const startedAt = Date.now();
  const requestId = `cld-cleanup-${startedAt}-${Math.random().toString(36).slice(2, 8)}`;
  const summary = {
    folder,
    dryRun,
    counts: { 
      cloud: 0, 
      used: 0, 
      orphans: 0, 
      deleted: 0, 
      failed: 0,
      documentTrackingCleaned: 0,
      documentTrackingRecordsRemoved: 0
    },
    deletedPublicIds: [],
    failedPublicIds: [],
    documentTrackingCleanup: {
      recordsUpdated: [],
      recordsRemoved: [],
      documentsRemoved: []
    }
  };

  logger.info('🧹 Starting Cloudinary orphan cleanup', { requestId, folder, dryRun });

  // 1) Fetch used publicIds from DB - Include ALL document sources
  const [profiles, trackings, progressNotes] = await Promise.all([
    WorkerProfile.find({}, { certifications: 1, otherCertifications: 1, CV: 1, profileImage: 1 }).lean(),
    DocumentTracking.find({}, { overAlldocuments: 1 }).lean(),
    require('../models/ProgressNote/progress-note-model').find({}, { attachments: 1 }).lean(),
  ]);

  const usedFromProfiles = buildUsedPublicIdSetFromWorkerProfiles(profiles);
  const usedFromProgressNotes = buildUsedPublicIdSetFromProgressNotes(progressNotes);
  const usedPublicIds = new Set([...usedFromProfiles, ...usedFromProgressNotes]);

  summary.counts.used = usedPublicIds.size;

  // 2) List all assets in the specified folder
  const assets = await listAllAssetsInFolder(folder);
  summary.counts.cloud = assets.length;

  // 3) Determine orphans - Check both Cloudinary assets and document tracking documents
  const orphans = [];
  const documentTrackingOrphans = [];
  
  // Check Cloudinary assets
  for (const asset of assets) {
    const publicId = asset.public_id; // Cloudinary field
    if (!usedPublicIds.has(publicId)) {
      orphans.push({ publicId, resourceType: asset.resource_type || 'raw' });
    }
  }
  
  // Check document tracking documents that are not used in worker profiles
  for (const tracking of trackings) {
    if (Array.isArray(tracking.overAlldocuments)) {
      for (const doc of tracking.overAlldocuments) {
        if (doc?.documentUrl) {
          const publicId = extractCloudinaryPublicId(doc.documentUrl);
          if (publicId && !usedPublicIds.has(publicId)) {
            // This document tracking document is not used in worker profiles
            documentTrackingOrphans.push({
              publicId,
              resourceType: 'image', // Default to image for document tracking
              documentTracking: {
                recordId: tracking._id,
                userId: tracking.userId,
                document: doc
              }
            });
          }
        }
      }
    }
  }
  
  // Combine all orphans
  const allOrphans = [...orphans, ...documentTrackingOrphans];
  summary.counts.orphans = allOrphans.length;

  // 4) Delete orphans from Cloudinary
  if (!dryRun) {
    for (const o of allOrphans) {
      const res = await deleteResource(o.publicId, { resource_type: o.resourceType });
      if (res?.success) {
        summary.counts.deleted += 1;
        summary.deletedPublicIds.push(o.publicId);
      } else {
        summary.counts.failed += 1;
        summary.failedPublicIds.push({ publicId: o.publicId, error: res?.error || 'unknown' });
      }
    }
  }

  // 5) Clean up document tracking records for orphaned documents
  if (!dryRun) {
    await cleanupDocumentTrackingRecords(allOrphans, summary, requestId);
  }

  const durationMs = Date.now() - startedAt;
  logger.info('✅ Cloudinary orphan cleanup completed', { requestId, folder, durationMs, summary });

  // Enhanced console output
  console.log('\n🧹 CLOUDINARY CLEANUP COMPLETED');
  console.log('================================');
  console.log(`⏱️  Execution Time: ${durationMs}ms`);
  console.log(`📁 Folder: ${folder}`);
  console.log(`🧪 Dry Run: ${dryRun}`);
  console.log(`☁️  Cloud Assets: ${summary.counts.cloud}`);
  console.log(`✅ Used (kept): ${summary.counts.used}`);
  console.log(`🗑️  Orphans Found: ${summary.counts.orphans}`);
  console.log(`❌ Deleted from Cloudinary: ${summary.counts.deleted}`);
  console.log(`⚠️  Failed Deletions: ${summary.counts.failed}`);
  console.log(`📝 Document Tracking Records Updated: ${summary.counts.documentTrackingCleaned}`);
  console.log(`🗑️  Document Tracking Records Removed: ${summary.counts.documentTrackingRecordsRemoved}`);
  console.log(`📄 Total Documents Removed from DB: ${summary.documentTrackingCleanup.documentsRemoved.length}`);
  console.log('================================\n');

  return {
    success: true,
    message: 'Cloudinary orphan cleanup completed',
    data: { ...summary, durationMs },
  };
}

module.exports = {
  deleteOrphanAssets,
};


