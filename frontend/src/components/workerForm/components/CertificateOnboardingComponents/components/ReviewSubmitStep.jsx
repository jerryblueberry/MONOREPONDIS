import React, { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import dayjs from 'dayjs';
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Eye,
  FileCheck2,
  FileText,
  Globe,
  HeartPulse,
  IdCard,
  Landmark,
  Pencil,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import AddOtherCertificate from '../../../../WorkerCertificateOnboarding/AddOtherCertificate';
import { Badge } from '../../../../ui/badge/badge';
import { Button } from '../../../../ui/button/button';
import {
  formatFieldLabel,
  isDegreeMissing,
  isWorkingWithChildrenCheckType,
} from '../utils/certificationHelpers';

const looksLikeUrl = (value) => (
  typeof value === 'string'
  && (/^https?:\/\//i.test(value) || value.includes('res.cloudinary.com') || value.includes('/upload/'))
);

const looksLikeGeneratedId = (value) => (
  typeof value === 'string'
  && (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(value)
    || /^[a-z0-9]{16,}\.(jpe?g|png|webp|gif|pdf)$/i.test(value))
);

const isFriendlyDocumentName = (value) => (
  Boolean(value)
  && !looksLikeUrl(value)
  && !looksLikeGeneratedId(value)
);

const getDocumentLabel = (doc, index = 0) => {
  const candidates = [doc?.fileName, doc?.name, doc?.originalFilename];
  for (const candidate of candidates) {
    if (isFriendlyDocumentName(candidate)) return candidate;
  }
  return `Document ${index + 1}`;
};

const isPdfDocument = (doc) => {
  const mime = doc?.fileType || doc?.mimeType || doc?.type || '';
  const name = doc?.fileName || doc?.name || doc?.url || '';
  return mime === 'application/pdf' || /\.pdf($|\?)/i.test(name);
};

const isImageDocument = (doc) => {
  if (isPdfDocument(doc)) return false;
  const mime = doc?.fileType || doc?.mimeType || doc?.type || '';
  const name = doc?.fileName || doc?.name || doc?.url || '';
  return mime.includes('image') || /\.(jpe?g|png|webp|gif)($|\?)/i.test(name);
};

const getDocumentThumbSrc = (doc) => {
  if (!doc) return null;
  if (doc.thumbUrl) return doc.thumbUrl;
  if (isImageDocument(doc) && doc.url) return doc.url;
  return null;
};

const CATEGORY_ICONS = {
  Citizenship: IdCard,
  Identity: FileCheck2,
  Visa: Globe,
  Training: ShieldCheck,
  Industry: Shield,
  License: Car,
  Health: HeartPulse,
  Financial: Landmark,
};

const formatFieldValue = (field, value) => {
  if (field === 'degree' || field === 'insuranceType') {
    if (isDegreeMissing(value)) return null;
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw === 'string' && raw.startsWith('Other|')) return raw.slice(6);
    return Array.isArray(value) ? value.join(', ') : String(raw);
  }
  if (value == null || value === '') return null;
  if (field.toLowerCase().includes('date')) {
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed.format('DD/MM/YYYY') : null;
  }
  return String(value);
};

const getCertIcon = (type) => {
  if (type?.isVisa) return Globe;
  return (type?.category && CATEGORY_ICONS[type.category]) || ShieldCheck;
};

const ReviewSubmitStep = ({
  selectedCerts,
  certificationTypes,
  requiredCerts,
  progress,
  otherCertifications,
  isCertComplete,
  allRequiredCertsAdded,
  getRequiredCertsAddedCount,
  requiredCertsCount,
  onEditCertification,
  onRemoveCertification,
  onSubmit,
  submitLoading,
  onDocumentPreview,
  onEditOtherCertificate,
  onNavigateToStep,
  addOtherCertificate,
  removeOtherCertificate,
  uploadToCloudinary,
  DocumentTrackingService,
  deleteCloudinaryImage,
  currentStep,
  otherCertDrawerOpen,
  setOtherCertDrawerOpen,
  editingOtherCertIndex,
  setEditingOtherCertIndex,
}) => {
  const ready = progress === 100 && allRequiredCertsAdded();
  const remainingRequired = Math.max(requiredCertsCount - getRequiredCertsAddedCount(), 0);
  const [certsOpen, setCertsOpen] = useState(true);

  const certRows = useMemo(
    () =>
      (selectedCerts || []).map((cert, index) => {
        const type = certificationTypes.find((item) => item._id === cert.certificationType);
        return {
          cert,
          index,
          type,
          isComplete: isCertComplete(cert),
          isRequired: requiredCerts.some((rc) => rc._id === cert.certificationType),
        };
      }),
    [selectedCerts, certificationTypes, requiredCerts, isCertComplete],
  );

  const completeCount = certRows.filter((row) => row.isComplete).length;

  return (
    <div className="flex flex-col gap-6">
      <header className="min-w-0">
        <h1 className="text-display-xs font-semibold text-fg-primary">Review & submit</h1>
        <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
          Check your certifications, then submit to continue onboarding.
        </p>
      </header>

      <section className="rounded-md border border-border-default bg-bg-primary">
        <div className="flex flex-col gap-3 border-b border-border-default px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <h2 className="text-body-md font-semibold text-fg-primary">Submission progress</h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              {ready
                ? 'Everything required is complete.'
                : 'Finish incomplete items before you submit.'}
            </p>
          </div>
          <Badge
            size="lg"
            variant={ready ? 'success' : progress > 0 ? 'warning' : 'gray'}
            fill="subtle"
            className="tabular-nums"
          >
            {progress}%
          </Badge>
        </div>

        <div className="px-4 py-4 sm:px-6">
          <div
            className="h-2 overflow-hidden rounded-full bg-bg-tertiary"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Certification submission progress"
          >
            <div
              className={[
                'h-full rounded-full transition-[width] duration-300 ease-out',
                ready ? 'bg-bg-success-solid' : 'bg-bg-brand-solid',
              ].join(' ')}
              style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
            />
          </div>

          {ready ? (
            <div
              role="status"
              className="mt-4 flex items-start gap-3 rounded-md border border-border-success bg-bg-success-subtle px-4 py-3"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-fg-success" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-body-sm font-medium text-fg-primary">Ready to submit</p>
                <p className="mt-1 text-body-sm text-fg-secondary">
                  Review the list below, then submit to continue onboarding.
                </p>
              </div>
            </div>
          ) : (
            <div
              role="status"
              className="mt-4 flex items-start gap-3 rounded-md border border-border-warning bg-bg-warning-subtle px-4 py-3"
            >
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-fg-warning" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-body-sm font-medium text-fg-primary">Incomplete information</p>
                <p className="mt-1 text-body-sm text-fg-secondary">
                  Some certifications still need details or documents.
                </p>
                {onNavigateToStep ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="mt-2 h-auto cursor-pointer px-0"
                    onClick={() => onNavigateToStep(1)}
                  >
                    Go back to add certifications
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-md border border-border-default bg-bg-primary">
        <button
          type="button"
          id="your-certifications-trigger"
          aria-expanded={certsOpen}
          aria-controls="your-certifications-panel"
          onClick={() => setCertsOpen((open) => !open)}
          className="flex w-full cursor-pointer items-start gap-3 px-4 py-4 text-left sm:px-6 sm:py-5 focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-body-md font-semibold text-fg-primary">Your certifications</h2>
              <Badge
                size="lg"
                variant={completeCount === certRows.length && certRows.length > 0 ? 'success' : 'brand'}
                fill="subtle"
                className="tabular-nums"
              >
                {completeCount}/{certRows.length || 0}
              </Badge>
            </div>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Open an item to review details or make a change.
            </p>
            {!certsOpen ? (
              <div className="mt-3 rounded-sm border border-border-strong bg-bg-secondary px-3 py-3 sm:px-4">
                <p className="text-body-sm text-fg-secondary">Status</p>
                <p className="mt-0.5 text-body-md font-medium text-fg-primary">
                  {certRows.length === 0
                    ? 'No certifications added yet'
                    : completeCount === certRows.length
                      ? `All ${certRows.length} complete`
                      : `${completeCount} of ${certRows.length} complete`}
                </p>
              </div>
            ) : null}
          </div>
          <ChevronDown
            className={`mt-0.5 size-5 shrink-0 text-fg-secondary transition-transform ${certsOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {certsOpen ? (
          <div
            id="your-certifications-panel"
            role="region"
            aria-labelledby="your-certifications-trigger"
            className="border-t border-border-default"
          >
            {certRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-body-sm text-fg-secondary sm:px-6">
                No certifications added yet.
              </p>
            ) : (
              <ul>
                {certRows.map(({ cert, index, type, isComplete, isRequired }) => {
                  const Icon = getCertIcon(type);
                  const missingDocs = type?.documentRequired
                    && (!cert.documents || cert.documents.length === 0);
                  const wwccIncomplete = isWorkingWithChildrenCheckType(type) && !isComplete;
                  const summaryParts = (type?.requiredFields || [])
                    .map((field) => {
                      const formatted = formatFieldValue(field, cert[field]);
                      if (!formatted) return null;
                      return `${formatFieldLabel(field)}: ${formatted}`;
                    })
                    .filter(Boolean);
                  const docCount = cert.documents?.length || 0;

                  return (
                    <li key={`${cert.certificationType}-${index}`} className="border-b border-border-default last:border-b-0">
                      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
                        <button
                          type="button"
                          onClick={() => onEditCertification(index)}
                          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-sm text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                        >
                          <span
                            className={[
                              'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
                              isComplete
                                ? 'bg-bg-success-subtle text-fg-success'
                                : 'bg-bg-warning-subtle text-fg-warning',
                            ].join(' ')}
                            aria-hidden="true"
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="text-body-md font-medium text-fg-primary">
                                {cert.certTypeName || type?.name || 'Certification'}
                              </span>
                              {isRequired ? (
                                <span className="text-fg-error" aria-label="Required">*</span>
                              ) : (
                                <Badge size="lg" variant="gray" fill="subtle">Optional</Badge>
                              )}
                            </span>

                            {isComplete ? (
                              <span className="mt-1 block text-body-sm text-fg-secondary">
                                {[
                                  summaryParts[0],
                                  type?.documentRequired
                                    ? `${docCount} document${docCount === 1 ? '' : 's'}`
                                    : null,
                                ].filter(Boolean).join(' · ') || 'Ready for submission'}
                              </span>
                            ) : (
                              <span className="mt-2 flex flex-wrap items-center gap-2">
                                <AlertTriangle className="h-4 w-4 text-fg-error" aria-hidden="true" />
                                <span className="text-body-sm text-fg-error">Missing</span>
                                {(type?.requiredFields || [])
                                  .filter((field) => !formatFieldValue(field, cert[field]))
                                  .map((field) => (
                                    <Badge key={field} size="lg" variant="error" fill="subtle">
                                      {formatFieldLabel(field)}
                                    </Badge>
                                  ))}
                                {missingDocs ? (
                                  <Badge size="lg" variant="error" fill="subtle">Documents</Badge>
                                ) : null}
                              </span>
                            )}
                          </span>
                        </button>

                        <div className="flex shrink-0 items-center gap-2 sm:self-center">
                          {isComplete ? (
                            <Badge size="lg" variant="success" fill="subtle" className="gap-1.5">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Completed
                            </Badge>
                          ) : null}
                          <Button
                            type="button"
                            variant={isComplete ? 'secondary' : 'primary'}
                            size="md"
                            className="w-full cursor-pointer sm:w-auto"
                            leadingIcon={<Pencil aria-hidden="true" />}
                            onClick={() => onEditCertification(index)}
                          >
                            {isComplete ? 'Edit' : 'Continue'}
                          </Button>
                        </div>
                      </div>

                      {isComplete && docCount > 0 ? (
                        <div className="px-4 pb-4 pl-[4.25rem] sm:px-6 sm:pl-[4.75rem]">
                          <p className="mb-2 text-body-sm font-medium text-fg-primary">
                            Documents
                          </p>
                          <div className="flex flex-wrap gap-3">
                            {cert.documents.map((doc, docIndex) => {
                              const label = getDocumentLabel(doc, docIndex);
                              const thumbSrc = getDocumentThumbSrc(doc);
                              const pdf = isPdfDocument(doc);
                              return (
                                <button
                                  key={doc.uid || doc.publicId || docIndex}
                                  type="button"
                                  onClick={() => onDocumentPreview?.(doc)}
                                  aria-label={`Review ${label}`}
                                  className="group relative h-24 w-24 cursor-pointer overflow-hidden rounded-lg border border-border-default bg-bg-secondary text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                                >
                                  {thumbSrc ? (
                                    <img
                                      src={thumbSrc}
                                      alt=""
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center">
                                      {pdf ? (
                                        <FileText className="size-6 text-fg-error" aria-hidden="true" />
                                      ) : (
                                        <FileText className="size-6 text-fg-secondary" aria-hidden="true" />
                                      )}
                                      <span className="line-clamp-2 w-full text-body-sm leading-tight text-fg-secondary">
                                        {label}
                                      </span>
                                    </div>
                                  )}
                                  <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-bg-overlay opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                    <span className="inline-flex items-center gap-1 rounded-md border-0 bg-bg-primary px-2 py-1 text-body-sm font-medium text-fg-primary shadow-sm">
                                      <Eye className="size-3.5" aria-hidden="true" />
                                      Review
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      {wwccIncomplete ? (
                        <div className="border-t border-border-default px-4 pb-4 sm:px-6">
                          <div
                            role="status"
                            className="mt-1 flex items-start gap-3 rounded-md border border-border-warning bg-bg-warning-subtle px-4 py-3"
                          >
                            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-fg-warning" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-body-sm font-medium text-fg-primary">
                                This certification is incomplete
                              </p>
                              <p className="mt-1 text-body-sm text-fg-secondary">
                                Complete the missing fields or remove it before submitting.
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  className="cursor-pointer"
                                  onClick={() => onEditCertification(index)}
                                >
                                  Complete
                                </Button>
                                <Button
                                  type="button"
                                  variant="tertiary"
                                  size="sm"
                                  destructive
                                  className="cursor-pointer"
                                  leadingIcon={<Trash2 aria-hidden="true" />}
                                  onClick={() => onRemoveCertification(index)}
                                >
                                  Remove
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      <section className="rounded-md border border-border-default bg-bg-primary">
        <div className="flex flex-col gap-3 border-b border-border-default px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <h2 className="text-body-md font-semibold text-fg-primary">Other certifications</h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Optional extras that are not in the required list.
            </p>
          </div>
          <Badge size="lg" variant="brand" fill="subtle" className="tabular-nums">
            {otherCertifications?.length || 0}
          </Badge>
        </div>

        {otherCertifications?.length ? (
          <ul>
            {otherCertifications.map((cert, idx) => {
              const isComplete = Array.isArray(cert.documents) && cert.documents.length > 0;
              const docCount = cert.documents?.length || 0;
              return (
                <li
                  key={cert._id || cert.certificationTitle || idx}
                  className="border-b border-border-default last:border-b-0"
                >
                  <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
                    <button
                      type="button"
                      onClick={() => onEditOtherCertificate(idx)}
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-sm text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      <span
                        className={[
                          'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
                          isComplete
                            ? 'bg-bg-success-subtle text-fg-success'
                            : 'bg-bg-warning-subtle text-fg-warning',
                        ].join(' ')}
                        aria-hidden="true"
                      >
                        <FileCheck2 className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-body-md font-medium text-fg-primary">
                            {cert.certificationTitle || 'Other certificate'}
                          </span>
                          <Badge size="lg" variant="gray" fill="subtle">Optional</Badge>
                        </span>
                        <span className="mt-1 block text-body-sm text-fg-secondary">
                          {isComplete
                            ? `${docCount} document${docCount === 1 ? '' : 's'} attached`
                            : 'No documents uploaded'}
                        </span>
                      </span>
                    </button>
                    <div className="flex shrink-0 items-center gap-2 sm:self-center">
                      {isComplete ? (
                        <Badge size="lg" variant="success" fill="subtle" className="gap-1.5">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Completed
                        </Badge>
                      ) : null}
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="w-full cursor-pointer sm:w-auto"
                        leadingIcon={<Pencil aria-hidden="true" />}
                        onClick={() => onEditOtherCertificate(idx)}
                      >
                        Edit
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-6 text-center text-body-sm text-fg-secondary sm:px-6">
            No other certifications added.
          </p>
        )}

        <div className="border-t border-border-default px-4 py-4 sm:px-6">
          <AddOtherCertificate
            otherCertifications={otherCertifications}
            addOtherCertificate={addOtherCertificate}
            removeOtherCertificate={removeOtherCertificate}
            uploadToCloudinary={uploadToCloudinary}
            DocumentTrackingService={DocumentTrackingService}
            deleteCloudinaryImage={deleteCloudinaryImage}
            currentStep={currentStep}
            otherCertDrawerOpen={otherCertDrawerOpen}
            setOtherCertDrawerOpen={setOtherCertDrawerOpen}
            editingOtherCertIndex={editingOtherCertIndex}
            setEditingOtherCertIndex={setEditingOtherCertIndex}
          />
        </div>
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-border-default pb-10 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {!ready ? (
            <p className="text-body-sm text-fg-secondary">
              {!allRequiredCertsAdded()
                ? `Add ${remainingRequired} more required certification${remainingRequired === 1 ? '' : 's'} before submitting.`
                : 'Complete all required information before submitting.'}
            </p>
          ) : (
            <p className="text-body-sm text-fg-secondary">
              You can still edit items above before you submit.
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full cursor-pointer sm:w-auto"
          loading={submitLoading}
          disabled={selectedCerts.length === 0 || !ready || submitLoading}
          onClick={onSubmit}
        >
          {submitLoading ? 'Submitting…' : 'Submit certifications'}
        </Button>
      </div>
    </div>
  );
};

ReviewSubmitStep.propTypes = {
  selectedCerts: PropTypes.array,
  certificationTypes: PropTypes.array,
  requiredCerts: PropTypes.array,
  progress: PropTypes.number,
  otherCertifications: PropTypes.array,
  isCertComplete: PropTypes.func,
  allRequiredCertsAdded: PropTypes.func,
  getRequiredCertsAddedCount: PropTypes.func,
  requiredCertsCount: PropTypes.number,
  onEditCertification: PropTypes.func,
  onRemoveCertification: PropTypes.func,
  onSubmit: PropTypes.func,
  submitLoading: PropTypes.bool,
  onDocumentPreview: PropTypes.func,
  onEditOtherCertificate: PropTypes.func,
  onNavigateToStep: PropTypes.func,
  addOtherCertificate: PropTypes.func,
  removeOtherCertificate: PropTypes.func,
  uploadToCloudinary: PropTypes.func,
  DocumentTrackingService: PropTypes.object,
  deleteCloudinaryImage: PropTypes.func,
  currentStep: PropTypes.number,
  otherCertDrawerOpen: PropTypes.bool,
  setOtherCertDrawerOpen: PropTypes.func,
  editingOtherCertIndex: PropTypes.number,
  setEditingOtherCertIndex: PropTypes.func,
};

export default ReviewSubmitStep;
