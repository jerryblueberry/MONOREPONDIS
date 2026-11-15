import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { ExternalLink, Loader2, Trash2, Upload } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { DateField } from '../../../components/ui/fields';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { useDocuments } from '../../../stores/useClientProfileStore';
import { uploadCertDocument } from '../../../components/workerDashboard/components/DashboardCertificates/certHelpers';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const DOC_TYPES = [
  'ID',
  'NDIS_Plan',
  'ABN_Certificate',
  'Insurance',
  'Consent_Form',
  'Medical_Records',
  'Other',
];

const MODE_FROM_PATH = {
  '/client/documents': undefined,
  '/client/documents/pending': 'pending',
  '/client/documents/expiring': 'expiring',
};

const MODE_TITLE = {
  undefined: 'All documents',
  pending: 'Pending verification',
  expiring: 'Expiring soon',
};

const labelOfType = (type) => String(type || 'Other').replace(/_/g, ' ');

const statusOf = (doc) => {
  if (!doc) return { label: 'Unknown', variant: 'gray' };
  if (doc.verified) return { label: 'Verified', variant: 'success' };
  const expires = doc.expiresAt ? new Date(doc.expiresAt) : null;
  if (expires && !Number.isNaN(expires.getTime())) {
    const now = new Date();
    if (expires < now) return { label: 'Expired', variant: 'error' };
    const in30 = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (expires <= in30) return { label: 'Expiring soon', variant: 'warning' };
  }
  return { label: 'Pending', variant: 'warning' };
};

/**
 * Client documents list — all / pending / expiring via path.
 * Upload uses unsigned Cloudinary preset then POST metadata to /client/documents.
 */
