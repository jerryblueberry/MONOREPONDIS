import { memo, useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { ArrowRight, Download, Eye, FileText, Pencil } from 'lucide-react';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button/button';
import {
  EmptyRecord,
  RecordRows,
  labelOf,
  statusVariant,
} from '../../../admin/RecordCard';
import DocumentPreview from '../../../workerForm/Modals/DocumentPreview';
import { reflowSummaryHtml } from '../../../../lib/documentOcr/mapCvOcrToProfile';
import EditWorkerProfileComponent from './EditWorkerProfileComponent';

const isImageCv = (cv) => {
  const type = String(cv?.fileType || '').toLowerCase();
  if (type.includes('image')) return true;
  const url = String(cv?.url || '').toLowerCase();
  return /\.(jpe?g|png|gif|webp)(\?|$)/i.test(url);
};

const isPdfCv = (cv) => {
  const type = String(cv?.fileType || '').toLowerCase();
  if (type.includes('pdf')) return true;
  return String(cv?.url || '').toLowerCase().includes('.pdf');
};

const sanitizeHTML = (html) => {
  if (!html) return '';
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  tempDiv.querySelectorAll('script').forEach((script) => script.remove());
  tempDiv.querySelectorAll('*').forEach((element) => {
    ['onclick', 'onload', 'onerror', 'onmouseover', 'onfocus', 'onblur'].forEach((attr) => {
      element.removeAttribute(attr);
    });
    if (element.tagName.toLowerCase() !== 'a' && element.hasAttribute('href')) {
      element.removeAttribute('href');
    }
  });
  return tempDiv.innerHTML;
};

const formatJoined = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
};

const formatRate = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return 'Not set';
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatPhone = (value) => {
  if (!value) return 'Not provided';
  const parsed = parsePhoneNumberFromString(String(value));
  if (parsed?.isValid()) return parsed.formatInternational();
  return String(value);
};

const formatProficiency = (value) => labelOf(value || 'fluent');

const SectionHeader = ({ id, title, action }) => (
  <div className="flex items-center justify-between gap-3">
    <h2 id={id} className="min-w-0 text-body-md font-semibold text-fg-primary">
      {title}
    </h2>
    {action || null}
  </div>
);

const ProfileSkeleton = () => (
  <div className="flex w-full flex-col gap-8" aria-hidden="true">
    <div className="flex items-center gap-4">
      <div className="h-16 w-16 animate-pulse rounded-full bg-bg-tertiary" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-7 w-48 animate-pulse rounded-sm bg-bg-tertiary" />
        <div className="h-4 w-64 max-w-full animate-pulse rounded-sm bg-bg-tertiary" />
      </div>
    </div>
    <div className="grid gap-8 border-t border-border-default pt-8 md:grid-cols-2">
      <div className="h-40 animate-pulse rounded-sm bg-bg-tertiary" />
      <div className="h-40 animate-pulse rounded-sm bg-bg-tertiary" />
    </div>
    <div className="h-32 animate-pulse rounded-sm bg-bg-tertiary" />
  </div>
);

