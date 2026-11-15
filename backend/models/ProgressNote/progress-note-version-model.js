const mongoose = require('mongoose');

const progressNoteVersionSchema = new mongoose.Schema(
  {
    noteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProgressNote',
      required: true,
      index: true,
    },
    event: {
      type: String,
      enum: ['created', 'submitted', 'returned', 'resubmitted', 'approved', 'updated'],
      required: true,
    },
    title: String,
    content: String,
    structuredData: mongoose.Schema.Types.Mixed,
    category: String,
    priority: String,
    templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProgressNoteTemplate' },
    definitionSnapshot: mongoose.Schema.Types.Mixed,
    attachments: { type: [mongoose.Schema.Types.Mixed], default: [] },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, maxlength: 500 },
    noteVersion: Number,
    noteRevision: Number,
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'progress_note_versions',
  },
);

progressNoteVersionSchema.index({ noteId: 1, createdAt: -1 });

module.exports = mongoose.model('ProgressNoteVersion', progressNoteVersionSchema);
