import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Eye, FileText, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { cloudinaryThumbUrl } from '../../documents/DocumentThumb';

function AttachmentThumb({ doc, name, pdf, image }) {
  const [broken, setBroken] = useState(false);
  const thumbSrc = !broken && (image || pdf)
    ? cloudinaryThumbUrl(doc.url, { pdf })
    : null;

  if (thumbSrc) {
    return (
      <img
        src={thumbSrc}
        alt={name}
        className="h-full w-full object-cover"
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center">
      <FileText
        className={`h-6 w-6 ${pdf ? 'text-fg-error' : 'text-fg-secondary'}`}
        aria-hidden="true"
      />
      <span className="line-clamp-2 w-full text-body-sm leading-tight text-fg-secondary">
        {name}
      </span>
    </div>
  );
}

AttachmentThumb.propTypes = {
  doc: PropTypes.object.isRequired,
  name: PropTypes.string.isRequired,
  pdf: PropTypes.bool,
  image: PropTypes.bool,
};

const ALLOWED = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const MAX_BYTES = 8 * 1024 * 1024;
const CLOUD_NAME = 'dgsphdhns';
const UPLOAD_PRESET = 'Certificate(Saas)';
const DEFAULT_FOLDER = 'SAAS(Support Worker)/progress-notes';

const isPdfDocument = (doc) => {
  const name = doc?.originalName || doc?.filename || doc?.fileName || '';
  const mime = doc?.mimeType || doc?.fileType || '';
  const url = doc?.url || '';
  return (
    mime === 'application/pdf'
    || /\.pdf($|\?)/i.test(name)
    || /\.pdf($|\?)/i.test(url)
  );
};

const isImageDocument = (doc) => {
  if (isPdfDocument(doc)) return false;
  const mime = doc?.mimeType || doc?.fileType || '';
  if (String(mime).startsWith('image/')) return true;
  const name = doc?.originalName || doc?.filename || doc?.url || '';
  return /\.(jpe?g|png|webp|gif)($|\?)/i.test(name);
};

const displayName = (doc) =>
  doc?.originalName || doc?.fileName || doc?.filename || 'Attachment';

/**
 * Upload a single file to Cloudinary (same preset as certifications).
 * PDFs go through image/upload so first-page thumbs still work when possible.
 */
export const uploadNoteAttachmentFile = async (file, folder = DEFAULT_FOLDER) => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', UPLOAD_PRESET);
  formData.append('folder', folder);
  const endpoint = file.type === 'application/pdf'
    ? `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`
    : `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;
  const response = await fetch(endpoint, { method: 'POST', body: formData });
  if (!response.ok) throw new Error('Upload failed');
  const data = await response.json();
  if (!data?.secure_url) throw new Error('Upload failed — no URL returned');
  return {
    url: data.secure_url,
    filename: data.public_id || file.name,
    originalName: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size || 0,
    publicId: data.public_id,
  };
};

/**
 * Certification-style attachment grid for progress notes:
 * thumbnail tiles, upload spinner, preview / replace / delete overlays.
 */
const NoteAttachmentsField = ({
  attachments = [],
  maxFiles = 10,
  disabled = false,
  busyId = null,
  error = '',
  onUpload,
  onReplace,
  onRemove,
  onPreview,
}) => {
  const inputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [replacingId, setReplacingId] = useState(null);
  const [localError, setLocalError] = useState('');

  const showError = localError || error;
  const atLimit = attachments.length >= maxFiles;
  const canUpload = !atLimit && !disabled && !uploading && !replacingId && !busyId;

  const validateFiles = (files, remaining) => {
    if (remaining <= 0) {
      setLocalError(`You can upload up to ${maxFiles} files`);
      return [];
    }
    const accepted = files.slice(0, remaining).filter((file) => {
      if (!ALLOWED.includes(file.type)) return false;
      if (file.size > MAX_BYTES) return false;
      return true;
    });
    if (!accepted.length) {
      setLocalError('Use PDF, JPG, PNG, or WebP under 8MB.');
      return [];
    }
    setLocalError('');
    return accepted;
  };

  const handleAddFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;

    const accepted = validateFiles(files, maxFiles - attachments.length);
    if (!accepted.length) return;

    setUploading(true);
    try {
      for (const file of accepted) {
        const uploaded = await uploadNoteAttachmentFile(file);
        await onUpload?.(uploaded);
      }
    } catch (err) {
      setLocalError(err?.message || 'Upload failed. Try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceFile = async (event) => {
    const file = event.target.files?.[0];
    const targetId = replacingId;
    event.target.value = '';
    if (!file || !targetId) {
      setReplacingId(null);
      return;
    }

    if (!ALLOWED.includes(file.type) || file.size > MAX_BYTES) {
      setLocalError('Use PDF, JPG, PNG, or WebP under 8MB.');
      setReplacingId(null);
      return;
    }

    setLocalError('');
    try {
      const uploaded = await uploadNoteAttachmentFile(file);
      await onReplace?.(targetId, uploaded);
    } catch (err) {
      setLocalError(err?.message || 'Replace failed. Try again.');
    } finally {
      setReplacingId(null);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-body-sm font-medium text-fg-primary">Attachments</p>
          <p className="mt-1 text-body-sm text-fg-secondary">
            PDF, JPG, PNG, or WebP. Max 8MB each, up to {maxFiles}.
          </p>
        </div>
        <p className="text-body-sm tabular-nums text-fg-secondary">
          {attachments.length} of {maxFiles}
        </p>
      </div>

      <ul className="flex flex-wrap gap-3">
        {attachments.map((doc) => {
          const name = displayName(doc);
          const pdf = isPdfDocument(doc);
          const image = isImageDocument(doc);
          const id = doc._id || doc.url;
          const tileKey = doc._id || doc.clientKey || id;
          const tileBusy = busyId === tileKey || replacingId === tileKey;

          return (
            <li
              key={tileKey}
              className="group relative h-24 w-24 overflow-hidden rounded-sm border border-border-default bg-bg-secondary"
            >
              <AttachmentThumb doc={doc} name={name} pdf={pdf} image={image} />

              {tileBusy ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-bg-overlay">
                  <span
                    className="size-5 animate-spin rounded-full border-2 border-border-default border-t-border-brand"
                    aria-hidden="true"
                  />
                  <span className="text-body-sm text-fg-on-inverse">
                    {replacingId === tileKey ? 'Replacing' : 'Removing'}
                  </span>
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-bg-overlay opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    type="button"
                    aria-label={`Preview ${name}`}
                    disabled={disabled || uploading || Boolean(replacingId) || Boolean(busyId)}
                    onClick={() => onPreview?.(doc)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-bg-primary text-fg-primary shadow-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Replace ${name}`}
                    disabled={disabled || uploading || Boolean(replacingId) || Boolean(busyId)}
                    onClick={() => {
                      setReplacingId(tileKey);
                      window.setTimeout(() => replaceInputRef.current?.click(), 0);
                    }}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-bg-primary text-fg-primary shadow-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    disabled={disabled || uploading || Boolean(replacingId) || Boolean(busyId)}
                    onClick={() => onRemove?.(doc)}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-bg-error-solid text-fg-on-error shadow-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus-error)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          );
        })}

        {canUpload || uploading ? (
          <li>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              disabled={!canUpload}
              onChange={handleAddFiles}
            />
            <button
              type="button"
              disabled={!canUpload}
              aria-label="Upload attachments"
              aria-busy={uploading}
              onClick={() => inputRef.current?.click()}
              className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-border-default bg-bg-secondary text-fg-secondary hover:border-border-brand hover:bg-bg-brand-subtle hover:text-fg-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <span
                  className="size-5 animate-spin rounded-full border-2 border-border-default border-t-border-brand"
                  aria-hidden="true"
                />
              ) : (
                <Plus className="h-5 w-5" aria-hidden="true" />
              )}
              <span className="text-body-sm">
                {uploading ? 'Uploading' : 'Upload'}
              </span>
            </button>
          </li>
        ) : null}
      </ul>

      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleReplaceFile}
      />

      {attachments.length === 0 && !uploading ? (
        <p className="text-body-sm text-fg-secondary">No attachments yet.</p>
      ) : null}

      {showError ? (
        <p className="text-body-sm text-fg-error" role="alert">{showError}</p>
      ) : null}
    </section>
  );
};

NoteAttachmentsField.propTypes = {
  attachments: PropTypes.array,
  maxFiles: PropTypes.number,
  disabled: PropTypes.bool,
  busyId: PropTypes.string,
  error: PropTypes.string,
  onUpload: PropTypes.func,
  onReplace: PropTypes.func,
  onRemove: PropTypes.func,
  onPreview: PropTypes.func,
};

export default NoteAttachmentsField;
