import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDialog, FormDrawer } from '../../../components/ui/dialog';
import { TextField } from '../../../components/ui/fields';
import { Input } from '../../../components/ui/input/input';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../../components/ui/select/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import {
  useCreateProgressNoteTemplate,
  useDeactivateProgressNoteTemplate,
  useProgressNoteTemplates,
  useUpdateProgressNoteTemplate,
} from '../../../hooks/useProgressNotes';

const CATEGORY_OPTIONS = [
  { value: 'daily_activities', label: 'Daily activities' },
  { value: 'behavioral_observations', label: 'Behavioral observations' },
  { value: 'medical_notes', label: 'Medical notes' },
  { value: 'goals_progress', label: 'Goals progress' },
  { value: 'incidents', label: 'Incidents' },
  { value: 'medications', label: 'Medications' },
  { value: 'appointments', label: 'Appointments' },
  { value: 'other', label: 'Other' },
];

const labelize = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const EMPTY_FORM = {
  name: '',
  description: '',
  category: 'daily_activities',
  titleHint: '',
  contentHint: '',
  isActive: true,
};

function TemplateFormDrawer({ open, onClose, onSubmit, initialData, saving }) {
  const isEdit = Boolean(initialData?._id);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({
      name: initialData?.name || '',
      description: initialData?.description || '',
      category: initialData?.category || 'daily_activities',
      titleHint: initialData?.definition?.titleHint || '',
      contentHint: initialData?.definition?.contentHint || '',
      isActive: initialData?.isActive !== false,
    });
    setError('');
  }, [open, initialData]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setError('Name is required');
      return;
    }
    setError('');
    await onSubmit({
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      isActive: form.isActive,
      definition: {
        titleHint: form.titleHint.trim() || undefined,
        contentHint: form.contentHint.trim() || undefined,
        sections: initialData?.definition?.sections || [],
      },
      scope: 'shared',
    });
  };

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={isEdit ? 'Edit template' : 'Add shared template'}
      description="Shared templates appear for every worker in the progress note picker."
      onClose={onClose}
      closeDisabled={saving}
      footer={(
        <>
          <Button type="button" variant="secondary" size="lg" className="cursor-pointer" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="cursor-pointer"
            loading={saving}
            onClick={handleSubmit}
          >
            {isEdit ? 'Save changes' : 'Create template'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5">
        {error ? (
          <p role="alert" className="rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error">
            {error}
          </p>
        ) : null}
        <TextField
          label="Name"
          required
          value={form.name}
          onChange={(event) => setField('name', event.target.value)}
          maxLength={120}
          disabled={saving}
        />
        <TextField
          label="Description"
          value={form.description}
          onChange={(event) => setField('description', event.target.value)}
          maxLength={500}
          disabled={saving}
        />
        <div className="flex flex-col gap-1.5">
          <label className="text-body-sm font-medium text-fg-primary">Category</label>
          <SelectV2 value={form.category} onValueChange={(value) => setField('category', value)} disabled={saving}>
            <SelectTriggerV2 className="w-full">
              <SelectValue placeholder="Select category" />
            </SelectTriggerV2>
            <SelectContentV2>
              {CATEGORY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContentV2>
          </SelectV2>
        </div>
        <TextField
          label="Title hint"
          description="Suggested title when a worker picks this template. Use {date} for the session date."
          value={form.titleHint}
          onChange={(event) => setField('titleHint', event.target.value)}
          maxLength={200}
          disabled={saving}
        />
        <TextField
          label="Content hint"
          description="Guidance shown as a content placeholder."
          value={form.contentHint}
          onChange={(event) => setField('contentHint', event.target.value)}
          maxLength={500}
          disabled={saving}
        />
        {isEdit ? (
          <div className="flex flex-col gap-1.5">
            <label className="text-body-sm font-medium text-fg-primary">Status</label>
            <SelectV2
              value={form.isActive ? 'active' : 'inactive'}
              onValueChange={(value) => setField('isActive', value === 'active')}
              disabled={saving}
            >
              <SelectTriggerV2 className="w-full">
                <SelectValue />
              </SelectTriggerV2>
              <SelectContentV2>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContentV2>
            </SelectV2>
          </div>
        ) : null}
      </div>
    </FormDrawer>
  );
}

const ProgressNoteTemplates = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);

  const { data: templates = [], isLoading, isFetching, error, refetch } = useProgressNoteTemplates({
    includeInactive: true,
  });

  const createMutation = useCreateProgressNoteTemplate({
    onSuccess: () => {
      setDrawerOpen(false);
      setEditing(null);
    },
  });
  const updateMutation = useUpdateProgressNoteTemplate({
    onSuccess: () => {
      setDrawerOpen(false);
      setEditing(null);
    },
  });
  const deactivateMutation = useDeactivateProgressNoteTemplate({
    onSuccess: () => setDeactivateTarget(null),
  });

  const sharedTemplates = useMemo(
    () => (templates || []).filter((item) => (item.scope || 'shared') === 'shared'),
    [templates],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sharedTemplates.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false;
      if (statusFilter === 'inactive' && item.isActive) return false;
      if (!q) return true;
      const haystack = `${item.name} ${item.description || ''} ${item.category || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [sharedTemplates, search, statusFilter]);

  const saving = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = async (payload) => {
    if (editing?._id) {
      await updateMutation.mutateAsync({
        templateId: editing._id,
        updateData: payload,
      });
      return;
    }
    await createMutation.mutateAsync(payload);
  };

  const loadError = error
    ? (error.response?.data?.message || 'Templates could not be loaded.')
    : null;

  return (
    <AdminPage mainClassName="overflow-hidden pb-4">
      <div className="flex min-h-0 flex-1 flex-col gap-6">
        <div className="shrink-0">
          <AdminBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
              { label: 'Progress note templates' },
            ]}
          />

          <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">Progress note templates</h1>
              <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
                Manage shared templates available to every worker when writing progress notes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                {isLoading
                  ? ' '
                  : `${filtered.length} template${filtered.length === 1 ? '' : 's'}${isFetching && !isLoading ? ' · updating' : ''}`}
              </p>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="cursor-pointer"
                leadingIcon={<Plus aria-hidden="true" />}
                onClick={() => {
                  setEditing(null);
                  setDrawerOpen(true);
                }}
              >
                Add template
              </Button>
            </div>
          </header>

          <div className="mt-4 flex flex-col gap-3 rounded-sm border border-border-default bg-bg-elevated p-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, description, or category"
                className="h-10 bg-bg-secondary pl-9"
                aria-label="Search templates"
              />
            </div>
            <SelectV2 value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTriggerV2 size="md" className="w-full cursor-pointer bg-bg-secondary sm:w-44">
                <SelectValue placeholder="Status" />
              </SelectTriggerV2>
              <SelectContentV2>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContentV2>
            </SelectV2>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="h-10 cursor-pointer"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            >
              Reset
            </Button>
          </div>
        </div>

        {loadError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Templates could not be loaded</p>
            <p className="mt-1 text-body-sm">{loadError}</p>
            <Button type="button" variant="primary" size="lg" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table aria-label="Progress note templates" containerClassName="min-h-0 flex-1">
            <TableHeader>
              <TableRow>
                {['Name', 'Category', 'Status', 'Version', 'Actions'].map((heading) => (
                  <TableHead
                    key={heading}
                    className={heading === 'Actions' ? 'w-[1%] whitespace-nowrap text-left' : undefined}
                  >
                    {heading}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading
                ? Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={5}>
                      <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                    </TableCell>
                  </TableRow>
                ))
                : filtered.map((template) => (
                  <TableRow key={template._id}>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span className="text-body-md text-fg-primary">{template.name}</span>
                        {template.description ? (
                          <span className="line-clamp-1 text-body-sm text-fg-secondary">{template.description}</span>
                        ) : null}
                        {template.isSystem ? (
                          <Badge variant="gray" size="lg" className="w-fit">System</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-body-md text-fg-primary">
                      {labelize(template.category)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={template.isActive ? 'success' : 'gray'} size="lg">
                        {template.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums text-body-md text-fg-primary">
                      v{template.version || 1}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="tertiary"
                          size="md"
                          className="cursor-pointer"
                          aria-label={`Edit ${template.name}`}
                          leadingIcon={<Pencil aria-hidden="true" />}
                          onClick={() => {
                            setEditing(template);
                            setDrawerOpen(true);
                          }}
                        />
                        {template.isActive ? (
                          <Button
                            type="button"
                            variant="tertiary"
                            size="md"
                            className="cursor-pointer"
                            aria-label={`Deactivate ${template.name}`}
                            leadingIcon={<Trash2 aria-hidden="true" />}
                            onClick={() => setDeactivateTarget(template)}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-body-sm text-fg-secondary">
                    No shared templates match your filters.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        )}
      </div>

      <TemplateFormDrawer
        open={drawerOpen}
        onClose={() => {
          if (saving) return;
          setDrawerOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
        initialData={editing}
        saving={saving}
      />

      <FormDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(next) => {
          if (!next) setDeactivateTarget(null);
        }}
        title="Deactivate template?"
        description={
          deactivateTarget?.isSystem
            ? 'System templates can be deactivated so workers no longer see them, but they are not permanently deleted.'
            : 'Workers will no longer see this shared template in the picker.'
        }
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => setDeactivateTarget(null)}
              disabled={deactivateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="w-full cursor-pointer"
              loading={deactivateMutation.isPending}
              onClick={() => deactivateMutation.mutate(deactivateTarget._id)}
            >
              Deactivate
            </Button>
          </div>
        )}
      />
    </AdminPage>
  );
};

export default ProgressNoteTemplates;
