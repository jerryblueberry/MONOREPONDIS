import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { RecordCard, RecordRows } from '../../../components/admin/RecordCard';
import { Button } from '../../../components/ui/button/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { Input } from '../../../components/ui/input/input';
import api from '../../../api/axios';

const emptyForm = {
  noteRequiredForApprove: true,
  lateThresholdHours: 24,
  overdueThresholdHours: 48,
  minNoteContentLength: 20,
  maxShiftHours: 16,
  breakOverlapAllowed: false,
  reminderIntervalsHours: '0, 12, 24',
  quietStartHour: 21,
  quietEndHour: 7,
  slaLow: 72,
  slaMedium: 48,
  slaHigh: 24,
  slaCritical: 12,
};

function policyToForm(policy = {}) {
  return {
    noteRequiredForApprove: Boolean(policy.noteRequiredForApprove ?? true),
    lateThresholdHours: Number(policy.lateThresholdHours ?? 24),
    overdueThresholdHours: Number(policy.overdueThresholdHours ?? 48),
    minNoteContentLength: Number(policy.minNoteContentLength ?? 20),
    maxShiftHours: Number(policy.maxShiftHours ?? 16),
    breakOverlapAllowed: Boolean(policy.breakOverlapAllowed),
    reminderIntervalsHours: Array.isArray(policy.reminderIntervalsHours)
      ? policy.reminderIntervalsHours.join(', ')
      : '0, 12, 24',
    quietStartHour: Number(policy.quietHours?.startHour ?? 21),
    quietEndHour: Number(policy.quietHours?.endHour ?? 7),
    slaLow: Number(policy.incidentSlaHours?.low ?? 72),
    slaMedium: Number(policy.incidentSlaHours?.medium ?? 48),
    slaHigh: Number(policy.incidentSlaHours?.high ?? 24),
    slaCritical: Number(policy.incidentSlaHours?.critical ?? 12),
  };
}

function formToPayload(form) {
  const intervals = String(form.reminderIntervalsHours || '')
    .split(',')
    .map((part) => Number(String(part).trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);

  return {
    noteRequiredForApprove: Boolean(form.noteRequiredForApprove),
    lateThresholdHours: Number(form.lateThresholdHours),
    overdueThresholdHours: Number(form.overdueThresholdHours),
    minNoteContentLength: Number(form.minNoteContentLength),
    maxShiftHours: Number(form.maxShiftHours),
    breakOverlapAllowed: Boolean(form.breakOverlapAllowed),
    reminderIntervalsHours: intervals.length ? intervals : [0, 12, 24],
    quietHours: {
      startHour: Number(form.quietStartHour),
      endHour: Number(form.quietEndHour),
    },
    incidentSlaHours: {
      low: Number(form.slaLow),
      medium: Number(form.slaMedium),
      high: Number(form.slaHigh),
      critical: Number(form.slaCritical),
    },
  };
}

const NumberField = ({ label, value, onChange, min = 0, max, helper }) => (
  <label className="flex min-w-[10rem] flex-1 flex-col gap-1.5">
    <span className="text-body-sm font-medium text-fg-secondary">{label}</span>
    <Input
      type="number"
      size="md"
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : ''}
      onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
      className="bg-bg-secondary focus-within:bg-bg-primary"
    />
    {helper ? <span className="text-body-sm text-fg-tertiary">{helper}</span> : null}
  </label>
);

/**
 * Admin editor for org-wide care-record policy (GET/PUT /care-record/policy).
 */
