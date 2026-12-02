import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Eye, FileText, Plus, Trash2 } from 'lucide-react';
import { uploadCertDocument } from '../workerDashboard/components/DashboardCertificates/certHelpers';

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
const MAX_BYTES = 5 * 1024 * 1024;

const isPdfDocument = (doc) => {
  const name = doc?.fileName || doc?.name || '';
  const mime = doc?.fileType || doc?.type || '';
  const url = doc?.url || '';
  return (
    mime === 'application/pdf'
    || /\.pdf($|\?)/i.test(name)
    || /\.pdf($|\?)/i.test(url)
  );
};

const isImageDocument = (doc) => {
  if (isPdfDocument(doc)) return false;
  const mime = doc?.fileType || doc?.type || '';
  if (mime.startsWith('image/')) return true;
  const name = doc?.fileName || doc?.name || doc?.url || '';
  return /\.(jpe?g|png|webp|gif)($|\?)/i.test(name);
};

const CertDocumentsField = ({
  documents = [],
  onChange,
  onPreview,
  onRemove,
  maxFiles = 2,
  folder = 'SAAS(Support Worker)',
  disabled = false,
  error = '',
  required = false,
}) => {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;

    if (files.length > maxFiles) {
      setLocalError(`You can upload up to ${maxFiles} documents`);
      return;
    }

    const accepted = files.slice(0, maxFiles).filter((file) => {
      if (!ALLOWED.includes(file.type)) return false;
      if (file.size > MAX_BYTES) return false;
      return true;
    });

    if (!accepted.length) {
      setLocalError('Use PDF, JPG, or PNG under 5MB.');
      return;
    }

    setLocalError('');
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of accepted) {
        uploaded.push(await uploadCertDocument(file, folder));
      }
      // Replace a single existing file on re-upload so preview does not keep a 404 URL
      const next = (documents.length === 1 && uploaded.length === 1)
        ? uploaded
        : [...uploaded, ...documents].slice(0, maxFiles);
      onChange?.(next);
    } catch (err) {
      setLocalError(err?.message || 'Upload failed. Try again.');
    } finally {
      setUploading(false);
    }
  };

  const showError = localError || error;
  const canUpload = !disabled && !uploading;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-body-sm font-medium text-fg-primary">
            Documents
            {required ? <span className="text-fg-error" aria-hidden="true"> *</span> : null}
          </p>
          <p className="mt-1 text-body-sm text-fg-secondary">
            PDF, JPG, or PNG. Max 5MB each, up to {maxFiles}. After upload, we can suggest values for empty certificate fields — you can still edit everything manually.
          </p>
        </div>
        <p className="text-body-sm tabular-nums text-fg-secondary">
          {documents.length} of {maxFiles}
        </p>
      </div>

      <ul className="flex flex-wrap gap-3">
        {documents.map((doc) => {
          const name = doc.fileName || doc.name || 'Document';
          const pdf = isPdfDocument(doc);
          const image = isImageDocument(doc);
          let previewSrc = doc.thumbUrl || null;
          if (!previewSrc && image && doc.url) previewSrc = doc.url;
          if (
            !previewSrc
            && pdf
            && typeof doc.url === 'string'
            && doc.url.includes('/upload/')
          ) {
            previewSrc = doc.url.replace(
              '/upload/',
              '/upload/f_jpg,pg_1,c_fill,w_240,h_240,q_auto/',
            );
          }

          return (
            <li
              key={doc.publicId || doc.uid || doc.url || name}
              className="group relative h-24 w-24 overflow-hidden rounded-sm border border-border-default bg-bg-secondary"
            >
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt={name}
                  className="h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                    const fallback = event.currentTarget.nextElementSibling
                    if (fallback) fallback.classList.remove('hidden')
                  }}
                />
              ) : null}
              <div
                className={`flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center ${previewSrc ? 'hidden' : ''}`}
              >
                  <FileText
                    className={`h-6 w-6 ${pdf ? 'text-fg-error' : 'text-fg-secondary'}`}
                    aria-hidden="true"
                  />
                  <span className="line-clamp-2 w-full text-body-sm leading-tight text-fg-secondary">
                    {name}
                  </span>
              </div>

              <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-bg-overlay opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <button
                  type="button"
                  aria-label={`Preview ${name}`}
                  disabled={disabled || uploading}
                  onClick={() => onPreview?.(doc)}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-bg-primary text-fg-primary shadow-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  disabled={disabled || uploading}
                  onClick={() => onRemove?.(doc)}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border-0 bg-bg-error-solid text-fg-on-error shadow-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus-error)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}

        {canUpload || uploading ? (
          <li>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              multiple
              className="sr-only"
              disabled={!canUpload}
              onChange={handleFiles}
            />
            <button
              type="button"
              disabled={!canUpload}
              aria-label="Upload documents"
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

      {documents.length === 0 && !uploading ? (
        <p className="text-body-sm text-fg-secondary">No documents uploaded yet.</p>
      ) : null}

      {showError ? (
        <p className="text-body-sm text-fg-error" role="alert">{showError}</p>
      ) : null}
    </section>
  );
};

CertDocumentsField.propTypes = {
  documents: PropTypes.array,
  onChange: PropTypes.func,
  onPreview: PropTypes.func,
  onRemove: PropTypes.func,
  maxFiles: PropTypes.number,
  folder: PropTypes.string,
  disabled: PropTypes.bool,
  error: PropTypes.string,
  required: PropTypes.bool,
};

export default CertDocumentsField;
