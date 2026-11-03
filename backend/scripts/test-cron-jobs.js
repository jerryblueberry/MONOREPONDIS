#!/usr/bin/env node

/**
 * Test Script for Cron Jobs
 * This script helps test the cron job endpoints locally and in production
 * Usage: node scripts/test-cron-jobs.js [command] [options]
 */

require('dotenv').config();
const axios = require('axios');
const { logger } = require('../config/logger');

// Configuration
const config = {
  baseUrl: process.env.API_BASE_URL || 'http://localhost:8000',
  cronSecret: process.env.CRON_SECRET || 'your-secure-cron-secret',
  adminToken: process.env.ADMIN_TOKEN || null // Set this for admin endpoint tests
};

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSuccess(message) {
  log(`✅ ${message}`, 'green');
}

function logError(message) {
  log(`❌ ${message}`, 'red');
}

function logWarning(message) {
  log(`⚠️  ${message}`, 'yellow');
}

function logInfo(message) {
  log(`ℹ️  ${message}`, 'blue');
}

/**
 * Test health check endpoint
 */
async function testHealthCheck() {
  try {
    logInfo('Testing health check endpoint...');
    
    const response = await axios.get(`${config.baseUrl}/api/v1/cron/health`, {
      headers: {
        'Authorization': `Bearer ${config.cronSecret}`,
        'User-Agent': 'Test-Script/1.0'
      },
      timeout: 30000
    });

    if (response.status === 200) {
      logSuccess('Health check passed');
      log(`Response: ${JSON.stringify(response.data, null, 2)}`, 'cyan');
      return true;
    } else {
      logError(`Health check failed with status: ${response.status}`);
      return false;
    }
  } catch (error) {
    logError(`Health check failed: ${error.message}`);
    if (error.response) {
      log(`Response: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
    }
    return false;
  }
}

/**
 * Test certificate status update endpoint with enhanced logging
 */
async function testCertificateUpdate() {
  const startTime = Date.now();
  try {
    logInfo('🔄 Testing certificate status update endpoint...');
    log(`📡 Endpoint: ${config.baseUrl}/api/v1/cron/update-certificates`, 'blue');
    log(`🔐 Using secret: ${config.cronSecret.substring(0, 10)}...`, 'blue');
    
    const response = await axios.post(`${config.baseUrl}/api/v1/cron/update-certificates`, {}, {
      headers: {
        'Authorization': `Bearer ${config.cronSecret}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Test-Script/1.0'
      },
      timeout: 300000 // 5 minutes
    });

    const executionTime = Date.now() - startTime;

    if (response.status === 200) {
      logSuccess('✅ Certificate update completed successfully');
      
      // Enhanced response logging
      const data = response.data;
      log('\n📊 CERTIFICATE UPDATE RESULTS:', 'bright');
      log('===============================', 'bright');
      log(`⏱️  Execution Time: ${data.executionTime || `${executionTime}ms`}`, 'cyan');
      log(`📊 Total Processed: ${data.data?.totalProcessed || 0}`, 'cyan');
      log(`⚠️  Updated to Expiring Soon: ${data.data?.updatedToExpiringSoon || 0}`, 'yellow');
      log(`❌ Updated to Expired: ${data.data?.updatedToExpired || 0}`, 'red');
      log(`📧 Notifications Sent: ${data.data?.notificationsSent || 0}`, 'green');
      log(`🔴 Errors: ${data.data?.errors?.length || 0}`, 'red');
      
      // Certification type breakdown
      if (data.data?.certificationTypes) {
        log('\n📋 CERTIFICATION TYPE BREAKDOWN:', 'bright');
        log(`📋 Regular Certifications: ${data.data.certificationTypes.certifications?.processed || 0} processed, ${data.data.certificationTypes.certifications?.updated || 0} updated`, 'cyan');
        log(`📄 Other Certifications: ${data.data.certificationTypes.otherCertifications?.processed || 0} processed, ${data.data.certificationTypes.otherCertifications?.updated || 0} updated`, 'cyan');
      }
      
      log(`📝 Request ID: ${data.requestId || 'N/A'}`, 'magenta');
      log('===============================\n', 'bright');
      
      return true;
    } else {
      logError(`❌ Certificate update failed with status: ${response.status}`);
      return false;
    }
  } catch (error) {
    const executionTime = Date.now() - startTime;
    logError(`❌ Certificate update failed: ${error.message}`);
    log(`⏱️  Execution Time: ${executionTime}ms`, 'red');
    
    if (error.response) {
      log('\n🔴 ERROR RESPONSE:', 'red');
      log('==================', 'red');
      log(`Status: ${error.response.status}`, 'red');
      log(`Data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
      log('==================\n', 'red');
    }
    return false;
  }
}

/**
 * Test notification cleanup endpoint with enhanced logging
 */
async function testNotificationCleanup() {
  const startTime = Date.now();
  try {
    logInfo('🧹 Testing notification cleanup endpoint...');
    log(`📡 Endpoint: ${config.baseUrl}/api/v1/cron/cleanup-notifications`, 'blue');
    log(`🔐 Using secret: ${config.cronSecret.substring(0, 10)}...`, 'blue');
    
    const response = await axios.post(`${config.baseUrl}/api/v1/cron/cleanup-notifications`, {}, {
      headers: {
        'Authorization': `Bearer ${config.cronSecret}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Test-Script/1.0'
      },
      timeout: 120000 // 2 minutes
    });

    const executionTime = Date.now() - startTime;

    if (response.status === 200) {
      logSuccess('✅ Notification cleanup completed successfully');
      
      // Enhanced response logging
      const data = response.data;
      log('\n🧹 NOTIFICATION CLEANUP RESULTS:', 'bright');
      log('=================================', 'bright');
      log(`⏱️  Execution Time: ${data.executionTime || `${executionTime}ms`}`, 'cyan');
      log(`🗑️  Notifications Deleted: ${data.data?.deletedCount || 0}`, 'cyan');
      log(`📝 Request ID: ${data.requestId || 'N/A'}`, 'magenta');
      log('=================================\n', 'bright');
      
      return true;
    } else {
      logError(`❌ Notification cleanup failed with status: ${response.status}`);
      return false;
    }
  } catch (error) {
    const executionTime = Date.now() - startTime;
    logError(`❌ Notification cleanup failed: ${error.message}`);
    log(`⏱️  Execution Time: ${executionTime}ms`, 'red');
    
    if (error.response) {
      log('\n🔴 ERROR RESPONSE:', 'red');
      log('==================', 'red');
      log(`Status: ${error.response.status}`, 'red');
      log(`Data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
      log('==================\n', 'red');
    }
    return false;
  }
}

/**
 * Test admin certificate stats endpoint with enhanced logging
 */
async function testCertificateStats() {
  if (!config.adminToken) {
    logWarning('⚠️  Admin token not provided. Skipping admin endpoint tests.');
    return false;
  }

  const startTime = Date.now();
  try {
    logInfo('📊 Testing certificate stats endpoint...');
    log(`📡 Endpoint: ${config.baseUrl}/api/v1/cron/certificate-stats`, 'blue');
    log(`🔐 Using admin token: ${config.adminToken.substring(0, 10)}...`, 'blue');
    
    const response = await axios.get(`${config.baseUrl}/api/v1/cron/certificate-stats`, {
      headers: {
        'Authorization': `Bearer ${config.adminToken}`,
        'User-Agent': 'Test-Script/1.0'
      },
      timeout: 30000
    });

    const executionTime = Date.now() - startTime;

    if (response.status === 200) {
      logSuccess('✅ Certificate stats retrieved successfully');
      
      // Enhanced response logging
      const data = response.data;
      log('\n📊 CERTIFICATE STATISTICS:', 'bright');
      log('==========================', 'bright');
      log(`⏱️  Execution Time: ${data.executionTime || `${executionTime}ms`}`, 'cyan');
      
      // Status statistics breakdown
      if (data.data?.statusStats) {
        const stats = data.data.statusStats;
        log('\n📈 STATUS BREAKDOWN:', 'bright');
        if (stats.combined) {
          log(`📊 Total Certificates: ${stats.combined.total}`, 'cyan');
          log(`   - Regular: ${stats.certifications?.total || 0}`, 'cyan');
          log(`   - Other: ${stats.otherCertifications?.total || 0}`, 'cyan');
        }
        
        if (stats.certifications) {
          log('\n📋 Regular Certifications:', 'bright');
          log(`   - Pending: ${stats.certifications.Pending || 0}`, 'yellow');
          log(`   - Verified: ${stats.certifications.Verified || 0}`, 'green');
          log(`   - Rejected: ${stats.certifications.Rejected || 0}`, 'red');
          log(`   - Expiring Soon: ${stats.certifications['Expiring Soon'] || 0}`, 'yellow');
          log(`   - Expired: ${stats.certifications.Expired || 0}`, 'red');
        }
        
        if (stats.otherCertifications) {
          log('\n📄 Other Certifications:', 'bright');
          log(`   - Pending: ${stats.otherCertifications.Pending || 0}`, 'yellow');
          log(`   - Verified: ${stats.otherCertifications.Verified || 0}`, 'green');
          log(`   - Rejected: ${stats.otherCertifications.Rejected || 0}`, 'red');
          log(`   - Expiring Soon: ${stats.otherCertifications['Expiring Soon'] || 0}`, 'yellow');
          log(`   - Expired: ${stats.otherCertifications.Expired || 0}`, 'red');
        }
      }
      
      // Expiring certificates breakdown
      if (data.data?.expiringCertificates) {
        const expiring = data.data.expiringCertificates;
        log('\n⚠️  EXPIRING CERTIFICATES:', 'bright');
        log(`📊 Total Expiring: ${expiring.total}`, 'yellow');
        log(`   - Within 7 days: ${expiring.summary?.expiringWithin7Days || 0}`, 'red');
        log(`   - Within 30 days: ${expiring.summary?.expiringWithin30Days || 0}`, 'yellow');
        if (expiring.byType) {
          log(`   - Regular: ${expiring.byType.regular || 0}`, 'cyan');
          log(`   - Other: ${expiring.byType.other || 0}`, 'cyan');
        }
      }
      
      log(`📝 Request ID: ${data.requestId || 'N/A'}`, 'magenta');
      log('==========================\n', 'bright');
      
      return true;
    } else {
      logError(`❌ Certificate stats failed with status: ${response.status}`);
      return false;
    }
  } catch (error) {
    const executionTime = Date.now() - startTime;
    logError(`❌ Certificate stats failed: ${error.message}`);
    log(`⏱️  Execution Time: ${executionTime}ms`, 'red');
    
    if (error.response) {
      log('\n🔴 ERROR RESPONSE:', 'red');
      log('==================', 'red');
      log(`Status: ${error.response.status}`, 'red');
      log(`Data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
      log('==================\n', 'red');
    }
    return false;
  }
}