export default function CareRecordPolicySettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    document.title = 'Care record policy | Admin';
  }, []);

  const policyQuery = useQuery({
    queryKey: ['care-record-policy'],
    queryFn: async () => {
      const res = await api.get('/care-record/policy');
      return res.data?.data?.policy || res.data?.policy;
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    if (policyQuery.data) setForm(policyToForm(policyQuery.data));
  }, [policyQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await api.put('/care-record/policy', payload);
      return res.data?.data?.policy || res.data?.policy;
    },
    onSuccess: (policy) => {
      toast.success(`Policy saved (v${policy?.version || '—'})`);
      queryClient.setQueryData(['care-record-policy'], policy);
      queryClient.invalidateQueries({ queryKey: ['care-record-compliance'] });
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || 'Could not save policy');
    },
  });

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const onSubmit = (event) => {
    event.preventDefault();
    const payload = formToPayload(form);
    if (
      !Number.isFinite(payload.lateThresholdHours) ||
      !Number.isFinite(payload.overdueThresholdHours) ||
      payload.lateThresholdHours < 1 ||
      payload.overdueThresholdHours < 1
    ) {
      toast.error('Late and overdue thresholds must be at least 1 hour');
      return;
    }
    if (payload.overdueThresholdHours < payload.lateThresholdHours) {
      toast.error('Overdue hours should be greater than or equal to late hours');
      return;
    }
    saveMutation.mutate(payload);
  };

  const policy = policyQuery.data;

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Care records', onClick: () => navigate('/time-sheets') },
          { label: 'Policy settings' },
        ]}
      />

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Care record policy</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Organisation thresholds for note-before-approve, late/overdue reminders, quiet hours, and
            incident SLA. Changes bump the policy version used on new compliance snapshots.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="cursor-pointer"
          onClick={() => navigate('/admin/care-record-compliance')}
        >
          Open compliance
        </Button>
      </header>

      <RecordCard title="Active policy">
        {policyQuery.isLoading ? (
          <p className="text-body-sm text-fg-secondary">Loading…</p>
        ) : policyQuery.isError ? (
          <p className="text-body-sm text-fg-error" role="alert">
            {policyQuery.error?.response?.data?.message || 'Could not load policy'}
          </p>
        ) : (
          <RecordRows
            rows={[
              ['Version', String(policy?.version ?? '—')],
              [
                'Updated',
                policy?.updatedAt ? new Date(policy.updatedAt).toLocaleString() : '—',
              ],
            ]}
          />
        )}
      </RecordCard>

      <form className="flex flex-col gap-6" onSubmit={onSubmit}>
        <RecordCard title="Approval gates">
          <div className="flex flex-col gap-4">
            <Checkbox
              checked={form.noteRequiredForApprove}
              onCheckedChange={(checked) => setField('noteRequiredForApprove', checked === true)}
              label="Require locked progress note before timesheet approve"
            />
            <Checkbox
              checked={form.breakOverlapAllowed}
              onCheckedChange={(checked) => setField('breakOverlapAllowed', checked === true)}
              label="Allow overlapping breaks on a timesheet"
            />
            <div className="flex flex-wrap gap-3">
              <NumberField
                label="Min note content length"
                value={form.minNoteContentLength}
                min={1}
                onChange={(value) => setField('minNoteContentLength', value)}
              />
              <NumberField
                label="Max shift hours"
                value={form.maxShiftHours}
                min={1}
                onChange={(value) => setField('maxShiftHours', value)}
              />
            </div>
          </div>
        </RecordCard>

        <RecordCard title="Late / overdue notes">
          <div className="flex flex-wrap gap-3">
            <NumberField
              label="Late after (hours)"
              value={form.lateThresholdHours}
              min={1}
              onChange={(value) => setField('lateThresholdHours', value)}
              helper="Notes past this age are marked late"
            />
            <NumberField
              label="Overdue after (hours)"
              value={form.overdueThresholdHours}
              min={1}
              onChange={(value) => setField('overdueThresholdHours', value)}
              helper="Used for reminders and compliance KPIs"
            />
          </div>
        </RecordCard>

        <RecordCard title="Reminders & quiet hours">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-body-sm font-medium text-fg-secondary">
                Reminder intervals (hours, comma-separated)
              </span>
              <Input
                size="md"
                value={form.reminderIntervalsHours}
                onChange={(event) => setField('reminderIntervalsHours', event.target.value)}
                placeholder="0, 12, 24"
                className="bg-bg-secondary focus-within:bg-bg-primary"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              <NumberField
                label="Quiet hours start (0–23)"
                value={form.quietStartHour}
                min={0}
                max={23}
                onChange={(value) => setField('quietStartHour', value)}
              />
              <NumberField
                label="Quiet hours end (0–23)"
                value={form.quietEndHour}
                min={0}
                max={23}
                onChange={(value) => setField('quietEndHour', value)}
              />
            </div>
          </div>
        </RecordCard>

        <RecordCard title="Incident SLA (hours by severity)">
          <div className="flex flex-wrap gap-3">
            <NumberField label="Low" value={form.slaLow} min={1} onChange={(value) => setField('slaLow', value)} />
            <NumberField
              label="Medium"
              value={form.slaMedium}
              min={1}
              onChange={(value) => setField('slaMedium', value)}
            />
            <NumberField label="High" value={form.slaHigh} min={1} onChange={(value) => setField('slaHigh', value)} />
            <NumberField
              label="Critical"
              value={form.slaCritical}
              min={1}
              onChange={(value) => setField('slaCritical', value)}
            />
          </div>
        </RecordCard>

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="cursor-pointer"
            loading={saveMutation.isPending}
            disabled={policyQuery.isLoading || policyQuery.isError}
          >
            Save policy
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="cursor-pointer"
            disabled={!policyQuery.data || saveMutation.isPending}
            onClick={() => setForm(policyToForm(policyQuery.data))}
          >
            Reset
          </Button>
        </div>
      </form>
    </AdminPage>
  );
}
