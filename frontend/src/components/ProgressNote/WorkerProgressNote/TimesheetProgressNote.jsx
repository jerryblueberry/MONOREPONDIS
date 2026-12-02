import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import dayjs from 'dayjs';
import { FilePlus2, Loader2, MessageSquareWarning, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button/button';
import { TextField } from '../../ui/fields';
import { FormDialog } from '../../ui/dialog';
import StatusChip from '../../careRecord/StatusChip';
import {
  useAddProgressNoteAddendum,
  useArchiveProgressNote,
  useProgressNotesByTimesheet,
} from '../../../hooks/useProgressNotes';
import { requestProgressNoteCorrection } from '../../../api/progressNote';
import TimesheetandNoteAuditLog from '../../NoteTimesheetAuditLog/TimesheetandNoteAuditLog';

const PRIORITY_VARIANT = {
  low: 'gray',
  medium: 'brand',
  high: 'warning',
  urgent: 'error',
};

const labelize = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const stripHtml = (html) => {
  if (!html) return '';
  const node = document.createElement('div');
  node.innerHTML = html;
  return (node.textContent || '').replace(/\u00a0/g, ' ').trim();
};

const isDraft = (note) => note?.status === 'draft' && !note?.lockedAt;

const TimesheetProgressNote = ({ timesheet, onEdit, canMutate = true }) => {
  const timesheetId = timesheet?._id;
  const [page, setPage] = useState(1);
  const limit = 10;
  const [addendumNote, setAddendumNote] = useState(null);
  const [addendumReason, setAddendumReason] = useState('');
  const [addendumBody, setAddendumBody] = useState('');

  const { data, isLoading, isError, error, isFetching } = useProgressNotesByTimesheet(timesheetId, {
    page,
    limit,
    // Activity panel is worker/admin-facing; clients skip the audit round-trip.
    includeAuditLogs: canMutate,
  });

  const archiveMutation = useArchiveProgressNote();
  const addendumMutation = useAddProgressNoteAddendum({
    onSuccess: () => {
      setAddendumNote(null);
      setAddendumReason('');
      setAddendumBody('');
    },
  });

  const items = data?.items || [];
  const totalPages = data?.totalPages || Math.ceil((data?.total || 0) / limit) || 1;
  const auditLogs = data?.auditLogs || [];
  const canPaginate = useMemo(() => totalPages > 1, [totalPages]);

  if (!timesheetId) {
    return <p className="text-body-sm text-fg-secondary">No timesheet selected.</p>;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-fg-brand" aria-hidden="true" />
        <span className="sr-only">Loading progress notes</span>
      </div>
    );
  }

  if (isError) {
    return (
      <p className="rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error">
        {error?.response?.data?.message || error?.message || 'Failed to load progress notes'}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <div className="rounded-sm border border-dashed border-border-default px-4 py-8 text-center">
          <p className="text-body-md font-medium text-fg-primary">No progress notes yet</p>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Add a note to record observations for this session.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((note) => {
            const draft = isDraft(note);
            const preview = stripHtml(note.content);

            return (
              <li
                key={note._id}
                className="rounded-sm border border-border-default bg-bg-secondary/40 px-4 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-body-md font-medium text-fg-primary">{note.title}</p>
                    <p className="mt-1 text-body-sm text-fg-secondary">
                      {note.clientName || timesheet.clientName || 'Client'}
                      {note.createdAt
                        ? ` · ${dayjs(note.createdAt).format('MMM D, YYYY h:mm A')}`
                        : ''}
                      {note.isLateEntry ? ' · Late entry' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusChip status={note.status} kind="note" />
                    <Badge variant={PRIORITY_VARIANT[note.priority] || 'gray'} size="lg">
                      {labelize(note.priority)}
                    </Badge>
                    {!draft ? (
                      <Badge variant="warning" size="lg" fill="outline">Locked</Badge>
                    ) : null}
                    {note.revision != null ? (
                      <Badge variant="gray" size="lg" fill="outline">
                        Rev {note.revision}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="brand" size="lg">{labelize(note.category)}</Badge>
                  {note.confidentialityLevel ? (
                    <Badge variant="gray" size="lg" fill="outline">
                      {labelize(note.confidentialityLevel)}
                    </Badge>
                  ) : null}
                  {note.submittedAt ? (
                    <Badge variant="gray" size="lg" fill="outline">
                      Submitted {dayjs(note.submittedAt).format('MMM D, h:mm A')}
                    </Badge>
                  ) : null}
                  {(note.tags || []).map((tag) => (
                    <Badge key={tag} variant="gray" size="lg">{tag}</Badge>
                  ))}
                </div>

                {preview ? (
                  <p className="mt-3 line-clamp-4 text-body-sm text-fg-primary">{preview}</p>
                ) : null}

                {Array.isArray(note.addenda) && note.addenda.length > 0 ? (
                  <div className="mt-3 border-t border-border-default pt-3">
                    <p className="text-body-sm font-medium text-fg-primary">
                      Addenda ({note.addenda.length})
                    </p>
                    <ul className="mt-2 flex flex-col gap-2">
                      {note.addenda.map((item) => (
                        <li key={item._id || item.createdAt} className="text-body-sm text-fg-secondary">
                          <span className="font-medium text-fg-primary">{item.reason}</span>
                          {' · '}
                          {item.createdAt
                            ? dayjs(item.createdAt).format('MMM D, YYYY h:mm A')
                            : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {canMutate ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {draft ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="cursor-pointer"
                          leadingIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => onEdit?.(note)}
                        >
                          Edit draft
                        </Button>
                        <Button
                          type="button"
                          variant="tertiary"
                          size="sm"
                          className="cursor-pointer text-fg-error"
                          loading={
                            archiveMutation.isPending
                            && (archiveMutation.variables === note._id
                              || archiveMutation.variables?.noteId === note._id)
                          }
                          leadingIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            if (window.confirm('Discard this draft? This cannot be undone from the list.')) {
                              archiveMutation.mutate(note._id);
                            }
                          }}
                        >
                          Discard draft
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="cursor-pointer"
                          leadingIcon={<FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            setAddendumNote(note);
                            setAddendumReason('');
                            setAddendumBody('');
                          }}
                        >
                          Add addendum
                        </Button>
                        <Button
                          type="button"
                          variant="tertiary"
                          size="sm"
                          className="cursor-pointer text-fg-error"
                          loading={
                            archiveMutation.isPending
                            && archiveMutation.variables?.noteId === note._id
                          }
                          leadingIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            const reason = window.prompt('Archive reason (optional):', 'Archived');
                            if (reason === null) return;
                            archiveMutation.mutate({ noteId: note._id, reason: reason || 'Archived' });
                          }}
                        >
                          Archive
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                  !draft ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="cursor-pointer"
                        leadingIcon={<MessageSquareWarning className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={async () => {
                          const reason = window.prompt(
                            'Describe what should be corrected (locked notes are not rewritten; staff will add an addendum):',
                          );
                          if (!reason?.trim()) return;
                          try {
                            await requestProgressNoteCorrection(note._id, { reason: reason.trim() });
                            toast.success('Correction request submitted');
                          } catch (error) {
                            toast.error(error?.response?.data?.message || 'Could not submit request');
                          }
                        }}
                      >
                        Request correction
                      </Button>
                    </div>
                  ) : null
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canPaginate ? (
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            disabled={page <= 1 || isFetching}
            onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
          >
            Previous
          </Button>
          <p className="text-body-sm text-fg-secondary">
            Page {page} of {totalPages}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            disabled={page >= totalPages || isFetching}
            onClick={() => setPage((prev) => Math.min(prev + 1, totalPages))}
          >
            Next
          </Button>
        </div>
      ) : null}

      {canMutate ? (
        <div className="border-t border-border-default pt-5">
          <p className="text-body-md font-medium text-fg-primary">Activity</p>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Create, submit, update, addendum, and archive events for notes on this timesheet.
          </p>
          <div className="mt-4">
            <TimesheetandNoteAuditLog auditLogs={auditLogs} />
          </div>
        </div>
      ) : null}

      <FormDialog
        open={Boolean(addendumNote)}
        onOpenChange={(next) => {
          if (!next) setAddendumNote(null);
        }}
        title="Add addendum"
        description="The original note stays unchanged. Addenda are append-only corrections."
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={addendumMutation.isPending}
              onClick={() => setAddendumNote(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={addendumMutation.isPending}
              disabled={!addendumReason.trim() || !addendumBody.trim()}
              onClick={() => {
                addendumMutation.mutate({
                  noteId: addendumNote._id,
                  reason: addendumReason.trim(),
                  body: addendumBody.trim(),
                });
              }}
            >
              Save addendum
            </Button>
          </div>
        )}
      >
        <div className="flex flex-col gap-4">
          <TextField
            label="Reason"
            required
            value={addendumReason}
            onChange={(event) => setAddendumReason(event.target.value)}
            maxLength={500}
            placeholder="Why is this correction needed?"
          />
          <TextField
            label="Addendum"
            required
            value={addendumBody}
            onChange={(event) => setAddendumBody(event.target.value)}
            maxLength={5000}
            placeholder="Factual correction or clarification"
          />
        </div>
      </FormDialog>
    </div>
  );
};

TimesheetProgressNote.propTypes = {
  timesheet: PropTypes.object,
  onEdit: PropTypes.func,
  canMutate: PropTypes.bool,
};

export default TimesheetProgressNote;
