import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminSettingsShell from './AdminSettingsShell';
import { RecordCard, RecordRows } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import {
  SettingsToggle,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { fetchPlatformSettings, updatePlatformSettings } from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const PlatformSettings = () => {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(null);

  const query = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-platform-settings'],
    queryFn: fetchPlatformSettings,
  });

  useEffect(() => {
    if (query.data?.data?.settings) {
      setDraft(structuredClone(query.data.data.settings));
    }
  }, [query.data]);

  const saveMutation = useMutation({
    mutationFn: (payload) => updatePlatformSettings(payload),
    onSuccess: () => {
      toast.success('Platform settings saved');
      queryClient.invalidateQueries({ queryKey: ['admin-platform-settings'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Save failed');
    },
  });

  const onSave = () => {
    if (!draft) return;
    saveMutation.mutate({
      retention: draft.retention,
      legalHold: draft.legalHold,
      matching: draft.matching,
      incidents: draft.incidents,
    });
  };

  return (
    <AdminSettingsShell
      title="Platform"
      description="Retention, legal hold, and matching gates. This is operational governance — not NDIS Commission reporting."
    >
      {query.isLoading || !draft ? (
        <div className="mt-6 h-40 animate-pulse rounded-md bg-bg-tertiary" aria-hidden="true" />
      ) : (
        <div className="mt-6 flex flex-col gap-5">
          <RecordCard title="Version">
            <RecordRows
              rows={[
                ['Settings version', draft.version || '1'],
                [
                  'Updated',
                  draft.updatedAt ? new Date(draft.updatedAt).toLocaleString() : '—',
                ],
              ]}
            />
          </RecordCard>

          <RecordCard title="Retention (days)">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['clientProfileDays', 'Client profiles'],
                ['workerProfileDays', 'Worker profiles'],
                ['auditLogDays', 'Audit logs'],
                ['softDeletedDays', 'Soft-deleted records'],
              ].map(([key, label]) => (
                <TextField
                  key={key}
                  label={label}
                  type="number"
                  min={30}
                  value={draft.retention?.[key] ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      retention: {
                        ...prev.retention,
                        [key]: Number(e.target.value),
                      },
                    }))
                  }
                />
              ))}
            </div>
          </RecordCard>

          <RecordCard title="Legal hold">
            <SettingsToggle
              id="legal-hold"
              label="Enable platform legal hold"
              description="When on, treat retention deletions as blocked pending legal review."
              checked={Boolean(draft.legalHold?.enabled)}
              onChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  legalHold: { ...prev.legalHold, enabled: value },
                }))
              }
            />
            <TextField
              className="mt-3"
              label="Notes"
              value={draft.legalHold?.notes || ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  legalHold: { ...prev.legalHold, notes: e.target.value },
                }))
              }
            />
          </RecordCard>

          <RecordCard title="Matching enforcement">
            <SettingsToggle
              id="enforce-browse"
              label="Enforce eligibility on talent browse"
              checked={draft.matching?.enforceEligibilityOnBrowse !== false}
              onChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  matching: { ...prev.matching, enforceEligibilityOnBrowse: value },
                }))
              }
            />
            <SettingsToggle
              id="enforce-apply"
              label="Enforce eligibility on job apply"
              checked={draft.matching?.enforceEligibilityOnApply !== false}
              onChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  matching: { ...prev.matching, enforceEligibilityOnApply: value },
                }))
              }
            />
          </RecordCard>

          <RecordCard title="Incidents disclaimer">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge size="lg" fill="subtle" variant="warning">
                Not a statutory NDIS reporter
              </Badge>
            </div>
            <TextField
              label="Disclaimer shown on incidents"
              value={draft.incidents?.disclaimer || ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  incidents: { ...prev.incidents, disclaimer: e.target.value },
                }))
              }
            />
          </RecordCard>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={saveMutation.isPending}
              onClick={onSave}
            >
              Save platform settings
            </Button>
          </div>
        </div>
      )}
    </AdminSettingsShell>
  );
};

export default PlatformSettings;
