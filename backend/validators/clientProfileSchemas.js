/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE SCHEMAS - BACKWARD COMPATIBILITY WRAPPER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * This file maintains backward compatibility with existing code
 * All schemas have been moved to modular structure in ./clientProfileSchemas/
 * 
 * @deprecated Use ./clientProfileSchemas/index.js for new code
 * @module validators/clientProfileSchemas
 */

// Re-export from modular structure for backward compatibility
// Explicitly require the index.js file to avoid path resolution issues
const schemas = require('./clientProfileSchemas/index.js');

// Ensure parseByStep is available
if (!schemas.parseByStep) {
	throw new Error('parseByStep function not found in clientProfileSchemas/index.js');
}

module.exports = {
	parseByStep: schemas.parseByStep,
};
