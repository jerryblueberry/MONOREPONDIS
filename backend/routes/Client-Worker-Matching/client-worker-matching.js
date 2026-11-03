/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT-WORKER MATCHING ROUTES
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready MVP routes for worker discovery and matching
 * 
 * Routes:
 * - GET  /api/client/matching/workers        - Get all workers with filters
 * - GET  /api/client/matching/workers/:id    - Get single worker
 * - GET  /api/client/matching/stats          - Get matching statistics
 * 
 * Security:
 * - All routes require authentication
 * - All routes restricted to client role
 * - No sensitive worker data exposed
 * 
 * @module routes/client-worker-matching
 */

const express = require('express');
const router = express.Router();
const authMiddleware = require('../../middlewares/authMiddleware');
const matchingController = require('../../controllers/Job-Matching-Controllers/client-worker-matching');

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE - All routes require authentication and client role
// ═══════════════════════════════════════════════════════════════════════════════

router.use(authMiddleware.protect);
router.use(authMiddleware.restrictTo('client'));

// ═══════════════════════════════════════════════════════════════════════════════
// ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * @route   GET /api/client/matching/workers
 * @desc    Get all verified workers with filters and pagination
 * @access  Private (Client only)
 * 
 * Query Parameters:
 * - page: Page number (default: 1)
 * - limit: Results per page (default: 20, max: 50)
 * - search: Text search in biography/skills
 * - skills: Comma-separated skill tags
 * - location: Suburb/location filter
 * - minRating: Minimum rating (0-5)
 * - maxHourlyRate: Maximum hourly rate
 * - sortBy: relevance | rating | rate | newest (default: relevance)
 * - sortOrder: asc | desc (default: desc)
 * 
 * Example:
 * GET /api/client/matching/workers?skills=personal+care&minRating=4&page=1&limit=20
 */
router.get('/workers', matchingController.getWorkers);

/**
 * @route   GET /api/client/matching/workers/:workerId
 * @desc    Get single worker details with match score
 * @access  Private (Client only)
 * 
 * Example:
 * GET /api/client/matching/workers/507f1f77bcf86cd799439011
 */
router.get('/workers/:workerId', matchingController.getWorkerById);

/**
 * @route   GET /api/client/matching/stats
 * @desc    Get matching statistics and available filters
 * @access  Private (Client only)
 * 
 * Response includes:
 * - Total verified workers
 * - High-rated workers count
 * - Available skills with counts
 * - Average matching time
 */
router.get('/stats', matchingController.getMatchingStats);

/**
 * @route   GET /api/client/matching/skills
 * @desc    Get popular/unique skills for autocomplete
 * @access  Private (Client only)
 * 
 * Query Parameters:
 * - limit: Maximum skills to return (default: 50)
 * - minCount: Minimum worker count per skill (default: 1)
 * 
 * Response includes:
 * - skills: Array with skill names and counts
 * - skillNames: Simple array for autocomplete
 * - metadata: Total unique skills, limits
 * 
 * Example:
 * GET /api/client/matching/skills?limit=20&minCount=2
 */
router.get('/skills', matchingController.getPopularSkills);

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORT
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = router;
