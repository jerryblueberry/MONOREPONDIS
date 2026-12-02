import { useState } from 'react';
import PropTypes from 'prop-types';
import { format } from 'date-fns';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import {
  Briefcase,
  Check,
  Download,
  Eye,
  FileText,
  Users,
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button/button';
import { EmptyRecord, StatusValue } from '../admin/RecordCard';
import { DocumentThumb } from '../documents/DocumentThumb';
import {
  editControlClassName,
  listRowClassName,
  sectionClassName,
  sectionHeaderClassName,
} from '../workerDashboard/components/WorkHistoryComponents/workHistoryUi';
import {
  calculateDuration,
  formatDisplayDate,
  getStatusLabel,
  getStatusVariant,
} from '../workerDashboard/components/WorkHistoryComponents/utils/workHistoryUtils';
import {
  ONBOARDING_UI_STEPS,
  getOrderedOnboardingProgress,
} from '../../utils/onboardingSteps';

const biographyText = (value) => {
  if (!value || typeof value !== 'string') return '';
  const withBreaks = value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n');
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent || '';
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
};

/** Same 5 UI steps as worker onboarding (Profile includes work history). */
const PROFILE_UI_STEP_LABELS = {
  1: 'Profile',
  2: 'Availability',
  3: 'References',
  4: 'Certifications',
  5: 'Health Info',
};

const yesNo = (value) => (
  <Badge variant={value ? 'success' : 'gray'} size="lg">{value ? 'Yes' : 'No'}</Badge>
);

const SectionTitle = ({ title, count, action }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-2">
      <h2 className="text-ui-lg font-medium text-fg-primary">{title}</h2>
      {count != null ? (
        <Badge variant="gray" size="lg" className="tabular-nums">{count}</Badge>
      ) : null}
    </div>
    {action || null}
  </div>
);

const OverviewTab = ({ workerData }) => {
  const percentage = Math.min(
    Math.max(Number(workerData.profileCompleteness?.percentage) || 0, 0),
    100,
  );
  const completedSections = workerData.profileCompleteness?.completedSections || {};
  const orderedProgress = getOrderedOnboardingProgress(completedSections);
  const steps = ONBOARDING_UI_STEPS.map((step) => {
    const status = orderedProgress.statuses.find((entry) => entry.id === step.id);
    return {
      id: step.id,
      label: PROFILE_UI_STEP_LABELS[step.id] || `Step ${step.id}`,
      completed: Boolean(status?.progressDone),
      isCurrent: Boolean(status?.isNext),
    };
  });
  const completedCount = orderedProgress.consecutiveDone;
  const totalSteps = ONBOARDING_UI_STEPS.length;
  const trackInset = `${50 / totalSteps}%`;
  const skills = Array.isArray(workerData.skillTags) ? workerData.skillTags : [];
  const languages = Array.isArray(workerData.languages) ? workerData.languages : [];
  const bio = biographyText(workerData.biography);

  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Profile completeness">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-ui-lg font-medium text-fg-primary">Profile completeness</h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              <span className="tabular-nums">{completedCount}</span>
              {' of '}
              <span className="tabular-nums">{totalSteps}</span>
              {' onboarding steps'}
              {orderedProgress.isComplete ? ' complete' : ''}
            </p>
          </div>
          <p className="text-ui-lg font-semibold tabular-nums text-fg-brand">{percentage}%</p>
        </div>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-bg-tertiary md:mx-[var(--progress-inset)]"
          style={{ '--progress-inset': trackInset }}
          role="progressbar"
          aria-valuenow={Math.round(percentage)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile completeness"
        >
          <div
            className="h-full rounded-full bg-bg-brand-solid transition-[width] duration-300 ease-out"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
          {steps.map((step) => {
            const circle = step.completed
              ? 'bg-bg-success-solid text-fg-on-success'
              : step.isCurrent
                ? 'bg-bg-brand-solid text-fg-on-brand'
                : 'border border-border-strong bg-bg-elevated text-fg-secondary';

            return (
              <li key={step.id} className="min-w-0">
                <div
                  className="flex w-full flex-col items-center gap-2 px-1 py-1 text-center"
                  aria-current={step.isCurrent ? 'step' : undefined}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-body-sm font-medium tabular-nums ${circle}`}
                  >
                    {step.completed ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      step.id
                    )}
                  </span>
                  <span
                    className={`w-full text-body-sm ${
                      step.isCurrent || step.completed
                        ? 'font-medium text-fg-primary'
                        : 'text-fg-secondary'
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="sr-only">
                    {step.completed ? 'Complete' : step.isCurrent ? 'In progress' : 'Pending'}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {(workerData.eligibility || workerData.eligibilitySummary) && (
        <section aria-label="Eligibility dimensions">
          <SectionTitle title="Eligibility dimensions" />
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge
              variant={
                (workerData.eligibility?.eligible ?? workerData.eligibilitySummary?.eligible)
                  ? 'success'
                  : 'error'
              }
              size="lg"
            >
              {(workerData.eligibility?.eligible ?? workerData.eligibilitySummary?.eligible)
                ? 'Eligible'
                : 'Ineligible'}
            </Badge>
            <span className="text-body-sm text-fg-secondary">
              Policy {workerData.eligibility?.policyVersion || workerData.eligibilitySummary?.policyVersion || 'v1-static'}
            </span>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Account', workerData.eligibility?.dimensions?.account?.status || workerData.eligibilitySummary?.dimensions?.account?.status],
              ['Onboarding', workerData.eligibility?.dimensions?.onboarding?.status || workerData.eligibilitySummary?.dimensions?.onboarding?.status],
              ['Compliance', workerData.eligibility?.dimensions?.compliance?.overall || workerData.eligibilitySummary?.dimensions?.compliance?.overall],
              ['Availability', workerData.eligibility?.dimensions?.availability?.status || workerData.eligibilitySummary?.dimensions?.availability?.status],
              ['Matching', workerData.eligibility?.dimensions?.matching?.status || workerData.eligibilitySummary?.dimensions?.matching?.status],
            ].map(([label, value]) => (
              <div key={label} className="rounded-sm border border-border-default px-3 py-3">
                <dt className="text-body-sm text-fg-secondary">{label}</dt>
                <dd className="mt-1 text-body-md font-medium capitalize text-fg-primary">
                  {value ? String(value).replace(/_/g, ' ') : '—'}
                </dd>
              </div>
            ))}
          </dl>
          {(workerData.eligibility?.blockers || []).length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-body-sm text-fg-error">
              {workerData.eligibility.blockers.map((b) => (
                <li key={b.code}>{b.reason || b.code}</li>
              ))}
            </ul>
          ) : null}
          {(workerData.eligibility?.warnings || []).length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-fg-warning">
              {workerData.eligibility.warnings.slice(0, 5).map((w) => (
                <li key={`${w.code}-${w.reason}`}>{w.reason || w.code}</li>
              ))}
            </ul>
          ) : null}
        </section>
      )}

      <section>
        <SectionTitle title="Skills and languages" />
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-body-sm text-fg-secondary">Skills</p>
            {skills.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {skills.map((skill) => (
                  <li key={skill}>
                    <Badge variant="brand" size="lg">{skill}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-body-sm text-fg-secondary">No skills listed.</p>
            )}
          </div>
          <div>
            <p className="text-body-sm text-fg-secondary">Languages</p>
            {languages.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {languages.map((lang, index) => (
                  <li key={`${lang.language}-${index}`}>
                    <Badge variant="brand" size="lg">
                      {lang.language}
                      {lang.proficiency ? ` (${lang.proficiency})` : ''}
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-body-sm text-fg-secondary">No languages listed.</p>
            )}
          </div>
        </div>
      </section>

      <section>
        <SectionTitle title="Biography" />
        <p className={[
          'max-w-3xl whitespace-pre-line text-body-md',
          bio ? 'text-fg-primary' : 'text-fg-secondary',
        ].join(' ')}
        >
          {bio || 'No biography provided.'}
        </p>
      </section>
    </div>
  );
};

const CertList = ({
  title,
  certifications = [],
  formatDate,
  onSelectCertification,
  onSelectDocument,
  emptyLabel,
  nameOf,
}) => (
  <div>
    <SectionTitle title={title} count={certifications.length} />
    {certifications.length === 0 ? (
      <EmptyRecord>{emptyLabel}</EmptyRecord>
    ) : (
      <ul className="divide-y divide-border-default border-t border-border-default">
        {certifications.map((cert, index) => {
          const docs = Array.isArray(cert.documents) ? cert.documents : [];
          const meta = [
            cert.number ? ['Number', cert.number, true] : null,
            cert.issuer ? ['Issuer', cert.issuer, false] : null,
            cert.issuedDate ? ['Issued', formatDate(cert.issuedDate), true] : null,
            cert.expiryDate ? ['Expires', formatDate(cert.expiryDate), true] : null,
            cert.degree ? ['Degree', cert.degree, false] : null,
          ].filter(Boolean);

          return (
            <li key={cert._id || index} className="py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                <div className="flex shrink-0 flex-wrap content-start gap-1.5">
                  {docs.length ? (
                    docs.map((doc, docIdx) => (
                      <DocumentThumb
                        key={doc.publicId || doc.url || docIdx}
                        doc={doc}
                        size="lg"
                        label={doc.fileName || `Document ${docIdx + 1}`}
                        onPreview={() => onSelectDocument({ doc, certificate: cert })}
                      />
                    ))
                  ) : (
                    <div
                      className="flex size-14 shrink-0 items-center justify-center rounded-sm border border-border-default bg-bg-secondary text-body-sm text-fg-tertiary"
                      aria-hidden="true"
                    >
                      —
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCertification(cert)}
                  className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-body-md font-medium text-fg-primary">
                      {nameOf(cert)}
                    </p>
                    <StatusValue value={cert.verificationStatus} />
                    {cert.lastOcrAt ? (
                      <Badge size="lg" fill="subtle" variant="brand">OCR reviewed</Badge>
                    ) : null}
                  </div>
                  {cert.certificationType?.description ? (
                    <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                      {cert.certificationType.description}
                    </p>
                  ) : null}
                  {meta.length ? (
                    <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                      {meta.map(([label, value, tabular]) => (
                        <div
                          key={label}
                          className="flex min-w-[9.5rem] max-w-full flex-wrap items-baseline gap-x-2 gap-y-0.5"
                        >
                          <dt className="shrink-0 text-body-sm text-fg-secondary">{label}</dt>
                          <dd
                            className={[
                              'min-w-0 break-words text-body-md text-fg-primary',
                              tabular ? 'tabular-nums' : '',
                            ].join(' ')}
                          >
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    )}
  </div>
);

const CertificationsTab = ({
  certifications = [],
  otherCertifications = [],
  documentTracking = [],
  formatDate,
  onSelectCertification,
  onSelectDocument,
}) => (
  <div className="flex flex-col gap-8">
    <CertList
      title="Certifications"
      certifications={certifications}
      formatDate={formatDate}
      onSelectCertification={(cert) => onSelectCertification({ ...cert, _bucket: 'certifications' })}
      onSelectDocument={onSelectDocument}
      emptyLabel="No certifications on this profile."
      nameOf={(cert) => cert.certificationType?.name || 'Certification'}
    />
    <CertList
      title="Other certifications"
      certifications={otherCertifications}
      formatDate={formatDate}
      onSelectCertification={(cert) => onSelectCertification({ ...cert, _bucket: 'otherCertifications' })}
      onSelectDocument={onSelectDocument}
      emptyLabel="No other certifications on this profile."
      nameOf={(cert) => cert.certificationTitle || cert.documentName || 'Other certification'}
    />
    <div>
      <SectionTitle title="Document tracking" count={documentTracking.length} />
      {documentTracking.length === 0 ? (
        <EmptyRecord>No tracked upload documents for this worker.</EmptyRecord>
      ) : (
        <ul className="mt-2 divide-y divide-border-default border-t border-border-default">
          {documentTracking.map((doc, index) => (
            <li key={doc.documentUrl || doc.url || index} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-body-md font-medium text-fg-primary">
                  {doc.documentName || doc.fileName || 'Document'}
                </p>
                <p className="text-body-sm text-fg-secondary">
                  {doc.documentType || '—'}
                  {doc.uploadDate ? ` · ${formatDate(doc.uploadDate)}` : ''}
                </p>
              </div>
              {doc.url || doc.documentUrl ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="cursor-pointer"
                  onClick={() => onSelectDocument({
                    doc: { ...doc, url: doc.url || doc.documentUrl },
                    certificate: null,
                  })}
                >
                  Preview
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  </div>
);

const HealthFlagGrid = ({ items }) => (
  <ul className="flex flex-wrap gap-2">
    {items.map(([label, value]) => (
      <li
        key={label}
        className="inline-flex max-w-full items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-3 py-2"
      >
        <span className="text-body-sm text-fg-secondary">{label}</span>
        {yesNo(value)}
      </li>
    ))}
  </ul>
);

const HealthSection = ({ title, children }) => (
  <section className="border-t border-border-default pt-5 first:border-t-0 first:pt-0">
    <h3 className="text-body-md font-medium text-fg-primary">{title}</h3>
    <div className="mt-3">{children}</div>
  </section>
);

const HealthTab = ({ healthInfo, formatDate }) => {
  const answered = (value) => value !== undefined && value !== null;
  const otherVaccinations = Array.isArray(healthInfo?.otherVaccinations)
    ? healthInfo.otherVaccinations
    : [];
  const otherVaccinationsFlag = Array.isArray(healthInfo?.otherVaccinations)
    ? otherVaccinations.length > 0
    : healthInfo?.otherVaccinations;

  const otherVaccineChips = otherVaccinations.map((item, index) => {
    const label = typeof item === 'string'
      ? item
      : (item?.name || item?.vaccine || item?.type || `Vaccine ${index + 1}`);
    return [label, true];
  });

  const vaccinations = healthInfo ? [
    answered(healthInfo.covidVaccinated) ? ['Covid', healthInfo.covidVaccinated] : null,
    answered(healthInfo.fluVaccinated) ? ['Flu', healthInfo.fluVaccinated] : null,
    ...(otherVaccineChips.length
      ? otherVaccineChips
      : (answered(healthInfo.otherVaccinations)
        ? [['Other vaccines', otherVaccinationsFlag]]
        : [])),
  ].filter(Boolean) : [];

  const medical = healthInfo ? [
    ['Health clearance', healthInfo.hasHealthClearance],
    ['Medical conditions', healthInfo.hasMedicalConditions],
    ['Can lift patients', healthInfo.canLiftPatients],
    ['Workers compensation', healthInfo.hasWorkersCompensation],
    ['Special accommodation', healthInfo.requiresSpecialAccommodation],
  ].filter(([, value]) => answered(value)) : [];

  const notes = healthInfo ? [
    ['Workers compensation', healthInfo.workersCompensationDetails],
    ['Medical conditions', healthInfo.medicalConditionsDescription],
    ['Effect on work', healthInfo.conditionsAffectingWork],
    ['Clearance date', healthInfo.healthClearanceDate ? formatDate(healthInfo.healthClearanceDate) : ''],
    ['Clearance notes', healthInfo.healthClearanceNotes],
  ].filter(([, value]) => value) : [];

  const empty = !healthInfo
    || (vaccinations.length === 0 && medical.length === 0 && notes.length === 0);

  return (
    <div>
      <SectionTitle title="Health information" />
      {empty ? (
        <EmptyRecord>No health information on this profile.</EmptyRecord>
      ) : (
        <div className="flex flex-col gap-5">
          {vaccinations.length ? (
            <HealthSection title="Vaccinations">
              <HealthFlagGrid items={vaccinations} />
            </HealthSection>
          ) : null}

          {medical.length ? (
            <HealthSection title="Medical checks">
              <HealthFlagGrid items={medical} />
            </HealthSection>
          ) : null}

          {notes.length ? (
            <HealthSection title="Notes">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {notes.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-body-sm text-fg-secondary">{label}</dt>
                    <dd className="mt-1 whitespace-pre-line text-body-md text-fg-primary">{value}</dd>
                  </div>
                ))}
              </dl>
            </HealthSection>
          ) : null}
        </div>
      )}
    </div>
  );
};

const formatReferencePhone = (value) => {
  if (!value) return '';
  const parsed = parsePhoneNumberFromString(String(value));
  if (parsed?.isValid()) return parsed.formatInternational();
  return String(value);
};

const cvDocumentFromUrl = (url) => {
  const urlLower = String(url || '').toLowerCase();
  const isPdf = urlLower.includes('.pdf');
  const isImage = /\.(jpe?g|png|gif|webp)(\?|$)/i.test(urlLower);
  return {
    url,
    fileName: isPdf ? 'Resume.pdf' : 'Resume',
    fileType: isPdf
      ? 'application/pdf'
      : isImage
        ? 'image/jpeg'
        : 'application/octet-stream',
  };
};

const downloadCv = (url) => {
  if (!url || typeof url !== 'string') return;
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'CV-Resume.pdf';
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    window.open(url, '_blank');
  }
};

const ProfessionalTab = ({ workerData, setSelectedDocument, onManageReferences }) => {
  const [thumbFailed, setThumbFailed] = useState(false);
  const references = Array.isArray(workerData.references) ? workerData.references : [];
  const workHistory = Array.isArray(workerData.workHistory) ? workerData.workHistory : [];
  const userId = workerData?.user?._id;
  const cvUrl = workerData.CV || null;
  const hasCV = Boolean(cvUrl);
  const cvDoc = hasCV ? cvDocumentFromUrl(cvUrl) : null;
  const urlLower = String(cvUrl || '').toLowerCase();
  const isPdf = urlLower.includes('.pdf');
  const isImage = /\.(jpe?g|png|gif|webp)(\?|$)/i.test(urlLower);

  const openCvPreview = () => {
    if (!cvDoc) return;
    setSelectedDocument(cvDoc);
  };

  const summaryRows = [
    ['References', <span key="refs" className="tabular-nums">{references.length}</span>],
    ['Work history', <span key="work" className="tabular-nums">{workHistory.length}</span>],
    ['CV', hasCV ? 'Available' : 'Missing'],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <section className={sectionClassName} aria-labelledby="admin-resume-cv-heading">
          <div className={sectionHeaderClassName}>
            <div className="min-w-0">
              <h2 id="admin-resume-cv-heading" className="text-body-md font-medium text-fg-primary">
                Resume / CV
              </h2>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Professional document on this profile.
              </p>
            </div>
          </div>

          {hasCV ? (
            <div className="flex flex-col gap-4 pt-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={openCvPreview}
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
                  <p className="truncate text-body-md font-medium text-fg-primary">
                    {cvDoc.fileName}
                  </p>
                  <p className="mt-0.5 text-body-sm text-fg-secondary">
                    {isPdf ? 'PDF ready to review' : 'Document ready to review'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  leadingIcon={<Eye className="shrink-0" aria-hidden="true" />}
                  onClick={openCvPreview}
                  className="w-full min-w-0 cursor-pointer"
                >
                  Preview
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  leadingIcon={<Download className="shrink-0" aria-hidden="true" />}
                  onClick={() => downloadCv(cvUrl)}
                  className="w-full min-w-0 cursor-pointer"
                >
                  Download
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-2 py-8 sm:items-center sm:text-center">
              <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="max-w-sm">
                <p className="text-body-md font-medium text-fg-primary">No resume yet</p>
                <p className="mt-1 text-body-sm text-fg-secondary">
                  This worker has not uploaded a CV.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className={sectionClassName} aria-labelledby="admin-profile-summary-heading">
          <div className={sectionHeaderClassName}>
            <div className="min-w-0">
              <h2 id="admin-profile-summary-heading" className="text-body-md font-medium text-fg-primary">
                Profile summary
              </h2>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Counts for this professional record.
              </p>
            </div>
          </div>
          <dl className="divide-y divide-border-default">
            {summaryRows.map(([label, value]) => (
              <div
                key={label}
                className="flex items-baseline justify-between gap-4 py-3.5 first:pt-4"
              >
                <dt className="text-body-sm text-fg-secondary">{label}</dt>
                <dd
                  className={`text-body-md font-medium text-fg-primary ${
                    label === 'CV' && !hasCV ? 'text-fg-warning' : ''
                  }`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className={sectionClassName} aria-labelledby="admin-work-experience-heading">
        <div className={sectionHeaderClassName}>
          <div className="min-w-0">
            <h2 id="admin-work-experience-heading" className="text-body-md font-medium text-fg-primary">
              Work experience
            </h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Roles on this worker profile.
            </p>
          </div>
          {workHistory.length > 0 ? (
            <Badge variant="gray" size="lg" className="tabular-nums shrink-0">
              {workHistory.length}
            </Badge>
          ) : null}
        </div>

        {workHistory.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:py-10 sm:text-center">
            <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="max-w-md">
              <p className="text-body-md font-medium text-fg-primary">No work experience yet</p>
              <p className="mt-1 text-body-sm text-fg-secondary">
                No roles have been added to this profile.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border-default">
            {workHistory.map((job, index) => {
              const title = job.title || job.position || 'Role';
              const current = Boolean(job.current || job.currentlyWorking);
              const start = formatDisplayDate(job.startDate);
              const end = current ? 'Present' : formatDisplayDate(job.endDate);
              const duration = calculateDuration(job.startDate, current ? null : job.endDate);
              const description = biographyText(job.description)
                || String(job.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

              return (
                <li key={job._id || `${title}-${index}`}>
                  <div className={listRowClassName}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-body-md font-medium text-fg-primary">{title}</p>
                        {current ? (
                          <Badge size="lg" variant="success" fill="subtle">Current</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-body-sm text-fg-secondary">
                        {[job.company, job.location].filter(Boolean).join(' · ') || 'Company not set'}
                      </p>
                      <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                        {start}
                        {' – '}
                        {end}
                        <span className="text-fg-tertiary"> · {duration}</span>
                      </p>
                      {description ? (
                        <p className="mt-2 line-clamp-3 max-w-3xl whitespace-pre-line text-body-sm text-fg-secondary">
                          {description}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={sectionClassName} aria-labelledby="admin-professional-references-heading">
        <div className={sectionHeaderClassName}>
          <div className="min-w-0">
            <h2 id="admin-professional-references-heading" className="text-body-md font-medium text-fg-primary">
              Professional references
            </h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              People who can confirm how this worker works.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {references.length > 0 ? (
              <Badge variant="gray" size="lg" className="tabular-nums">
                {references.length}
              </Badge>
            ) : null}
            {userId && onManageReferences ? (
              <button
                type="button"
                aria-label="Manage professional references"
                onClick={() => onManageReferences(userId)}
                className={editControlClassName}
              >
                Manage
              </button>
            ) : null}
          </div>
        </div>

        {references.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:py-10 sm:text-center">
            <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="max-w-md">
              <p className="text-body-md font-medium text-fg-primary">No references yet</p>
              <p className="mt-1 text-body-sm text-fg-secondary">
                No professional contacts are on this profile.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border-default">
            {references.map((ref, index) => {
              const name = ref.name || 'Reference';
              const status = ref.status || (ref.verified ? 'Verified' : 'Pending');
              const roleLine = [ref.position, ref.company].filter(Boolean).join(' · ');
              const phone = formatReferencePhone(ref.phone);

              return (
                <li key={ref._id || ref.email || `ref-${index}`}>
                  <div className="flex items-start justify-between gap-3 py-3.5 sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body-md font-medium text-fg-primary">{name}</p>
                      <p className="mt-1 truncate text-body-sm text-fg-secondary">
                        {roleLine || 'Details not set'}
                      </p>
                      {ref.email ? (
                        <p className="mt-1 truncate text-body-sm text-fg-secondary">{ref.email}</p>
                      ) : null}
                      {phone ? (
                        <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">{phone}</p>
                      ) : null}
                    </div>
                    <Badge
                      size="lg"
                      variant={getStatusVariant(status)}
                      fill="subtle"
                      className="shrink-0"
                    >
                      {getStatusLabel(status)}
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

const WorkerDetailTabContent = ({
  activeTab,
  workerData,
  setSelectedCertification,
  setSelectedDocument,
  renderAvailabilitySchedule,
  formatDate,
  onManageReferences,
}) => {
  if (!workerData) return null;

  return (
    <div className="flex flex-col gap-6">
      {activeTab === 0 ? <OverviewTab workerData={workerData} /> : null}
      {activeTab === 1 ? (
        <CertificationsTab
          certifications={workerData.certifications || []}
          otherCertifications={workerData.otherCertifications || []}
          documentTracking={workerData.documentTracking?.documents || []}
          formatDate={formatDate}
          onSelectCertification={setSelectedCertification}
          onSelectDocument={setSelectedDocument}
        />
      ) : null}
      {activeTab === 2 ? renderAvailabilitySchedule() : null}
      {activeTab === 3 ? (
        <HealthTab healthInfo={workerData.healthInformation} formatDate={formatDate} />
      ) : null}
      {activeTab === 4 ? (
        <ProfessionalTab
          workerData={workerData}
          setSelectedDocument={setSelectedDocument}
          onManageReferences={onManageReferences}
        />
      ) : null}
    </div>
  );
};

WorkerDetailTabContent.propTypes = {
  activeTab: PropTypes.number.isRequired,
  workerData: PropTypes.object.isRequired,
  setSelectedCertification: PropTypes.func.isRequired,
  setSelectedDocument: PropTypes.func.isRequired,
  renderAvailabilitySchedule: PropTypes.func.isRequired,
  formatDate: PropTypes.func.isRequired,
  onManageReferences: PropTypes.func,
};

export default WorkerDetailTabContent;
