/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ADMIN ROUTE: Regenerate Search Text for All Workers
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Temporary route to regenerate searchText for existing worker profiles.
 * Can be removed after initial migration.
 * 
 * Usage: GET /api/v1/admin/regenerate-search-text
 * 
 * @module routes/admin-regenerate-search
 */

const express = require('express');
const router = express.Router();
const WorkerProfile = require('../../models/worker-profile-model');
const authMiddleware = require('../../middlewares/authMiddleware');

/**
 * @route   GET /api/v1/admin/regenerate-search-text
 * @desc    Regenerate searchText for all worker profiles
 * @access  Admin
 */
router.get(
  '/regenerate-search-text',
  authMiddleware.protect,
  authMiddleware.restrictTo('admin'),
  async (req, res) => {

  try {
    console.log('🔄 Starting searchText regeneration...');

    // Count total profiles
    const totalCount = await WorkerProfile.countDocuments();
    console.log(`📊 Found ${totalCount} worker profiles`);

    if (totalCount === 0) {
      return res.json({
        success: true,
        message: 'No profiles to update',
        stats: { total: 0, updated: 0, errors: 0 }
      });
    }

    let updatedCount = 0;
    let errorCount = 0;
    const batchSize = 100;
    const numBatches = Math.ceil(totalCount / batchSize);

    // Process in batches
    for (let batchNum = 0; batchNum < numBatches; batchNum++) {
      const skip = batchNum * batchSize;
      
      console.log(`📦 Processing batch ${batchNum + 1}/${numBatches}`);

      // Fetch batch with user data populated
      const profiles = await WorkerProfile.find({})
        .skip(skip)
        .limit(batchSize)
        .populate('user', 'firstName lastName');

      // Update each profile (triggers pre-save hooks)
      for (const profile of profiles) {
        try {
          // Sync name from User model if not already present
          if (profile.user && (!profile.firstName || !profile.lastName)) {
            profile.firstName = profile.user.firstName;
            profile.lastName = profile.user.lastName;
          }
          
          // Force regeneration by marking a searchable field as modified
          profile.markModified('skillTags');
          await profile.save();
          updatedCount++;
        } catch (error) {
          console.error(`❌ Error updating profile ${profile._id}:`, error.message);
          errorCount++;
        }
      }

      const progress = ((skip + profiles.length) / totalCount * 100).toFixed(1);
      console.log(`📈 Progress: ${skip + profiles.length}/${totalCount} (${progress}%)`);
    }

    console.log('✅ Regeneration complete!');

    res.json({
      success: true,
      message: 'Search text regeneration completed',
      stats: {
        total: totalCount,
        updated: updatedCount,
        errors: errorCount
      }
    });

  } catch (error) {
    console.error('❌ Fatal error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to regenerate search text',
      error: error.message
    });
  }
});

module.exports = router;
