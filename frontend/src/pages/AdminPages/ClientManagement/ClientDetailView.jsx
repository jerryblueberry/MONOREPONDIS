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
  isFetching,
  statusUpdateLoading
}) => {
  const navigate = useNavigate();
  const name = client?.organizationName || 'Client';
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
            ['Organisation', client?.organizationName || '—'],
            ['NDIS number', client?.ndisNumber || '—'],
            ['ABN', client?.abn || '—'],
            ['Account type', client?.accountType === 'organization' ? 'Organisation' : 'Individual'],
            client?.user ? ['Email', client.user.email || '—'] : null,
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
            ['Faith', cultural.religiousConsiderations?.faith || '—'],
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

        <RecordCard title="Timeline">
          <RecordRows rows={[
            ['Created', formatWhen(client?.createdAt, true)],
            ['Last updated', formatWhen(client?.updatedAt, true)],
            client?.lastModifiedAt ? ['Last modified', formatWhen(client.lastModifiedAt, true)] : null,
            ['Progress step', `${client?.progressStep || 0} / 2`],
            ['Support categories', String(preferences.supportCategories?.length || 0)],
            ['Service regions', String(preferences.serviceRegions?.length || 0)],
            ['Availability days', String(preferences.availability?.length || 0)]
          ]} />
        </RecordCard>

        {(client?.verifiedAt || client?.verifiedBy || client?.lastModifiedBy) && (
          <RecordCard title="Verification details">
            <RecordRows rows={[
              client?.verifiedAt ? ['Verified', formatWhen(client.verifiedAt, true)] : null,
              client?.verifiedBy ? ['Verified by', String(client.verifiedBy)] : null,
              client?.lastModifiedBy ? ['Last modified by', String(client.lastModifiedBy)] : null
            ]} />
          </RecordCard>
        )}
      </section>
    </>
  );
};

export default ClientDetailView;
