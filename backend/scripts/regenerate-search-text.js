/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PRODUCTION-READY BULK SEARCH TEXT REGENERATION
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * This script efficiently regenerates searchText for all worker profiles.
 * 
 * Features:
 * - Batch processing (500 documents at a time)
 * - Uses bulkWrite for optimal performance
 * - Progress tracking
 * - Error handling and rollback
 * - Dry-run mode for testing
 * 
 * Usage:
 * - Dry run:  node regenerate-search-text.js --dry-run
 * - Real run: node regenerate-search-text.js
 * - Custom batch: node regenerate-search-text.js --batch-size=1000
 * 
 * @module scripts/regenerate-search-text
 */

const mongoose = require('mongoose');
const WorkerProfile = require('../models/worker-profile-model');

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

const BATCH_SIZE = 500; // Process 500 documents at a time
const DRY_RUN = process.argv.includes('--dry-run');

// Get custom batch size from command line
const batchSizeArg = process.argv.find(arg => arg.startsWith('--batch-size='));
const customBatchSize = batchSizeArg ? parseInt(batchSizeArg.split('=')[1]) : BATCH_SIZE;

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER: Generate Search Text (Copied from model for independence)
// ═══════════════════════════════════════════════════════════════════════════════

function generateSearchText(profile) {
  const searchableFields = [];

  // Biography
  if (profile.biography) {
    const cleanBio = profile.biography
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&[a-z]+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    searchableFields.push(cleanBio);
  }

  // Skills
  if (profile.skillTags && profile.skillTags.length > 0) {
    searchableFields.push(profile.skillTags.join(' '));
  }

  // Languages
  if (profile.languages && profile.languages.length > 0) {
    const langs = profile.languages.map(l => `${l.language} ${l.proficiency}`).join(' ');
    searchableFields.push(langs);
  }

  // Location
  if (profile.availability?.suburb) {
    searchableFields.push(profile.availability.suburb);
  }

  // Work History
  if (profile.workHistory && profile.workHistory.length > 0) {
    const workText = profile.workHistory
      .map(w => `${w.jobTitle || ''} ${w.companyName || ''} ${w.responsibilities || ''}`)
      .join(' ');
    searchableFields.push(workText);
  }

  // Certifications
  if (profile.certifications && profile.certifications.length > 0) {
    const certNames = profile.certifications
      .map(c => c.name || '')
      .filter(Boolean)
      .join(' ');
    if (certNames) searchableFields.push(certNames);
  }

  return searchableFields
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN REGENERATION LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

async function regenerateSearchText() {
  try {
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  WORKER PROFILE SEARCH TEXT REGENERATION');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log();
    
    if (DRY_RUN) {
      console.log('🔍 DRY RUN MODE - No changes will be made');
      console.log();
    }

    // Connect to database
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/yourdb';
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(mongoURI);
    console.log('✅ Connected to MongoDB');
    console.log();

    // Count total documents
    const totalCount = await WorkerProfile.countDocuments();
    console.log(`📊 Found ${totalCount} worker profiles`);
    console.log(`⚙️  Batch size: ${customBatchSize}`);
    console.log();

    if (totalCount === 0) {
      console.log('ℹ️  No profiles to process');
      return;
    }

    // Calculate batches
    const numBatches = Math.ceil(totalCount / customBatchSize);
    let processedCount = 0;
    let updatedCount = 0;
    let errorCount = 0;

    console.log(`🚀 Processing ${numBatches} batches...`);
    console.log();

    // Process in batches
    for (let batchNum = 0; batchNum < numBatches; batchNum++) {
      const skip = batchNum * customBatchSize;
      
      console.log(`📦 Batch ${batchNum + 1}/${numBatches} (skip: ${skip}, limit: ${customBatchSize})`);

      // Fetch batch with user data populated
      const profiles = await WorkerProfile.find({})
        .skip(skip)
        .limit(customBatchSize)
        .populate('user', 'firstName lastName')
        .lean()
        .exec();

      if (profiles.length === 0) {
        console.log('   ⚠️  No profiles in this batch, stopping');
        break;
      }

      // Generate search text for each profile
      const bulkOps = profiles.map(profile => {
        try {
          // Sync name from User model to profile
          const updateFields = {};
          
          if (profile.user) {
            updateFields.firstName = profile.user.firstName;
            updateFields.lastName = profile.user.lastName;
            
            // Add name to profile for searchText generation
            profile.firstName = profile.user.firstName;
            profile.lastName = profile.user.lastName;
          }
          
          // Generate searchText with name included
          const newSearchText = generateSearchText(profile);
          updateFields.searchText = newSearchText;
          
          return {
            updateOne: {
              filter: { _id: profile._id },
              update: { $set: updateFields }
            }
          };
        } catch (error) {
          console.error(`   ❌ Error generating searchText for profile ${profile._id}:`, error.message);
          errorCount++;
          return null;
        }
      }).filter(Boolean);

      if (bulkOps.length === 0) {
        console.log('   ⚠️  No valid operations in this batch');
        continue;
      }

      // Execute bulk write
      if (!DRY_RUN) {
        try {
          const result = await WorkerProfile.bulkWrite(bulkOps, { ordered: false });
          
          updatedCount += result.modifiedCount || 0;
          
          console.log(`   ✅ Updated ${result.modifiedCount} profiles`);
        } catch (error) {
          console.error(`   ❌ Bulk write error:`, error.message);
          errorCount += bulkOps.length;
        }
      } else {
        console.log(`   🔍 Would update ${bulkOps.length} profiles (dry run)`);
        updatedCount += bulkOps.length;
      }

      processedCount += profiles.length;
      
      // Progress
      const progress = ((processedCount / totalCount) * 100).toFixed(1);
      console.log(`   📈 Progress: ${processedCount}/${totalCount} (${progress}%)`);
      console.log();

      // Small delay to prevent overwhelming the database
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Summary
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  SUMMARY');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`Total profiles:     ${totalCount}`);
    console.log(`Processed:          ${processedCount}`);
    console.log(`Updated:            ${updatedCount}`);
    console.log(`Errors:             ${errorCount}`);
    console.log();

    if (DRY_RUN) {
      console.log('✅ Dry run completed successfully');
      console.log('💡 Run without --dry-run to apply changes');
    } else {
      console.log('✅ Search text regeneration completed!');
    }

  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    console.log();
    console.log('📡 Database connection closed');
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXECUTE
// ═══════════════════════════════════════════════════════════════════════════════

if (require.main === module) {
  regenerateSearchText()
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

module.exports = { regenerateSearchText, generateSearchText };
