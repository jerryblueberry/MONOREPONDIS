/**
 * IP Anonymization Utility
 * Provides GDPR-compliant IP address anonymization for logging and privacy protection
 * Following industry best practices for data privacy
 */

/**
 * Anonymize IPv4 address by removing the last octet
 * @param {string} ip - IPv4 address (e.g., "203.91.185.123")
 * @returns {string} Anonymized IPv4 address (e.g., "203.91.185.xxx")
 */
function anonymizeIPv4(ip) {
  if (!ip || typeof ip !== 'string') {
    return 'unknown';
  }

  // Handle IPv4 addresses
  const ipv4Regex = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/;
  const match = ip.match(ipv4Regex);
  
  if (match) {
    return `${match[1]}.xxx`;
  }

  // If it doesn't match IPv4 pattern, return as is (might be IPv6 or other format)
  return ip;
}

/**
 * Anonymize IPv6 address by removing the last segment
 * @param {string} ip - IPv6 address
 * @returns {string} Anonymized IPv6 address
 */
function anonymizeIPv6(ip) {
  if (!ip || typeof ip !== 'string') {
    return 'unknown';
  }

  // Handle IPv6 addresses
  const ipv6Regex = /^([0-9a-fA-F:]+):[0-9a-fA-F:]+$/;
  const match = ip.match(ipv6Regex);
  
  if (match) {
    return `${match[1]}:xxxx`;
  }

  // If it doesn't match IPv6 pattern, return as is
  return ip;
}

/**
 * Anonymize any IP address (IPv4 or IPv6)
 * @param {string} ip - IP address to anonymize
 * @returns {string} Anonymized IP address
 */
function anonymizeIP(ip) {
  if (!ip || typeof ip !== 'string') {
    return 'unknown';
  }

  // Check if it's an IPv4 address
  if (ip.includes('.')) {
    return anonymizeIPv4(ip);
  }
  
  // Check if it's an IPv6 address
  if (ip.includes(':')) {
    return anonymizeIPv6(ip);
  }

  // If it's neither IPv4 nor IPv6, return as is
  return ip;
}

/**
 * Anonymize IP address with configurable level of anonymization
 * @param {string} ip - IP address to anonymize
 * @param {string} level - Level of anonymization: 'full', 'partial', 'none'
 * @returns {string} Anonymized IP address
 */
function anonymizeIPWithLevel(ip, level = 'partial') {
  if (!ip || typeof ip !== 'string') {
    return 'unknown';
  }

  switch (level) {
    case 'full':
      // Full anonymization - return generic identifier
      return 'anonymized';
    
    case 'partial':
      // Partial anonymization - remove last octet/segment
      return anonymizeIP(ip);
    
    case 'none':
      // No anonymization - return original IP
      return ip;
    
    default:
      // Default to partial anonymization
      return anonymizeIP(ip);
  }
}

/**
 * Check if IP anonymization is enabled based on environment
 * @returns {boolean} Whether IP anonymization should be used
 */
function isIPAnonymizationEnabled() {
  // Enable anonymization in production and staging
  return process.env.NODE_ENV === 'production' || 
         process.env.NODE_ENV === 'staging' ||
         process.env.ENABLE_IP_ANONYMIZATION === 'true';
}

/**
 * Get anonymized IP for logging purposes
 * @param {string} ip - Original IP address
 * @returns {string} Anonymized IP address if enabled, otherwise original
 */
function getAnonymizedIPForLogging(ip) {
  if (isIPAnonymizationEnabled()) {
    return anonymizeIP(ip);
  }
  return ip;
}

/**
 * Anonymize IP addresses in request object for logging
 * @param {Object} req - Express request object
 * @returns {Object} Request object with anonymized IP
 */
function anonymizeRequestIP(req) {
  if (!req) return req;

  const anonymizedReq = { ...req };
  
  // Anonymize various IP fields
  if (req.ip) {
    anonymizedReq.ip = getAnonymizedIPForLogging(req.ip);
  }
  
  if (req.connection && req.connection.remoteAddress) {
    anonymizedReq.connection = {
      ...req.connection,
      remoteAddress: getAnonymizedIPForLogging(req.connection.remoteAddress)
    };
  }
  
  if (req.socket && req.socket.remoteAddress) {
    anonymizedReq.socket = {
      ...req.socket,
      remoteAddress: getAnonymizedIPForLogging(req.socket.remoteAddress)
    };
  }

  return anonymizedReq;
}

module.exports = {
  anonymizeIP,
  anonymizeIPv4,
  anonymizeIPv6,
  anonymizeIPWithLevel,
  isIPAnonymizationEnabled,
  getAnonymizedIPForLogging,
  anonymizeRequestIP
};
