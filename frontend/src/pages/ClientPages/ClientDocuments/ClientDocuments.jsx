import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { ExternalLink, Loader2, Trash2, Upload } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { DateField } from '../../../components/ui/fields/DateField';
import { TextField } from '../../../components/ui/fields/TextField';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import OcrLlmModeToggle from '../../../components/documentOcr/OcrLlmModeToggle';
import OcrReviewBanner from '../../../components/documentOcr/OcrReviewBanner';
import { processClientDocument, summarizeOcrReview } from '../../../api/documentOcr';
import {
  mapOcrToClientDocumentFields,
  resolveClientOcrTargetFieldsForType,
} from '../../../lib/documentOcr/mapOcrToClientDocumentFields';
import { formatClientDocumentMeta } from '../../../lib/clientDocuments/formatClientDocumentMeta';
import { useAuth } from '../../../hooks/useAuth';
import { useDocuments } from '../../../stores/useClientProfileStore';
import { uploadCertDocument } from '../../../components/workerDashboard/components/DashboardCertificates/certHelpers';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const DOC_TYPES = [
  'ID',
  'Driving_Licence',
  'NDIS_Plan',
  'ABN_Certificate',
  'Insurance',
  'Consent_Form',
  'Medical_Records',
  'Other',
];

const OCR_SKIP_TYPES = new Set(['Medical_Records']);
const DETAIL_FIELD_TYPES = new Set(['Driving_Licence', 'ID', 'Insurance', 'ABN_Certificate']);

const MODE_FROM_PATH = {
  '/client/documents': undefined,
  '/client/documents/pending': 'pending',
  '/client/documents/verified': 'verified',
  '/client/documents/expiring': 'expiring',
  '/client/documents/expired': 'expired',
};

const MODE_TITLE = {
  undefined: 'All documents',
  pending: 'Pending verification',
  verified: 'Verified documents',
  expiring: 'Expiring soon',
  expired: 'Expired documents',
};

const MODE_DESCRIPTION = {
  undefined:
    'Upload NDIS plans, ID, insurance, and consent forms. We can read common documents to pre-fill title and expiry — your admin still verifies them.',
  pending:
    'These uploads are waiting for admin verification. Extracted details stay on the record — replace the file only if something looks wrong.',
  verified:
    'Documents your admin has verified. Keep an eye on expiry so care is not interrupted.',
  expiring:
    'Documents that expire within the next 30 days. Replace or renew them before they lapse.',
  expired:
    'Documents past their expiry date. Upload a current version so verification can continue.',
};

const MODE_EMPTY = {
  undefined: 'No documents yet. Upload your first file.',
  pending: 'Nothing pending verification. New uploads appear here until an admin verifies them.',
  verified: 'No verified documents yet.',
  expiring: 'No documents expiring in the next 30 days.',
  expired: 'No expired documents. You are up to date.',
};

const MODE_COUNT_LABEL = {
  undefined: (n) => `${n} document${n === 1 ? '' : 's'}`,
  pending: (n) => `${n} pending`,
  verified: (n) => `${n} verified`,
  expiring: (n) => `${n} expiring`,
  expired: (n) => `${n} expired`,
};

const MODE_TABLE_LABEL = {
  undefined: 'All client documents',
  pending: 'Documents pending verification',
  verified: 'Verified documents',
  expiring: 'Documents expiring soon',
  expired: 'Expired documents',
};

/** Stats strip + sidebar-aligned views — values come from GET /client/documents stats. */
const MODE_STATS = [
  { key: undefined, path: '/client/documents', label: 'All', statKey: 'all' },
  { key: 'pending', path: '/client/documents/pending', label: 'Pending', statKey: 'pending' },
  { key: 'verified', path: '/client/documents/verified', label: 'Verified', statKey: 'verified' },
  { key: 'expiring', path: '/client/documents/expiring', label: 'Expiring', statKey: 'expiring' },
  { key: 'expired', path: '/client/documents/expired', label: 'Expired', statKey: 'expired' },
];

const EMPTY_STATS = {
  all: 0,
  pending: 0,
  verified: 0,
  expiring: 0,
  expired: 0,
};

const labelOfType = (type) => String(type || 'Other').replace(/_/g, ' ');

