// utils/queryHelpers.js
const mongoose = require('mongoose');

/**
 * Extract pagination options from query parameters
 * @param {Object} query - Request query parameters
 * @returns {Object} Pagination options
 */
const getPaginationOptions = (query = {}) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 10));
  const skip = (page - 1) * limit;

  return { page, limit, skip };
};

/**
 * Build MongoDB filter query from request parameters
 * @param {Object} query - Request query parameters
 * @param {Object} filterConfig - Configuration for filter types
 * @returns {Object} MongoDB filter object
 */
const buildFilterQuery = (query, filterConfig) => {
  const filter = {};

  Object.keys(filterConfig).forEach(field => {
    const value = query[field];
    const type = filterConfig[field];

    if (!value) return;

    switch (type) {
      case 'ObjectId':
        if (mongoose.Types.ObjectId.isValid(value)) {
          filter[field] = new mongoose.Types.ObjectId(value);
        }
        break;

      case 'string':
        if (typeof value === 'string' && value.trim()) {
          filter[field] = { $regex: value.trim(), $options: 'i' };
        }
        break;

      case 'exact':
        filter[field] = value;
        break;

      case 'array':
        if (Array.isArray(value) && value.length > 0) {
          filter[field] = { $in: value };
        } else if (typeof value === 'string' && value.trim()) {
          filter[field] = { $in: [value.trim()] };
        }
        break;

      case 'dateRange':
        if (query.startDate || query.endDate) {
          filter.createdAt = {};
          if (query.startDate) {
            filter.createdAt.$gte = new Date(query.startDate);
          }
          if (query.endDate) {
            const endDate = new Date(query.endDate);
            endDate.setHours(23, 59, 59, 999); // End of day
            filter.createdAt.$lte = endDate;
          }
        }
        break;

      case 'number':
        const numValue = parseFloat(value);
        if (!isNaN(numValue)) {
          filter[field] = numValue;
        }
        break;

      case 'boolean':
        if (value === 'true' || value === true) {
          filter[field] = true;
        } else if (value === 'false' || value === false) {
          filter[field] = false;
        }
        break;

      case 'text':
        // Text search is handled separately in controllers
        break;

      default:
        filter[field] = value;
    }
  });

  return filter;
};

/**
 * Build sort options for MongoDB queries
 * @param {string} sortParam - Sort parameter from query
 * @param {boolean} hasTextSearch - Whether text search is being used
 * @returns {Object} MongoDB sort object
 */
const buildSortOptions = (sortParam, hasTextSearch = false) => {
  const sortMap = {
    'newest': { createdAt: -1 },
    'oldest': { createdAt: 1 },
    'priority': { priority: -1, createdAt: -1 },
    'category': { category: 1, createdAt: -1 },
    'updated': { updatedAt: -1 },
    'status': { status: 1, createdAt: -1 },
    'client': { clientName: 1, createdAt: -1 },
    'alphabetical': { title: 1 }
  };
  
  if (hasTextSearch) {
    return { 
      score: { $meta: 'textScore' }, 
      ...(sortMap[sortParam] || { createdAt: -1 }) 
    };
  }
  
  return sortMap[sortParam] || { createdAt: -1 };
};

/**
 * Validate date range parameters
 * @param {string} startDate - Start date string
 * @param {string} endDate - End date string
 * @returns {Object} Validation result
 */
const validateDateRange = (startDate, endDate) => {
  const errors = [];
  
  if (startDate && !isValidDate(startDate)) {
    errors.push('Invalid start date format');
  }
  
  if (endDate && !isValidDate(endDate)) {
    errors.push('Invalid end date format');
  }
  
  if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
    errors.push('Start date must be before end date');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
};

/**
 * Check if a string is a valid date
 * @param {string} dateString - Date string to validate
 * @returns {boolean} True if valid date
 */
const isValidDate = (dateString) => {
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date);
};

/**
 * Sanitize and prepare search terms for MongoDB text search
 * @param {string} searchTerm - Raw search term
 * @returns {string} Sanitized search term
 */
const prepareSearchTerm = (searchTerm) => {
  if (!searchTerm || typeof searchTerm !== 'string') {
    return '';
  }
  
  // Remove special MongoDB text search operators and sanitize
  return searchTerm
    .trim()
    .replace(/['"\\]/g, '') // Remove quotes and backslashes
    .replace(/\s+/g, ' ') // Normalize whitespace
    .substring(0, 100); // Limit length
};

/**
 * Build aggregation pipeline for analytics
 * @param {Object} baseFilter - Base filter for the pipeline
 * @param {Array} additionalStages - Additional pipeline stages
 * @returns {Array} Aggregation pipeline
 */
const buildAnalyticsPipeline = (baseFilter = {}, additionalStages = []) => {
  const basePipeline = [
    { $match: baseFilter },
    ...additionalStages
  ];
  
  return basePipeline;
};

/**
 * Format error response for validation errors
 * @param {Array} errors - Array of validation errors
 * @returns {Object} Formatted error response
 */
const formatValidationErrors = (errors) => {
  return errors.map(error => ({
    field: error.path || error.param,
    message: error.msg,
    value: error.value
  }));
};

/**
 * Check if user has permission to access resource
 * @param {Object} user - User object
 * @param {Object} resource - Resource object
 * @param {string} action - Action being performed
 * @returns {boolean} True if user has permission
 */
const checkPermission = (user, resource, action = 'read') => {
  // Admin has all permissions
  if (user.role === 'admin') {
    return true;
  }
  
  // Owner has all permissions on their resources
  if (resource.workerId && resource.workerId.toString() === user.id) {
    return true;
  }
  
  // Check if resource is shared with user
  if (resource.sharedWith && Array.isArray(resource.sharedWith)) {
    const sharedEntry = resource.sharedWith.find(
      share => share.userId.toString() === user.id
    );
    
    if (sharedEntry && sharedEntry.permissions) {
      switch (action) {
        case 'read':
          return sharedEntry.permissions.read === true;
        case 'edit':
          return sharedEntry.permissions.edit === true;
        case 'share':
          return sharedEntry.permissions.share === true;
        default:
          return false;
      }
    }
  }
  
  return false;
};

/**
 * Generate aggregation stages for population
 * @param {Array} populateFields - Fields to populate
 * @returns {Array} Aggregation lookup stages
 */
const generatePopulationStages = (populateFields) => {
  const stages = [];
  
  populateFields.forEach(field => {
    const { path, from, select, as } = field;
    
    const lookupStage = {
      $lookup: {
        from,
        localField: path,
        foreignField: '_id',
        as: as || path,
      }
    };
    
    if (select) {
      lookupStage.$lookup.pipeline = [
        { $project: select }
      ];
    }
    
    stages.push(lookupStage);
  });
  
  return stages;
};

module.exports = {
  getPaginationOptions,
  buildFilterQuery,
  buildSortOptions,
  validateDateRange,
  isValidDate,
  prepareSearchTerm,
  buildAnalyticsPipeline,
  formatValidationErrors,
  checkPermission,
  generatePopulationStages
};