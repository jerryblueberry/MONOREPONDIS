import PropTypes from 'prop-types';
import {
  AlertTriangle,
  Eye,
  FileText,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Badge } from '../../../ui/badge';
import {
  certStatusLabel,
  certStatusVariant,
  computeMissingFields,
  daysRemainingLabel,
  formatCertDate,
  formatFieldLabel,
  getComputedStatus,
} from './certHelpers';

const isImageDoc = (doc) => {
  const mime = doc?.fileType || doc?.type || '';
  if (mime.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif)($|\?)/i.test(doc?.fileName || doc?.url || '');
};

const CertificationListRow = ({
  cert,
  kind = 'professional',
  onEdit,
  onDelete,
  onReplace,
  onPreview,
  onEditHover,
  showEdit = true,
  showReplace = false,
}) => {
  const title = kind === 'other'
    ? (cert?.certificationTitle || 'Other certification')
    : (cert?.certificationType?.name || cert?.certTypeName || 'Certification');
  const status = getComputedStatus(cert);
  const missing = kind === 'professional' ? computeMissingFields(cert) : [];
  const docs = Array.isArray(cert?.documents) ? cert.documents : [];
  const expiry = formatCertDate(cert?.expiryDate);
  const issued = formatCertDate(cert?.issuedDate);
  const remaining = daysRemainingLabel(cert);
  const meta = [
    issued ? `Issued ${issued}` : null,
    expiry ? `Expires ${expiry}` : null,
    remaining,
  ].filter(Boolean);

  return (
    <li className="border-b border-border-default last:border-b-0">
      <div className="flex items-start gap-3 py-3 sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 text-body-md font-medium text-fg-primary">{title}</p>
            <Badge size="lg" variant={certStatusVariant(status)} fill="subtle">
              {certStatusLabel(status)}
            </Badge>
          </div>

          {meta.length > 0 ? (
            <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
              {meta.join(' · ')}
            </p>
          ) : null}

          {cert?.rejectionReason ? (
            <p className="mt-1.5 text-body-sm text-fg-error">
              Rejected: {cert.rejectionReason}
            </p>
          ) : null}

          {missing.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-fg-error" aria-hidden="true" />
              <span className="text-body-sm text-fg-error">Missing</span>
              {missing.slice(0, 3).map((field) => (
                <Badge key={field} size="lg" variant="error" fill="subtle">
                  {formatFieldLabel(field)}
                </Badge>
              ))}
              {missing.length > 3 ? (
                <span className="text-body-sm text-fg-secondary">+{missing.length - 3}</span>
              ) : null}
            </div>
          ) : null}

          {docs.length > 0 ? (
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {docs.map((doc) => {
                const name = doc.fileName || 'Document';
                const image = isImageDoc(doc);
                return (
                  <li key={doc.publicId || doc.uid || doc.url}>
                    <button
                      type="button"
                      title={name}
                      aria-label={`Preview ${name}`}
                      onClick={() => onPreview?.(doc, cert)}
                      className="group relative h-14 w-14 cursor-pointer overflow-hidden rounded-sm border border-border-default bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      {image ? (
                        <img src={doc.url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 px-1">
                          <FileText className="h-4 w-4 text-fg-error" aria-hidden="true" />
                          <span className="line-clamp-1 w-full text-center text-[11px] leading-tight text-fg-secondary">
                            PDF
                          </span>
                        </span>
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-bg-overlay opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="inline-flex size-7 items-center justify-center rounded-sm bg-bg-primary text-fg-primary shadow-sm">
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {showReplace && onReplace ? (
            <button
              type="button"
              aria-label={`Upload replacement for ${title}`}
              onClick={onReplace}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-body-sm font-medium text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Replace
            </button>
          ) : null}
          {showEdit && onEdit ? (
            <button
              type="button"
              aria-label={`Edit ${title}`}
              onMouseEnter={onEditHover}
              onFocus={onEditHover}
              onClick={onEdit}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-body-sm font-medium text-fg-brand hover:bg-bg-brand-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              aria-label={`Delete ${title}`}
              onClick={onDelete}
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-sm text-fg-error hover:bg-bg-error-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus-error)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
};

CertificationListRow.propTypes = {
  cert: PropTypes.object.isRequired,
  kind: PropTypes.oneOf(['professional', 'other']),
  onEdit: PropTypes.func,
  onDelete: PropTypes.func,
  onReplace: PropTypes.func,
  onPreview: PropTypes.func,
  onEditHover: PropTypes.func,
  showEdit: PropTypes.bool,
  showReplace: PropTypes.bool,
};

export default CertificationListRow;