export default function ClientDocuments() {
  const navigate = useNavigate();
  const location = useLocation();
  const status = MODE_FROM_PATH[location.pathname];
  const title = MODE_TITLE[String(status)];
  const fileRef = useRef(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [form, setForm] = useState({
    type: 'Other',
    title: '',
    expiresAt: null,
    notes: '',
    file: null,
  });

  const params = useMemo(() => (status ? { status } : {}), [status]);
  const { data, isLoading, isError, error, refetch, isFetching, uploadAsync, isUploading, removeAsync, isDeleting } =
    useDocuments(params);

  const documents = data?.documents || [];
  const pagination = data?.pagination || { total: 0 };

  useEffect(() => {
    document.title = `${title} | Client`;
  }, [title]);

  const resetForm = () => {
    setForm({ type: 'Other', title: '', expiresAt: null, notes: '', file: null });
    if (fileRef.current) fileRef.current.value = '';
  };

  const onUpload = async (event) => {
    event.preventDefault();
    if (!form.file) {
      toast.error('Choose a file to upload');
      return;
    }
    try {
      setUploadingFile(true);
      const uploaded = await uploadCertDocument(form.file, 'SAAS(Client Documents)');
      await uploadAsync({
        type: form.type,
        title: form.title.trim() || form.file.name,
        url: uploaded.url,
        publicId: uploaded.publicId,
        fileName: uploaded.fileName,
        fileSize: form.file.size,
        mimeType: form.file.type,
        notes: form.notes.trim() || undefined,
        expiresAt: form.expiresAt ? form.expiresAt.toISOString() : undefined,
      });
      setUploadOpen(false);
      resetForm();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Upload failed');
    } finally {
      setUploadingFile(false);
    }
  };

  const onDelete = async (doc) => {
    if (!doc?._id) return;
    if (!window.confirm(`Delete “${doc.title || doc.fileName || 'document'}”?`)) return;
    try {
      await removeAsync(doc._id);
    } catch {
      /* toast from hook */
    }
  };

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Documents', onClick: () => navigate('/client/documents') },
              { label: title },
            ]}
          />
          <header className="mt-6 mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">{title}</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Upload NDIS plans, ID, insurance, and consent forms. Verified status is set by your
                provider admin.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                {isLoading ? 'Loading…' : `${pagination.total} document${pagination.total === 1 ? '' : 's'}`}
                {isFetching && !isLoading ? ' · updating' : ''}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                onClick={() => refetch()}
              >
                Refresh
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                className="cursor-pointer"
                onClick={() => setUploadOpen(true)}
              >
                <Upload className="h-4 w-4" aria-hidden />
                Upload
              </Button>
            </div>
          </header>
        </div>

        {isError ? (
          <div
            className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error"
            role="alert"
          >
            <p className="font-medium">Documents could not be loaded</p>
            <p className="mt-1 text-body-sm">
              {error?.response?.data?.message || error?.message || 'Try again'}
            </p>
            <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table
            aria-label="Client documents"
            aria-busy={isFetching}
            className="min-w-[56rem]"
            containerClassName="min-h-0 flex-1"
          >
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="w-36">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading documents…
                    </span>
                  </TableCell>
                </TableRow>
              ) : documents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">
                      No documents yet. Upload a plan, ID, or insurance certificate to get started.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                documents.map((doc) => {
                  const statusMeta = statusOf(doc);
                  return (
                    <TableRow key={doc._id}>
                      <TableCell className={cellRule}>
                        <p className="text-body-md text-fg-primary">{doc.title || doc.fileName || 'Untitled'}</p>
                        {doc.fileName ? (
                          <p className="mt-0.5 text-body-sm text-fg-secondary">{doc.fileName}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Badge variant="gray" size="lg">
                          {labelOfType(doc.type)}
                        </Badge>
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Badge variant={statusMeta.variant} size="lg">
                          {statusMeta.label}
                        </Badge>
                      </TableCell>
                      <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                        {doc.uploadedAt ? format(new Date(doc.uploadedAt), 'd MMM yyyy') : '—'}
                      </TableCell>
                      <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                        {doc.expiresAt ? format(new Date(doc.expiresAt), 'd MMM yyyy') : '—'}
                      </TableCell>
                      <TableCell className={cellRule}>
                        <div className="flex flex-wrap gap-1">
                          {doc.url ? (
                            <Button
                              type="button"
                              variant="tertiary"
                              size="sm"
                              className="cursor-pointer"
                              onClick={() => window.open(doc.url, '_blank', 'noopener,noreferrer')}
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                              Open
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="tertiary"
                            size="sm"
                            destructive
                            className="cursor-pointer"
                            disabled={isDeleting}
                            onClick={() => onDelete(doc)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      <FormDrawer
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!open) {
            setUploadOpen(false);
            resetForm();
          }
        }}
        title="Upload document"
        description="Files are stored securely. Verification is completed by your organisation admin."
        onClose={() => {
          setUploadOpen(false);
          resetForm();
        }}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => {
                setUploadOpen(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="client-document-upload"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={uploadingFile || isUploading}
            >
              Upload
            </Button>
          </div>
        )}
      >
        <form id="client-document-upload" className="flex flex-col gap-4" onSubmit={onUpload}>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Type</span>
            <select
              className={filterSelectClass}
              value={form.type}
              onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}
            >
              {DOC_TYPES.map((type) => (
                <option key={type} value={type}>
                  {labelOfType(type)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Title</span>
            <Input
              size="md"
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="e.g. NDIS plan 2026"
              className="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">File</span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx"
              className="block w-full text-body-sm text-fg-secondary file:mr-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-bg-brand-subtle file:px-3 file:py-2 file:text-body-sm file:font-medium file:text-fg-brand"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, file: event.target.files?.[0] || null }))
              }
            />
          </label>
          <div>
            <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
              Expiry date (optional)
            </span>
            <DateField
              size="md"
              value={form.expiresAt}
              onChange={(date) => setForm((prev) => ({ ...prev, expiresAt: date }))}
            />
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Notes (optional)</span>
            <Input
              size="md"
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Context for your provider"
              className="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </label>
        </form>
      </FormDrawer>
    </ClientPage>
  );
}
