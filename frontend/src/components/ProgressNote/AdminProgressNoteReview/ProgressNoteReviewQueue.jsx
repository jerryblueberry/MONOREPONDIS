import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import { Check, ChevronLeft, ChevronRight, History, ListFilter, Loader2, RotateCcw } from 'lucide-react';
import {
  fetchProgressNoteReviewQueue,
  fetchProgressNoteVersions,
  reviewProgressNote,
} from '../../../api/progressNote';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button/button';
import { DateField, TextField } from '../../ui/fields';
import { Input } from '../../ui/input/input';
import { FormDrawer } from '../../ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../ui/table';
import StatusChip from '../../careRecord/StatusChip';
import DrawerSection from '../../careRecord/DrawerSection';
import { RecordRows, filterSelectClass } from '../../admin/RecordCard';
import {
  formatFilterDateForApi,
  parseFilterDateFromApi,
} from '../../../pages/Timesheet/WorkerTimesheet/timesheetHelpers';

/**
 * Admin queue for submitted progress notes (approve / return) with detail drawer.
 */
const ProgressNoteReviewQueue = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [commentById, setCommentById] = useState({});
  const [detailNote, setDetailNote] = useState(null);
  const [versions, setVersions] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({
    clientName: '',
    startDate: '',
    endDate: '',
    status: 'submitted',
  });
  const [draftFilters, setDraftFilters] = useState(filters);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchProgressNoteReviewQueue({
        page,
        limit,
        clientName: filters.clientName || undefined,
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
        status: filters.status || 'submitted',
      });
      const payload = data?.data || data || {};
      setItems(payload.items || []);
      setTotal(payload.total || 0);
      setTotalPages(payload.totalPages || 1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to load review queue');
      setItems([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, limit, filters]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (note) => {
    setDetailNote(note);
    setVersions([]);
    setVersionsLoading(true);
    try {
      const data = await fetchProgressNoteVersions(note._id, { limit: 20 });
      setVersions(data?.data?.versions || data?.versions || []);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to load versions');
      setVersions([]);
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleReview = async (id, decision) => {
    setBusyId(id);
    try {
      await reviewProgressNote(id, {
        decision,
        comment: commentById[id] || undefined,
      });
      toast.success(decision === 'approve' ? 'Note approved' : 'Note returned to worker');
      setCommentById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (detailNote?._id === id) setDetailNote(null);
      await load();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Review failed');
    } finally {
      setBusyId(null);
    }
  };

  const applyFilters = () => {
    setFilters(draftFilters);
    setPage(1);
    setShowFilters(false);
  };

  const resetFilters = () => {
    const next = {
      clientName: '',
      startDate: '',
      endDate: '',
      status: 'submitted',
    };
    setDraftFilters(next);
    setFilters(next);
    setPage(1);
  };

  const activeFilterCount = [
    filters.clientName,
    filters.startDate,
    filters.endDate,
    filters.status && filters.status !== 'submitted' ? filters.status : '',
  ].filter(Boolean).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-default px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-body-md font-semibold text-fg-primary">Progress note review</h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Approve submitted notes or return them to the worker for revision.
          </p>
          <p className="mt-1 text-body-sm tabular-nums text-fg-tertiary" aria-live="polite">
            {loading ? 'Loading…' : `${total} note${total === 1 ? '' : 's'}`}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="cursor-pointer"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((prev) => !prev)}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          {showFilters ? 'Hide filters' : 'Show filters'}
          {activeFilterCount > 0 ? (
            <Badge variant="brand" size="lg" className="ml-0.5 tabular-nums">
              {activeFilterCount}
            </Badge>
          ) : null}
        </Button>
      </div>

      {showFilters ? (
        <section
          className="border-b border-border-default bg-bg-elevated p-3 sm:p-4"
          aria-label="Progress note filters"
        >
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              applyFilters();
            }}
          >
            <label className="min-w-[14rem] flex-1 basis-[14rem]">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Client</span>
              <Input
                size="md"
                value={draftFilters.clientName}
                onChange={(event) =>
                  setDraftFilters((prev) => ({ ...prev, clientName: event.target.value }))
                }
                placeholder="Search client name"
                className="bg-bg-secondary focus-within:bg-bg-primary"
              />
            </label>
            <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Status</span>
              <span className="relative block">
                <select
                  className={filterSelectClass}
                  value={draftFilters.status}
                  onChange={(event) =>
                    setDraftFilters((prev) => ({ ...prev, status: event.target.value }))
                  }
                  aria-label="Note status"
                >
                  <option value="submitted">Submitted</option>
                  <option value="returned">Returned</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="approved">Approved</option>
                </select>
              </span>
            </div>
            <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">From date</span>
              <DateField
                size="md"
                value={parseFilterDateFromApi(draftFilters.startDate)}
                onChange={(date) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    startDate: formatFilterDateForApi(date),
                  }))
                }
              />
            </div>
            <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">To date</span>
              <DateField
                size="md"
                value={parseFilterDateFromApi(draftFilters.endDate)}
                onChange={(date) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    endDate: formatFilterDateForApi(date),
                  }))
                }
              />
            </div>
            <Button type="submit" variant="primary" size="md" className="h-10 cursor-pointer shrink-0">
              Apply
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="h-10 cursor-pointer shrink-0"
              onClick={resetFilters}
              disabled={activeFilterCount === 0 && !draftFilters.clientName}
            >
              Reset
            </Button>
          </form>
        </section>
      ) : null}

      <Table
        aria-label="Progress notes awaiting review"
        containerClassName="min-h-0 flex-1"
        footer={(
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <p className="text-body-sm tabular-nums text-fg-secondary">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1 || loading}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={page >= totalPages || loading}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      >
        <TableHeader>
          <TableRow>
            <TableHead>Submitted</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Title</TableHead>
            <TableHead className="hidden md:table-cell">Category</TableHead>
            <TableHead className="hidden lg:table-cell">Comment</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={6}>
                <div className="flex items-center justify-center gap-2 py-10 text-body-sm text-fg-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-fg-brand" aria-hidden="true" />
                  Loading queue…
                </div>
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <p className="py-10 text-center text-body-sm text-fg-secondary">
                  No notes match these filters.
                </p>
              </TableCell>
            </TableRow>
          ) : (
            items.map((note) => (
              <TableRow key={note._id}>
                <TableCell>
                  <p className="text-body-sm text-fg-primary">
                    {note.submittedAt ? dayjs(note.submittedAt).format('D MMM YYYY, h:mm a') : '—'}
                  </p>
                  <div className="mt-1">
                    <StatusChip status={note.status} kind="note" />
                  </div>
                </TableCell>
                <TableCell>
                  <p className="text-body-md font-medium text-fg-primary">{note.clientName || '—'}</p>
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    className="cursor-pointer text-left text-body-md font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    onClick={() => openDetail(note)}
                  >
                    {note.title || 'Untitled note'}
                  </button>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className="text-body-sm text-fg-secondary">{note.category || '—'}</span>
                </TableCell>
                <TableCell className="hidden max-w-[14rem] lg:table-cell">
                  <Input
                    size="md"
                    value={commentById[note._id] || ''}
                    onChange={(event) =>
                      setCommentById((prev) => ({ ...prev, [note._id]: event.target.value }))
                    }
                    placeholder="Optional comment"
                    aria-label={`Review comment for ${note.title || 'note'}`}
                    className="bg-bg-secondary focus-within:bg-bg-primary"
                  />
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="tertiary"
                      size="sm"
                      className="cursor-pointer"
                      leadingIcon={<History aria-hidden="true" />}
                      onClick={() => openDetail(note)}
                    >
                      Review
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="cursor-pointer"
                      disabled={busyId === note._id || note.status !== 'submitted'}
                      leadingIcon={<RotateCcw aria-hidden="true" />}
                      onClick={() => handleReview(note._id, 'return')}
                    >
                      Return
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      className="cursor-pointer"
                      disabled={busyId === note._id || note.status !== 'submitted'}
                      leadingIcon={<Check aria-hidden="true" />}
                      onClick={() => handleReview(note._id, 'approve')}
                    >
                      Approve
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <FormDrawer
        open={Boolean(detailNote)}
        onOpenChange={(open) => {
          if (!open) setDetailNote(null);
        }}
        onClose={() => setDetailNote(null)}
        title="Progress note review"
        description={
          detailNote
            ? `${detailNote.clientName || 'Client'} · ${detailNote.title || 'Note'}`
            : undefined
        }
        footer={
          detailNote ? (
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer"
                onClick={() => setDetailNote(null)}
              >
                Close
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer"
                disabled={busyId === detailNote._id || detailNote.status !== 'submitted'}
                leadingIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                onClick={() => handleReview(detailNote._id, 'return')}
              >
                Return
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full cursor-pointer"
                disabled={busyId === detailNote._id || detailNote.status !== 'submitted'}
                leadingIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                onClick={() => handleReview(detailNote._id, 'approve')}
              >
                Approve
              </Button>
            </div>
          ) : null
        }
      >
        {detailNote ? (
          <div className="flex flex-col gap-6">
            <DrawerSection title="Summary">
              <RecordRows
                rows={[
                  { label: 'Status', value: <StatusChip status={detailNote.status} kind="note" /> },
                  {
                    label: 'Submitted',
                    value: detailNote.submittedAt
                      ? dayjs(detailNote.submittedAt).format('D MMM YYYY, h:mm a')
                      : '—',
                  },
                  { label: 'Category', value: detailNote.category || '—' },
                  { label: 'Priority', value: detailNote.priority || '—' },
                  { label: 'Client', value: detailNote.clientName || '—' },
                  { label: 'Title', value: detailNote.title || '—' },
                ]}
              />
            </DrawerSection>
            <DrawerSection title="Content">
              <p className="whitespace-pre-wrap text-body-sm text-fg-primary">
                {String(detailNote.content || '')
                  .replace(/<[^>]+>/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim() || 'No content.'}
              </p>
            </DrawerSection>
            <DrawerSection title="Review comment">
              <TextField
                label="Comment"
                value={commentById[detailNote._id] || ''}
                onChange={(event) =>
                  setCommentById((prev) => ({ ...prev, [detailNote._id]: event.target.value }))
                }
                placeholder="Optional comment for approve or return"
              />
            </DrawerSection>
            <DrawerSection title="Version history">
              {versionsLoading ? (
                <p className="text-body-sm text-fg-secondary">Loading versions…</p>
              ) : versions.length === 0 ? (
                <p className="text-body-sm text-fg-secondary">No prior versions.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {versions.map((version, index) => (
                    <li
                      key={version._id || `${version.version}-${index}`}
                      className="rounded-sm border border-border-default px-3 py-2 text-body-sm text-fg-secondary"
                    >
                      <p className="font-medium text-fg-primary">
                        v{version.version ?? index + 1}
                        {version.event ? ` · ${version.event}` : ''}
                      </p>
                      <p className="mt-0.5">
                        {version.createdAt
                          ? dayjs(version.createdAt).format('D MMM YYYY, h:mm a')
                          : '—'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>
          </div>
        ) : null}
      </FormDrawer>
    </div>
  );
};

export default ProgressNoteReviewQueue;
