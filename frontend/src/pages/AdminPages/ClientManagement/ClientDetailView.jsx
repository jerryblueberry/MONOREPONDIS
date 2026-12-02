import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import {
  actionClass,
  DetailHeader,
  labelOf,
  RecordCard,
  RecordRows,
  selectClass,
  StatusValue
} from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { getClientDisplayName } from '../../../utils/clientDisplayName';
import { formatClientDocumentMeta } from '../../../lib/clientDocuments/formatClientDocumentMeta';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'unverified', label: 'Unverified' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'active', label: 'Active' }
];

const formatWhen = (value, withTime) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, withTime ? 'd MMM yyyy, h:mm a' : 'd MMM yyyy');
};

const listOf = (values) => (values?.length ? values.map((item) => labelOf(item)).join(', ') : '—');

const ClientDetailView = ({
  client,
  onEdit,
  onDelete,
  onRefresh,
  onStatusChange,
  onVerifyDocument,
  verifyingDocumentId,
  isFetching,
  statusUpdateLoading
}) => {
  const navigate = useNavigate();
  const name = getClientDisplayName(client);
  const preferences = client?.preferences || {};
  const cultural = preferences.culturalPreferences || {};
  const completeness = client?.profileCompleteness?.percentage || 0;
  const busy = isFetching || statusUpdateLoading;

  return (
    <>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'All clients', onClick: () => navigate('/admin/clients') },
          { label: name }
        ]}
      />
      <DetailHeader
        title={name}
        description="Client profile. Status, contact, and service preferences stay on this page."
        badges={(
          <>
            <Badge variant="success" size="lg">{client?.accountType === 'organization' ? 'Organisation' : 'Individual'}</Badge>
            <StatusValue value={client?.status} />
            {client?.ndisNumber && <Badge variant="gray" size="lg">NDIS {client.ndisNumber}</Badge>}
          </>
        )}
        actions={(
          <>
            <button type="button" className={actionClass} onClick={onRefresh} disabled={busy}>Refresh</button>
            <button type="button" className={actionClass} onClick={onEdit} disabled={busy}>Edit</button>
            <button type="button" className={actionClass} onClick={onDelete} disabled={busy}>Delete</button>
          </>
        )}
      />

      <section className="grid gap-4 lg:grid-cols-2">
        {client?.readiness ? (
          <RecordCard title="Matching readiness">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge
                variant={client.readiness.readyForMatching ? 'success' : 'warning'}
                size="lg"
              >
                {client.readiness.readyForMatching ? 'Ready for matching' : 'Not ready'}
              </Badge>
              <span className="text-body-sm text-fg-secondary">
                Policy {client.readiness.policyVersion || 'v1-static'}
              </span>
            </div>
            <RecordRows
              rows={[
                ['Profile complete', client.readiness.flags?.profileComplete ? 'Yes' : 'No'],
                ['Consents current', client.readiness.flags?.consentsCurrent ? 'Yes' : 'No'],
                ['Support requirements', client.readiness.flags?.supportRequirementsPresent ? 'Yes' : 'No'],
                ['Admin approved', client.readiness.flags?.adminApproved ? 'Yes' : 'No'],
                ['Documents OK', client.readiness.flags?.documentsOk ? 'Yes' : 'No'],
              ]}
            />
            {(client.readiness.blockers || []).length > 0 ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-body-sm text-fg-error">
                {client.readiness.blockers.map((b) => (
                  <li key={b.code}>{b.reason || b.code}</li>
                ))}
              </ul>
            ) : null}
            {(client.readiness.warnings || []).length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-fg-warning">
                {client.readiness.warnings.map((w) => (
                  <li key={w.code}>{w.reason || w.code}</li>
                ))}
              </ul>
            ) : null}
          </RecordCard>
        ) : null}

        <RecordCard title="Status">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <StatusValue value={client?.status} />
            <label className="min-w-48 text-body-sm text-fg-secondary">
              Update status
              <span className="relative mt-2 block">
                <select
                  className={selectClass}
                  aria-label="Update status"
                  value={client?.status || ''}
                  disabled={busy}
                  onChange={(event) => onStatusChange(event.target.value)}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
              </span>
            </label>
          </div>
          <p className="mt-4 text-body-sm text-fg-secondary tabular-nums">
            Last updated {formatWhen(client?.updatedAt, true)}
            {busy ? ' · Updating…' : ''}
          </p>
        </RecordCard>

        <RecordCard title="Profile completeness">
          <RecordRows rows={[['Progress', `${completeness}%`]]} />
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-tertiary" aria-hidden="true">
            <div className="h-full bg-bg-brand-solid" style={{ width: `${Math.min(completeness, 100)}%` }} />
          </div>
          {client?.profileCompleteness?.missingFields?.length > 0 && (
            <p className="mt-3 text-body-sm text-fg-secondary">
              Missing: {client.profileCompleteness.missingFields.slice(0, 5).join(', ')}
            </p>
          )}
        </RecordCard>

        <RecordCard title="Basic information">
          <RecordRows rows={[
            client?.accountType === 'organization'
              ? ['Organisation', client?.organizationName || '—']
              : ['Client name', name],
            ['NDIS number', client?.ndisNumber || '—'],
            client?.accountType === 'organization' ? ['ABN', client?.abn || '—'] : null,
            ['Account type', client?.accountType === 'organization' ? 'Organisation' : 'Individual'],
            client?.user ? ['Email', client.user.email || '—'] : null,
            client?.accountType === 'organization' && client?.user
              ? ['Contact name', [client.user.firstName, client.user.lastName].filter(Boolean).join(' ') || '—']
              : null,
            client?.user ? ['Role', client.user.role || '—'] : null
          ]} />
        </RecordCard>

        <RecordCard title="Contact">
          <RecordRows rows={[
            ['Street', client?.address?.street || '—'],
            ['Suburb', client?.address?.suburb || '—'],
            ['State', client?.address?.state || '—'],
            ['Postcode', client?.address?.postcode || '—'],
            ['Emergency contact', client?.emergencyContact?.name || '—'],
            ['Emergency phone', client?.emergencyContact?.phone || '—']
          ]} />
        </RecordCard>

        <RecordCard title="Service preferences">
          <RecordRows rows={[
            ['Support categories', listOf(preferences.supportCategories)],
            ['Service regions', listOf(preferences.serviceRegions)],
            ['Special requirements', preferences.specialRequirements || '—'],
            ['Preferred gender', labelOf(preferences.workerPreferences?.preferredGender)],
            ['Age group', preferences.workerPreferences?.preferredAgeGroup || '—'],
            ['Experience areas', listOf(preferences.workerPreferences?.preferredExperienceAreas)],
            ['Worker notes', preferences.workerPreferences?.notes || '—'],
            ['Delivery', [
              preferences.serviceDelivery?.inPerson ? 'In person' : null,
              preferences.serviceDelivery?.remote ? 'Remote' : null
            ].filter(Boolean).join(', ') || '—'],
            ['Session length', preferences.serviceDelivery?.sessionDurationMins ? `${preferences.serviceDelivery.sessionDurationMins} min` : '—'],
            ['Preferred start', formatWhen(preferences.serviceDelivery?.preferredStartDate)]
          ]} />
        </RecordCard>

        <RecordCard title="Cultural and availability">
          <RecordRows rows={[
            ['Dietary restrictions', listOf(cultural.dietaryRequirements?.restrictions)],
            ['Allergies', cultural.dietaryRequirements?.allergyDetails || '—'],
            ['Dietary notes', cultural.dietaryRequirements?.notes || '—'],
            ['Faith', listOf(
              Array.isArray(cultural.religiousConsiderations?.faith)
                ? cultural.religiousConsiderations.faith
                : String(cultural.religiousConsiderations?.faith || '')
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean),
            )],
            ['Gender sensitivity', cultural.religiousConsiderations?.genderSensitivity ? 'Required' : '—'],
            ['Observances', listOf(cultural.religiousConsiderations?.observances)],
            ['Habits', listOf(cultural.lifestyleNotes?.habits)],
            ['Interests', listOf(cultural.lifestyleNotes?.interests)],
            ['Values', listOf(cultural.lifestyleNotes?.values)],
            ['Availability', preferences.availability?.length
              ? preferences.availability.map((item) => `${labelOf(item.day)}: ${(item.timeSlots || []).join(', ') || '—'}`).join(' · ')
              : '—']
          ]} />
        </RecordCard>

        <RecordCard title="Consents & privacy">
          <RecordRows rows={[
            ['Data sharing with workers', client?.consents?.dataSharing ? 'Allowed' : 'Not allowed'],
            ['Marketing emails', client?.consents?.marketingEmails ? 'On' : 'Off'],
            ['Analytics tracking', client?.consents?.analyticsTracking === false ? 'Off' : 'On'],
            ['Consent version', client?.consents?.consentVersion || '—'],
            ['Consents updated', formatWhen(client?.consents?.lastUpdated, true)],
          ]} />
          <p className="mt-3 text-body-sm text-fg-secondary">
            Care-record binding and matching should respect data sharing. Verify only when this matches your compliance check.
          </p>
        </RecordCard>

        <RecordCard title="Client settings">
          <RecordRows rows={[
            ['Locale', client?.localeSettings?.locale || 'en-AU'],
            ['Timezone', client?.localeSettings?.timezone || 'Australia/Sydney'],
            ['Currency', client?.localeSettings?.currency || 'AUD'],
            ['Date format', client?.localeSettings?.dateFormat || 'DD/MM/YYYY'],
            ['In-app alerts', client?.notificationPreferences?.inApp?.enabled === false ? 'Off' : 'On'],
            ['Email session reminders', client?.notificationPreferences?.email?.sessionReminders === false ? 'Off' : 'On'],
            ['Preferred contact', client?.contactPreferences?.preferredMethod || '—'],
            ['Preferred language', client?.contactPreferences?.preferredLanguage || '—'],
          ]} />
          {client?.user?._id || client?.user?.id ? (
            <button
              type="button"
              className={`${actionClass} mt-4`}
              onClick={() => navigate(`/admin/users/${client.user._id || client.user.id}`)}
            >
              Open account activity
            </button>
          ) : null}
        </RecordCard>

        <RecordCard title="Timeline">
          <RecordRows rows={[
            ['Created', formatWhen(client?.createdAt, true)],
            ['Last updated', formatWhen(client?.updatedAt, true)],
            client?.lastModifiedAt ? ['Last modified', formatWhen(client.lastModifiedAt, true)] : null,
            ['Onboarding', client?.profileCompleteness?.completedSteps?.basicInformation ? 'Basic info complete' : 'Incomplete'],
            ['Support categories', String(preferences.supportCategories?.length || 0)],
            ['Service regions', String(preferences.serviceRegions?.length || 0)],
            ['Availability days', String(preferences.availability?.length || 0)]
          ]} />
        </RecordCard>

        {(client?.verifiedAt || client?.verifiedBy || client?.lastModifiedBy || client?.rejectionReason) && (
          <RecordCard title="Verification details">
            <RecordRows rows={[
              client?.verifiedAt ? ['Verified', formatWhen(client.verifiedAt, true)] : null,
              client?.verifiedBy ? ['Verified by', String(client.verifiedBy)] : null,
              client?.rejectedAt ? ['Rejected', formatWhen(client.rejectedAt, true)] : null,
              client?.rejectionReason ? ['Rejection reason', client.rejectionReason] : null,
              client?.lastModifiedBy ? ['Last modified by', String(client.lastModifiedBy)] : null
            ]} />
          </RecordCard>
        )}

        <RecordCard title="Documents">
          {(client?.documents || []).length === 0 ? (
            <p className="text-body-sm text-fg-secondary">No documents uploaded.</p>
          ) : (
            <ul className="divide-y divide-border-default">
              {(client.documents || []).map((doc) => {
                const metaLine = formatClientDocumentMeta(doc)
                return (
                <li key={doc._id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-body-md text-fg-primary">{doc.title || doc.fileName || 'Document'}</p>
                    <p className="text-body-sm text-fg-secondary">
                      {labelOf(doc.type)} · {doc.verified ? 'Verified' : 'Pending'}
                      {doc.expiresAt ? ` · expires ${formatWhen(doc.expiresAt)}` : ''}
                    </p>
                    {metaLine ? (
                      <p className="mt-0.5 text-body-sm text-fg-secondary">{metaLine}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {doc.url ? (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noreferrer"
                        className={actionClass}
                      >
                        Open
                      </a>
                    ) : null}
                    {typeof onVerifyDocument === 'function' ? (
                      <button
                        type="button"
                        className={actionClass}
                        disabled={busy || verifyingDocumentId === doc._id}
                        onClick={() => onVerifyDocument(doc, !doc.verified)}
                      >
                        {doc.verified ? 'Unverify' : 'Verify'}
                      </button>
                    ) : null}
                  </div>
                </li>
                )
              })}
            </ul>
          )}
        </RecordCard>
      </section>
    </>
  );
};

export default ClientDetailView;
