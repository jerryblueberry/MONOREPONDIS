/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * DOCUMENTS SCHEMA
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Validates document uploads and updates
 * Supports Cloudinary integration with publicId
 * 
 * @module validators/clientProfileSchemas/documentsSchema
 */

const { z } = require('zod');
const { DOCUMENT_TYPES } = require('./constants');
const { optionalDateSchema } = require('./sharedSchemas');

/**
 * Single document schema
 */
const optionalTrimmedString = z.preprocess(
	(value) => {
		if (value == null || value === '') return undefined;
		const text = String(value).trim();
		return text || undefined;
	},
	z.string().trim().max(200).optional(),
);

const documentSchema = z.object({
	type: z.enum(DOCUMENT_TYPES, {
		errorMap: () => ({ message: 'Invalid document type' }),
	}),
	title: z.string().trim().optional(),
	url: z.string().url('Invalid URL format').min(1, 'URL is required'),
	publicId: z.string().trim().optional(), // Cloudinary public_id
	fileName: z.string().trim().optional(),
	fileSize: z.number().int().positive().optional(),
	mimeType: z.string().trim().optional(),
	number: optionalTrimmedString,
	issuer: optionalTrimmedString,
	country: optionalTrimmedString,
	holderName: optionalTrimmedString,
	issuedAt: optionalDateSchema,
	verified: z.boolean().optional(),
	verifiedBy: z.string().optional(), // ObjectId as string
	verifiedAt: optionalDateSchema,
	uploadedAt: optionalDateSchema,
	uploadedBy: z.string().optional(), // ObjectId as string
	expiresAt: optionalDateSchema,
	notes: z.string().trim().optional(),
});

/**
 * Document upload schema (for adding new documents)
 */
const documentUploadSchema = z.object({
	documents: z.array(documentSchema).min(1, 'At least one document is required'),
});

/**
 * Document update schema (for updating existing documents)
 */
const documentUpdateSchema = z.object({
	documents: z.array(
		documentSchema.partial().extend({
			_id: z.string().optional(), // MongoDB _id for existing documents
		})
	),
});

/**
 * Single document update (for updating one document)
 */
const singleDocumentUpdateSchema = documentSchema.partial().extend({
	_id: z.string().optional(), // MongoDB _id for existing document
});

/**
 * Document verification schema (admin only)
 */
const documentVerificationSchema = z.object({
	documentId: z.string().min(1, 'Document ID is required'),
	verified: z.boolean(),
	notes: z.string().trim().optional(),
});

module.exports = {
	documentSchema,
	documentUploadSchema,
	documentUpdateSchema,
	singleDocumentUpdateSchema,
	documentVerificationSchema,
};

