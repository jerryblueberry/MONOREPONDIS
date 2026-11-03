import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Home, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../components/adminSidebar/AdminSidebar';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { FormDialog, FormDrawer } from '../../../components/ui/dialog';
import { TextField } from '../../../components/ui/fields';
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
import api from '../../../api/axios';

const CATEGORY_OPTIONS = [
  'Identity',
  'Education',
  'Professional',
  'Background Check',
  'Training',
  'Insurance',
  'Visa',
  'Citizenship',
  'Other',
];

const ACCEPTABLE_FOR_OPTIONS = [
  { value: 'Citizens', label: 'Citizens' },
  { value: 'PermanentResidents', label: 'Permanent Residents' },
  { value: 'AllResidents', label: 'All Residents' },
  { value: 'Foreigners', label: 'Foreigners' },
  { value: 'NZCitizens', label: 'NZ Citizens' },
];

const REQUIRED_FIELDS_ENUM = [
  { value: 'number', label: 'Number' },
  { value: 'issuedDate', label: 'Issued Date' },
  { value: 'expiryDate', label: 'Expiry Date' },
  { value: 'issuer', label: 'Issuer' },
  { value: 'state', label: 'State' },
  { value: 'subclass', label: 'Subclass' },
  { value: 'visaConditions', label: 'Visa Conditions' },
  { value: 'workRights', label: 'Work Rights' },
  { value: 'country', label: 'Country' },
  { value: 'degree', label: 'Degree' },
  { value: 'licenseNo', label: 'Driving License Number' },
  { value: 'workerScreeningId', label: 'NDIS Worker Screening ID' },
  { value: 'insuranceType', label: 'Insurance Type' },
  { value: 'dateOfCompletion', label: 'NDIS Completion Date' },
  { value: 'policeRefNo', label: 'AFP Reference Id' },
];

const INITIAL_FORM_STATE = {
  name: '',
  requiredFields: [],
  numberPattern: '',
  hasExpiryDate: true,
  defaultExpiryPeriod: '',
  documentRequired: true,
  category: '',
  isVisa: false,
  visaSettings: {
    subclassOptions: [],
    requiresWorkRights: true,
    requiresConditions: true,
    allowedCountries: [],
  },
  isEducation: false,
  educationSetting: { degreeOptions: [] },
  isCitizenshipProof: false,
  acceptableFor: 'AllResidents',
  description: '',
  instructions: '',
  insuranceTypeOptions: [],
};

const yesNoVariant = (value) => (value ? 'success' : 'gray');