const WorkerProfileComponent = memo(({
  user,
  onboardingData,
  verificationStatus,
  setModalOpen,
  isLoading = false,
  onProfileUpdated,
}) => {
  const navigate = useNavigate();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [cvThumbFailed, setCvThumbFailed] = useState(false);
  const [previewDocument, setPreviewDocument] = useState(null);

  const profile = onboardingData?.data?.profile;
  const cv = profile?.CV;
  const hasCv = Boolean(cv?.url);
  const cvIsImage = useMemo(() => isImageCv(cv), [cv]);
  const cvIsPdf = useMemo(() => isPdfCv(cv), [cv]);

  const openCvPreview = useCallback(() => {
    if (!cv?.url) return;
    setPreviewDocument({
      url: cv.url,
      fileName: cv.fileName || 'CV / Resume',
      fileType: cv.fileType || (cvIsPdf ? 'application/pdf' : cvIsImage ? 'image/jpeg' : 'application/octet-stream'),
    });
  }, [cv, cvIsImage, cvIsPdf]);

  const downloadCv = useCallback(() => {
    if (!cv?.url) return;
    try {
      const link = document.createElement('a');
      link.href = cv.url;
      link.download = cv.fileName || 'CV-Resume';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.open(cv.url, '_blank', 'noopener,noreferrer');
    }
  }, [cv]);

  if (isLoading || !user) return <ProfileSkeleton />;

  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Worker';
  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'W';
  const photo = user.profilePicture || user.profilepicture || profile?.profilePicture;
  const skills = Array.isArray(profile?.skillTags) ? profile.skillTags.filter(Boolean) : [];
  const languages = Array.isArray(profile?.languages) ? profile.languages : [];
  const biography = sanitizeHTML(reflowSummaryHtml(profile?.biography));
  const status = verificationStatus || profile?.verificationStatus?.overall || 'Unverified';
  const completeness = profile?.profileCompleteness?.percentage ?? 0;
  const availability = profile?.availability || {};
  const slots = Array.isArray(availability.customTimeSlots) ? availability.customTimeSlots : [];

  const openEdit = () => {
    setIsEditOpen(true);
    setModalOpen?.(true);
  };

  const closeEdit = () => {
    setIsEditOpen(false);
    setModalOpen?.(false);
  };

  const contactRows = [
    ['Email', user.email || '—'],
    ['Phone', formatPhone(user.phone)],
    ['Joined', formatJoined(user.createdAt)],
    profile?.lastActiveDate
      ? ['Last active', formatJoined(profile.lastActiveDate)]
      : null,
  ];

  const professionalRows = [
    ['Hourly rate', formatRate(profile?.expectedHourlyRate)],
    ['Residency', labelOf(profile?.residencyStatus) || '—'],
    [
      'Profile complete',
      <span key="complete" className="tabular-nums">{Math.max(0, Math.min(100, completeness))}%</span>,
    ],
  ];

  const availabilityRows = [
    ['Suburb', availability.suburb || 'Not set'],
    [
      'Travel radius',
      availability.kmWillingToTravel != null
        ? `${availability.kmWillingToTravel} km`
        : 'Not set',
    ],
    ['Time slots', <span key="slots" className="tabular-nums">{slots.length}</span>],
  ];

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-elevated text-body-md font-medium text-fg-primary sm:h-[4.5rem] sm:w-[4.5rem]">
              {photo && !photoFailed ? (
                <img
                  src={photo}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                initials
              )}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-display-xs font-semibold text-fg-primary">{name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant={statusVariant(status)} size="lg" fill="subtle" className="capitalize">
                  {labelOf(status)}
                </Badge>
                {completeness >= 100 ? (
                  <Badge variant="success" size="lg" fill="subtle">Profile complete</Badge>
                ) : (
                  <Badge variant="warning" size="lg" fill="subtle">
                    <span className="tabular-nums">{completeness}%</span> complete
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="link"
              size="md"
              className="h-auto cursor-pointer px-0 py-0 text-fg-brand"
              leadingIcon={<Pencil aria-hidden="true" />}
              onClick={openEdit}
            >
              Edit profile
            </Button>
            {completeness < 100 ? (
              <Button
                type="button"
                variant="link"
                size="md"
                className="h-auto cursor-pointer px-0 py-0 text-fg-brand"
                trailingIcon={<ArrowRight aria-hidden="true" />}
                onClick={() => navigate('/onboarding')}
              >
                Continue onboarding
              </Button>
            ) : null}
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-body-sm text-fg-secondary">
          Details clients see before they accept a match. Keep your rate, skills, and bio up to date.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-8 border-t border-border-default pt-8 md:grid-cols-2 md:gap-10">
        <section aria-labelledby="profile-contact-heading" className="min-w-0">
          <SectionHeader id="profile-contact-heading" title="Contact" />
          <div className="mt-4">
            <RecordRows rows={contactRows} />
          </div>
        </section>

        <section aria-labelledby="profile-professional-heading" className="min-w-0">
          <SectionHeader id="profile-professional-heading" title="Professional" />
          <div className="mt-4">
            <RecordRows rows={professionalRows} />
          </div>
          <div className="mt-5 border-t border-border-default pt-5">
            <p className="text-body-sm text-fg-secondary">CV</p>
            {hasCv ? (
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={openCvPreview}
                  aria-label="Preview CV"
                  className="relative flex h-16 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-sm bg-bg-elevated focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  {cvIsImage && !cvThumbFailed ? (
                    <img
                      src={cv.url}
                      alt=""
                      className="h-full w-full object-cover"
                      onError={() => setCvThumbFailed(true)}
                    />
                  ) : (
                    <FileText className="h-5 w-5 text-fg-brand" aria-hidden="true" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body-md font-medium text-fg-primary">
                    {cv.fileName || 'CV / Resume'}
                  </p>
                  <p className="mt-0.5 text-body-sm text-fg-secondary">
                    {cvIsPdf ? 'PDF document' : cvIsImage ? 'Image document' : 'Uploaded document'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <Button
                    type="button"
                    variant="link"
                    size="md"
                    className="h-auto cursor-pointer px-0 py-0 text-fg-brand"
                    leadingIcon={<Eye aria-hidden="true" />}
                    onClick={openCvPreview}
                  >
                    Preview
                  </Button>
                  <Button
                    type="button"
                    variant="link"
                    size="md"
                    className="h-auto cursor-pointer px-0 py-0 text-fg-brand"
                    leadingIcon={<Download aria-hidden="true" />}
                    onClick={downloadCv}
                  >
                    Download
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-body-md text-fg-primary">Not uploaded</p>
            )}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-8 border-t border-border-default pt-8 md:grid-cols-2 md:gap-10">
        <section aria-labelledby="profile-availability-heading" className="min-w-0">
          <SectionHeader
            id="profile-availability-heading"
            title="Availability"
            action={(
              <Button
                type="button"
                variant="link"
                size="md"
                className="h-auto shrink-0 cursor-pointer px-0 py-0 text-fg-brand"
                trailingIcon={<ArrowRight aria-hidden="true" />}
                onClick={() => navigate('/my-schedule')}
              >
                Manage
              </Button>
            )}
          />
          <div className="mt-4">
            <RecordRows rows={availabilityRows} />
          </div>
        </section>

        <section aria-labelledby="profile-languages-heading" className="min-w-0">
          <SectionHeader id="profile-languages-heading" title="Languages" />
          {languages.length > 0 ? (
            <ul className="mt-4 divide-y divide-border-default">
              {languages.map((item, index) => {
                const languageName =
                  typeof item?.language === 'string'
                    ? item.language
                    : item?.language?.language || 'Language';
                const proficiency = item?.proficiency;
                return (
                  <li
                    key={`${languageName}-${index}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="text-body-md text-fg-primary">{languageName}</span>
                    <Badge variant="gray" size="lg" fill="subtle" className="capitalize">
                      {formatProficiency(proficiency)}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyRecord>No languages listed yet.</EmptyRecord>
            </div>
          )}
        </section>
      </div>

      <section
        aria-labelledby="profile-skills-heading"
        className="min-w-0 border-t border-border-default pt-8"
      >
        <SectionHeader id="profile-skills-heading" title="Skills" />
        {skills.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {skills.map((skill) => (
              <li key={skill}>
                <Badge variant="gray" size="lg" fill="subtle">{skill}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4">
            <EmptyRecord>No skills added yet. Edit your profile to add them.</EmptyRecord>
          </div>
        )}
      </section>

      <section
        aria-labelledby="profile-biography-heading"
        className="min-w-0 border-t border-border-default pt-8"
      >
        <SectionHeader id="profile-biography-heading" title="Biography" />
        {biography ? (
          <div
            className="mt-4 w-full text-body-md text-fg-primary [&_a]:text-fg-brand [&_li]:mt-1 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-0 [&_p]:mt-3 [&_p:first-child]:mt-0 [&_strong]:font-medium [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: biography }}
          />
        ) : (
          <div className="mt-4">
            <EmptyRecord>
              No biography yet. Clients read this before they accept a match.
            </EmptyRecord>
          </div>
        )}
      </section>

      <EditWorkerProfileComponent
        open={isEditOpen}
        onClose={closeEdit}
        user={user}
        onboardingData={onboardingData}
        onSuccess={() => {
          onProfileUpdated?.();
        }}
      />

      {previewDocument ? (
        <DocumentPreview
          document={previewDocument}
          onClose={() => setPreviewDocument(null)}
        />
      ) : null}
    </div>
  );
});

WorkerProfileComponent.displayName = 'WorkerProfileComponent';

export default WorkerProfileComponent;
