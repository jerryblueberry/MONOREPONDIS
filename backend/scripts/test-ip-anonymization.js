#!/usr/bin/env node

/**
 * Test Script for IP Anonymization
 * This script tests the IP anonymization functionality
 * Usage: node scripts/test-ip-anonymization.js
 */

const { 
  anonymizeIP, 
  anonymizeIPv4, 
  anonymizeIPv6, 
  anonymizeIPWithLevel,
  isIPAnonymizationEnabled,
  getAnonymizedIPForLogging 
} = require('../utils/ipAnonymizer');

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

function logInfo(message) {
  log(`ℹ️  ${message}`, 'blue');
}

function logTest(message) {
  log(`🧪 ${message}`, 'cyan');
}

/**
 * Test IPv4 anonymization
 */
function testIPv4Anonymization() {
  logTest('Testing IPv4 anonymization...');
  
  const testCases = [
    { input: '203.91.185.123', expected: '203.91.185.xxx' },
    { input: '192.168.1.1', expected: '192.168.1.xxx' },
    { input: '10.0.0.1', expected: '10.0.0.xxx' },
    { input: '127.0.0.1', expected: '127.0.0.xxx' },
    { input: '8.8.8.8', expected: '8.8.8.xxx' }
  ];

  let passed = 0;
  let failed = 0;

  testCases.forEach(({ input, expected }) => {
    const result = anonymizeIPv4(input);
    if (result === expected) {
      logSuccess(`IPv4: ${input} → ${result}`);
      passed++;
    } else {
      logError(`IPv4: ${input} → ${result} (expected: ${expected})`);
      failed++;
    }
  });

  return { passed, failed };
}

/**
 * Test IPv6 anonymization
 */
function testIPv6Anonymization() {
  logTest('Testing IPv6 anonymization...');
  
  const testCases = [
    { input: '2001:db8::1', expected: '2001:db8::xxxx' },
    { input: '::1', expected: '::xxxx' },
    { input: '2001:0db8:85a3:0000:0000:8a2e:0370:7334', expected: '2001:0db8:85a3:0000:0000:8a2e:0370:xxxx' }
  ];

  let passed = 0;
  let failed = 0;

  testCases.forEach(({ input, expected }) => {
    const result = anonymizeIPv6(input);
    if (result === expected) {
      logSuccess(`IPv6: ${input} → ${result}`);
      passed++;
    } else {
      logError(`IPv6: ${input} → ${result} (expected: ${expected})`);
      failed++;
    }
  });

  return { passed, failed };
}

/**
 * Test general IP anonymization
 */
function testGeneralAnonymization() {
  logTest('Testing general IP anonymization...');
  
  const testCases = [
    { input: '203.91.185.123', expected: '203.91.185.xxx' },
    { input: '2001:db8::1', expected: '2001:db8::xxxx' },
    { input: null, expected: 'unknown' },
    { input: '', expected: 'unknown' },
    { input: 'invalid-ip', expected: 'invalid-ip' }
  ];

  let passed = 0;
  let failed = 0;

  testCases.forEach(({ input, expected }) => {
    const result = anonymizeIP(input);
    if (result === expected) {
      logSuccess(`General: ${input} → ${result}`);
      passed++;
    } else {
      logError(`General: ${input} → ${result} (expected: ${expected})`);
      failed++;
    }
  });

  return { passed, failed };
}

/**
 * Test anonymization levels
 */
function testAnonymizationLevels() {
  logTest('Testing anonymization levels...');
  
  const testIP = '203.91.185.123';
  const levels = ['full', 'partial', 'none'];
  
  let passed = 0;
  let failed = 0;

  levels.forEach(level => {
    const result = anonymizeIPWithLevel(testIP, level);
    let expected;
    
    switch (level) {
      case 'full':
        expected = 'anonymized';
        break;
      case 'partial':
        expected = '203.91.185.xxx';
        break;
      case 'none':
        expected = '203.91.185.123';
        break;
    }

    if (result === expected) {
      logSuccess(`Level ${level}: ${testIP} → ${result}`);
      passed++;
    } else {
      logError(`Level ${level}: ${testIP} → ${result} (expected: ${expected})`);
      failed++;
    }
  });

  return { passed, failed };
}

/**
 * Test environment-based anonymization
 */
function testEnvironmentBasedAnonymization() {
  logTest('Testing environment-based anonymization...');
  
  const testIP = '203.91.185.123';
  const environments = ['production', 'staging', 'development'];
  
  let passed = 0;
  let failed = 0;

  environments.forEach(env => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = env;
    
    const result = getAnonymizedIPForLogging(testIP);
    const isEnabled = isIPAnonymizationEnabled();
    
    let expected;
    if (env === 'development') {
      expected = testIP; // No anonymization in development
    } else {
      expected = '203.91.185.xxx'; // Anonymization in production/staging
    }

    if (result === expected) {
      logSuccess(`Environment ${env}: ${testIP} → ${result} (enabled: ${isEnabled})`);
      passed++;
    } else {
      logError(`Environment ${env}: ${testIP} → ${result} (expected: ${expected})`);
      failed++;
    }
    
    process.env.NODE_ENV = originalEnv;
  });

  return { passed, failed };
}

/**
 * Run all tests
 */
function runAllTests() {
  log('🚀 Starting IP Anonymization Tests', 'bright');
  log('', 'reset');

  const results = {
    ipv4: testIPv4Anonymization(),
    ipv6: testIPv6Anonymization(),
    general: testGeneralAnonymization(),
    levels: testAnonymizationLevels(),
    environment: testEnvironmentBasedAnonymization()
  };

  log('', 'reset');
  log('📊 Test Results Summary:', 'bright');
  
  let totalPassed = 0;
  let totalFailed = 0;

  Object.entries(results).forEach(([test, result]) => {
    const { passed, failed } = result;
    totalPassed += passed;
    totalFailed += failed;
    
    log(`${test}: ${passed} passed, ${failed} failed`, 
        failed === 0 ? 'green' : 'red');
  });

  log('', 'reset');
  log(`Total: ${totalPassed} passed, ${totalFailed} failed`, 
      totalFailed === 0 ? 'green' : 'red');

  if (totalFailed === 0) {
    logSuccess('All IP anonymization tests passed!');
  } else {
    logError(`Some tests failed! (${totalFailed} failures)`);
  }

  return totalFailed === 0;
}

// Run the tests
if (require.main === module) {
  const success = runAllTests();
  process.exit(success ? 0 : 1);
}

module.exports = {
  testIPv4Anonymization,
  testIPv6Anonymization,
  testGeneralAnonymization,
  testAnonymizationLevels,
  testEnvironmentBasedAnonymization,
  runAllTests
};