function TagListField({
  label,
  description,
  values = [],
  onChange,
  placeholder = 'Type and press Enter',
  required = false,
  error = '',
}) {
  const [draft, setDraft] = useState('');

  const addTag = () => {
    const next = draft.trim();
    if (!next) return;
    if (values.includes(next)) {
      setDraft('');
      return;
    }
    onChange([...values, next]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-2">
      <TextField
        label={label}
        description={description}
        required={required}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            addTag();
          }
        }}
        placeholder={placeholder}
        inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
        error={error || undefined}
      />
      {values.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <li key={value}>
              <Badge variant="brand" size="lg" className="gap-1.5 pr-1">
                {value}
                <button
                  type="button"
                  aria-label={`Remove ${value}`}
                  className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm hover:bg-bg-brand-solid/10 focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  onClick={() => onChange(values.filter((item) => item !== value))}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CertificationTypeFormDrawer({ open, onClose, onSubmit, initialData }) {
  const isEdit = Boolean(initialData?._id);
  const [form, setForm] = useState(INITIAL_FORM_STATE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({
      ...INITIAL_FORM_STATE,
      ...initialData,
      requiredFields: Array.isArray(initialData?.requiredFields)
        ? initialData.requiredFields.map((field) => (
          field === 'Insurance Type' ? 'insuranceType' : field
        ))
        : [],
      visaSettings: {
        ...INITIAL_FORM_STATE.visaSettings,
        ...(initialData?.visaSettings || {}),
        subclassOptions: initialData?.visaSettings?.subclassOptions || [],
        allowedCountries: initialData?.visaSettings?.allowedCountries || [],
      },
      educationSetting: {
        degreeOptions: initialData?.educationSetting?.degreeOptions || [],
      },
      insuranceTypeOptions: initialData?.insuranceTypeOptions || [],
      defaultExpiryPeriod: initialData?.defaultExpiryPeriod ?? '',
      numberPattern: initialData?.numberPattern || '',
      description: initialData?.description || '',
      instructions: initialData?.instructions || '',
    });
    setError('');
  }, [open, initialData]);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleRequiredField = (value, checked) => {
    setForm((prev) => {
      let updatedFields = checked
        ? [...prev.requiredFields, value]
        : prev.requiredFields.filter((field) => field !== value);

      if (prev.isEducation && !updatedFields.includes('degree')) {
        updatedFields = [...updatedFields, 'degree'];
      }
      if (!prev.isEducation) {
        updatedFields = updatedFields.filter((field) => field !== 'degree');
      }
      return { ...prev, requiredFields: Array.from(new Set(updatedFields)) };
    });
  };

  const handleCategoryChange = (value) => {
    setForm((prev) => {
      const next = { ...prev, category: value };
      if (value !== 'Education') {
        next.requiredFields = prev.requiredFields.filter((field) => field !== 'degree');
        next.educationSetting = { degreeOptions: [] };
        next.isEducation = false;
      }
      if (value !== 'Visa') {
        next.requiredFields = next.requiredFields.filter(
          (field) => !['subclass', 'workRights', 'visaConditions'].includes(field),
        );
        next.visaSettings = INITIAL_FORM_STATE.visaSettings;
        next.isVisa = false;
      }
      if (value === 'Insurance' && !next.requiredFields.includes('insuranceType')) {
        next.requiredFields = [...next.requiredFields, 'insuranceType'];
      }
      return next;
    });
  };

  const handleIsEducationChange = (checked) => {
    setForm((prev) => ({
      ...prev,
      isEducation: checked,
      requiredFields: checked
        ? Array.from(new Set([...prev.requiredFields, 'degree']))
        : prev.requiredFields.filter((field) => field !== 'degree'),
      educationSetting: checked ? prev.educationSetting : { degreeOptions: [] },
    }));
  };

  const handleIsVisaChange = (checked) => {
    setForm((prev) => {
      let newFields = prev.requiredFields.filter(
        (field) => !['subclass', 'workRights', 'visaConditions'].includes(field),
      );
      if (checked) {
        newFields = Array.from(new Set([...newFields, 'subclass', 'workRights', 'visaConditions']));
      }
      return {
        ...prev,
        isVisa: checked,
        requiredFields: newFields,
        visaSettings: checked ? prev.visaSettings : INITIAL_FORM_STATE.visaSettings,
      };
    });
  };

  const handleSubmit = async () => {
    setError('');
    if (!form.name?.trim() || !form.category) {
      setError('Name and Category are required');
      return;
    }
    if (
      form.category === 'Insurance'
      && (!form.insuranceTypeOptions || form.insuranceTypeOptions.length === 0)
    ) {
      setError('At least one Insurance Type Option is required for Insurance category');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        defaultExpiryPeriod: form.defaultExpiryPeriod === ''
          ? undefined
          : Number(form.defaultExpiryPeriod),
      };
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Operation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      title={isEdit ? 'Edit certification type' : 'Add certification type'}
      description="Define required fields, category rules, and document settings."
      onClose={onClose}
      closeDisabled={loading}
      banner={error ? (
        <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
          {error}
        </p>
      ) : null}
      footer={(
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full cursor-pointer"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full cursor-pointer"
            loading={loading}
            onClick={handleSubmit}
          >
            {isEdit ? 'Save changes' : 'Add type'}
          </Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-4">
          <h3 className="text-body-md font-semibold text-fg-primary">Basics</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Name"
              required
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="e.g. Working With Children Check"
              inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
            />
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-body-sm font-medium text-fg-primary">
                Category
                <span className="text-fg-error" aria-hidden="true"> *</span>
              </p>
              <SelectV2 value={form.category || undefined} onValueChange={handleCategoryChange}>
                <SelectTriggerV2 size="lg" className="w-full bg-bg-secondary">
                  <SelectValue placeholder="Select category" />
                </SelectTriggerV2>
                <SelectContentV2>
                  {CATEGORY_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>{option}</SelectItem>
                  ))}
                </SelectContentV2>
              </SelectV2>
            </div>
          </div>
          <TextField
            label="Description"
            value={form.description}
            onChange={(event) => setField('description', event.target.value)}
            placeholder="Short description for workers"
            inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
          />
          <TextField
            label="Instructions"
            value={form.instructions}
            onChange={(event) => setField('instructions', event.target.value)}
            placeholder="Upload or completion guidance"
            inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
          />
        </section>

        <section className="flex flex-col gap-3 border-t border-border-default pt-5">
          <h3 className="text-body-md font-semibold text-fg-primary">Required fields</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {REQUIRED_FIELDS_ENUM.map((option) => (
              <Checkbox
                key={option.value}
                size="md"
                label={option.label}
                checked={form.requiredFields.includes(option.value)}
                disabled={form.isEducation && option.value === 'degree'}
                onCheckedChange={(checked) => toggleRequiredField(option.value, checked === true)}
              />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4 border-t border-border-default pt-5">
          <h3 className="text-body-md font-semibold text-fg-primary">Rules</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Number pattern"
              value={form.numberPattern}
              onChange={(event) => setField('numberPattern', event.target.value)}
              placeholder="Optional regex / format hint"
              inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
            />
            <TextField
              label="Default expiry period (months)"
              type="number"
              min={0}
              value={form.defaultExpiryPeriod}
              onChange={(event) => setField('defaultExpiryPeriod', event.target.value)}
              placeholder="e.g. 12"
              inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Checkbox
              label="Has expiry date"
              checked={Boolean(form.hasExpiryDate)}
              onCheckedChange={(checked) => setField('hasExpiryDate', checked === true)}
            />
            <Checkbox
              label="Document required"
              checked={Boolean(form.documentRequired)}
              onCheckedChange={(checked) => setField('documentRequired', checked === true)}
            />
            <Checkbox
              label="Citizenship proof"
              checked={Boolean(form.isCitizenshipProof)}
              onCheckedChange={(checked) => setField('isCitizenshipProof', checked === true)}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-body-sm font-medium text-fg-primary">Acceptable for</p>
            <SelectV2
              value={form.acceptableFor || 'AllResidents'}
              onValueChange={(value) => setField('acceptableFor', value)}
            >
              <SelectTriggerV2 size="lg" className="w-full bg-bg-secondary">
                <SelectValue placeholder="Select audience" />
              </SelectTriggerV2>
              <SelectContentV2>
                {ACCEPTABLE_FOR_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
          </div>
        </section>

        <section className="flex flex-col gap-4 border-t border-border-default pt-5">
          <Checkbox
            label="Is visa"
            checked={Boolean(form.isVisa)}
            onCheckedChange={(checked) => handleIsVisaChange(checked === true)}
          />
          {form.isVisa ? (
            <div className="rounded-sm border border-border-default bg-bg-secondary p-4">
              <p className="mb-3 text-body-sm font-medium text-fg-primary">Visa settings</p>
              <div className="flex flex-col gap-4">
                <TagListField
                  label="Subclass options"
                  description="Press Enter after each subclass"
                  values={form.visaSettings.subclassOptions}
                  onChange={(next) => setForm((prev) => ({
                    ...prev,
                    visaSettings: { ...prev.visaSettings, subclassOptions: next },
                  }))}
                />
                <TagListField
                  label="Allowed countries"
                  description="ISO codes or country names"
                  values={form.visaSettings.allowedCountries}
                  onChange={(next) => setForm((prev) => ({
                    ...prev,
                    visaSettings: { ...prev.visaSettings, allowedCountries: next },
                  }))}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Checkbox
                    label="Requires work rights"
                    checked={Boolean(form.visaSettings.requiresWorkRights)}
                    onCheckedChange={(checked) => setForm((prev) => ({
                      ...prev,
                      visaSettings: { ...prev.visaSettings, requiresWorkRights: checked === true },
                    }))}
                  />
                  <Checkbox
                    label="Requires conditions"
                    checked={Boolean(form.visaSettings.requiresConditions)}
                    onCheckedChange={(checked) => setForm((prev) => ({
                      ...prev,
                      visaSettings: { ...prev.visaSettings, requiresConditions: checked === true },
                    }))}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-4 border-t border-border-default pt-5">
          <Checkbox
            label="Is education"
            checked={Boolean(form.isEducation)}
            onCheckedChange={(checked) => handleIsEducationChange(checked === true)}
          />
          {form.isEducation ? (
            <div className="rounded-sm border border-border-default bg-bg-secondary p-4">
              <TagListField
                label="Degree options"
                description="Suggested degrees. Workers can still enter a custom degree."
                values={form.educationSetting.degreeOptions}
                onChange={(next) => setForm((prev) => ({
                  ...prev,
                  educationSetting: { degreeOptions: next },
                }))}
                placeholder="e.g. Certificate III in Individual Support"
              />
            </div>
          ) : null}
        </section>

        {form.category === 'Insurance' ? (
          <section className="flex flex-col gap-4 border-t border-border-default pt-5">
            <div className="rounded-sm border border-border-default bg-bg-secondary p-4">
              <TagListField
                label="Insurance type options"
                description="At least one option is required for Insurance."
                required
                values={form.insuranceTypeOptions}
                onChange={(next) => setField('insuranceTypeOptions', next)}
                placeholder="e.g. Public liability"
              />
            </div>
          </section>
        ) : null}
      </div>
    </FormDrawer>
  );
}

function DeleteConfirmDialog({ open, onClose, onConfirm, name }) {
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      title="Delete certification type"
      description="This action cannot be undone."
      onClose={onClose}
      closeDisabled={loading}
      footer={(
        <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="cursor-pointer"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            destructive
            className="cursor-pointer"
            loading={loading}
            onClick={handleConfirm}
          >
            Delete
          </Button>
        </div>
      )}
    >
      <p className="text-body-sm text-fg-primary">
        Delete <span className="font-medium">{name || 'this certification type'}</span>?
      </p>
    </FormDialog>
  );
}

export default function CertificationTypes() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editData, setEditData] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'info' });

  useEffect(() => {
    document.title = 'Certification Types | Admin';
  }, []);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['admin-certification-types'],
    queryFn: async () => {
      const response = await api.get('/certification/worker');
      return response.data?.data || [];
    },
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const types = Array.isArray(data) ? data : [];

  const filteredTypes = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    return types.filter((type) => {
      if (categoryFilter !== 'all' && type.category !== categoryFilter) return false;
      if (!query) return true;
      const haystack = [
        type.name,
        type.category,
        ...(type.requiredFields || []),
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }, [categoryFilter, searchInput, types]);

  const showToast = useCallback((message, severity = 'info') => {
    setToast({ open: true, message, severity });
  }, []);

  useEffect(() => {
    if (!toast.open) return undefined;
    const timer = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast.open]);

  const saveMutation = useMutation({
    mutationFn: async ({ form, editId }) => {
      if (editId) {
        await api.put(`/certification/worker/${editId}`, form);
        return 'updated';
      }
      await api.post('/certification/worker/seed', form);
      return 'created';
    },
    onSuccess: async (mode) => {
      await queryClient.invalidateQueries({ queryKey: ['admin-certification-types'] });
      showToast(
        mode === 'updated'
          ? 'Certification type updated successfully'
          : 'Certification type added successfully',
        'success',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/certification/worker/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-certification-types'] });
      showToast('Certification type deleted successfully', 'success');
    },
    onError: (err) => {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
    },
  });

  const handleAdd = () => {
    setEditData(null);
    setModalOpen(true);
  };

  const handleEdit = (type) => {
    setEditData(type);
    setModalOpen(true);
  };

  const handleDelete = (type) => {
    setDeleteTarget(type);
    setDeleteModalOpen(true);
  };

  const handleFormSubmit = async (form) => {
    try {
      await saveMutation.mutateAsync({
        form,
        editId: editData?._id || null,
      });
    } catch (err) {
      throw err;
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget?._id) return;
    await deleteMutation.mutateAsync(deleteTarget._id);
  };

  const loading = isLoading && !data;
  const loadError = error
    ? (error.response?.data?.message || 'Certification types could not be loaded.')
    : null;

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <AdminSidebar navigate={navigate} />
        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] flex-col overflow-hidden px-4 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out min-[769px]:pt-[94px] min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-6">
                <ol className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigate('/admin-dashboard')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      <Home className="h-4 w-4" aria-hidden="true" />
                      Dashboard
                    </button>
                  </li>
                  <li aria-hidden="true" className="text-fg-tertiary">/</li>
                  <li className="font-medium text-fg-primary">Certification types</li>
                </ol>
              </nav>

              <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-display-xs font-semibold text-fg-primary">Certification types</h1>
                  <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
                    Configure the catalog workers use during onboarding and profile updates.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                    {loading
                      ? ' '
                      : `${filteredTypes.length} type${filteredTypes.length === 1 ? '' : 's'}${isFetching && !loading ? ' · updating' : ''}`}
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="cursor-pointer"
                    leadingIcon={<Plus aria-hidden="true" />}
                    onClick={handleAdd}
                  >
                    Add type
                  </Button>
                </div>
              </header>

              <form
                className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(event) => event.preventDefault()}
              >
                <label className="relative sm:col-span-2">
                  <span className="sr-only">Search certification types</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                  <input
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search name, category, or required fields"
                    className="h-10 w-full rounded-sm border border-border-default bg-bg-elevated pl-9 pr-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  />
                </label>
                <label className="relative block">
                  <span className="sr-only">Category</span>
                  <select
                    className="h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-default bg-bg-elevated px-3 pr-10 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                  >
                    <option value="all">All categories</option>
                    {CATEGORY_OPTIONS.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="cursor-pointer"
                  onClick={() => {
                    setSearchInput('');
                    setCategoryFilter('all');
                  }}
                >
                  Reset
                </Button>
              </form>
            </div>

            {loadError ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Certification types could not be loaded</p>
                <p className="mt-1 text-body-sm">{loadError}</p>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  destructive
                  className="mt-3 cursor-pointer"
                  onClick={() => refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <Table
                aria-label="Certification types"
                className="min-w-[1100px]"
                containerClassName="min-h-0 flex-1"
              >
                <TableHeader>
                  <TableRow>
                    {['Name', 'Category', 'Required fields', 'Visa', 'Education', 'Citizenship', 'Document', 'Actions'].map((heading) => (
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
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={8}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))
                    : null}

                  {!loading && filteredTypes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32 text-center text-fg-secondary">
                        No certification types match these filters.
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {!loading
                    ? filteredTypes.map((type) => (
                      <TableRow key={type._id}>
                        <TableCell className="font-medium text-fg-primary">{type.name}</TableCell>
                        <TableCell>
                          <Badge variant="gray" size="lg">{type.category || '—'}</Badge>
                        </TableCell>
                        <TableCell>
                          {(type.requiredFields || []).length ? (
                            <div className="flex max-w-xs flex-wrap gap-1">
                              {(type.requiredFields || []).slice(0, 3).map((field) => (
                                <Badge key={field} variant="brand" size="lg">{field}</Badge>
                              ))}
                              {(type.requiredFields || []).length > 3 ? (
                                <Badge variant="gray" size="lg">
                                  +{(type.requiredFields || []).length - 3}
                                </Badge>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-body-sm text-fg-secondary">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={yesNoVariant(type.isVisa)} size="lg">
                            {type.isVisa ? 'Yes' : 'No'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={yesNoVariant(type.isEducation)} size="lg">
                            {type.isEducation ? 'Yes' : 'No'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={yesNoVariant(type.isCitizenshipProof)} size="lg">
                            {type.isCitizenshipProof ? 'Yes' : 'No'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={type.documentRequired ? 'brand' : 'gray'} size="lg">
                            {type.documentRequired ? 'Required' : 'Optional'}
                          </Badge>
                        </TableCell>
                        <TableCell className="w-[1%] whitespace-nowrap text-left">
                          <div className="-ml-3 flex items-center justify-start gap-0.5">
                            <button
                              type="button"
                              aria-label={`Edit ${type.name}`}
                              title="Edit"
                              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => handleEdit(type)}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${type.name}`}
                              title="Delete"
                              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-error hover:bg-bg-error-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => handleDelete(type)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                    : null}
                </TableBody>
              </Table>
            )}
          </div>
        </main>
      </div>

      <CertificationTypeFormDrawer
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditData(null);
        }}
        onSubmit={handleFormSubmit}
        initialData={editData}
      />

      <DeleteConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeleteTarget(null);
        }}
        onConfirm={handleDeleteConfirm}
        name={deleteTarget?.name}
      />

      {toast.open ? (
        <div
          role="status"
          className={[
            'fixed right-4 top-[108px] z-[1200] max-w-sm rounded-sm px-4 py-3 text-body-sm shadow-[var(--shadow-md)] min-[769px]:top-[94px]',
            toast.severity === 'success'
              ? 'bg-bg-success-solid text-fg-on-success'
              : toast.severity === 'error'
                ? 'bg-bg-error-solid text-fg-on-error'
                : 'bg-bg-brand-solid text-fg-on-brand',
          ].join(' ')}
        >
          {toast.message}
        </div>
      ) : null}
    </>
  );
}
