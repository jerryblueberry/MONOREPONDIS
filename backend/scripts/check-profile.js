const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const WorkerProfile = require('../models/worker-profile-model.js');

async function checkProfile() {
  try {
    const dbUrl = process.env.DATABASE_URL || process.env.MONGODB_URI || 'mongodb://localhost:27017/aecus-care';
    console.log('🔗 Connecting to:', dbUrl.replace(/\/\/[^:]+:[^@]+@/, '//***:***@'));
    
    await mongoose.connect(dbUrl);
    console.log('✅ Connected to MongoDB\n');
    
    // Get first worker profile
    const profile = await WorkerProfile.findOne()
      .populate('user', 'firstName lastName email')
      .lean();
    
    if (!profile) {
      console.log('❌ No worker profile found');
      await mongoose.disconnect();
      return;
    }
    
    console.log('═══════════════════════════════════════════════════════════');
    console.log('WORKER PROFILE DATA CHECK');
    console.log('═══════════════════════════════════════════════════════════\n');
    
    console.log('📋 Basic Info:');
    console.log('   Profile ID:', profile._id);
    console.log('   User ID:', profile.user?._id);
    console.log('');
    
    console.log('👤 User Model Data (Populated):');
    console.log('   firstName:', profile.user?.firstName || '❌ MISSING');
    console.log('   lastName:', profile.user?.lastName || '❌ MISSING');
    console.log('   email:', profile.user?.email || '❌ MISSING');
    console.log('');
    
    console.log('📝 Denormalized Fields (WorkerProfile):');
    console.log('   firstName:', profile.firstName || '❌ MISSING');
    console.log('   lastName:', profile.lastName || '❌ MISSING');
    console.log('');
    
    console.log('🔍 Search Field:');
    if (profile.searchText) {
      console.log('   searchText: ✅ EXISTS');
      console.log('   Preview:', profile.searchText.substring(0, 150) + '...');
      console.log('   Length:', profile.searchText.length, 'characters');
    } else {
      console.log('   searchText: ❌ MISSING');
    }
    console.log('');
    
    console.log('📊 Other Fields:');
    console.log('   Biography:', profile.biography ? `${profile.biography.substring(0, 50)}...` : '❌ EMPTY');
    console.log('   Skills:', profile.skillTags?.length || 0, 'skills');
    console.log('   Languages:', profile.languages?.length || 0, 'languages');
    console.log('');
    
    console.log('═══════════════════════════════════════════════════════════\n');
    
    // Diagnosis
    console.log('🔧 DIAGNOSIS:');
    if (!profile.firstName || !profile.lastName) {
      console.log('   ⚠️  Names NOT synced from User model');
      console.log('   → Need to re-run migration with proper population');
    } else {
      console.log('   ✅ Names synced successfully');
    }
    
    if (!profile.searchText) {
      console.log('   ⚠️  SearchText NOT generated');
      console.log('   → Need to trigger searchText generation');
    } else if (!profile.searchText.includes(profile.firstName || profile.user?.firstName || '')) {
      console.log('   ⚠️  SearchText exists but might not include name');
      console.log('   → Check generateSearchText function');
    } else {
      console.log('   ✅ SearchText generated with name');
    }
    
    await mongoose.disconnect();
    console.log('\n✅ Check complete');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkProfile();
