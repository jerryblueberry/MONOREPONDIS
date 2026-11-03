import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  ListFilter,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../components/adminSidebar/AdminSidebar';
import DocumentPreview from '../../../components/workerForm/Modals/DocumentPreview';
import { DocumentThumb, sniffFileType } from '../../../components/documents/DocumentThumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDialog } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { cleanupCloudinaryOrphans, getAllCloudinaryDocuments } from '../../../api/cloudinary';

const QUERY_KEY = ['admin-cloudinary-documents'];
const PAGE_SIZE = 20;

const selectClass =
  'h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-default bg-bg-primary pl-3 pr-10 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const workerKey = (worker) => String(worker?.id || '');

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select className={selectClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
    </label>
  );
}

function StatMetric({ label, value }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <dt className="text-body-sm text-fg-secondary">{label}</dt>
      <dd className="text-body-md font-semibold tabular-nums text-fg-primary">{value}</dd>
    </div>
  );
}

function WorkerAccordionItem({ group, expanded, onToggle, onPreview }) {
  const panelId = `worker-docs-${workerKey(group.worker)}`;

  return (
    <li className="border-b border-border-default last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full cursor-pointer flex-col gap-0.5 px-4 py-3 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] sm:px-5 sm:py-4"
      >
        <div className="flex w-full items-center gap-3">
          <ChevronDown
            className={[
              'h-4 w-4 shrink-0 text-fg-tertiary transition-transform duration-200',
              expanded ? 'rotate-180' : '',
            ].join(' ')}
            aria-hidden="true"
          />
          <p className="min-w-0 flex-1 truncate text-body-md font-medium text-fg-primary">
            {group.worker.name}
          </p>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <Badge variant="gray" size="lg">{group.totalDocuments}</Badge>
            <Badge variant="success" size="lg" className="hidden sm:inline-flex">
              {group.usedDocuments} used
            </Badge>
            <Badge variant="warning" size="lg" className="hidden sm:inline-flex">
              {group.unusedDocuments} unused
            </Badge>
          </div>
        </div>
        <p className="truncate pl-7 text-body-sm text-fg-secondary">
          {group.worker.email || '—'}
        </p>
      </button>

      {expanded ? (
        <div id={panelId} className="border-t border-border-default bg-bg-secondary px-4 py-3 sm:px-5 sm:py-4">
          <ul className="space-y-2">
            {group.documents.map((doc) => (
              <li
                key={`${doc.publicId}-${doc.source}-${doc.url}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border-default bg-bg-elevated px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <DocumentThumb doc={doc} onPreview={onPreview} />
                  <div className="min-w-0">
                    <p className="truncate text-body-sm font-medium text-fg-primary">
                      {doc.documentName}
                    </p>
                    <p className="truncate text-body-sm text-fg-secondary">
                      {doc.documentType || doc.type}
                    </p>
                  </div>
                </div>
                <Badge variant={doc.isUsed ? 'success' : 'warning'} size="lg">
                  {doc.isUsed ? 'Used' : 'Unused'}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

export default function ViewAllDocuments() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [selectedWorker, setSelectedWorker] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [activeTab, setActiveTab] = useState('documents');
  const [expandedWorkers, setExpandedWorkers] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [previewDocument, setPreviewDocument] = useState(null);
  const [toast, setToast] = useState({ open: false, message: '', severity: 'info' });

  useEffect(() => {
    document.title = 'Cloudinary Documents | Admin';
  }, []);

  const showToast = useCallback((message, severity = 'info') => {
    setToast({ open: true, message, severity });
  }, []);

  useEffect(() => {
    if (!toast.open) return undefined;
    const timer = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [toast.open]);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const response = await getAllCloudinaryDocuments();
      if (!response.data?.success) {
        throw new Error(response.data?.message || 'Failed to fetch documents');
      }
      return response.data.data;
    },
    staleTime: 3 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  const documents = Array.isArray(data?.documents) ? data.documents : [];
  const statistics = data?.statistics || null;

  const workerOptions = useMemo(() => {
    const map = new Map();
    for (const doc of documents) {
      const id = workerKey(doc.worker);
      if (!id || map.has(id)) continue;
      map.set(id, doc.worker);
    }
    return Array.from(map.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    return documents.filter((doc) => {
      if (selectedWorker !== 'all' && workerKey(doc.worker) !== selectedWorker) return false;
      if (filterStatus === 'used' && !doc.isUsed) return false;
      if (filterStatus === 'unused' && doc.isUsed) return false;
      if (!query) return true;
      const haystack = [
        doc.documentName,
        doc.documentType,
        doc.publicId,
        doc.worker?.name,
        doc.worker?.email,
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }, [documents, filterStatus, searchInput, selectedWorker]);

  const documentsByWorker = useMemo(() => {
    const map = new Map();
    for (const doc of filteredDocuments) {
      const id = workerKey(doc.worker);
      if (!id) continue;
      let group = map.get(id);
      if (!group) {
        group = {
          worker: doc.worker,
          totalDocuments: 0,
          usedDocuments: 0,
          unusedDocuments: 0,
          documents: [],
        };
        map.set(id, group);
      }
      group.totalDocuments += 1;
      if (doc.isUsed) group.usedDocuments += 1;
      else group.unusedDocuments += 1;
      group.documents.push(doc);
    }
    return Array.from(map.values()).sort((a, b) => (
      String(a.worker.name).localeCompare(String(b.worker.name))
    ));
  }, [filteredDocuments]);

  const totalPages = Math.max(1, Math.ceil(filteredDocuments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredDocuments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [searchInput, selectedWorker, filterStatus]);

  const cleanupMutation = useMutation({
    mutationFn: async () => {
      const response = await cleanupCloudinaryOrphans('aecus-care/certifications', false);
      if (!response.data?.success) {
        throw new Error(response.data?.message || 'Cleanup failed');
      }
      return response.data.data;
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      const deleted = result?.counts?.deleted ?? 0;
      const cleaned = result?.counts?.documentTrackingCleaned ?? 0;
      showToast(
        `Cleanup completed. Deleted ${deleted} orphaned file${deleted === 1 ? '' : 's'} and cleaned ${cleaned} tracking record${cleaned === 1 ? '' : 's'}.`,
        'success',
      );
    },
    onError: (err) => {
      showToast(err.response?.data?.message || err.message || 'Cleanup failed', 'error');
    },
  });

  const handlePreview = (doc) => {
    setPreviewDocument({
      url: doc.url,
      fileName: doc.documentName,
      fileType: sniffFileType(doc),
    });
  };

  const resetFilters = () => {
    setSearchInput('');
    setSelectedWorker('all');
    setFilterStatus('all');
  };

  const activeFiltersCount = [
    searchInput.trim() !== '',
    selectedWorker !== 'all',
    filterStatus !== 'all',
  ].filter(Boolean).length;

  const toggleWorkerExpanded = (id) => {
    setExpandedWorkers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const loading = isLoading && !data;
  const loadError = error
    ? (error.response?.data?.message || error.message || 'Documents could not be loaded.')
    : null;

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <AdminSidebar navigate={navigate} />
        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] min-w-0 flex-col overflow-hidden px-3 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out sm:px-4 min-[769px]:pt-[94px] min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-4 sm:mb-5">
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
                  <li className="font-medium text-fg-primary">Cloudinary documents</li>
                </ol>
              </nav>

              <header className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">Cloudinary documents</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    Review mapped uploads, usage status, and orphan cleanup for certification assets.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    aria-expanded={showFiltersPanel}
                    aria-controls="cloudinary-filters"
                    onClick={() => setShowFiltersPanel((prev) => !prev)}
                  >
                    <ListFilter className="h-4 w-4" aria-hidden="true" />
                    {showFiltersPanel ? 'Hide filters' : 'Show filters'}
                    {activeFiltersCount > 0 ? (
                      <Badge variant="brand" size="sm" className="ml-0.5 tabular-nums">
                        {activeFiltersCount}
                      </Badge>
                    ) : null}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    leadingIcon={<RefreshCw aria-hidden="true" />}
                    loading={isFetching && !loading}
                    onClick={() => refetch()}
                  >
                    Refresh
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    destructive
                    className="cursor-pointer"
                    leadingIcon={<Trash2 aria-hidden="true" />}
                    loading={cleanupMutation.isPending}
                    onClick={() => setCleanupOpen(true)}
                  >
                    <span className="sm:hidden">Cleanup</span>
                    <span className="hidden sm:inline">Cleanup orphans</span>
                  </Button>
                </div>
              </header>

              <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:gap-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dl className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <StatMetric label="Total" value={loading ? '—' : (statistics?.totalDocuments ?? 0)} />
                    <span className="hidden h-4 w-px bg-border-default sm:block" aria-hidden="true" />
                    <StatMetric label="Used" value={loading ? '—' : (statistics?.usedDocuments ?? 0)} />
                    <span className="hidden h-4 w-px bg-border-default sm:block" aria-hidden="true" />
                    <StatMetric label="Unused" value={loading ? '—' : (statistics?.unusedDocuments ?? 0)} />
                    <span className="hidden h-4 w-px bg-border-default sm:block" aria-hidden="true" />
                    <StatMetric label="Workers" value={loading ? '—' : (statistics?.uniqueWorkers ?? 0)} />
                  </dl>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <div
                      role="tablist"
                      aria-label="Document views"
                      className="inline-flex rounded-sm bg-bg-tertiary p-0.5"
                    >
                      {[
                        { id: 'documents', label: 'Documents' },
                        { id: 'workers', label: 'By worker' },
                      ].map((tab) => {
                        const selected = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            className={[
                              'cursor-pointer rounded-sm px-3 py-1.5 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                              selected
                                ? 'bg-bg-elevated text-fg-brand shadow-xs'
                                : 'text-fg-secondary hover:text-fg-primary',
                            ].join(' ')}
                            onClick={() => setActiveTab(tab.id)}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                    {!loading ? (
                      <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                        {activeTab === 'documents'
                          ? `${filteredDocuments.length} document${filteredDocuments.length === 1 ? '' : 's'}`
                          : `${documentsByWorker.length} worker${documentsByWorker.length === 1 ? '' : 's'}`}
                        {isFetching ? ' · updating' : ''}
                      </p>
                    ) : null}
                  </div>
                </div>

                {showFiltersPanel ? (
                  <section
                    id="cloudinary-filters"
                    className="rounded-sm border border-border-default bg-bg-elevated p-3 sm:p-4"
                    aria-label="Document filters"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <ListFilter className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
                        <p className="text-body-md font-semibold text-fg-primary">Filters</p>
                        {activeFiltersCount > 0 ? (
                          <Badge variant="brand" size="sm" className="tabular-nums">
                            {activeFiltersCount} active
                          </Badge>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="tertiary"
                        size="sm"
                        className="cursor-pointer shrink-0"
                        onClick={() => setShowFiltersPanel(false)}
                      >
                        Hide
                      </Button>
                    </div>

                    <form
                      className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                      onSubmit={(event) => event.preventDefault()}
                    >
                      <label className="block min-w-0 sm:col-span-2 xl:col-span-1">
                        <span className="sr-only">Search documents</span>
                        <Input
                          size="md"
                          value={searchInput}
                          onChange={(event) => setSearchInput(event.target.value)}
                          placeholder="Search name, worker, or type"
                          leadingIcon={<Search aria-hidden="true" />}
                          className="bg-bg-secondary focus-within:bg-bg-primary"
                        />
                      </label>
                      <FilterSelect label="Worker" value={selectedWorker} onChange={setSelectedWorker}>
                        <option value="all">All workers</option>
                        {workerOptions.map((worker) => (
                          <option key={workerKey(worker)} value={workerKey(worker)}>
                            {worker.name}
                          </option>
                        ))}
                      </FilterSelect>
                      <FilterSelect label="Status" value={filterStatus} onChange={setFilterStatus}>
                        <option value="all">All statuses</option>
                        <option value="used">Used</option>
                        <option value="unused">Unused</option>
                      </FilterSelect>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="h-10 w-full cursor-pointer xl:w-auto"
                        onClick={resetFilters}
                        disabled={activeFiltersCount === 0}
                      >
                        Reset
                      </Button>
                    </form>
                  </section>
                ) : null}
              </div>
            </div>

            {loadError ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Documents could not be loaded</p>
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
            ) : activeTab === 'documents' ? (
              <Table
                aria-label="Cloudinary documents"
                className="w-full"
                containerClassName="min-h-0 min-w-0 flex-1"
                footer={(
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-5">
                    <p className="text-body-sm tabular-nums text-fg-secondary">
                      {loading
                        ? 'Loading…'
                        : `${filteredDocuments.length} document${filteredDocuments.length === 1 ? '' : 's'}${isFetching && !loading ? ' · updating' : ''}`}
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="cursor-pointer"
                        disabled={safePage <= 1}
                        leadingIcon={<ChevronLeft aria-hidden="true" />}
                        onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                      >
                        Prev
                      </Button>
                      <p className="min-w-16 text-center text-body-sm tabular-nums text-fg-secondary sm:min-w-20">
                        {safePage} / {totalPages}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="cursor-pointer"
                        disabled={safePage >= totalPages}
                        trailingIcon={<ChevronRight aria-hidden="true" />}
                        onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              >
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-3 sm:px-5">Document</TableHead>
                    <TableHead className="min-w-[13rem] px-3 sm:min-w-[16rem] sm:px-5">Worker</TableHead>
                    <TableHead className="px-3 sm:px-5">Status</TableHead>
                    <TableHead className="hidden px-3 lg:table-cell lg:px-5">Uploaded</TableHead>
                    <TableHead className="w-14 px-2 text-right sm:w-16 sm:px-3">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading
                    ? Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={5} className="px-3 sm:px-5">
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))
                    : null}

                  {!loading && pageRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-32 px-3 text-center text-fg-secondary sm:px-5">
                        No documents match these filters.
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {!loading
                    ? pageRows.map((doc) => (
                      <TableRow key={`${doc.publicId}-${doc.source}-${doc.url}`}>
                        <TableCell className="px-3 sm:px-5">
                          <div className="flex min-w-0 max-w-[28rem] items-center gap-2 sm:gap-3">
                            <DocumentThumb doc={doc} onPreview={handlePreview} />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-fg-primary" title={doc.documentName || undefined}>
                                {doc.documentName || '—'}
                              </p>
                              <p className="mt-0.5 truncate text-body-sm text-fg-secondary">
                                {doc.documentType || doc.type || '—'}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="min-w-[13rem] px-3 sm:min-w-[16rem] sm:px-5">
                          <div className="min-w-0 max-w-[18rem]">
                            <p
                              className="truncate text-body-md text-fg-primary"
                              title={doc.worker?.name || undefined}
                            >
                              {doc.worker?.name || '—'}
                            </p>
                            <p
                              className="mt-0.5 truncate text-body-sm text-fg-secondary"
                              title={doc.worker?.email || undefined}
                            >
                              {doc.worker?.email || '—'}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 sm:px-5">
                          <Badge variant={doc.isUsed ? 'success' : 'warning'} size="lg">
                            {doc.isUsed ? 'Used' : 'Unused'}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap px-3 tabular-nums text-fg-secondary lg:table-cell lg:px-5">
                          {formatWhen(doc.uploadDate)}
                        </TableCell>
                        <TableCell className="w-14 px-2 text-right sm:w-16 sm:px-3">
                          <Button
                            type="button"
                            variant="tertiary"
                            size="sm"
                            destructive
                            aria-label={`Delete ${doc.documentName || 'document'}`}
                            title="Delete"
                            className="cursor-pointer px-2"
                            onClick={() => setDeleteTarget(doc)}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                    : null}
                </TableBody>
              </Table>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-sm border border-border-default bg-bg-elevated">
                {loading ? (
                  <div className="space-y-3 p-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="h-14 animate-pulse rounded-sm bg-bg-tertiary" />
                    ))}
                  </div>
                ) : documentsByWorker.length === 0 ? (
                  <p className="px-5 py-16 text-center text-body-sm text-fg-secondary">
                    No workers match these filters.
                  </p>
                ) : (
                  <ul>
                    {documentsByWorker.map((group) => {
                      const id = workerKey(group.worker);
                      return (
                        <WorkerAccordionItem
                          key={id}
                          group={group}
                          expanded={expandedWorkers.has(id)}
                          onToggle={() => toggleWorkerExpanded(id)}
                          onPreview={handlePreview}
                        />
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      <FormDialog
        open={cleanupOpen}
        onOpenChange={(open) => { if (!open) setCleanupOpen(false); }}
        title="Cleanup orphaned documents"
        description="Deletes Cloudinary files under aecus-care/certifications that are not referenced in the database, and cleans matching tracking records."
        onClose={() => setCleanupOpen(false)}
        closeDisabled={cleanupMutation.isPending}
        footer={(
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={cleanupMutation.isPending}
              onClick={() => setCleanupOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="w-full cursor-pointer"
              loading={cleanupMutation.isPending}
              onClick={async () => {
                setCleanupOpen(false);
                await cleanupMutation.mutateAsync();
              }}
            >
              Run cleanup
            </Button>
          </div>
        )}
      >
        <p className="text-body-sm text-fg-primary">
          This action cannot be undone. Prefer a dry-run from ops tooling if you need a preview first.
        </p>
      </FormDialog>

      <FormDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Delete document"
        description="Single-document delete is not available yet."
        onClose={() => setDeleteTarget(null)}
        footer={(
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => setDeleteTarget(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => {
                showToast('Single-document delete is not available yet.', 'info');
                setDeleteTarget(null);
              }}
            >
              Got it
            </Button>
          </div>
        )}
      >
        <p className="text-body-sm text-fg-primary">
          {deleteTarget?.documentName
            ? `“${deleteTarget.documentName}” stays in place until delete support ships.`
            : 'This document stays in place until delete support ships.'}
        </p>
      </FormDialog>

      <DocumentPreview
        document={previewDocument}
        certificateData={null}
        onClose={() => setPreviewDocument(null)}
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
