/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ADMIN FIELDS SCHEMA
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Validates admin-only fields:
 * - System flags
 * - Admin notes
 * - Change history (read-only)
 * - Organization members
 * 
 * @module validators/clientProfileSchemas/adminFieldsSchema
 */

const { z } = require('zod');
const { NOTE_VISIBILITY, CHANGE_TYPES } = require('./constants');
const { optionalDateSchema } = require('./sharedSchemas');

/**
 * System flags schema
 */
const flagsSchema = z
	.object({
		needsReverification: z.boolean().optional(),
		duplicateDetected: z.boolean().optional(),
		manualReviewRequired: z.boolean().optional(),
		highValueClient: z.boolean().optional(),
		prioritySupport: z.boolean().optional(),
		onHold: z.boolean().optional(),
		flaggedReason: z.string().trim().optional(),
		flaggedAt: optionalDateSchema,
		flaggedBy: z.string().optional(), // ObjectId as string
	})
	.optional();

/**
 * Admin note schema
 */
const adminNoteSchema = z.object({
	author: z.string().min(1, 'Author ID is required'), // ObjectId as string
	note: z.string().min(1, 'Note content is required').trim(),
	visibility: z.enum(NOTE_VISIBILITY).default('internal'),
	createdAt: optionalDateSchema,
	updatedAt: optionalDateSchema,
	isResolved: z.boolean().default(false),
});

/**
 * Admin notes update schema
 */
const adminNotesUpdateSchema = z.object({
	adminNotes: z.array(adminNoteSchema),
});

/**
 * Add admin note schema
 */
const addAdminNoteSchema = z.object({
	note: z.string().min(1, 'Note content is required').trim(),
	visibility: z.enum(NOTE_VISIBILITY).default('internal'),
});

/**
 * Update admin note schema
 */
const updateAdminNoteSchema = z.object({
	noteId: z.string().min(1, 'Note ID is required'),
	note: z.string().min(1, 'Note content is required').trim().optional(),
	visibility: z.enum(NOTE_VISIBILITY).optional(),
	isResolved: z.boolean().optional(),
});

/**
 * Change history entry schema (read-only, system-managed)
 */
const changeHistoryEntrySchema = z.object({
	field: z.string().min(1),
	oldValue: z.any().optional(),
	newValue: z.any().optional(),
	changedBy: z.string().min(1), // ObjectId as string
	changedAt: optionalDateSchema,
	reason: z.string().trim().optional(),
	changeType: z.enum(CHANGE_TYPES).default('update'),
});

/**
 * Organization member schema
 */
const organizationMemberSchema = z.object({
	user: z.string().min(1, 'User ID is required'), // ObjectId as string
	role: z.enum(['owner', 'manager', 'staff', 'viewer']).default('staff'),
	permissions: z
		.object({
			canEditProfile: z.boolean().default(false),
			canPostJobs: z.boolean().default(false),
			canManageWorkers: z.boolean().default(false),
			canViewDocuments: z.boolean().default(true),
			canManageTeam: z.boolean().default(false),
		})
		.optional(),
	invitedAt: optionalDateSchema,
	invitedBy: z.string().optional(), // ObjectId as string
	joinedAt: optionalDateSchema,
	status: z.enum(['pending', 'active', 'inactive', 'removed']).default('pending'),
});

/**
 * Organization members update schema
 */
const organizationMembersUpdateSchema = z.object({
	organizationMembers: z.array(organizationMemberSchema),
});

/**
 * Add organization member schema
 */
const addOrganizationMemberSchema = z.object({
	user: z.string().min(1, 'User ID is required'),
	role: z.enum(['owner', 'manager', 'staff', 'viewer']).default('staff'),
	permissions: z
		.object({
			canEditProfile: z.boolean().default(false),
			canPostJobs: z.boolean().default(false),
			canManageWorkers: z.boolean().default(false),
			canViewDocuments: z.boolean().default(true),
			canManageTeam: z.boolean().default(false),
		})
		.optional(),
});

/**
 * Update organization member schema
 */
const updateOrganizationMemberSchema = z.object({
	memberId: z.string().min(1, 'Member ID is required'),
	role: z.enum(['owner', 'manager', 'staff', 'viewer']).optional(),
	permissions: z
		.object({
			canEditProfile: z.boolean().optional(),
			canPostJobs: z.boolean().optional(),
			canManageWorkers: z.boolean().optional(),
			canViewDocuments: z.boolean().optional(),
			canManageTeam: z.boolean().optional(),
		})
		.optional(),
	status: z.enum(['pending', 'active', 'inactive', 'removed']).optional(),
});

module.exports = {
	flagsSchema,
	adminNoteSchema,
	adminNotesUpdateSchema,
	addAdminNoteSchema,
	updateAdminNoteSchema: updateAdminNoteSchema,
	changeHistoryEntrySchema,
	organizationMemberSchema,
	organizationMembersUpdateSchema,
	addOrganizationMemberSchema,
	updateOrganizationMemberSchema,
};

