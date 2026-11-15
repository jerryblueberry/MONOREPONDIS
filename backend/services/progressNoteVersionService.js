const ProgressNoteVersion = require('../models/ProgressNote/progress-note-version-model');

async function writeNoteVersion(note, { event, authorId, reason, session } = {}) {
  if (!note?._id) return null;
  const payload = {
    noteId: note._id,
    event,
    title: note.title,
    content: note.content,
    structuredData: note.structuredData,
    category: note.category,
    priority: note.priority,
    templateId: note.templateId,
    definitionSnapshot: note.definitionSnapshot,
    attachments: (note.attachments || [])
      .filter((a) => !a.discardedAt)
      .map((a) => ({
        filename: a.filename,
        originalName: a.originalName,
        mimeType: a.mimeType,
        size: a.size,
        url: a.url,
        publicId: a.publicId,
        uploadedAt: a.uploadedAt,
      })),
    authorId,
    reason: reason ? String(reason).slice(0, 500) : undefined,
    noteVersion: note.version,
    noteRevision: note.revision,
  };

  const docs = await ProgressNoteVersion.create([payload], session ? { session } : undefined);
  return docs[0];
}

async function listVersions(noteId, { limit = 50 } = {}) {
  return ProgressNoteVersion.find({ noteId })
    .sort({ createdAt: -1 })
    .limit(Math.min(limit, 100))
    .lean();
}

module.exports = {
  writeNoteVersion,
  listVersions,
};
