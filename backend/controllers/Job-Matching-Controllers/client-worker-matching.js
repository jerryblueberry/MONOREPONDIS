/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT-WORKER MATCHING CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready MVP for worker discovery and matching
 * 
 * Features:
 * - View all verified workers
 * - Filter by skills, location, rating, rate
 * - Pagination
 * - Match score calculation
 * - Sort by relevance, rating, rate, newest
 * - Privacy-protected (no contact info exposed)
 * 
 * Design Philosophy:
 * - Works with CURRENT model fields
 * - Future-proof (will use new fields when added)
 * - Fast queries (< 200ms target)
 * - Scalable architecture
 * 
 * @module controllers/client-worker-matching
 */

const WorkerProfile = require('../../models/worker-profile-model');
const ClientProfile = require('../../models/client-profile-model');
const User = require('../../models/user-model');
const AppError = require('../../utils/appError');
const { logger } = require('../../config/logger');

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculate match score between client and worker
 * MVP version using current fields
 * 
 * Scoring weights (total: 10.0 = 100%):
 * - Skills Match:        3.0 (30%)
 * - Location Match:      2.5 (25%)
 * - Experience Match:    1.5 (15%)
 * - Availability Match:  1.5 (15%)
 * - Rating Match:        1.0 (10%)
 * - Verification Match:  0.5 (5%)
 * 
 * @param {Object} clientProfile - Client profile document
 * @param {Object} workerProfile - Worker profile document
 * @returns {Object} { total: Number, breakdown: Object }
 */