const emptyForm = () => ({
  type: 'Other',
  title: '',
  number: '',
  issuer: '',
  country: '',
  holderName: '',
  issuedAt: null,
  expiresAt: null,
  notes: '',
  file: null,
  uploaded: null,
});

const statusOf = (doc, mode) => {
  if (!doc) return { label: 'Unknown', variant: 'gray' };

  const expires = doc.expiresAt ? new Date(doc.expiresAt) : null;
  const expiryValid = expires && !Number.isNaN(expires.getTime());
  const now = new Date();
  const isExpired = expiryValid && expires < now;
  const isExpiringSoon = expiryValid && !isExpired && expires <= new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  if (mode === 'expired' || isExpired) {
    return { label: 'Expired', variant: 'error' };
  }
  if (mode === 'expiring' || isExpiringSoon) {
    return { label: 'Expiring soon', variant: 'warning' };
  }
  if (doc.verified || mode === 'verified') {
    return { label: 'Verified', variant: 'success' };
  }
  if (mode === 'pending') {
    return { label: 'Pending', variant: 'warning' };
  }
  return { label: 'Pending', variant: 'warning' };
};

/**
 * Client documents — upload drawer mirrors worker cert OCR pattern
 * (Cloudinary → host `/client/documents/process` → fill title/expiry).
 */
