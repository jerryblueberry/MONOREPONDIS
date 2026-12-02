/**
 * Phase 5 — forecasting, quality insights, advanced geo.
 * Multi-tenant care records remain deferred.
 */

const Job = require('../models/job-model');
const WorkerProfile = require('../models/worker-profile-model');
const ClientProfile = require('../models/client-profile-model');

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_WEEK = 7 * MS_DAY;

function startOfUtcWeek(d) {
  const date = new Date(d);
  const day = date.getUTCDay(); // 0 Sun
  const diff = (day + 6) % 7; // Monday-based
  date.setUTCDate(date.getUTCDate() - diff);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function weekKey(d) {
  return startOfUtcWeek(d).toISOString().slice(0, 10);
}

function linearProject(series, horizon = 4) {
  // series: [{ x: 0..n-1, y }]
  const n = series.length;
  if (n < 2) {
    const last = series[n - 1]?.y || 0;
    return Array.from({ length: horizon }, (_, i) => ({
      weekOffset: i + 1,
      projected: Math.max(0, Math.round(last)),
    }));
  }
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const p of series) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
  }
  const denom = n * sumXX - sumX * sumX || 1;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return Array.from({ length: horizon }, (_, i) => {
    const x = n + i;
    return {
      weekOffset: i + 1,
      projected: Math.max(0, Math.round(intercept + slope * x)),
    };
  });
}

