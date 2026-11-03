import { useState } from 'react';
import PropTypes from 'prop-types';
import { Download, Eye, FileText, Pencil, Plus, Upload } from 'lucide-react';
import { Button } from '../../../ui/button/button';
import {
  editControlClassName,
  sectionClassName,
  sectionHeaderClassName,
} from './workHistoryUi';

const CVResumeCard = ({
  cvUrl = null,
  fileName = null,
  onEdit,
  onPreview,
  onDownload,
}) => {
  const [thumbFailed, setThumbFailed] = useState(false);
  const hasCV = Boolean(cvUrl);
  const urlLower = String(cvUrl || '').toLowerCase();
  const isPdf = urlLower.includes('.pdf');
  const isImage = /\.(jpe?g|png|gif|webp)(\?|$)/i.test(urlLower);
  const displayName = fileName || (isPdf ? 'Resume.pdf' : 'Resume');

  const openPreview = () => {
    onPreview?.({
      url: cvUrl,
      fileName: displayName,
      fileType: isPdf ? 'application/pdf' : isImage ? 'image/jpeg' : 'image',
    });
  };

  return (
    <section className={sectionClassName} aria-labelledby="resume-cv-heading">
      <div className={sectionHeaderClassName}>
        <div className="min-w-0 flex-1">
          <h2 id="resume-cv-heading" className="text-body-md font-medium text-fg-primary">
            Resume / CV
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Your professional document.
          </p>
        </div>
        {hasCV ? (
          <button
            type="button"
            aria-label="Edit resume"
            onClick={onEdit}
            className={`${editControlClassName} -mt-0.5`}
          >
            <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
            Edit
          </button>
        ) : null}
      </div>

      {hasCV ? (
        <div className="flex flex-col gap-4 pt-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openPreview}
              aria-label="Preview resume"
              className="relative flex h-20 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-border-default bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              {isImage && !thumbFailed ? (
                <img
                  src={cvUrl}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={() => setThumbFailed(true)}
                />
              ) : (
                <FileText className="h-6 w-6 text-fg-brand" aria-hidden="true" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-md font-medium text-fg-primary">{displayName}</p>
              <p className="mt-0.5 text-body-sm text-fg-secondary">
                {isPdf ? 'PDF ready to share' : 'Document ready to share'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              leadingIcon={<Eye className="shrink-0" aria-hidden="true" />}
              onClick={openPreview}
              className="w-full min-w-0 cursor-pointer"
            >
              Preview
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              leadingIcon={<Download className="shrink-0" aria-hidden="true" />}
              onClick={() => onDownload?.(cvUrl)}
              className="w-full min-w-0 cursor-pointer"
            >
              Download
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
            <Upload className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="max-w-sm">
            <p className="text-body-md font-medium text-fg-primary">No resume yet</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Upload a PDF, JPG, or PNG (max 5MB).
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={onEdit}
            className="w-full cursor-pointer sm:w-auto"
          >
            Add resume
          </Button>
        </div>
      )}
    </section>
  );
};

CVResumeCard.propTypes = {
  cvUrl: PropTypes.string,
  fileName: PropTypes.string,
  onEdit: PropTypes.func,
  onPreview: PropTypes.func,
  onDownload: PropTypes.func,
};

export default CVResumeCard;
