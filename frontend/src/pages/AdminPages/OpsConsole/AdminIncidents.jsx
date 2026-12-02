import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import { FormDrawer } from '../../../components/ui/dialog';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';
import {
  createIncident,
  fetchIncident,
  fetchIncidents,
  fetchPlatformSettings,
  updateIncidentStatus,
} from '../../../api/adminOps';

const severityVariant = (s) => {
  if (s === 'critical' || s === 'high') return 'error';
  if (s === 'medium') return 'warning';
  return 'gray';
};

const AdminIncidents = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    severity: 'medium',
    category: 'other',
    nonStatutoryAck: false,
  });

  useEffect(() => {
    document.title = 'Incidents | Admin';
  }, []);

  const settingsQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-platform-settings'],
    queryFn: fetchPlatformSettings,
  });

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-incidents', status],
    queryFn: () => fetchIncidents({ status: status || undefined, limit: 50 }),
  });

  const detailQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-incident', selectedId],
    queryFn: () => fetchIncident(selectedId),
    enabled: Boolean(selectedId),
  });

  const createMutation = useMutation({
    mutationFn: createIncident,
    onSuccess: () => {
      toast.success('Incident created');
      setForm({
        title: '',
        description: '',
        severity: 'medium',
        category: 'other',
        nonStatutoryAck: false,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-incidents'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Create failed'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }) => updateIncidentStatus(id, { status: next }),
    onSuccess: () => {
      toast.success('Status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-incidents'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Update failed'),
  });

  const items = listQuery.data?.data?.items || [];
  const detail = detailQuery.data?.data?.item || detailQuery.data?.data;
  const disclaimer =
    settingsQuery.data?.data?.settings?.incidents?.disclaimer ||
    'This register supports internal follow-up. It does not satisfy NDIS Commission reportable-incident obligations.';

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Incidents' },
        ]}
      />
      <header className="mb-6">
        <h1 className="text-display-xs font-semibold text-fg-primary">Incidents</h1>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">{disclaimer}</p>
      </header>

      <section className="mb-6 rounded-sm border border-border-warning bg-bg-warning-subtle px-4 py-4 text-body-sm text-fg-primary">
        <p className="font-medium">Not a statutory NDIS reporter</p>
        <p className="mt-1 text-fg-secondary">
          Creating a record here does not file a reportable incident with the NDIS Commission.
        </p>
      </section>

      <section className="mb-6 rounded-sm border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
        <h2 className="text-body-md font-semibold text-fg-primary">Open incident</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextField
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          />
          <label className="text-body-sm font-medium text-fg-primary">
            Severity
            <select
              className={`${filterSelectClass} mt-1.5`}
              value={form.severity}
              onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value }))}
            >
              {['low', 'medium', 'high', 'critical'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <TextField
            className="sm:col-span-2"
            label="Description"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />
          <label className="flex items-center gap-2 text-body-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={form.nonStatutoryAck}
              onChange={(e) =>
                setForm((p) => ({ ...p, nonStatutoryAck: e.target.checked }))
              }
              className="size-4 accent-[var(--bg-brand)]"
            />
            I acknowledge this is an internal register only (not NDIS Commission reporting)
          </label>
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={createMutation.isPending}
            disabled={!form.nonStatutoryAck}
            onClick={() => createMutation.mutate(form)}
          >
            Create incident
          </Button>
        </div>
      </section>

      <div className="mb-4">
        <label className="text-body-sm text-fg-secondary">
          Status filter
          <select
            className={`${filterSelectClass} ml-2`}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter incidents by status"
          >
            <option value="">All</option>
            {['open', 'investigating', 'resolved', 'closed'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Table aria-label="Incidents" containerClassName="min-h-0 flex-1">
        <TableHeader>
          <TableRow>
            <TableHead>Incident</TableHead>
            <TableHead>Severity</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Reported</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listQuery.isLoading ? (
            <TableRow>
              <TableCell colSpan={5}>
                <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5}>
                <OpsEmptyState
                  title="No incidents in this filter"
                  description="Open an internal incident above when something needs follow-up (not NDIS Commission reporting)."
                />
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item._id}>
                <TableCell>
                  <p className="text-body-md font-medium text-fg-primary">{item.title}</p>
                  <p className="line-clamp-2 text-body-sm text-fg-secondary">{item.description}</p>
                </TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant={severityVariant(item.severity)}>
                    {item.severity}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant="gray">
                    {item.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-body-sm">
                  {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedId(item._id)}
                    >
                      View
                    </Button>
                    {item.status === 'open' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          statusMutation.mutate({ id: item._id, next: 'investigating' })
                        }
                      >
                        Investigate
                      </Button>
                    ) : null}
                    {item.status === 'investigating' || item.status === 'open' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          statusMutation.mutate({ id: item._id, next: 'resolved' })
                        }
                      >
                        Resolve
                      </Button>
                    ) : null}
                    {item.status === 'resolved' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          statusMutation.mutate({ id: item._id, next: 'closed' })
                        }
                      >
                        Close
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <FormDrawer
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={detail?.title || 'Incident'}
        description={
          detail
            ? `${detail.severity} · ${detail.status}${detail.category ? ` · ${detail.category}` : ''}`
            : 'Loading…'
        }
        footer={
          detail ? (
            <div className="flex flex-wrap gap-2">
              {detail.status === 'open' ? (
                <Button
                  type="button"
                  size="md"
                  variant="secondary"
                  onClick={() =>
                    statusMutation.mutate({ id: detail._id, next: 'investigating' })
                  }
                >
                  Investigate
                </Button>
              ) : null}
              {detail.status === 'investigating' || detail.status === 'open' ? (
                <Button
                  type="button"
                  size="md"
                  variant="primary"
                  onClick={() => statusMutation.mutate({ id: detail._id, next: 'resolved' })}
                >
                  Resolve
                </Button>
              ) : null}
              {detail.status === 'resolved' ? (
                <Button
                  type="button"
                  size="md"
                  variant="primary"
                  onClick={() => statusMutation.mutate({ id: detail._id, next: 'closed' })}
                >
                  Close incident
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {detailQuery.isLoading ? (
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
        ) : detail ? (
          <div className="flex flex-col gap-4">
            <p className="whitespace-pre-wrap text-body-md text-fg-primary">
              {detail.description || 'No description.'}
            </p>
            {detail.createdAt ? (
              <p className="text-body-sm text-fg-secondary">
                Reported {new Date(detail.createdAt).toLocaleString()}
              </p>
            ) : null}
            {(detail.statusHistory || []).length > 0 ? (
              <div>
                <p className="text-body-sm font-medium text-fg-primary">Status history</p>
                <ul className="mt-2 space-y-2">
                  {detail.statusHistory.map((h, idx) => (
                    <li key={`${h.status}-${idx}`} className="text-body-sm text-fg-secondary">
                      <span className="font-medium text-fg-primary">{h.status}</span>
                      {h.at ? ` · ${new Date(h.at).toLocaleString()}` : ''}
                      {h.note ? ` — ${h.note}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-body-sm text-fg-error">Could not load incident.</p>
        )}
      </FormDrawer>
    </AdminPage>
  );
};

export default AdminIncidents;