async function getForecast({ weeks = 12, horizon = 4 } = {}) {
  const weekCount = Math.min(Math.max(Number(weeks) || 12, 4), 52);
  const horizonCount = Math.min(Math.max(Number(horizon) || 4, 1), 12);
  const since = new Date(Date.now() - weekCount * MS_WEEK);

  const [created, filled] = await Promise.all([
    Job.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$createdAt' } },
          },
          count: { $sum: 1 },
        },
      },
    ]),
    Job.aggregate([
      {
        $match: {
          status: 'filled',
          updatedAt: { $gte: since },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$updatedAt' } },
          },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const bucket = (rows) => {
    const map = new Map();
    for (const row of rows) {
      const key = weekKey(new Date(row._id));
      map.set(key, (map.get(key) || 0) + row.count);
    }
    return map;
  };

  const createdByWeek = bucket(created);
  const filledByWeek = bucket(filled);

  const history = [];
  const base = startOfUtcWeek(new Date(Date.now() - (weekCount - 1) * MS_WEEK));
  for (let i = 0; i < weekCount; i += 1) {
    const w = new Date(base.getTime() + i * MS_WEEK);
    const key = weekKey(w);
    history.push({
      weekStart: key,
      jobsCreated: createdByWeek.get(key) || 0,
      jobsFilled: filledByWeek.get(key) || 0,
    });
  }

  const createdSeries = history.map((h, i) => ({ x: i, y: h.jobsCreated }));
  const filledSeries = history.map((h, i) => ({ x: i, y: h.jobsFilled }));

  const lastWeek = history[history.length - 1]?.weekStart;
  const lastDate = lastWeek ? new Date(lastWeek) : startOfUtcWeek(new Date());

  const createdForecast = linearProject(createdSeries, horizonCount).map((p) => ({
    ...p,
    weekStart: weekKey(new Date(lastDate.getTime() + p.weekOffset * MS_WEEK)),
  }));
  const filledForecast = linearProject(filledSeries, horizonCount).map((p) => ({
    ...p,
    weekStart: weekKey(new Date(lastDate.getTime() + p.weekOffset * MS_WEEK)),
  }));

  const openNow = await Job.countDocuments({ status: { $in: ['open', 'in-progress'] } });
  const avgCreated =
    history.reduce((s, h) => s + h.jobsCreated, 0) / Math.max(history.length, 1);
  const avgFilled =
    history.reduce((s, h) => s + h.jobsFilled, 0) / Math.max(history.length, 1);

  return {
    history,
    forecast: {
      jobsCreated: createdForecast,
      jobsFilled: filledForecast,
    },
    summary: {
      openPipeline: openNow,
      avgJobsCreatedPerWeek: Math.round(avgCreated * 10) / 10,
      avgJobsFilledPerWeek: Math.round(avgFilled * 10) / 10,
      fillRatePercent:
        avgCreated > 0 ? Math.round((avgFilled / avgCreated) * 1000) / 10 : null,
    },
    evaluatedAt: new Date(),
    method: 'linear-regression-v1',
  };
}

/**
 * Approximate match-ready clients in Mongo (avoids loading every profile into Node).
 * Aligns with the main blockers in computeClientReadiness — not a full re-eval.
 */
function approxReadyClientQuery() {
  return {
    status: { $in: ['verified', 'active'] },
    isDeleted: { $ne: true },
    'flags.onHold': { $ne: true },
    'consents.dataSharing': true,
    'consents.consentVersion': { $exists: true, $nin: [null, ''] },
    $or: [
      { 'profileCompleteness.percentage': { $gte: 70 } },
      { ndisNumber: { $exists: true, $nin: [null, ''] } },
      { 'address.suburb': { $exists: true, $nin: [null, ''] } },
      { organizationName: { $exists: true, $nin: [null, ''] } },
    ],
  };
}

async function getQualityInsights() {
  const verifiedClientFilter = {
    status: { $in: ['verified', 'active'] },
    isDeleted: { $ne: true },
  };
  const [
    workersTotal,
    workersEligible,
    workersIneligible,
    workersUnknownEligibility,
    workersFullyVerified,
    openJobs,
    filledWithSnapshot,
    filledEligibleSnapshot,
    filledIneligibleSnapshot,
    applicantsAgg,
    clientsVerified,
    clientsReady,
  ] = await Promise.all([
    WorkerProfile.countDocuments({}),
    WorkerProfile.countDocuments({ 'eligibilitySummary.eligible': true }),
    WorkerProfile.countDocuments({ 'eligibilitySummary.eligible': false }),
    WorkerProfile.countDocuments({
      $or: [
        { eligibilitySummary: { $exists: false } },
        { 'eligibilitySummary.eligible': null },
      ],
    }),
    WorkerProfile.countDocuments({ 'verificationStatus.overall': 'Fully Verified' }),
    Job.countDocuments({ status: { $in: ['open', 'in-progress'] } }),
    Job.countDocuments({
      status: 'filled',
      'complianceSnapshot.capturedAt': { $exists: true },
    }),
    Job.countDocuments({
      status: 'filled',
      'complianceSnapshot.eligible': true,
    }),
    Job.countDocuments({
      status: 'filled',
      'complianceSnapshot.eligible': false,
    }),
    Job.aggregate([
      { $match: { 'applicants.0': { $exists: true } } },
      { $unwind: '$applicants' },
      {
        $group: {
          _id: '$applicants.status',
          count: { $sum: 1 },
        },
      },
    ]),
    ClientProfile.countDocuments(verifiedClientFilter),
    ClientProfile.countDocuments(approxReadyClientQuery()),
  ]);

  const applicantByStatus = Object.fromEntries(applicantsAgg.map((r) => [r._id, r.count]));
  const applicantTotal = Object.values(applicantByStatus).reduce((a, b) => a + b, 0);
  const hired = applicantByStatus.hired || 0;
  const shortlisted = applicantByStatus.shortlisted || 0;
  const clientsNotReady = Math.max(0, clientsVerified - clientsReady);

  const insights = [];
  if (workersIneligible > workersEligible && workersTotal > 0) {
    insights.push({
      code: 'ELIGIBILITY_GAP',
      severity: 'warning',
      message: `${workersIneligible} workers cached ineligible vs ${workersEligible} eligible — review compliance queues.`,
    });
  }
  if (filledIneligibleSnapshot > 0) {
    insights.push({
      code: 'HIRE_SNAPSHOT_FLAGS',
      severity: 'high',
      message: `${filledIneligibleSnapshot} filled jobs have an ineligible compliance snapshot at hire.`,
    });
  }
  if (clientsNotReady > clientsReady && clientsVerified > 0) {
    insights.push({
      code: 'CLIENT_READINESS',
      severity: 'warning',
      message: `${clientsNotReady} verified clients are not match-ready — check consents and preferences.`,
    });
  }
  if (openJobs > 0 && (applicantByStatus.pending || 0) === 0) {
    insights.push({
      code: 'NO_PENDING_APPLICANTS',
      severity: 'info',
      message: `${openJobs} open jobs with no pending applicants in aggregate — demand may need outreach.`,
    });
  }

  return {
    workers: {
      total: workersTotal,
      eligibleCached: workersEligible,
      ineligibleCached: workersIneligible,
      unknownEligibility: workersUnknownEligibility,
      fullyVerified: workersFullyVerified,
      eligibleRatePercent:
        workersTotal > 0
          ? Math.round((workersEligible / workersTotal) * 1000) / 10
          : null,
    },
    clients: {
      verifiedOrActive: clientsVerified,
      readyForMatching: clientsReady,
      notReady: clientsNotReady,
      readinessMethod: 'approx-query-v1',
      readyRatePercent:
        clientsVerified > 0
          ? Math.round((clientsReady / clientsVerified) * 1000) / 10
          : null,
    },
    hiring: {
      openJobs,
      filledWithSnapshot,
      filledEligibleSnapshot,
      filledIneligibleSnapshot,
      snapshotEligibleRatePercent:
        filledWithSnapshot > 0
          ? Math.round((filledEligibleSnapshot / filledWithSnapshot) * 1000) / 10
          : null,
    },
    funnel: {
      applicants: applicantTotal,
      pending: applicantByStatus.pending || 0,
      shortlisted,
      rejected: applicantByStatus.rejected || 0,
      hired,
      hireRatePercent:
        applicantTotal > 0 ? Math.round((hired / applicantTotal) * 1000) / 10 : null,
      shortlistRatePercent:
        applicantTotal > 0
          ? Math.round((shortlisted / applicantTotal) * 1000) / 10
          : null,
    },
    insights,
    evaluatedAt: new Date(),
  };
}

async function getGeoInsights({ limit = 25, lng, lat, radiusKm = 25 } = {}) {
  const limitNum = Math.min(Math.max(Number(limit) || 25, 5), 100);

  const [workerSuburbs, jobSuburbs, workersWithGeo, workersWithoutGeo, jobsWithGeo] =
    await Promise.all([
      WorkerProfile.aggregate([
        {
          $project: {
            suburb: {
              $ifNull: ['$matchIndex.suburb', '$availability.suburb'],
            },
          },
        },
        { $match: { suburb: { $nin: [null, ''] } } },
        {
          $group: {
            _id: { $toLower: '$suburb' },
            label: { $first: '$suburb' },
            workers: { $sum: 1 },
          },
        },
        { $sort: { workers: -1 } },
        { $limit: limitNum },
      ]),
      Job.aggregate([
        { $match: { status: { $in: ['open', 'in-progress'] } } },
        {
          $group: {
            _id: { $toLower: '$location.suburb' },
            label: { $first: '$location.suburb' },
            state: { $first: '$location.state' },
            openJobs: { $sum: 1 },
          },
        },
        { $sort: { openJobs: -1 } },
        { $limit: limitNum },
      ]),
      WorkerProfile.countDocuments({
        'availability.location.coordinates.0': { $exists: true },
      }),
      WorkerProfile.countDocuments({
        $or: [
          { 'availability.location.coordinates': { $exists: false } },
          { 'availability.location.coordinates': { $size: 0 } },
          { 'availability.location.coordinates': null },
        ],
      }),
      Job.countDocuments({
        status: { $in: ['open', 'in-progress'] },
        'location.coordinates.0': { $exists: true },
      }),
    ]);

  const workerMap = new Map(
    workerSuburbs.map((r) => [r._id, { suburb: r.label, workers: r.workers }]),
  );
  const coverage = jobSuburbs.map((j) => {
    const w = workerMap.get(j._id);
    return {
      suburb: j.label,
      state: j.state,
      openJobs: j.openJobs,
      workers: w?.workers || 0,
      gap: j.openJobs > 0 && (!w || w.workers === 0),
      pressure:
        w && w.workers > 0
          ? Math.round((j.openJobs / w.workers) * 100) / 100
          : j.openJobs,
    };
  });

  const gaps = coverage.filter((c) => c.gap).slice(0, 15);

  let nearbyWorkers = [];
  const lngNum = lng != null && lng !== '' ? Number(lng) : NaN;
  const latNum = lat != null && lat !== '' ? Number(lat) : NaN;
  const radius = Math.min(Math.max(Number(radiusKm) || 25, 1), 200);

  if (!Number.isNaN(lngNum) && !Number.isNaN(latNum)) {
    nearbyWorkers = await WorkerProfile.find({
      'availability.location': {
        $near: {
          $geometry: { type: 'Point', coordinates: [lngNum, latNum] },
          $maxDistance: radius * 1000,
        },
      },
    })
      .limit(20)
      .select(
        'firstName lastName matchIndex.suburb matchIndex.slotCount eligibilitySummary.eligible availability.location',
      )
      .lean();

    nearbyWorkers = nearbyWorkers.map((w) => ({
      workerProfileId: w._id,
      name: [w.firstName, w.lastName].filter(Boolean).join(' ') || 'Worker',
      suburb: w.matchIndex?.suburb || null,
      slotCount: w.matchIndex?.slotCount ?? 0,
      eligible: w.eligibilitySummary?.eligible ?? null,
      coordinates: w.availability?.location?.coordinates || null,
    }));
  }

  return {
    topWorkerSuburbs: workerSuburbs.map((r) => ({
      suburb: r.label,
      workers: r.workers,
    })),
    topJobSuburbs: jobSuburbs.map((r) => ({
      suburb: r.label,
      state: r.state,
      openJobs: r.openJobs,
    })),
    coverage,
    coverageGaps: gaps,
    geoCoverage: {
      workersWithCoordinates: workersWithGeo,
      workersWithoutCoordinates: workersWithoutGeo,
      openJobsWithCoordinates: jobsWithGeo,
    },
    nearby: {
      query:
        !Number.isNaN(lngNum) && !Number.isNaN(latNum)
          ? { lng: lngNum, lat: latNum, radiusKm: radius }
          : null,
      workers: nearbyWorkers,
    },
    evaluatedAt: new Date(),
  };
}

module.exports = {
  getForecast,
  getQualityInsights,
  getGeoInsights,
};