export default function ClientDocuments() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const status = MODE_FROM_PATH[location.pathname];
  const modeKey = String(status);
  const title = MODE_TITLE[modeKey];
  const description = MODE_DESCRIPTION[modeKey] || MODE_DESCRIPTION.undefined;
  const emptyMessage = MODE_EMPTY[modeKey] || MODE_EMPTY.undefined;
  const tableLabel = MODE_TABLE_LABEL[modeKey] || MODE_TABLE_LABEL.undefined;
  const formatCount = MODE_COUNT_LABEL[modeKey] || MODE_COUNT_LABEL.undefined;
  const fileRef = useRef(null);
  const registeredDisplayName = useMemo(() => {
    const user = auth?.user;
    const fromParts = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    return fromParts || user?.name || user?.displayName || null;
  }, [auth?.user]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [isOcrExtracting, setIsOcrExtracting] = useState(false);
  const [ocrUseLlm, setOcrUseLlm] = useState(false);
  const [ocrReview, setOcrReview] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const params = useMemo(() => (status ? { status } : {}), [status]);
  const { data, isLoading, isError, error, refetch, isFetching, uploadAsync, isUploading, removeAsync, isDeleting } =
    useDocuments(params);

  const documents = data?.documents || [];
  const pagination = data?.pagination || { total: 0 };
  const stats = data?.stats || EMPTY_STATS;
  const busy = uploadingFile || isUploading || isOcrExtracting;
  const skipOcr = OCR_SKIP_TYPES.has(form.type);
  const showDetailFields = DETAIL_FIELD_TYPES.has(form.type);

  useEffect(() => {
    document.title = `${title} | Client`;
  }, [title]);

  const resetForm = useCallback(() => {
    setForm(emptyForm());
    setOcrReview(null);
    setOcrUseLlm(false);
    setIsOcrExtracting(false);
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  const closeUpload = useCallback(() => {
    setUploadOpen(false);
    resetForm();
  }, [resetForm]);

  const runOcrForUpload = useCallback(
    async (uploaded, type, enhanceWithAi, current) => {
      if (!uploaded?.url || OCR_SKIP_TYPES.has(type)) {
        setOcrReview(
          summarizeOcrReview(null, {
            fallbackHint: OCR_SKIP_TYPES.has(type)
              ? 'Medical records are not auto-read. Enter a title and expiry manually if needed.'
              : 'Automatic extraction was unavailable. You can enter the details manually.',
          }),
        );
        return;
      }

      setIsOcrExtracting(true);
      setOcrReview(null);

      try {
        const ocrResponse = await processClientDocument(
          {
            file_url: uploaded.url,
            external_document_id: uploaded.publicId || null,
            mime_type: uploaded.mimeType || null,
            file_type_hint: uploaded.mimeType || null,
            client_document_type: type,
            certification_type_name: labelOfType(type),
            target_fields: resolveClientOcrTargetFieldsForType(type),
          },
          { enhanceWithAi },
        );

        if (ocrResponse?.skipped) {
          setOcrReview(
            summarizeOcrReview(null, {
              audience: 'client',
              fallbackHint:
                ocrResponse.message
                || 'This document type is not auto-read. Enter details manually.',
            }),
          );
          return;
        }

        if (!ocrResponse) {
          setOcrReview(
            summarizeOcrReview(null, {
              audience: 'client',
              fallbackHint:
                'Automatic extraction was unavailable. You can enter the details manually.',
            }),
          );
          return;
        }

        const {
          patch,
          filledKeys,
          status: extractStatus,
          extracted,
        } = mapOcrToClientDocumentFields(
          ocrResponse,
          {
            typeLabel: labelOfType(type),
            currentType: type,
            currentTitle: current?.title || '',
            currentExpiresAt: current?.expiresAt || null,
            currentNumber: current?.number || '',
            currentIssuer: current?.issuer || '',
            currentCountry: current?.country || '',
            currentHolderName: current?.holderName || '',
            currentIssuedAt: current?.issuedAt || null,
            overwrite: true,
          },
        );

        if (filledKeys.length) {
          setForm((prev) => ({
            ...prev,
            type: patch.type != null ? patch.type : prev.type,
            title: patch.title != null ? patch.title : prev.title,
            number: patch.number != null ? patch.number : prev.number,
            issuer: patch.issuer != null ? patch.issuer : prev.issuer,
            country: patch.country != null ? patch.country : prev.country,
            holderName: patch.holderName != null ? patch.holderName : prev.holderName,
            issuedAt: patch.issuedAt != null ? patch.issuedAt : prev.issuedAt,
            expiresAt: patch.expiresAt != null ? patch.expiresAt : prev.expiresAt,
          }));
        }

        const review = summarizeOcrReview(ocrResponse, {
          audience: 'client',
          fallbackHint:
            filledKeys.length === 0
              ? extractStatus === 'failed'
                ? 'We could not read this document automatically. Please enter the details manually.'
                : 'No fields were extracted. Check the file or enter details manually.'
              : undefined,
          workerDisplayName: registeredDisplayName,
          extractedSummary: extracted,
        });
        setOcrReview(review);
      } finally {
        setIsOcrExtracting(false);
      }
    },
    [registeredDisplayName],
  );

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setForm((prev) => ({ ...prev, file: null, uploaded: null }));
      return;
    }

    setForm((prev) => ({ ...prev, file, uploaded: null, title: prev.title || file.name }));
    setOcrReview(null);

    try {
      setUploadingFile(true);
      const uploaded = await uploadCertDocument(file, 'SAAS(Client Documents)');
      const asset = {
        url: uploaded.url,
        publicId: uploaded.publicId,
        fileName: uploaded.fileName || file.name,
        mimeType: file.type,
        fileSize: file.size,
      };
      setForm((prev) => ({ ...prev, uploaded: asset }));
      await runOcrForUpload(asset, form.type, ocrUseLlm, {
        title: form.title || file.name,
        number: form.number,
        issuer: form.issuer,
        country: form.country,
        holderName: form.holderName,
        issuedAt: form.issuedAt,
        expiresAt: form.expiresAt,
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'File upload failed');
      setForm((prev) => ({ ...prev, file: null, uploaded: null }));
      if (fileRef.current) fileRef.current.value = '';
    } finally {
      setUploadingFile(false);
    }
  };

  const onUpload = async (event) => {
    event.preventDefault();
    if (!form.uploaded?.url) {
      toast.error('Choose a file to upload');
      return;
    }
    try {
      await uploadAsync({
        type: form.type,
        title: form.title.trim() || form.uploaded.fileName || 'Document',
        url: form.uploaded.url,
        publicId: form.uploaded.publicId,
        fileName: form.uploaded.fileName,
        fileSize: form.uploaded.fileSize,
        mimeType: form.uploaded.mimeType,
        number: form.number.trim() || undefined,
        issuer: form.issuer.trim() || undefined,
        country: form.country.trim() || undefined,
        holderName: form.holderName.trim() || undefined,
        issuedAt: form.issuedAt ? form.issuedAt.toISOString() : undefined,
        notes: form.notes.trim() || undefined,
        expiresAt: form.expiresAt ? form.expiresAt.toISOString() : undefined,
      });
      closeUpload();
    } catch {
      // useDocuments.uploadMutation already toasts the error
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

  const renderDocActions = (doc) => (
    <div className="flex flex-wrap gap-1">
      {doc.url ? (
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          className="cursor-pointer"
          aria-label={`Open ${doc.title || doc.fileName || 'document'}`}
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
        aria-label={`Delete ${doc.title || doc.fileName || 'document'}`}
        onClick={() => onDelete(doc)}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden />
        Delete
      </Button>
    </div>
  )

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col gap-0">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Documents', onClick: () => navigate('/client/documents') },
              { label: title },
            ]}
          />
          <header className="mt-4 mb-3 flex flex-col gap-3 sm:mt-6 sm:mb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
              <h1 className="text-balance text-display-xs font-semibold text-fg-primary">
                {title}
              </h1>
              <p className="max-w-full text-pretty text-body-sm text-fg-secondary sm:max-w-2xl">
                {description}
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:max-w-none sm:shrink-0 sm:justify-end sm:pt-0.5">
              <p className="order-last w-full text-body-sm tabular-nums text-fg-secondary sm:order-none sm:mr-0 sm:w-auto" aria-live="polite">
                {isLoading ? 'Loading…' : formatCount(pagination.total)}
                {isFetching && !isLoading ? ' · updating' : ''}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="h-10 min-w-0 flex-1 cursor-pointer sm:flex-none"
                onClick={() => refetch()}
              >
                Refresh
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                className="h-10 min-w-0 flex-1 cursor-pointer sm:flex-none"
                onClick={() => setUploadOpen(true)}
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden />
                Upload
              </Button>
            </div>
          </header>

          <div
            className="mb-3 grid grid-cols-2 overflow-hidden rounded-sm border border-border-default bg-bg-elevated sm:mb-4 sm:grid-cols-5 sm:divide-x sm:divide-border-default"
            role="tablist"
            aria-label="Document status summary"
          >
            {MODE_STATS.map((item, index) => {
              const selected = item.key === status
              const value = Number(stats[item.statKey] ?? 0)
              return (
                <button
                  key={item.path}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={0}
                  className={`cursor-pointer px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] sm:px-4 ${
                    selected
                      ? 'bg-bg-brand-subtle'
                      : 'hover:bg-bg-secondary'
                  } ${index >= 2 ? 'border-t border-border-default sm:border-t-0' : ''} ${
                    index % 2 === 1 ? 'border-l border-border-default sm:border-l-0' : ''
                  }`}
                  onClick={() => navigate(item.path)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      navigate(item.path)
                    }
                  }}
                >
                  <p className={`text-body-sm ${selected ? 'font-medium text-fg-brand' : 'text-fg-secondary'}`}>
                    {item.label}
                  </p>
                  <p className={`mt-1 text-body-md font-medium tabular-nums ${
                    selected ? 'text-fg-brand' : 'text-fg-primary'
                  }`}
                  >
                    {isLoading ? '—' : value}
                  </p>
                </button>
              )
            })}
          </div>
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
          <>
            {/* Compact cards — no horizontal scroll on narrow client content */}
            <div className="flex min-h-0 flex-1 flex-col lg:hidden" aria-busy={isFetching}>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {isLoading ? (
                  <div className="flex items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-4 py-5 text-body-sm text-fg-secondary">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Loading…
                  </div>
                ) : documents.length === 0 ? (
                  <div className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5">
                    <p className="text-body-sm text-fg-secondary">{emptyMessage}</p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-3" aria-label={tableLabel}>
                    {documents.map((doc) => {
                      const statusMeta = statusOf(doc, status)
                      const metaLine = formatClientDocumentMeta(doc)
                      return (
                        <li
                          key={doc._id}
                          className="rounded-sm border border-border-default bg-bg-elevated px-3 py-3 sm:px-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-pretty text-body-md font-medium text-fg-primary">
                                {doc.title || '—'}
                              </p>
                              <p className="text-pretty text-body-sm text-fg-secondary">
                                {labelOfType(doc.type)}
                                {doc.expiresAt
                                  ? ` · expires ${format(new Date(doc.expiresAt), 'd MMM yyyy')}`
                                  : ''}
                              </p>
                              {metaLine ? (
                                <p className="break-words text-pretty text-body-sm text-fg-secondary">
                                  {metaLine}
                                </p>
                              ) : null}
                            </div>
                            <Badge variant={statusMeta.variant} size="lg" className="shrink-0">
                              {statusMeta.label}
                            </Badge>
                          </div>
                          <div className="mt-3 flex flex-col gap-2 border-t border-border-default pt-3 min-[480px]:flex-row min-[480px]:flex-wrap min-[480px]:items-center min-[480px]:justify-between">
                            <p className="text-body-sm tabular-nums text-fg-secondary">
                              {doc.uploadedAt
                                ? `Uploaded ${format(new Date(doc.uploadedAt), 'd MMM yyyy')}`
                                : 'Uploaded —'}
                            </p>
                            {renderDocActions(doc)}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
              <div className="shrink-0 border-t border-border-default bg-bg-elevated px-4 py-3">
                <p className="text-body-sm tabular-nums text-fg-secondary">
                  {formatCount(pagination.total)}
                </p>
              </div>
            </div>

            {/* Desktop table — pinned header/footer, sideways scroll only when needed */}
            <Table
              aria-label={tableLabel}
              aria-busy={isFetching}
              className="min-w-[44rem]"
              containerClassName="hidden min-h-0 flex-1 lg:flex"
              footer={(
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <p className="text-body-sm tabular-nums text-fg-secondary">
                    {formatCount(pagination.total)}
                  </p>
                </div>
              )}
            >
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead className="w-[8.5rem]">Type</TableHead>
                  <TableHead className="w-[8.5rem]">Status</TableHead>
                  <TableHead className="hidden w-[7.5rem] xl:table-cell">Uploaded</TableHead>
                  <TableHead className="w-[7.5rem]">Expires</TableHead>
                  <TableHead className="w-[9.5rem]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className={cellRule}>
                      <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        Loading…
                      </span>
                    </TableCell>
                  </TableRow>
                ) : documents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className={cellRule}>
                      <p className="text-body-sm text-fg-secondary">{emptyMessage}</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  documents.map((doc) => {
                    const statusMeta = statusOf(doc, status)
                    const metaLine = formatClientDocumentMeta(doc)
                    return (
                      <TableRow key={doc._id}>
                        <TableCell className={`${cellRule} min-w-[12rem] max-w-[22rem] lg:max-w-[28rem]`}>
                          <div className="min-w-0 space-y-0.5">
                            <p className="truncate text-body-md text-fg-primary" title={doc.title || undefined}>
                              {doc.title || '—'}
                            </p>
                            {metaLine ? (
                              <p className="line-clamp-2 text-body-sm text-fg-secondary" title={metaLine}>
                                {metaLine}
                              </p>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className={cellRule}>
                          <span className="text-body-sm text-fg-primary">{labelOfType(doc.type)}</span>
                        </TableCell>
                        <TableCell className={cellRule}>
                          <Badge variant={statusMeta.variant} size="lg">
                            {statusMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className={`${cellRule} hidden tabular-nums text-body-sm xl:table-cell`}>
                          {doc.uploadedAt ? format(new Date(doc.uploadedAt), 'd MMM yyyy') : '—'}
                        </TableCell>
                        <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                          {doc.expiresAt ? format(new Date(doc.expiresAt), 'd MMM yyyy') : '—'}
                        </TableCell>
                        <TableCell className={cellRule}>
                          {renderDocActions(doc)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </>
        )}
      </div>

      <FormDrawer
        open={uploadOpen}
        onOpenChange={(open) => {
          if (!open) closeUpload();
          else setUploadOpen(true);
        }}
        title="Upload document"
        description="Choose a type, then add a file. We extract title and expiry when possible — review before saving."
        closeDisabled={busy}
        onClose={closeUpload}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={busy}
              onClick={closeUpload}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="client-document-upload"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={isUploading}
              disabled={busy || !form.uploaded?.url}
            >
              Save document
            </Button>
          </div>
        )}
      >
        <form id="client-document-upload" className="flex flex-col gap-5" onSubmit={onUpload} noValidate>
          {!skipOcr ? (
            <OcrLlmModeToggle
              enabled={ocrUseLlm}
              disabled={busy}
              onChange={setOcrUseLlm}
            />
          ) : (
            <p className="rounded-sm border border-border-default bg-bg-secondary px-3 py-2 text-body-sm text-fg-secondary">
              Medical records are not auto-read. Enter a title and optional expiry yourself.
            </p>
          )}

          <OcrReviewBanner extracting={isOcrExtracting} review={ocrReview} />

          <div className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-primary">
              Type <span className="text-fg-error">*</span>
            </span>
            <select
              className={filterSelectClass}
              value={form.type}
              disabled={busy}
              onChange={(event) => {
                const nextType = event.target.value;
                setForm((prev) => ({ ...prev, type: nextType }));
                setOcrReview(null);
              }}
            >
              {DOC_TYPES.map((type) => (
                <option key={type} value={type}>
                  {labelOfType(type)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-primary">
              File <span className="text-fg-error">*</span>
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf,.doc,.docx"
              disabled={busy}
              className="block w-full cursor-pointer text-body-sm text-fg-secondary file:mr-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-bg-brand-subtle file:px-3 file:py-2 file:text-body-sm file:font-medium file:text-fg-brand"
              onChange={handleFileChange}
            />
            {form.uploaded?.fileName ? (
              <p className="text-body-sm text-fg-secondary">
                Ready: {form.uploaded.fileName}
                {uploadingFile ? ' · uploading…' : ''}
              </p>
            ) : null}
          </div>

          <TextField
            label="Title"
            required
            value={form.title}
            disabled={busy}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder="e.g. Driving Licence"
            inputClassName="bg-bg-secondary"
          />

          {showDetailFields ? (
            <div className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary px-3 py-3">
              <p className="text-body-sm font-medium text-fg-primary">Document details</p>
              {(form.type === 'Driving_Licence' || form.type === 'ID') ? (
                <TextField
                  label="Name on document"
                  value={form.holderName}
                  disabled={busy}
                  onChange={(event) => setForm((prev) => ({
                    ...prev,
                    holderName: event.target.value,
                  }))}
                  placeholder="Full name as printed"
                  inputClassName="bg-bg-primary"
                />
              ) : null}
              <TextField
                label={form.type === 'Insurance' ? 'Policy number' : 'Document number'}
                value={form.number}
                disabled={busy}
                onChange={(event) => setForm((prev) => ({ ...prev, number: event.target.value }))}
                placeholder={form.type === 'Driving_Licence' ? 'e.g. DL-1541459' : 'Optional'}
                inputClassName="bg-bg-primary"
              />
              <TextField
                label="Issuer"
                value={form.issuer}
                disabled={busy}
                onChange={(event) => setForm((prev) => ({ ...prev, issuer: event.target.value }))}
                placeholder={form.type === 'Driving_Licence' ? 'e.g. NTSA' : 'Optional'}
                inputClassName="bg-bg-primary"
              />
              <TextField
                label="Country"
                value={form.country}
                disabled={busy}
                onChange={(event) => setForm((prev) => ({ ...prev, country: event.target.value }))}
                placeholder="e.g. Kenya"
                inputClassName="bg-bg-primary"
              />
              <div className="flex flex-col gap-1.5">
                <span className="text-body-sm font-medium text-fg-primary">Issued date (optional)</span>
                <DateField
                  size="lg"
                  value={form.issuedAt}
                  disabled={busy}
                  onChange={(date) => setForm((prev) => ({ ...prev, issuedAt: date }))}
                />
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-primary">Expiry date (optional)</span>
            <DateField
              size="lg"
              value={form.expiresAt}
              disabled={busy}
              onChange={(date) => setForm((prev) => ({ ...prev, expiresAt: date }))}
            />
          </div>

          <TextField
            label="Notes (optional)"
            value={form.notes}
            disabled={busy}
            onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
            placeholder="Context for your provider"
            inputClassName="bg-bg-secondary"
          />
        </form>
      </FormDrawer>
    </ClientPage>
  );
}
