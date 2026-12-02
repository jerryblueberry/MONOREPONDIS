import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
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
  createComplianceRequirement,
  fetchComplianceRequirements,
  updateComplianceRequirement,
} from '../../../api/adminOps';

const emptyForm = {
  code: '',
  name: '',
  serviceType: 'personal_care',
  jurisdiction: 'AU',
  requireNdisScreening: true,
  requirePoliceCheck: false,
  requireWwcc: false,
  severity: 'blocker',
  notes: '',
};

const RequirementFields = ({ form, setForm, codeDisabled }) => (
  <div className="flex flex-col gap-3">
    <TextField
      label="Code"
      value={form.code}
      onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
      placeholder="NDIS-AU-PC"
      disabled={codeDisabled}
    />
    <TextField
      label="Name"
      value={form.name}
      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
    />
    <TextField
      label="Service type"
      value={form.serviceType}
      onChange={(e) => setForm((p) => ({ ...p, serviceType: e.target.value }))}
    />
    <TextField
      label="Jurisdiction"
      value={form.jurisdiction}
      onChange={(e) => setForm((p) => ({ ...p, jurisdiction: e.target.value }))}
      placeholder="AU or AU-NSW"
    />
    <label className="text-body-sm font-medium text-fg-primary">
      Severity
      <select
        className={`${filterSelectClass} mt-1.5`}
        value={form.severity}
        onChange={(e) => setForm((p) => ({ ...p, severity: e.target.value }))}
      >
        <option value="blocker">Blocker</option>
        <option value="warning">Warning</option>
      </select>
    </label>
    <TextField
      label="Notes"
      value={form.notes}
      onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
    />
    {[
      ['requireNdisScreening', 'Require NDIS screening'],
      ['requirePoliceCheck', 'Require police check'],
      ['requireWwcc', 'Require WWCC'],
    ].map(([key, label]) => (
      <label key={key} className="flex items-center gap-2 text-body-sm">
        <input
          type="checkbox"
          checked={Boolean(form[key])}
          onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.checked }))}
          className="size-4 accent-[var(--bg-brand)]"
        />
        {label}
      </label>
    ))}
  </div>
);

const ComplianceRequirements = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState(emptyForm);
  const [activeOnly, setActiveOnly] = useState(false);

  useEffect(() => {
    document.title = 'Compliance requirements | Admin';
  }, []);

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-compliance-requirements', activeOnly],
    queryFn: () =>
      fetchComplianceRequirements(activeOnly ? { activeOnly: true } : {}),
  });

  const createMutation = useMutation({
    mutationFn: createComplianceRequirement,
    onSuccess: () => {
      toast.success('Requirement created');
      setForm(emptyForm);
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['admin-compliance-requirements'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Create failed'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateComplianceRequirement(id, payload),
    onSuccess: () => {
      toast.success('Requirement updated');
      setEditItem(null);
      queryClient.invalidateQueries({ queryKey: ['admin-compliance-requirements'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Update failed'),
  });

  const items = listQuery.data?.data?.items || [];

  const openEdit = (item) => {
    setEditItem(item);
    setEditForm({
      code: item.code || '',
      name: item.name || '',
      serviceType: item.serviceType || '',
      jurisdiction: item.jurisdiction || '',
      requireNdisScreening: Boolean(item.requireNdisScreening),
      requirePoliceCheck: Boolean(item.requirePoliceCheck),
      requireWwcc: Boolean(item.requireWwcc),
      severity: item.severity || 'blocker',
      notes: item.notes || '',
      active: item.active !== false,
    });
  };

  return (
    <AdminPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-4">
      <div className="shrink-0">
        <AdminBreadcrumb
          items={[
            { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
            { label: 'Compliance requirements' },
          ]}
        />
        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Compliance requirements</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Service and jurisdiction rules applied when eligibility is evaluated with those filters.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 text-body-sm">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="size-4 accent-[var(--bg-brand)]"
              />
              Active only
            </label>
            <Button type="button" variant="primary" size="md" onClick={() => setCreateOpen(true)}>
              Add requirement
            </Button>
          </div>
        </header>
      </div>

      <Table
        aria-label="Compliance requirements"
        className="min-w-[800px]"
        containerClassName="min-h-0 flex-1"
      >
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead>Service / jurisdiction</TableHead>
            <TableHead>Rules</TableHead>
            <TableHead>Status</TableHead>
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
                  title="No requirements yet"
                  description="Create a service/jurisdiction rule so matching snapshots can apply Phase 4 policy."
                  action={
                    <Button type="button" size="md" variant="primary" onClick={() => setCreateOpen(true)}>
                      Add requirement
                    </Button>
                  }
                />
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item._id}>
                <TableCell>
                  <p className="text-body-md font-medium text-fg-primary">{item.code}</p>
                  <p className="text-body-sm text-fg-secondary">{item.name}</p>
                </TableCell>
                <TableCell className="text-body-sm">
                  {item.serviceType} / {item.jurisdiction}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    {item.requireNdisScreening ? (
                      <Badge size="lg" fill="subtle" variant="brand">
                        NDIS
                      </Badge>
                    ) : null}
                    {item.requirePoliceCheck ? (
                      <Badge size="lg" fill="subtle" variant="brand">
                        Police
                      </Badge>
                    ) : null}
                    {item.requireWwcc ? (
                      <Badge size="lg" fill="subtle" variant="brand">
                        WWCC
                      </Badge>
                    ) : null}
                    <Badge size="lg" fill="subtle" variant="gray">
                      {item.severity}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant={item.active ? 'success' : 'gray'}>
                    {item.active ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" size="sm" variant="secondary" onClick={() => openEdit(item)}>
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          id: item._id,
                          payload: { active: !item.active },
                        })
                      }
                    >
                      {item.active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <FormDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Add requirement"
        description="Applied when eligibility runs with matching service type and jurisdiction."
        footer={
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={createMutation.isPending}
            onClick={() => createMutation.mutate(form)}
          >
            Create
          </Button>
        }
      >
        <RequirementFields form={form} setForm={setForm} />
      </FormDrawer>

      <FormDrawer
        open={Boolean(editItem)}
        onOpenChange={(open) => {
          if (!open) setEditItem(null);
        }}
        title="Edit requirement"
        description={editItem?.code}
        footer={
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={updateMutation.isPending}
            onClick={() =>
              updateMutation.mutate({
                id: editItem._id,
                payload: {
                  name: editForm.name,
                  serviceType: editForm.serviceType,
                  jurisdiction: editForm.jurisdiction,
                  requireNdisScreening: editForm.requireNdisScreening,
                  requirePoliceCheck: editForm.requirePoliceCheck,
                  requireWwcc: editForm.requireWwcc,
                  severity: editForm.severity,
                  notes: editForm.notes,
                  active: editForm.active,
                },
              })
            }
          >
            Save changes
          </Button>
        }
      >
        <RequirementFields form={editForm} setForm={setEditForm} codeDisabled />
        <label className="mt-3 flex items-center gap-2 text-body-sm">
          <input
            type="checkbox"
            checked={editForm.active !== false}
            onChange={(e) => setEditForm((p) => ({ ...p, active: e.target.checked }))}
            className="size-4 accent-[var(--bg-brand)]"
          />
          Active
        </label>
      </FormDrawer>
    </AdminPage>
  );
};

export default ComplianceRequirements;