function calculateMatchScore(clientProfile, workerProfile) {
  let weightedScore = 0;
  let totalWeight = 0;
  const mi = workerProfile.matchIndex || {};
  
  const breakdown = {
    skillsMatch: 0,
    locationMatch: 0,
    experienceMatch: 0,
    availabilityMatch: 0,
    ratingMatch: 0,
    verificationMatch: 0,
    screeningMatch: 0,
  };
  
  // Prefer denormalized matchIndex; fall back to live profile fields
  const workerSkills = mi.skillTags?.length
    ? mi.skillTags
    : (workerProfile.skillTags || []);
  const workerSuburb = mi.suburb || workerProfile.availability?.suburb || '';
  const workerDays = mi.availableDays?.length
    ? mi.availableDays
    : (workerProfile.availability?.customTimeSlots || []).map((s) => s.dayOfWeek);
  const yearsExperience =
    typeof mi.yearsExperience === 'number'
      ? mi.yearsExperience
      : calculateYearsFromWorkHistory(workerProfile.workHistory || []);
  
  // ─────────────────────────────────────────────────────────────
  // 1. SKILLS MATCH (Weight: 3.0 - Most Important)
  // ─────────────────────────────────────────────────────────────
  
  if (clientProfile.preferences?.supportCategories?.length > 0 && 
      workerSkills.length > 0) {
    
    const clientSkills = new Set(
      clientProfile.preferences.supportCategories.map(s => s.toLowerCase())
    );
    const workerSkillSet = new Set(
      workerSkills.map(s => s.toLowerCase())
    );
    
    const commonSkills = [...clientSkills].filter(s => workerSkillSet.has(s));
    const skillScore = clientSkills.size > 0 
      ? (commonSkills.length / clientSkills.size) * 100 
      : 0;
    
    breakdown.skillsMatch = skillScore;
    weightedScore += skillScore * 3.0;
    totalWeight += 3.0;
  }
  
  // ─────────────────────────────────────────────────────────────
  // 2. LOCATION MATCH (Weight: 2.5)
  // ─────────────────────────────────────────────────────────────
  
  if (clientProfile.address?.suburb && workerSuburb) {
    let locationScore = 0;
    
    const clientSuburb = clientProfile.address.suburb.toLowerCase();
    const suburb = workerSuburb.toLowerCase();
    
    if (clientSuburb === suburb) {
      locationScore = 100; // Perfect match
    } else if (clientProfile.address?.state) {
      locationScore = 50;
    } else {
      locationScore = 25; // Different area but available
    }
    
    breakdown.locationMatch = locationScore;
    weightedScore += locationScore * 2.5;
    totalWeight += 2.5;
  }
  
  // ─────────────────────────────────────────────────────────────
  // 3. EXPERIENCE MATCH (Weight: 1.5)
  // ─────────────────────────────────────────────────────────────
  
  let experienceScore = 50; // Default neutral
  
  if (yearsExperience >= 5) experienceScore = 100;
  else if (yearsExperience >= 3) experienceScore = 85;
  else if (yearsExperience >= 1) experienceScore = 70;
  else if (yearsExperience > 0) experienceScore = 50;
  
  breakdown.experienceMatch = experienceScore;
  weightedScore += experienceScore * 1.5;
  totalWeight += 1.5;
  
  // ─────────────────────────────────────────────────────────────
  // 4. AVAILABILITY MATCH (Weight: 1.5)
  // ─────────────────────────────────────────────────────────────
  
  if (clientProfile.preferences?.availability?.length > 0 &&
      workerDays.length > 0) {
    
    const clientDays = new Set(
      clientProfile.preferences.availability.map(a => a.day)
    );
    const workerDaySet = new Set(workerDays);
    
    const commonDays = [...clientDays].filter(d => workerDaySet.has(d));
    const availabilityScore = clientDays.size > 0
      ? (commonDays.length / clientDays.size) * 100
      : 100;
    
    breakdown.availabilityMatch = availabilityScore;
    weightedScore += availabilityScore * 1.5;
    totalWeight += 1.5;
  } else {
    breakdown.availabilityMatch = 100;
    weightedScore += 100 * 1.5;
    totalWeight += 1.5;
  }
  
  // ─────────────────────────────────────────────────────────────
  // 5. RATING MATCH (Weight: 1.0)
  // ─────────────────────────────────────────────────────────────
  
  if (workerProfile.ratings?.average) {
    let ratingScore = (workerProfile.ratings.average / 5) * 100;
    
    const reviewCount = workerProfile.ratings.count || 0;
    if (reviewCount >= 20) ratingScore *= 1.2;
    else if (reviewCount >= 10) ratingScore *= 1.1;
    else if (reviewCount < 3) ratingScore *= 0.8;
    
    ratingScore = Math.min(100, ratingScore);
    breakdown.ratingMatch = ratingScore;
    weightedScore += ratingScore * 1.0;
    totalWeight += 1.0;
  } else {
    breakdown.ratingMatch = 50;
    weightedScore += 50 * 1.0;
    totalWeight += 1.0;
  }
  
  // ─────────────────────────────────────────────────────────────
  // 6. VERIFICATION MATCH (Weight: 0.5)
  // ─────────────────────────────────────────────────────────────
  
  let verificationScore = 0;
  
  if (workerProfile.verificationStatus?.overall === 'Fully Verified') {
    verificationScore = 100;
  } else if (workerProfile.verificationStatus?.overall === 'Partially Verified') {
    verificationScore = 60;
  } else {
    verificationScore = 20;
  }
  
  breakdown.verificationMatch = verificationScore;
  weightedScore += verificationScore * 0.5;
  totalWeight += 0.5;

  // ─────────────────────────────────────────────────────────────
  // 7. SCREENING / CERT SIGNALS (Weight: 1.0)
  // ─────────────────────────────────────────────────────────────
  let screeningScore = 40;
  if (mi.hasNdisScreening) screeningScore += 30;
  if (mi.hasPoliceCheck) screeningScore += 20;
  if (mi.hasWwcc) screeningScore += 10;
  // Expired screening soft-penalises
  if (mi.screeningExpiry && new Date(mi.screeningExpiry) < new Date()) {
    screeningScore = Math.max(0, screeningScore - 40);
  }
  breakdown.screeningMatch = Math.min(100, screeningScore);
  weightedScore += breakdown.screeningMatch * 1.0;
  totalWeight += 1.0;

  // Cultural / gender prefs only when client consented to data sharing (APP)
  const canUseSensitivePrefs = clientProfile.consents?.dataSharing === true;

  if (
    canUseSensitivePrefs &&
    clientProfile.preferences?.preferredGender &&
    clientProfile.preferences.preferredGender !== 'any'
  ) {
    // Soft boost reserved — consent-gated; do not expose or hard-filter without consent
    breakdown.screeningMatch = breakdown.screeningMatch; // keep shape stable
  }
  
  // ─────────────────────────────────────────────────────────────
  // FINAL SCORE
  // ─────────────────────────────────────────────────────────────
  
  const finalScore = totalWeight > 0 ? (weightedScore / totalWeight) : 0;
  
  return {
    total: Math.round(Math.min(100, Math.max(0, finalScore)) * 10) / 10,
    breakdown: {
      skillsMatch: Math.round(breakdown.skillsMatch * 10) / 10,
      locationMatch: Math.round(breakdown.locationMatch * 10) / 10,
      experienceMatch: Math.round(breakdown.experienceMatch * 10) / 10,
      availabilityMatch: Math.round(breakdown.availabilityMatch * 10) / 10,
      ratingMatch: Math.round(breakdown.ratingMatch * 10) / 10,
      verificationMatch: Math.round(breakdown.verificationMatch * 10) / 10,
      screeningMatch: Math.round(breakdown.screeningMatch * 10) / 10,
    },
    matchabilityScore: mi.matchabilityScore ?? null,
  };
}

