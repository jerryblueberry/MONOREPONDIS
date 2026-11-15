const mongoose = require('mongoose');

const fieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 80 },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    type: {
      type: String,
      enum: ['text', 'textarea', 'select', 'boolean', 'number'],
      default: 'text',
    },
    required: { type: Boolean, default: false },
    options: { type: [String], default: undefined },
    placeholder: { type: String, maxlength: 200 },
  },
  { _id: false },
);

const sectionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    fields: { type: [fieldSchema], default: [] },
  },
  { _id: false },
);

const progressNoteTemplateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    /** Default category applied when the worker picks this template */
    category: {
      type: String,
      enum: [
        'daily_activities',
        'behavioral_observations',
        'medical_notes',
        'goals_progress',
        'incidents',
        'medications',
        'appointments',
        'other',
      ],
      default: 'daily_activities',
    },
    /**
     * shared — org catalog (admin-managed, visible to all workers)
     * personal — worker-owned (visible only to owner)
     */
    scope: {
      type: String,
      enum: ['shared', 'personal'],
      default: 'shared',
      index: true,
    },
    /** Set when scope is personal; null for shared */
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    /** Seeded starters — soft-deactivate only, never hard-delete */
    isSystem: {
      type: Boolean,
      default: false,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    definition: {
      sections: { type: [sectionSchema], default: [] },
      titleHint: { type: String, maxlength: 200 },
      contentHint: { type: String, maxlength: 500 },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'progress_note_templates',
  },
);

progressNoteTemplateSchema.index({ scope: 1, isActive: 1, name: 1 });

/** Shared slugs are globally unique */
progressNoteTemplateSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { scope: 'shared' },
    name: 'shared_slug_unique',
  },
);

/** Personal slugs unique per owner */
progressNoteTemplateSchema.index(
  { ownerId: 1, slug: 1 },
  {
    unique: true,
    partialFilterExpression: { scope: 'personal', ownerId: { $type: 'objectId' } },
    name: 'personal_owner_slug_unique',
  },
);

module.exports = mongoose.model('ProgressNoteTemplate', progressNoteTemplateSchema);
