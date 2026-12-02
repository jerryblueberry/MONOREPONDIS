#!/usr/bin/env node
/**
 * Seed / refresh local ops demo data for admin + client + worker UI testing.
 *
 * Idempotent: upserts by known emails / seed tags. Safe to re-run.
 *
 * Accounts (password for all local fixtures):
 *   Admin   sajan2121089@iimscollege.edu.np
 *   Client  calunnougreze-9010@yopmail.com
 *   Worker  frodorabaque-6588@yopmail.com
 *   + ops.demo.*@yopmail.com extras
 *
 * Usage:
 *   cd backend && node scripts/seed-ops-demo.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const User = require('../models/user-model');
const WorkerProfile = require('../models/worker-profile-model');
const ClientProfile = require('../models/client-profile-model');
const Job = require('../models/job-model');
const CertificationType = require('../models/certification-type-model');
const PlatformSettings = require('../models/Platform/platform-settings-model');
const ComplianceRequirement = require('../models/Platform/compliance-requirement-model');
const ConsentVersion = require('../models/Platform/consent-version-model');
const Incident = require('../models/Platform/incident-model');
const {
  evaluateWorkerEligibility,
  cacheEligibilitySummary,
} = require('../services/workerComplianceEvaluationService');
const {
  evaluateAndCacheClientReadiness,
} = require('../services/clientReadinessService');

const PASSWORD = process.env.E2E_PASSWORD;
if (!PASSWORD) {
  console.error('Set E2E_PASSWORD in your local env before running the ops demo seed.');
  process.exit(1);
}
const SEED_TAG = 'ops-demo-v1';

const ACCOUNTS = {
  admin: {
    email: 'sajan2121089@iimscollege.edu.np',
    firstName: 'Sajan',
    lastName: 'Koirala',
    role: 'admin',
  },
  client: {
    email: 'calunnougreze-9010@yopmail.com',
    firstName: 'Casey',
    lastName: 'Client',
    role: 'client',
  },
  worker: {
    email: 'frodorabaque-6588@yopmail.com',
    firstName: 'November',
    lastName: 'Third',
    role: 'worker',
  },
};

const EXTRA_WORKERS = [
  { email: 'ops.demo.worker1@yopmail.com', firstName: 'Ava', lastName: 'Nguyen', suburb: 'Richmond', rate: 38 },
  { email: 'ops.demo.worker2@yopmail.com', firstName: 'Jordan', lastName: 'Singh', suburb: 'Footscray', rate: 42 },
  { email: 'ops.demo.worker3@yopmail.com', firstName: 'Sam', lastName: 'Okafor', suburb: 'Brunswick', rate: 36 },
];

const EXTRA_CLIENTS = [
  {
    email: 'ops.demo.client1@yopmail.com',
    firstName: 'Riley',
    lastName: 'Patel',
    suburb: 'Carlton',
    ndis: '430112233',
  },
  {
    email: 'ops.demo.client2@yopmail.com',
    firstName: 'Morgan',
    lastName: 'Lee',
    suburb: 'Southbank',
    ndis: '430445566',
  },
];

function daysFromNow(n) {
  return new Date(Date.now() + n * 24 * 60 * 60 * 1000);
}

async function upsertUser(spec) {
  let user = await User.findOne({ email: spec.email }).setOptions({ includeInactive: true });
  if (!user) {
    user = new User({
      email: spec.email,
      firstName: spec.firstName,
      lastName: spec.lastName,
      role: spec.role,
      password: PASSWORD,
      isVerified: true,
      active: true,
      authProvider: 'local',
      termsAndConditionsAccepted: true,
    });
  } else {
    user.firstName = spec.firstName;
    user.lastName = spec.lastName;
    user.role = spec.role;
    user.isVerified = true;
    user.active = true;
    user.password = PASSWORD; // hashed by pre-save
    user.authProvider = user.authProvider || 'local';
  }
  await user.save();
  return user;
}

async function ensureCertFlags() {
  const ndis = await CertificationType.findOne({
    name: /NDIS Worker Screening/i,
  });
  if (ndis) {
    ndis.isNdisWorkerScreening = true;
    await ndis.save();
  }
  const police = await CertificationType.findOne({
    name: /Police/i,
  });
  if (police) {
    police.isPoliceCheck = true;
    await police.save();
  }
  const wwcc = await CertificationType.findOne({
    name: /Working With Children/i,
  });
  if (wwcc) {
    wwcc.isWwcc = true;
    await wwcc.save();
  }
  return { ndis, police, wwcc };
}

function certEntry(certType, status = 'Verified', extras = {}) {
  const issuedDate = daysFromNow(-120);
  const expiryDate = daysFromNow(
    status === 'Expired' ? -10 : status === 'Expiring Soon' ? 20 : 400,
  );
  const entry = {
    certificationType: certType._id,
    verificationStatus: status,
    issuedDate,
    expiryDate,
    verificationDate: new Date(),
    ...extras,
  };
  const required = certType.requiredFields || [];
  if (required.includes('workerScreeningId') && !entry.workerScreeningId) {
    entry.workerScreeningId = `WS-${String(certType._id).slice(-6).toUpperCase()}-DEMO`;
  }
  if (required.includes('number') && !entry.number) {
    entry.number = `WWCC-${String(certType._id).slice(-6).toUpperCase()}`;
  }
  if (required.includes('licenseNo') && !entry.licenseNo) {
    entry.licenseNo = `LIC-${String(certType._id).slice(-6).toUpperCase()}`;
  }
  return entry;
}

async function upsertWorkerProfile(user, opts = {}) {
  const { ndis, police, wwcc } = opts.certs || {};
  let profile = await WorkerProfile.findOne({ user: user._id });
  const suburb = opts.suburb || 'Richmond';
  const pendingMix = opts.pendingDocs === true;

  const certifications = [];
  if (ndis?._id) {
    certifications.push(certEntry(ndis, pendingMix ? 'Pending' : 'Verified'));
  }
  if (police?._id) {
    certifications.push(certEntry(police, pendingMix ? 'Expiring Soon' : 'Verified'));
  }
  if (wwcc?._id && !pendingMix) {
    certifications.push(certEntry(wwcc, 'Verified'));
  }

  const hasCompleteCv =
    profile?.CV?.url &&
    profile?.CV?.publicId &&
    profile?.CV?.fileName &&
    profile?.CV?.fileType;

  const payload = {
    user: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    expectedHourlyRate: opts.rate || 35,
    skillTags: ['Personal Care', 'Community Access'],
    residencyStatus: 'Citizen',
    onboardingComplete: !pendingMix,
    verificationStatus: {
      overall: pendingMix ? 'Unverified' : 'Fully Verified',
      identityVerified: !pendingMix,
      backgroundCheckPassed: !pendingMix,
      skillsVerified: !pendingMix,
    },
    profileCompleteness: {
      percentage: pendingMix ? 62 : 100,
      completedSections: {
        basicInfo: true,
        workHistory: true,
        references: true,
        availability: true,
        certifications: !pendingMix,
        healthInformation: !pendingMix,
      },
    },
    healthInformation: pendingMix
      ? undefined
      : {
          hasWorkersCompensation: false,
          hasMedicalConditions: false,
          covidVaccinated: true,
          fluVaccinated: true,
          hasHealthClearance: true,
          healthClearanceDate: daysFromNow(-60),
          canLiftPatients: true,
          requiresSpecialAccommodation: false,
          otherVaccinations: [],
        },
    availability: {
      suburb,
      state: 'VIC',
      kmWillingToTravel: 30,
      customTimeSlots: [
        { dayOfWeek: 'Monday', startTime: '09:00', endTime: '17:00' },
        { dayOfWeek: 'Wednesday', startTime: '09:00', endTime: '17:00' },
        { dayOfWeek: 'Friday', startTime: '10:00', endTime: '16:00' },
      ],
      // Keep/repair GeoJSON — incomplete Point docs break the 2dsphere index.
      location:
        profile?.availability?.location?.coordinates?.length === 2
          ? {
              type: 'Point',
              coordinates: profile.availability.location.coordinates,
            }
          : {
              type: 'Point',
              // Melbourne CBD default [lng, lat]
              coordinates: [144.9631, -37.8136],
            },
    },
    certifications,
    matchIndex: {
      suburb,
      expectedHourlyRate: opts.rate || 35,
      slotCount: 3,
      availableDays: ['Monday', 'Wednesday', 'Friday'],
      hasNdisScreening: !pendingMix && Boolean(ndis),
      hasPoliceCheck: !pendingMix && Boolean(police),
      hasWwcc: !pendingMix && Boolean(wwcc),
      matchabilityScore: pendingMix ? 40 : 85,
      kmWillingToTravel: 30,
    },
    // Nested CV fields are required whenever the subdoc exists — keep real CV or seed a stub.
    CV: hasCompleteCv
      ? profile.CV
      : {
          url: `https://res.cloudinary.com/demo/raw/upload/ops-demo/${user._id}/cv.pdf`,
          publicId: `ops-demo/${user._id}/cv`,
          fileName: `${user.firstName || 'Worker'}-CV.pdf`,
          fileType: 'application/pdf',
          fileSize: 1024,
          uploadedAt: new Date(),
        },
  };

  if (!profile) {
    profile = await WorkerProfile.create(payload);
  } else {
    profile.set(payload);
    profile.markModified('certifications');
    profile.markModified('availability');
    profile.markModified('matchIndex');
    profile.markModified('verificationStatus');
    profile.markModified('CV');
    await profile.save();
  }

  try {
    const decision = await evaluateWorkerEligibility({ workerProfileId: profile._id });
    await cacheEligibilitySummary(profile._id, decision);
  } catch (e) {
    console.warn('  eligibility cache skipped:', e.message);
  }

  return profile;
}

async function upsertClientProfile(user, opts = {}) {
  let profile = await ClientProfile.findOne({ user: user._id });
  const payload = {
    user: user._id,
    accountType: 'individual',
    status: 'verified',
    ndisNumber: opts.ndis || '430998877',
    address: {
      street: '12 Demo Street',
      suburb: opts.suburb || 'Carlton',
      state: 'VIC',
      postcode: '3053',
    },
    consents: {
      dataSharing: true,
      consentVersion: '1.0.0',
      analyticsTracking: true,
      marketingEmails: false,
      lastUpdated: new Date(),
    },
    preferences: {
      supportCategories: ['core_supports', 'community_participation'],
      preferredRegions: ['VIC'],
      serviceRegions: ['Melbourne'],
      workerPreferences: {
        preferredGender: 'any',
        preferredAgeGroup: 'any',
        preferredExperienceAreas: ['Personal Care'],
      },
      serviceDelivery: { inPerson: true, remote: false, sessionDurationMins: 60 },
    },
    profileCompleteness: { percentage: 88 },
    flags: { onHold: false },
  };

  if (!profile) {
    profile = await ClientProfile.create(payload);
  } else {
    Object.assign(profile, payload);
    profile.markModified('consents');
    profile.markModified('preferences');
    profile.markModified('address');
    await profile.save();
  }

  await evaluateAndCacheClientReadiness(profile.toObject ? profile.toObject() : profile);
  return profile;
}

async function seedPlatform(adminUser) {
  await PlatformSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        key: 'default',
        version: '2',
        matching: {
          enforceEligibilityOnApply: false,
          enforceEligibilityOnBrowse: false,
        },
        incidents: {
          disclaimer:
            'This register supports internal follow-up. It does not satisfy NDIS Commission reportable-incident obligations.',
        },
        updatedBy: adminUser._id,
      },
    },
    { upsert: true, new: true },
  );

  await ConsentVersion.findOneAndUpdate(
    { version: '1.0.0' },
    {
      $set: {
        version: '1.0.0',
        title: 'Platform data sharing consent',
        summary: 'Consent to share matching and care-coordination data with authorised workers.',
        body: 'Ops demo consent body for local testing.',
        effectiveFrom: daysFromNow(-30),
        isCurrent: true,
        publishedAt: daysFromNow(-30),
        createdBy: adminUser._id,
      },
    },
    { upsert: true, new: true },
  );

  await ComplianceRequirement.findOneAndUpdate(
    { code: 'NDIS-AU-CORE', serviceType: 'core_supports', jurisdiction: 'AU' },
    {
      $set: {
        code: 'NDIS-AU-CORE',
        name: 'Core supports — AU screening',
        serviceType: 'core_supports',
        jurisdiction: 'AU',
        requireNdisScreening: true,
        requirePoliceCheck: false,
        requireWwcc: false,
        severity: 'blocker',
        active: true,
        notes: 'Seeded for Phase 4 matching snapshot context',
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    },
    { upsert: true, new: true },
  );

  await ComplianceRequirement.findOneAndUpdate(
    { code: 'NDIS-VIC-PC', serviceType: 'personal_care', jurisdiction: 'AU-VIC' },
    {
      $set: {
        code: 'NDIS-VIC-PC',
        name: 'Personal care — VIC',
        serviceType: 'personal_care',
        jurisdiction: 'AU-VIC',
        requireNdisScreening: true,
        requirePoliceCheck: true,
        requireWwcc: false,
        severity: 'warning',
        active: true,
        notes: 'Seeded requirement',
        createdBy: adminUser._id,
        updatedBy: adminUser._id,
      },
    },
    { upsert: true, new: true },
  );

  const existingIncident = await Incident.findOne({ title: 'Ops demo: late shift handover' });
  if (!existingIncident) {
    await Incident.create({
      title: 'Ops demo: late shift handover',
      description:
        'Seeded internal incident for UI testing. Not a statutory NDIS Commission report.',
      severity: 'medium',
      category: 'care',
      status: 'open',
      reportedBy: adminUser._id,
      nonStatutoryAck: true,
      statusHistory: [{ from: null, to: 'open', by: adminUser._id, at: new Date() }],
    });
  }
}

async function seedJobs({ clientUser, clientProfile, workerUser, workerProfile, secondWorker }) {
  // Remove previous seed jobs only
  await Job.deleteMany({ title: { $regex: /^\[Ops demo\]/ } });

  const base = {
    employer: clientUser._id,
    clientProfile: clientProfile._id,
    jobType: 'casual',
    category: 'Personal Care',
    startDate: daysFromNow(7),
    location: {
      suburb: clientProfile.address?.suburb || 'Carlton',
      state: 'VIC',
      postcode: clientProfile.address?.postcode || '3053',
    },
    hourlyRate: { min: 32, max: 45, currency: 'AUD' },
    supportDetails: {
      categories: ['core_supports'],
      serviceRegions: ['Melbourne', 'VIC'],
      supportLevel: 'medium',
    },
    workerCriteria: {
      required: {
        skills: ['Personal Care'],
        experienceLevel: 'intermediate',
        backgroundCheck: { required: true, type: 'ndis_screening' },
      },
    },
    expiresAt: daysFromNow(45),
  };

  const openJob = await Job.create({
    ...base,
    title: '[Ops demo] Weekend personal care — Carlton',
    description:
      'Seeded open role for marketplace testing. Looking for a reliable support worker for weekend personal care.',
    status: 'open',
    applicants: [
      {
        worker: workerUser._id,
        appliedAt: new Date(),
        status: 'pending',
        matchScore: 78,
      },
      secondWorker
        ? {
            worker: secondWorker.user,
            appliedAt: daysFromNow(-1),
            status: 'shortlisted',
            matchScore: 84,
          }
        : null,
    ].filter(Boolean),
  });

  const filledJob = await Job.create({
    ...base,
    title: '[Ops demo] Weekday community access — filled',
    description: 'Seeded filled assignment with compliance snapshot for admin matching UI.',
    status: 'filled',
    selectedWorker: workerUser._id,
    applicants: [
      {
        worker: workerUser._id,
        appliedAt: daysFromNow(-14),
        status: 'hired',
        matchScore: 91,
      },
    ],
    complianceSnapshot: {
      capturedAt: daysFromNow(-10),
      policyVersion: 'platform-v2',
      eligible: true,
      blockers: [],
      warnings: [],
      dimensions: {
        compliance: { appliedRequirementCodes: ['NDIS-AU-CORE'] },
      },
      matchIndex: {
        hasNdisScreening: true,
        hasPoliceCheck: true,
        hasWwcc: false,
        matchabilityScore: 85,
        slotCount: 3,
      },
      verificationOverall: 'Fully Verified',
      workerUserId: workerUser._id,
      workerProfileId: workerProfile._id,
      jobId: null,
      triggeredBy: 'hire',
    },
  });
  filledJob.complianceSnapshot.jobId = filledJob._id;
  filledJob.markModified('complianceSnapshot');
  await filledJob.save();

  return { openJob, filledJob };
}

async function main() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGO_URI / MONGODB_URI required');

  console.log(`\n🌱 Seeding ops demo (${SEED_TAG})…`);
  await mongoose.connect(uri);

  const certs = await ensureCertFlags();
  console.log('  cert flags', {
    ndis: Boolean(certs.ndis),
    police: Boolean(certs.police),
    wwcc: Boolean(certs.wwcc),
  });

  const admin = await upsertUser(ACCOUNTS.admin);
  const client = await upsertUser(ACCOUNTS.client);
  const worker = await upsertUser(ACCOUNTS.worker);
  console.log('  core users upserted (password set for all)');

  await seedPlatform(admin);
  console.log('  platform settings / requirements / consent / incident');

  const clientProfile = await upsertClientProfile(client, {
    suburb: 'Carlton',
    ndis: '430998877',
  });
  const workerProfile = await upsertWorkerProfile(worker, {
    suburb: 'Richmond',
    rate: 35,
    certs,
    pendingDocs: false,
  });

  const extraWorkerUsers = [];
  for (let i = 0; i < EXTRA_WORKERS.length; i += 1) {
    const spec = EXTRA_WORKERS[i];
    const u = await upsertUser({ ...spec, role: 'worker' });
    await upsertWorkerProfile(u, {
      suburb: spec.suburb,
      rate: spec.rate,
      certs,
      pendingDocs: i === 2, // one worker with pending docs for queues
    });
    extraWorkerUsers.push(u);
  }

  for (const spec of EXTRA_CLIENTS) {
    const u = await upsertUser({ ...spec, role: 'client' });
    await upsertClientProfile(u, { suburb: spec.suburb, ndis: spec.ndis });
  }

  const jobs = await seedJobs({
    clientUser: client,
    clientProfile,
    workerUser: worker,
    workerProfile,
    secondWorker: extraWorkerUsers[0]
      ? { user: extraWorkerUsers[0]._id }
      : null,
  });

  console.log('\n✅ Seed complete\n');
  console.log('Accounts use the password from E2E_PASSWORD (not printed).');
  console.log('  Admin  ', ACCOUNTS.admin.email, '→ /login → admin-dashboard');
  console.log('  Client ', ACCOUNTS.client.email, '→ /client/login');
  console.log('  Worker ', ACCOUNTS.worker.email, '→ /login → overview');
  console.log('  Extra workers/clients: ops.demo.*@yopmail.com');
  console.log('\nJobs');
  console.log('  open  ', jobs.openJob._id.toString(), jobs.openJob.title);
  console.log('  filled', jobs.filledJob._id.toString(), jobs.filledJob.title);
  console.log('');
}

main()
  .catch((err) => {
    console.error('\n❌ Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      /* ignore */
    }
  });
