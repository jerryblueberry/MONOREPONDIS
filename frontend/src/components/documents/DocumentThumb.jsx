import { useState } from 'react';
import { File, FileText } from 'lucide-react';

export const sniffFileType = (doc) => {
  const explicit = String(doc?.fileType || '').toLowerCase();
  if (explicit.startsWith('image/') || explicit === 'application/pdf') return explicit;
  if (explicit.includes('pdf')) return 'application/pdf';
  if (explicit.includes('image') || explicit.includes('jpg') || explicit.includes('jpeg') || explicit.includes('png')) {
    return 'image/jpeg';
  }

  const url = String(doc?.url || '').toLowerCase();
  const name = String(doc?.fileName || doc?.documentName || '').toLowerCase();
  const type = String(doc?.documentType || '').toLowerCase();
  const haystack = `${url} ${name} ${type}`;

  if (haystack.includes('.pdf') || type.includes('pdf')) return 'application/pdf';
  if (haystack.includes('.png') || type.includes('png')) return 'image/png';
  if (haystack.includes('.gif')) return 'image/gif';
  if (haystack.includes('.webp')) return 'image/webp';
  if (
    haystack.includes('.jpg')
    || haystack.includes('.jpeg')
    || type.includes('image')
  ) {
    return 'image/jpeg';
  }

  return 'application/octet-stream';
};

const isImageFile = (fileType) => String(fileType || '').startsWith('image/');
const isPdfFile = (fileType) => fileType === 'application/pdf';

/** Compact Cloudinary transform for thumbs (images + PDF first page). */
export const cloudinaryThumbUrl = (url, { pdf = false } = {}) => {
  if (!url || typeof url !== 'string' || !url.includes('/upload/')) return url;
  if (/\/upload\/(?:[^/]+,)*?(?:w_|c_|f_)/.test(url)) return url;
  const transform = pdf
    ? 'f_jpg,pg_1,c_fill,w_96,h_96,q_auto'
    : 'c_fill,w_96,h_96,f_auto,q_auto';
  return url.replace('/upload/', `/upload/${transform}/`);
};

/**
 * Clickable document thumbnail for admin lists and certification rows.
 * Opens preview via onPreview(doc) — same contract as DocumentPreview.
 */
export function DocumentThumb({
  doc,
  onPreview,
  size = 'md',
  className = '',
  label,
}) {
  const fileType = sniffFileType(doc);
  const image = isImageFile(fileType);
  const pdf = isPdfFile(fileType);
  const [broken, setBroken] = useState(false);
  const canPreview = Boolean(doc?.url);
  const thumbSrc = canPreview && !broken
    ? cloudinaryThumbUrl(doc.url, { pdf })
    : null;
  const showImage = Boolean(thumbSrc) && (image || pdf) && !broken;
  const title = label || doc?.fileName || doc?.documentName || 'document';
  const sizeClass = size === 'lg' ? 'size-14' : size === 'sm' ? 'size-9' : 'size-12';

  return (
    <button
      type="button"
      disabled={!canPreview}
      aria-label={`Preview ${title}`}
      title={canPreview ? 'Open preview' : 'No preview available'}
      onClick={(event) => {
        event.stopPropagation();
        if (canPreview) onPreview?.(doc);
      }}
      className={[
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border-default bg-bg-secondary',
        sizeClass,
        canPreview
          ? 'cursor-pointer hover:border-border-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]'
          : 'cursor-not-allowed opacity-60',
        className,
      ].filter(Boolean).join(' ')}
    >
      {showImage ? (
        <img
          src={thumbSrc}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : pdf ? (
        <FileText className="size-5 text-fg-brand" aria-hidden="true" />
      ) : (
        <File className="size-5 text-fg-tertiary" aria-hidden="true" />
      )}
    </button>
  );
}

export default DocumentThumb;
