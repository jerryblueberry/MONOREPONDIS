import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminSettingsShell from './AdminSettingsShell';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';
import {
  createConsentVersion,
  fetchConsentVersions,
  publishConsentVersion,
} from '../../../api/adminOps';

const ConsentVersions = () => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    version: '',
    title: '',
    summary: '',
  });

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-consent-versions'],
    queryFn: fetchConsentVersions,
  });

  const createMutation = useMutation({
    mutationFn: createConsentVersion,
    onSuccess: () => {
      toast.success('Consent version created');
      setForm({ version: '', title: '', summary: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-consent-versions'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Create failed'),
  });

  const publishMutation = useMutation({
    mutationFn: publishConsentVersion,
    onSuccess: () => {
      toast.success('Published as current');
      queryClient.invalidateQueries({ queryKey: ['admin-consent-versions'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Publish failed'),
  });

  const items = listQuery.data?.data?.items || [];
  const current = listQuery.data?.data?.current;

  useEffect(() => {
    // title set by AdminSettingsShell
  }, []);

  return (
    <AdminSettingsShell
      title="Consent versions"
      description="Registry of data-sharing consent versions. Publish one as current for client onboarding checks."
    >
      {current ? (
        <p className="mt-4 text-body-sm text-fg-secondary">
          Current:{' '}
          <Badge size="lg" fill="subtle" variant="success">
            {current.version}
          </Badge>{' '}
          — {current.title}
        </p>
      ) : null}

      <section className="mt-6 rounded-sm border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
        <h2 className="text-body-md font-semibold text-fg-primary">Add version</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextField
            label="Version code"
            value={form.version}
            onChange={(e) => setForm((p) => ({ ...p, version: e.target.value }))}
            placeholder="2026-11"
          />
          <TextField
            label="Title"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          />
          <TextField
            className="sm:col-span-2"
            label="Summary"
            value={form.summary}
            onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
          />
        </div>
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={createMutation.isPending}
            onClick={() =>
              createMutation.mutate({
                ...form,
                effectiveFrom: new Date().toISOString(),
              })
            }
          >
            Create
          </Button>
        </div>
      </section>

      <div className="mt-6">
        <Table aria-label="Consent versions" containerClassName="min-h-0 flex-1">
          <TableHeader>
            <TableRow>
              <TableHead>Version</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Effective</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={5}>Loading…</TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5}>No consent versions yet.</TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item._id}>
                  <TableCell className="font-medium text-fg-primary">{item.version}</TableCell>
                  <TableCell className="text-body-sm">{item.title}</TableCell>
                  <TableCell className="tabular-nums text-body-sm">
                    {item.effectiveFrom
                      ? new Date(item.effectiveFrom).toLocaleDateString()
                      : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      size="lg"
                      fill="subtle"
                      variant={item.isCurrent ? 'success' : 'gray'}
                    >
                      {item.isCurrent ? 'Current' : 'Draft'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {!item.isCurrent ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={publishMutation.isPending}
                        onClick={() => publishMutation.mutate(item._id)}
                      >
                        Publish
                      </Button>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </AdminSettingsShell>
  );
};

export default ConsentVersions;