/**
 * Test manual certificate update endpoint with enhanced logging
 */
async function testManualCertificateUpdate() {
  if (!config.adminToken) {
    logWarning('⚠️  Admin token not provided. Skipping manual update test.');
    return false;
  }

  const startTime = Date.now();
  try {
    logInfo('👨‍💼 Testing manual certificate update endpoint...');
    log(`📡 Endpoint: ${config.baseUrl}/api/v1/cron/manual-update-certificates`, 'blue');
    log(`🔐 Using admin token: ${config.adminToken.substring(0, 10)}...`, 'blue');
    
    const response = await axios.post(`${config.baseUrl}/api/v1/cron/manual-update-certificates`, {}, {
      headers: {
        'Authorization': `Bearer ${config.adminToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'Test-Script/1.0'
      },
      timeout: 300000 // 5 minutes
    });

    const executionTime = Date.now() - startTime;

    if (response.status === 200) {
      logSuccess('✅ Manual certificate update completed successfully');
      
      // Enhanced response logging
      const data = response.data;
      log('\n👨‍💼 MANUAL CERTIFICATE UPDATE RESULTS:', 'bright');
      log('=======================================', 'bright');
      log(`👤 Triggered by: ${data.triggeredBy?.adminName || 'Unknown'} (${data.triggeredBy?.adminEmail || 'N/A'})`, 'cyan');
      log(`⏱️  Execution Time: ${data.executionTime || `${executionTime}ms`}`, 'cyan');
      log(`📊 Total Processed: ${data.data?.totalProcessed || 0}`, 'cyan');
      log(`⚠️  Updated to Expiring Soon: ${data.data?.updatedToExpiringSoon || 0}`, 'yellow');
      log(`❌ Updated to Expired: ${data.data?.updatedToExpired || 0}`, 'red');
      log(`📧 Notifications Sent: ${data.data?.notificationsSent || 0}`, 'green');
      log(`🔴 Errors: ${data.data?.errors?.length || 0}`, 'red');
      
      // Certification type breakdown
      if (data.data?.certificationTypes) {
        log('\n📋 CERTIFICATION TYPE BREAKDOWN:', 'bright');
        log(`📋 Regular Certifications: ${data.data.certificationTypes.certifications?.processed || 0} processed, ${data.data.certificationTypes.certifications?.updated || 0} updated`, 'cyan');
        log(`📄 Other Certifications: ${data.data.certificationTypes.otherCertifications?.processed || 0} processed, ${data.data.certificationTypes.otherCertifications?.updated || 0} updated`, 'cyan');
      }
      
      log(`📝 Request ID: ${data.requestId || 'N/A'}`, 'magenta');
      log('=======================================\n', 'bright');
      
      return true;
    } else {
      logError(`❌ Manual certificate update failed with status: ${response.status}`);
      return false;
    }
  } catch (error) {
    const executionTime = Date.now() - startTime;
    logError(`❌ Manual certificate update failed: ${error.message}`);
    log(`⏱️  Execution Time: ${executionTime}ms`, 'red');
    
    if (error.response) {
      log('\n🔴 ERROR RESPONSE:', 'red');
      log('==================', 'red');
      log(`Status: ${error.response.status}`, 'red');
      log(`Data: ${JSON.stringify(error.response.data, null, 2)}`, 'red');
      log('==================\n', 'red');
    }
    return false;
  }
}

/**
 * Run all tests with enhanced logging and comprehensive results
 */
async function runAllTests() {
  const overallStartTime = Date.now();
  
  log('\n🚀 STARTING COMPREHENSIVE CRON JOB TESTS', 'bright');
  log('==========================================', 'bright');
  log(`🌐 Base URL: ${config.baseUrl}`, 'blue');
  log(`🔐 Cron Secret: ${config.cronSecret.substring(0, 10)}...`, 'blue');
  log(`👤 Admin Token: ${config.adminToken ? `${config.adminToken.substring(0, 10)}...` : 'Not provided'}`, 'blue');
  log(`⏰ Test Started: ${new Date().toISOString()}`, 'blue');
  log('==========================================\n', 'bright');

  const results = {
    healthCheck: await testHealthCheck(),
    certificateUpdate: await testCertificateUpdate(),
    notificationCleanup: await testNotificationCleanup(),
    certificateStats: await testCertificateStats(),
    manualUpdate: await testManualCertificateUpdate()
  };

  const overallExecutionTime = Date.now() - overallStartTime;

  log('\n📊 COMPREHENSIVE TEST RESULTS SUMMARY', 'bright');
  log('=====================================', 'bright');
  log(`⏱️  Total Test Duration: ${overallExecutionTime}ms`, 'cyan');
  log(`⏰ Test Completed: ${new Date().toISOString()}`, 'cyan');
  log('', 'reset');
  
  // Individual test results with enhanced formatting
  log('🧪 INDIVIDUAL TEST RESULTS:', 'bright');
  log('---------------------------', 'bright');
  log(`💚 Health Check: ${results.healthCheck ? '✅ PASS' : '❌ FAIL'}`, results.healthCheck ? 'green' : 'red');
  log(`🔄 Certificate Update: ${results.certificateUpdate ? '✅ PASS' : '❌ FAIL'}`, results.certificateUpdate ? 'green' : 'red');
  log(`🧹 Notification Cleanup: ${results.notificationCleanup ? '✅ PASS' : '❌ FAIL'}`, results.notificationCleanup ? 'green' : 'red');
  log(`📊 Certificate Stats: ${results.certificateStats ? '✅ PASS' : '❌ FAIL'}`, results.certificateStats ? 'green' : 'red');
  log(`👨‍💼 Manual Update: ${results.manualUpdate ? '✅ PASS' : '❌ FAIL'}`, results.manualUpdate ? 'green' : 'red');
  log('---------------------------', 'bright');

  const passedTests = Object.values(results).filter(Boolean).length;
  const totalTests = Object.keys(results).length;
  const successRate = ((passedTests / totalTests) * 100).toFixed(1);

  log('\n🎯 OVERALL TEST SUMMARY:', 'bright');
  log('=======================', 'bright');
  log(`📈 Success Rate: ${successRate}%`, successRate >= 80 ? 'green' : successRate >= 60 ? 'yellow' : 'red');
  log(`✅ Tests Passed: ${passedTests}/${totalTests}`, passedTests === totalTests ? 'green' : 'yellow');
  log(`❌ Tests Failed: ${totalTests - passedTests}/${totalTests}`, totalTests - passedTests === 0 ? 'green' : 'red');
  log('=======================', 'bright');

  log('', 'reset');
  if (passedTests === totalTests) {
    logSuccess(`🎉 ALL TESTS PASSED! (${passedTests}/${totalTests}) - System is fully operational!`);
  } else if (passedTests >= totalTests * 0.8) {
    logWarning(`⚠️  MOSTLY SUCCESSFUL! (${passedTests}/${totalTests}) - Some issues detected but core functionality works.`);
  } else {
    logError(`💥 MULTIPLE FAILURES! (${passedTests}/${totalTests}) - System needs attention!`);
  }
  
  log('\n💡 RECOMMENDATIONS:', 'bright');
  log('==================', 'bright');
  if (passedTests === totalTests) {
    log('✅ All systems operational - no action required', 'green');
  } else {
    if (!results.healthCheck) {
      log('🔧 Check system health and database connectivity', 'yellow');
    }
    if (!results.certificateUpdate) {
      log('🔧 Verify certificate processing logic and database queries', 'yellow');
    }
    if (!results.notificationCleanup) {
      log('🔧 Check notification service and cleanup logic', 'yellow');
    }
    if (!results.certificateStats) {
      log('🔧 Verify admin authentication and statistics queries', 'yellow');
    }
    if (!results.manualUpdate) {
      log('🔧 Check admin permissions and manual update functionality', 'yellow');
    }
  }
  log('==================\n', 'bright');
}

/**
 * Show enhanced help information
 */
function showHelp() {
  log('\n🚀 CRON JOB TEST SCRIPT - ENHANCED VERSION', 'bright');
  log('==========================================', 'bright');
  log('📝 Description: Comprehensive testing tool for cron job endpoints', 'cyan');
  log('🔧 Features: Enhanced logging, detailed results, and better error reporting', 'cyan');
  log('', 'reset');
  
  log('📖 USAGE:', 'yellow');
  log('=========', 'yellow');
  log('  node scripts/test-cron-jobs.js [command]', 'cyan');
  log('', 'reset');
  
  log('🎯 COMMANDS:', 'yellow');
  log('============', 'yellow');
  log('  all                    🔄 Run all tests with comprehensive reporting (default)', 'cyan');
  log('  health                 💚 Test health check endpoint', 'cyan');
  log('  update                 🔄 Test certificate status update endpoint', 'cyan');
  log('  cleanup                🧹 Test notification cleanup endpoint', 'cyan');
  log('  stats                  📊 Test certificate stats endpoint (requires admin token)', 'cyan');
  log('  manual                 👨‍💼 Test manual certificate update (requires admin token)', 'cyan');
  log('  help                   ❓ Show this enhanced help message', 'cyan');
  log('', 'reset');
  
  log('🌍 ENVIRONMENT VARIABLES:', 'yellow');
  log('=========================', 'yellow');
  log('  API_BASE_URL          🌐 Base URL of your API (default: http://localhost:8000)', 'cyan');
  log('  CRON_SECRET           🔐 Secret for cron job authentication', 'cyan');
  log('  ADMIN_TOKEN           👤 JWT token for admin endpoints (optional)', 'cyan');
  log('', 'reset');
  
  log('💡 EXAMPLES:', 'yellow');
  log('============', 'yellow');
  log('  # Run all tests', 'cyan');
  log('  node scripts/test-cron-jobs.js', 'cyan');
  log('', 'reset');
  log('  # Test specific endpoint', 'cyan');
  log('  node scripts/test-cron-jobs.js health', 'cyan');
  log('', 'reset');
  log('  # Test with custom API URL', 'cyan');
  log('  API_BASE_URL=https://your-app.onrender.com node scripts/test-cron-jobs.js all', 'cyan');
  log('', 'reset');
  log('  # Test with admin token', 'cyan');
  log('  ADMIN_TOKEN=your-jwt-token node scripts/test-cron-jobs.js stats', 'cyan');
  log('', 'reset');
  
  log('🔍 FEATURES:', 'yellow');
  log('============', 'yellow');
  log('  ✅ Enhanced console output with emojis and colors', 'green');
  log('  ✅ Detailed execution metrics and timing', 'green');
  log('  ✅ Comprehensive error reporting', 'green');
  log('  ✅ Support for both certification types (regular & other)', 'green');
  log('  ✅ Request ID tracking for debugging', 'green');
  log('  ✅ Success rate calculation and recommendations', 'green');
  log('', 'reset');
  
  log('⚠️  NOTES:', 'yellow');
  log('==========', 'yellow');
  log('  • Admin endpoints require ADMIN_TOKEN environment variable', 'yellow');
  log('  • All endpoints require CRON_SECRET for authentication', 'yellow');
  log('  • Test results include detailed breakdowns by certification type', 'yellow');
  log('  • Enhanced logging provides better debugging information', 'yellow');
  log('', 'reset');
  
  log('🆘 TROUBLESHOOTING:', 'yellow');
  log('===================', 'yellow');
  log('  • Check API_BASE_URL is correct and accessible', 'yellow');
  log('  • Verify CRON_SECRET matches server configuration', 'yellow');
  log('  • Ensure ADMIN_TOKEN is valid for admin endpoints', 'yellow');
  log('  • Check network connectivity and firewall settings', 'yellow');
  log('', 'reset');
  
  log('==========================================\n', 'bright');
}

// Main execution
async function main() {
  const command = process.argv[2] || 'all';

  switch (command) {
    case 'all':
      await runAllTests();
      break;
    case 'health':
      await testHealthCheck();
      break;
    case 'update':
      await testCertificateUpdate();
      break;
    case 'cleanup':
      await testNotificationCleanup();
      break;
    case 'stats':
      await testCertificateStats();
      break;
    case 'manual':
      await testManualCertificateUpdate();
      break;
    case 'help':
      showHelp();
      break;
    default:
      logError(`Unknown command: ${command}`);
      showHelp();
      process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logError(`Unhandled Rejection at: ${promise}, reason: ${reason}`);
  process.exit(1);
});

// Run the script
if (require.main === module) {
  main().catch(error => {
    logError(`Script failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  testHealthCheck,
  testCertificateUpdate,
  testNotificationCleanup,
  testCertificateStats,
  testManualCertificateUpdate,
  runAllTests
};