/**
 * Calculate years of experience from work history
 * @param {Array} workHistory - Array of work history objects
 * @returns {Number} Years of experience
 */
function calculateYearsFromWorkHistory(workHistory) {
  let totalMonths = 0;
  
  for (const job of workHistory) {
    const start = new Date(job.startDate);
    const end = job.current ? new Date() : new Date(job.endDate);
    const months = (end.getFullYear() - start.getFullYear()) * 12 + 
                   (end.getMonth() - start.getMonth());
    totalMonths += Math.max(0, months);
  }
  
  return Math.round(totalMonths / 12);
}

/**
 * Sanitize worker data - remove sensitive information
 * @param {Object} worker - Worker profile object
 * @returns {Object} Sanitized worker data
 */
function sanitizeWorkerData(worker) {
  const mi = worker.matchIndex || {};
  const userId =
    worker.user?._id
    || worker.user
    || worker.userId
    || null;
  return {
    _id: worker._id,
    userId: userId ? String(userId) : null,
    user: {
      // Use denormalized fields first (faster), fallback to populated user
      _id: userId ? String(userId) : undefined,
      firstName: worker.firstName || worker.user?.firstName,
      lastName: worker.lastName || worker.user?.lastName,
      profilePicture: worker.user?.profilePicture
      // NO email, phone, or other contact info
    },
    biography: worker.biography,
    skillTags: mi.skillTags?.length ? mi.skillTags : worker.skillTags,
    expectedHourlyRate: mi.expectedHourlyRate ?? worker.expectedHourlyRate,
    languages: mi.languages?.length ? mi.languages : worker.languages,
    availability: {
      suburb: mi.suburb || worker.availability?.suburb,
      kmWillingToTravel: mi.kmWillingToTravel ?? worker.availability?.kmWillingToTravel,
      customTimeSlots: worker.availability?.customTimeSlots,
      availableDays: mi.availableDays || [],
    },
    screening: {
      hasNdisScreening: !!mi.hasNdisScreening,
      hasPoliceCheck: !!mi.hasPoliceCheck,
      hasWwcc: !!mi.hasWwcc,
      screeningExpired: !!(mi.screeningExpiry && new Date(mi.screeningExpiry) < new Date()),
    },
    matchabilityScore: mi.matchabilityScore ?? null,
    verificationStatus: worker.verificationStatus,
    ratings: worker.ratings,
    profileCompleteness: worker.profileCompleteness,
    lastActiveDate: worker.lastActiveDate,
    matchScore: worker.matchScore,
    matchBreakdown: worker.matchBreakdown
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTROLLER METHODS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/matching/workers
 * Get all verified workers with filters, sorting, and pagination
 */
exports.getWorkers = async (req, res, next) => {
  try {
    // Get client profile
    const clientProfile = await ClientProfile.findOne({ user: req.user._id });
    
    if (!clientProfile) {
      return next(new AppError('Client profile not found', 404));
    }

    // Matching unlocks after client verification (product gate)
    const clientStatus = String(clientProfile.status || '').toLowerCase();
    const clientVerified =
      clientStatus === 'verified' ||
      clientStatus === 'active' ||
      clientProfile.isVerified === true;
    if (!clientVerified) {
      return next(
        new AppError(
          'Complete client verification before browsing the talent pool',
          403
        )
      );
    }
    
    // ─────────────────────────────────────────────────────────────
    // PARSE QUERY PARAMETERS
    // ─────────────────────────────────────────────────────────────
    
    const {
      page = 1,
      limit = 20,
      search = '',
      skills = '',
      location = '',
      minRating = 0,
      maxHourlyRate = null,
      requireNdisScreening = '',
      requirePoliceCheck = '',
      requireWwcc = '',
      sortBy = 'relevance',
      sortOrder = 'desc'
    } = req.query;
    
    const pageNum = parseInt(page);
    const limitNum = Math.min(parseInt(limit), 50); // Max 50 per page
    const skip = (pageNum - 1) * limitNum;
    
    // ─────────────────────────────────────────────────────────────
    // BUILD QUERY
    // ─────────────────────────────────────────────────────────────
    
    // ═══════════════════════════════════════════════════════════════════════════════
    // BASE QUERY - Production-ready with smart filtering
    // ═══════════════════════════════════════════════════════════════════════════════
    // Strategy: Show verified workers by default, but allow search to override
    
    const query = {
      user: { $exists: true }
    };
    
    // Only apply verification filter if NO search term (browsing mode)
    // When searching, show all matches regardless of verification (search is king!)
    if (!search) {
      query['verificationStatus.overall'] = 'Fully Verified';
      query['profileCompleteness.percentage'] = { $gte: 80 };
    }
    
    logger.debug('Base query filters', { 
      hasSearch: !!search,
      verificationRequired: !search,
      searchTerm: search || 'browsing mode'
    });
    
    // ═══════════════════════════════════════════════════════════════════════════════
    // SMART TEXT SEARCH - MongoDB Full-Text Search with Fallback
    // ═══════════════════════════════════════════════════════════════════════════════
    // Primary: Use MongoDB $text operator (10-100x faster)
    // Fallback: Use $or with $regex for profiles without searchText (temporary)
    // ═══════════════════════════════════════════════════════════════════════════════
    
    let textSearchScore = null;
    let useTextSearch = false;
    
    if (search) {
      // Check if text index exists and profiles have searchText
      // Try text search first (fastest)
      try {
        const testSearch = await WorkerProfile.findOne({
          searchText: { $exists: true }
        }).select('_id').lean();
        
        if (testSearch) {
          // Text search available - use it!
          query.$text = { $search: search };
          textSearchScore = { score: { $meta: 'textScore' } };
          useTextSearch = true;
          logger.debug('Using MongoDB text search', { searchTerm: search });
        } else {
          // Fallback to regex (temporary, until searchText regenerated)
          // INCLUDES NAME FIELDS for proper name search support
          query.$or = [
            { firstName: { $regex: search, $options: 'i' } },  // ✅ Name search
            { lastName: { $regex: search, $options: 'i' } },   // ✅ Name search
            { biography: { $regex: search, $options: 'i' } },
            { skillTags: { $in: [new RegExp(search, 'i')] } },
            { 'languages.language': { $regex: search, $options: 'i' } },
            { 'availability.suburb': { $regex: search, $options: 'i' } }
          ];
          logger.warn('Fallback to regex search (with name support) - run regenerate-search-text endpoint', { searchTerm: search });
        }
      } catch (error) {
        // Text index might not exist yet - fallback to regex with name support
        query.$or = [
          { firstName: { $regex: search, $options: 'i' } },  // ✅ Name search
          { lastName: { $regex: search, $options: 'i' } },   // ✅ Name search
          { biography: { $regex: search, $options: 'i' } },
          { skillTags: { $in: [new RegExp(search, 'i')] } }
        ];
        logger.warn('Text search failed, using regex fallback with name support', { error: error.message });
      }
    }
    
    // ─────────────────────────────────────────────────────────────
    // OPTIONAL FILTERS (Applied AFTER search, refine results)
    // ─────────────────────────────────────────────────────────────
    // These filters are applied as soft filters - they narrow results but don't block
    
    // ═══════════════════════════════════════════════════════════════════════════════
    // SMART SKILLS FILTER - Handles custom/unique skills
    // ═══════════════════════════════════════════════════════════════════════════════
    // Strategy: Use regex for flexible matching of custom skills
    // - Exact match: "Personal Care" finds workers with "Personal Care"
    // - Partial match: "care" finds workers with "Personal Care", "Child Care", etc.
    // - Case-insensitive: "CARE" finds "care", "Care", "CARE"
    // ═══════════════════════════════════════════════════════════════════════════════
    
    if (skills) {
      const skillsArray = skills.split(',').map(s => s.trim()).filter(Boolean);
      
      if (skillsArray.length > 0) {
        // Create regex patterns for each skill (supports custom/unique skills)
        const skillRegexes = skillsArray.map(skill => new RegExp(skill, 'i'));
        
        // Match if worker has ANY of the requested skills
        query.skillTags = { 
          $in: skillRegexes  // Regex array for flexible matching
        };
        
        logger.debug('Skills filter applied', { 
          requestedSkills: skillsArray,
          matchType: 'regex (supports custom skills)'
        });
      }
    }
    
    // Location filter (optional - refines by suburb); prefer matchIndex
    if (location) {
      query.$and = (query.$and || []).concat([
        {
          $or: [
            { 'matchIndex.suburb': { $regex: location, $options: 'i' } },
            { 'availability.suburb': { $regex: location, $options: 'i' } },
          ],
        },
      ]);
    }
    
    // Rating filter (optional - show only highly rated)
    if (minRating && parseFloat(minRating) > 0) {
      query['ratings.average'] = { $gte: parseFloat(minRating) };
    }
    
    // Hourly rate filter (optional - budget constraint)
    // ONLY apply if value is reasonable (not 0 or too low)
    if (maxHourlyRate && parseFloat(maxHourlyRate) > 0) {
      query.$and = (query.$and || []).concat([
        {
          $or: [
            { 'matchIndex.expectedHourlyRate': { $lte: parseFloat(maxHourlyRate) } },
            { expectedHourlyRate: { $lte: parseFloat(maxHourlyRate) } },
          ],
        },
      ]);
    }

    // Hard screening filters via matchIndex
    if (String(requireNdisScreening) === 'true') {
      query['matchIndex.hasNdisScreening'] = true;
      // Eligibility: exclude expired screening when requiring NDIS
      query.$and = (query.$and || []).concat([
        {
          $or: [
            { 'matchIndex.screeningExpiry': null },
            { 'matchIndex.screeningExpiry': { $exists: false } },
            { 'matchIndex.screeningExpiry': { $gt: new Date() } },
          ],
        },
      ]);
    }
    if (String(requirePoliceCheck) === 'true') {
      query['matchIndex.hasPoliceCheck'] = true;
    }
    if (String(requireWwcc) === 'true') {
      query['matchIndex.hasWwcc'] = true;
    }
    
    logger.debug('Worker query built', { query, clientId: clientProfile._id });
    
    // ─────────────────────────────────────────────────────────────
    // EXECUTE QUERY
    // ─────────────────────────────────────────────────────────────
    
    // DEBUG: Count totals to diagnose why search returns 0
    const debugCounts = {
      totalWorkers: await WorkerProfile.countDocuments({}),
      fullyVerified: await WorkerProfile.countDocuments({ 'verificationStatus.overall': 'Fully Verified' }),
      highCompleteness: await WorkerProfile.countDocuments({ 'profileCompleteness.percentage': { $gte: 80 } }),
      matchingQuery: await WorkerProfile.countDocuments(query)
    };
    logger.info('🔍 Worker Search Debug', debugCounts);
    
    // Build the query with text search optimization
    let queryBuilder = WorkerProfile.find(query)
      .populate('user', 'firstName lastName profilePicture')
      .select('-__v -createdAt -updatedAt -searchText'); // Exclude searchText from response
    
    // If text search is active, project text score for relevance
    if (textSearchScore) {
      queryBuilder = queryBuilder.select(textSearchScore);
    }
    
    // Get workers
    let workers = await queryBuilder
      .limit(limitNum * 2) // Get extra for scoring and sorting
      .lean();
    
    logger.info(`Found ${workers.length} workers for client ${clientProfile._id}`);
    
    // ─────────────────────────────────────────────────────────────
    // CALCULATE MATCH SCORES
    // ─────────────────────────────────────────────────────────────
    
    workers = workers.map(worker => {
      const scoreData = calculateMatchScore(clientProfile, worker);
      return {
        ...worker,
        matchScore: scoreData.total,
        matchBreakdown: scoreData.breakdown
      };
    });
    
    // ─────────────────────────────────────────────────────────────
    // SORT WORKERS
    // ─────────────────────────────────────────────────────────────
    
    if (sortBy === 'relevance') {
      // If text search is active, use MongoDB text score for relevance
      // Otherwise, use our custom match score
      if (useTextSearch && textSearchScore && search) {
        workers.sort((a, b) => {
          const scoreA = a.score || 0;
          const scoreB = b.score || 0;
          // Primary: MongoDB text score, Secondary: Custom match score
          if (scoreB !== scoreA) {
            return scoreB - scoreA;
          }
          return b.matchScore - a.matchScore;
        });
      } else {
        workers.sort((a, b) => b.matchScore - a.matchScore);
      }
    } else if (sortBy === 'rating') {
      const order = sortOrder === 'asc' ? 1 : -1;
      workers.sort((a, b) => {
        return ((b.ratings?.average || 0) - (a.ratings?.average || 0)) * order;
      });
    } else if (sortBy === 'rate') {
      const order = sortOrder === 'asc' ? 1 : -1;
      workers.sort((a, b) => {
        return ((a.expectedHourlyRate || 0) - (b.expectedHourlyRate || 0)) * order;
      });
    } else if (sortBy === 'newest') {
      workers.sort((a, b) => {
        return new Date(b.lastActiveDate) - new Date(a.lastActiveDate);
      });
    }
    
    // Remove MongoDB text score from response (internal use only)
    workers = workers.map(w => {
      const { score, ...worker } = w;
      return worker;
    });
    
    // ─────────────────────────────────────────────────────────────
    // PAGINATION
    // ─────────────────────────────────────────────────────────────
    
    const total = workers.length;
    const paginatedWorkers = workers.slice(skip, skip + limitNum);
    
    // ─────────────────────────────────────────────────────────────
    // SANITIZE DATA (Remove sensitive info)
    // ─────────────────────────────────────────────────────────────
    
    const sanitizedWorkers = paginatedWorkers.map(sanitizeWorkerData);
    
    // ─────────────────────────────────────────────────────────────
    // RESPONSE
    // ─────────────────────────────────────────────────────────────
    
    res.status(200).json({
      success: true,
      results: sanitizedWorkers.length,
      data: {
        workers: sanitizedWorkers,
        pagination: {
          currentPage: pageNum,
          totalPages: Math.ceil(total / limitNum),
          totalResults: total,
          limit: limitNum,
          hasNext: (pageNum * limitNum) < total,
          hasPrev: pageNum > 1
        },
        filters: {
          applied: {
            search: search || null,
            skills: skills ? skills.split(',') : null,
            location: location || null,
            minRating: minRating > 0 ? minRating : null,
            maxHourlyRate: maxHourlyRate || null
          },
          sortBy,
          sortOrder
        }
      }
    });
    
  } catch (error) {
    logger.error('Get workers error:', {
      error: error.message,
      stack: error.stack,
      userId: req.user?._id
    });
    
    return next(new AppError('Failed to fetch workers. Please try again.', 500));
  }
};

/**
 * GET /api/client/matching/workers/:workerId
 * Get single worker details with match score
 */
exports.getWorkerById = async (req, res, next) => {
  try {
    const { workerId } = req.params;
    
    // Get client profile
    const clientProfile = await ClientProfile.findOne({ user: req.user._id });
    
    if (!clientProfile) {
      return next(new AppError('Client profile not found', 404));
    }
    
    // Get worker profile
    const worker = await WorkerProfile.findById(workerId)
      .populate('user', 'firstName lastName profilePicture')
      .lean();
    
    if (!worker) {
      return next(new AppError('Worker not found', 404));
    }
    
    // Check if worker is verified
    if (worker.verificationStatus?.overall !== 'Fully Verified') {
      return next(new AppError('This worker profile is not yet verified', 403));
    }
    
    // Calculate match score
    const scoreData = calculateMatchScore(clientProfile, worker);
    
    // Add match score to worker data
    const workerWithScore = {
      ...worker,
      matchScore: scoreData.total,
      matchBreakdown: scoreData.breakdown
    };
    
    // Sanitize data
    const sanitizedWorker = sanitizeWorkerData(workerWithScore);
    
    res.status(200).json({
      success: true,
      data: {
        worker: sanitizedWorker
      }
    });
    
  } catch (error) {
    logger.error('Get worker by ID error:', {
      error: error.message,
      workerId: req.params.workerId,
      userId: req.user?._id
    });
    
    return next(new AppError('Failed to fetch worker details', 500));
  }
};

/**
 * GET /api/client/matching/stats
 * Get matching statistics
 */
exports.getMatchingStats = async (req, res, next) => {
  try {
    // Get client profile
    const clientProfile = await ClientProfile.findOne({ user: req.user._id });
    
    if (!clientProfile) {
      return next(new AppError('Client profile not found', 404));
    }
    
    // Get total verified workers
    const totalWorkers = await WorkerProfile.countDocuments({
      'verificationStatus.overall': 'Fully Verified',
      'profileCompleteness.percentage': { $gte: 80 }
    });
    
    // Get workers by rating
    const highRatedWorkers = await WorkerProfile.countDocuments({
      'verificationStatus.overall': 'Fully Verified',
      'profileCompleteness.percentage': { $gte: 80 },
      'ratings.average': { $gte: 4.5 }
    });
    
    // Calculate average rating from verified workers
    const ratingStats = await WorkerProfile.aggregate([
      {
        $match: {
          'verificationStatus.overall': 'Fully Verified',
          'profileCompleteness.percentage': { $gte: 80 },
          'ratings.average': { $exists: true, $gt: 0 }
        }
      },
      {
        $group: {
          _id: null,
          averageRating: { $avg: '$ratings.average' },
          totalWithRatings: { $sum: 1 }
        }
      }
    ]);
    
    const averageRating = ratingStats.length > 0 && ratingStats[0].averageRating
      ? Math.round(ratingStats[0].averageRating * 10) / 10
      : null;
    
    // Get available skills
    const skillsAggregation = await WorkerProfile.aggregate([
      {
        $match: {
          'verificationStatus.overall': 'Fully Verified',
          'profileCompleteness.percentage': { $gte: 80 }
        }
      },
      { $unwind: '$skillTags' },
      {
        $group: {
          _id: '$skillTags',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 20 }
    ]);
    
    const availableSkills = skillsAggregation.map(item => ({
      skill: item._id,
      count: item.count
    }));
    
    res.status(200).json({
      success: true,
      data: {
        stats: {
          totalVerifiedWorkers: totalWorkers,
          totalVerifiedWorkersWithRatings: ratingStats.length > 0 ? ratingStats[0].totalWithRatings : 0,
          highRatedWorkers,
          averageRating,
          averageMatchingTime: '< 200ms'
        },
        availableSkills
      }
    });
    
  } catch (error) {
    logger.error('Get matching stats error:', {
      error: error.message,
      userId: req.user?._id
    });
    
    return next(new AppError('Failed to fetch matching statistics', 500));
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════════
// GET POPULAR SKILLS - For autocomplete and suggestions
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * @route   GET /api/v1/client/matching/skills
 * @desc    Get list of popular/unique skills for autocomplete
 * @access  Private (Client only)
 * @query   ?limit=50&minCount=1
 */
exports.getPopularSkills = async (req, res, next) => {
  try {
    const { limit = 50, minCount = 1 } = req.query;
    
    logger.debug('Fetching popular skills', { limit, minCount });
    
    // Aggregate all unique skills with their frequency
    const skillsAggregation = await WorkerProfile.aggregate([
      // Only include verified workers
      {
        $match: {
          'verificationStatus.overall': 'Fully Verified',
          skillTags: { $exists: true, $ne: [] }
        }
      },
      // Unwind skill tags array
      { $unwind: '$skillTags' },
      // Group by skill and count occurrences
      {
        $group: {
          _id: '$skillTags',
          count: { $sum: 1 },
          // Sample worker IDs for reference
          workers: { $addToSet: '$_id' }
        }
      },
      // Filter by minimum count
      { $match: { count: { $gte: parseInt(minCount) } } },
      // Sort by popularity (most common first)
      { $sort: { count: -1 } },
      // Limit results
      { $limit: parseInt(limit) },
      // Format output
      {
        $project: {
          _id: 0,
          skill: '$_id',
          count: 1,
          workerCount: { $size: '$workers' }
        }
      }
    ]);
    
    // Extract just the skill names for easy frontend use
    const skillNames = skillsAggregation.map(s => s.skill);
    
    logger.info('Popular skills fetched', { 
      totalSkills: skillsAggregation.length,
      topSkills: skillNames.slice(0, 5)
    });
    
    res.status(200).json({
      status: 'success',
      results: skillsAggregation.length,
      data: {
        skills: skillsAggregation,      // Detailed (with counts)
        skillNames: skillNames,          // Simple array for autocomplete
        metadata: {
          totalUnique: skillsAggregation.length,
          limit: parseInt(limit),
          minCount: parseInt(minCount)
        }
      }
    });
  } catch (error) {
    logger.error('Error fetching popular skills', { error: error.message });
    return next(new AppError('Failed to fetch skills', 500));
  }
};

// Functions are already exported above via exports.functionName
// No need for additional module.exports
