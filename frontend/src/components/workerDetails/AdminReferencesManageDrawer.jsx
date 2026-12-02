import { useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import { useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Mail, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { FormDialog, FormDrawer } from '../ui/dialog'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button/button'
import { StatusValue } from '../admin/RecordCard'
import { ProfileFieldSelect } from '../ClientComponents/ClientSettings/SettingsPrimitives'
import ReferenceCheckAccordionPanel from './ReferenceCheckAccordionPanel'
import {
  referenceKeys,
  useDeleteReference,
  useSendReferenceEmail,
  useSyncReferences,
  useUpdateReferenceStatus,
  useWorkerReferences,
} from '../../hooks/useReferences'

/** Legacy sync target used by the old admin-reference page. */
const DEFAULT_QUESTIONNAIRE_ID = '686800b0d5b8997db68fd94b'

const STATUS_OPTIONS = [
  { value: 'Pending', label: 'Pending' },
  { value: 'EmailSent', label: 'Email sent' },
  { value: 'Viewed', label: 'Viewed' },
  { value: 'InProgress', label: 'In progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Expired', label: 'Expired' },
  { value: 'Bounced', label: 'Bounced' },
]

const formatWhen = (value) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * Admin manage drawer for worker reference checks — sync, email, status, delete, details.
 * Replaces the standalone /admin-reference/:workerId page.
 */
const AdminReferencesManageDrawer = ({
  open,
  workerUserId,
  workerName = 'Worker',
  onClose,
}) => {
  const queryClient = useQueryClient()
  const [expandedId, setExpandedId] = useState(null)
  const [statusTarget, setStatusTarget] = useState(null)
  const [statusValue, setStatusValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)

  const refsQuery = useWorkerReferences(workerUserId, {
    enabled: open && Boolean(workerUserId),
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  })

  const payload = refsQuery.data?.data || refsQuery.data || {}
  const references = useMemo(
    () => (Array.isArray(payload.references) ? payload.references : []),
    [payload.references],
  )
  const totals = {
    total: Number(payload.totalReferences) || references.length,
    completed: Number(payload.completedReferences) || 0,
    pending: Number(payload.pendingReferences) || 0,
  }

  const invalidateWorkerRefs = () => {
    queryClient.invalidateQueries({ queryKey: referenceKeys.worker(workerUserId) })
    queryClient.invalidateQueries({ queryKey: referenceKeys.all })
  }

  const syncMutation = useSyncReferences()
  const sendEmailMutation = useSendReferenceEmail()
  const updateStatusMutation = useUpdateReferenceStatus()
  const deleteMutation = useDeleteReference()

  const busy =
    syncMutation.isPending
    || sendEmailMutation.isPending
    || updateStatusMutation.isPending
    || deleteMutation.isPending

  const handleClose = () => {
    if (busy) return
    setExpandedId(null)
    setStatusTarget(null)
    setStatusValue('')
    setDeleteTarget(null)
    onClose?.()
  }

  const handleToggleView = (id) => {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  const handleToggleStatus = (ref) => {
    if (updateStatusMutation.isPending) return
    setStatusTarget((prev) => {
      if (prev?._id === ref._id) {
        setStatusValue('')
        return null
      }
      setStatusValue(ref.status || 'Pending')
      return ref
    })
  }

  const handleSync = () => {
    if (!workerUserId) return
    syncMutation.mutate(
      { workerProfileId: workerUserId, questionnaireId: DEFAULT_QUESTIONNAIRE_ID },
      { onSuccess: invalidateWorkerRefs },
    )
  }

  const handleSendEmail = (id) => {
    sendEmailMutation.mutate(id, { onSuccess: invalidateWorkerRefs })
  }

  const handleConfirmStatus = () => {
    if (!statusTarget?._id || !statusValue) return
    updateStatusMutation.mutate(
      { id: statusTarget._id, status: statusValue },
      {
        onSuccess: () => {
          invalidateWorkerRefs()
          setStatusTarget(null)
          setStatusValue('')
        },
      },
    )
  }

  const handleConfirmDelete = () => {
    if (!deleteTarget?._id) return
    deleteMutation.mutate(deleteTarget._id, {
      onSuccess: () => {
        invalidateWorkerRefs()
        setDeleteTarget(null)
      },
    })
  }

  return (
    <>
      <FormDrawer
        open={open}
        size="wide"
        onOpenChange={(next) => {
          if (!next) handleClose()
        }}
        onClose={handleClose}
        closeDisabled={busy}
        title="Manage references"
        description={`${workerName} · reference check requests and reminders.`}
        banner={
          <div className="flex flex-wrap items-center gap-2 border-b border-border-default px-4 py-3 sm:px-6">
            <Badge variant="gray" fill="subtle" size="lg" className="tabular-nums">
              {totals.total} total
            </Badge>
            <Badge variant="success" fill="subtle" size="lg" className="tabular-nums">
              {totals.completed} completed
            </Badge>
            <Badge variant="warning" fill="subtle" size="lg" className="tabular-nums">
              {totals.pending} pending
            </Badge>
          </div>
        }
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={busy || !workerUserId}
              loading={syncMutation.isPending}
              leadingIcon={<RefreshCw className="size-4" aria-hidden="true" />}
              onClick={handleSync}
            >
              Sync references
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={busy}
              onClick={handleClose}
            >
              Close
            </Button>
          </div>
        }
      >
        {refsQuery.isLoading ? (
          <div className="space-y-3" aria-hidden="true">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-24 animate-pulse rounded-sm bg-bg-tertiary" />
            ))}
          </div>
        ) : null}

        {refsQuery.isError ? (
          <div
            className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
            role="alert"
          >
            <p>Could not load references.</p>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="mt-3 cursor-pointer"
              onClick={() => refsQuery.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : null}

        {!refsQuery.isLoading && !refsQuery.isError && references.length === 0 ? (
          <div className="rounded-sm border border-border-default bg-bg-secondary px-4 py-8 text-center">
            <p className="text-body-md font-medium text-fg-primary">No reference checks yet</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Sync to create checks from the contacts on this profile.
            </p>
          </div>
        ) : null}

        {!refsQuery.isLoading && !refsQuery.isError && references.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {references.map((ref) => {
              const info = ref.referenceInfo || {}
              const name = info.name || 'Reference'
              const progress = Math.round(Number(ref.progress?.percentageComplete) || 0)
              const isExpanded = expandedId === ref._id
              const isStatusOpen = statusTarget?._id === ref._id
              return (
                <li
                  key={ref._id}
                  className="rounded-sm border border-border-default bg-bg-secondary px-4 py-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-body-md font-medium text-fg-primary">{name}</p>
                        <StatusValue value={ref.status} />
                      </div>
                      <p className="mt-1 text-body-sm text-fg-secondary">
                        {[info.position, info.company].filter(Boolean).join(' · ') || 'Role not set'}
                      </p>
                      {info.email ? (
                        <p className="mt-1 truncate text-body-sm text-fg-secondary">{info.email}</p>
                      ) : null}
                      <p className="mt-2 text-body-sm tabular-nums text-fg-tertiary">
                        Progress {progress}%
                        {' · '}
                        Last contact{' '}
                        {formatWhen(ref.emailTracking?.lastEmailSent)}
                      </p>
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-tertiary"
                        role="progressbar"
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${name} progress`}
                      >
                        <div
                          className="h-full rounded-full bg-bg-brand-solid"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="cursor-pointer"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? `Hide details for ${name}` : `View ${name}`}
                        leadingIcon={
                          isExpanded
                            ? <EyeOff className="size-4" aria-hidden="true" />
                            : <Eye className="size-4" aria-hidden="true" />
                        }
                        onClick={() => handleToggleView(ref._id)}
                      >
                        {isExpanded ? 'Hide' : 'View'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="cursor-pointer"
                        aria-label={`Email ${name}`}
                        disabled={busy}
                        leadingIcon={<Mail className="size-4" aria-hidden="true" />}
                        onClick={() => handleSendEmail(ref._id)}
                      >
                        Email
                      </Button>
                      <Button
                        type="button"
                        variant={isStatusOpen ? 'primary' : 'secondary'}
                        size="md"
                        className="cursor-pointer"
                        aria-expanded={isStatusOpen}
                        aria-controls={`reference-status-${ref._id}`}
                        aria-label={`Update status for ${name}`}
                        leadingIcon={<Pencil className="size-4" aria-hidden="true" />}
                        onClick={() => handleToggleStatus(ref)}
                      >
                        Status
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        destructive
                        size="md"
                        className="cursor-pointer"
                        aria-label={`Delete ${name}`}
                        leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}
                        onClick={() => setDeleteTarget(ref)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>

                  {isStatusOpen ? (
                    <div
                      id={`reference-status-${ref._id}`}
                      className="mt-3 rounded-sm border border-border-brand bg-bg-brand-subtle px-3 py-3"
                    >
                      <ProfileFieldSelect
                        name={`reference-status-${ref._id}`}
                        label="Status"
                        value={statusValue}
                        options={STATUS_OPTIONS}
                        disabled={updateStatusMutation.isPending}
                        onChange={setStatusValue}
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          className="cursor-pointer"
                          loading={updateStatusMutation.isPending}
                          disabled={!statusValue || statusValue === ref.status}
                          onClick={handleConfirmStatus}
                        >
                          Save status
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          className="cursor-pointer"
                          disabled={updateStatusMutation.isPending}
                          onClick={() => {
                            setStatusTarget(null)
                            setStatusValue('')
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <ReferenceCheckAccordionPanel
                    referenceId={ref._id}
                    listReference={ref}
                    open={isExpanded}
                    onSendEmail={handleSendEmail}
                    emailBusy={sendEmailMutation.isPending}
                  />
                </li>
              )
            })}
          </ul>
        ) : null}
      </FormDrawer>

      <FormDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next && !deleteMutation.isPending) setDeleteTarget(null)
        }}
        onClose={() => {
          if (deleteMutation.isPending) return
          setDeleteTarget(null)
        }}
        closeDisabled={deleteMutation.isPending}
        title="Delete reference?"
        description="This removes the reference check permanently. It cannot be undone."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              destructive
              size="md"
              className="cursor-pointer"
              loading={deleteMutation.isPending}
              onClick={handleConfirmDelete}
            >
              Delete reference
            </Button>
          </div>
        }
      >
        {deleteTarget ? (
          <dl className="rounded-sm border border-border-default bg-bg-secondary px-4 py-3">
            <div className="grid gap-1">
              <dt className="text-body-sm text-fg-secondary">Name</dt>
              <dd className="text-body-md text-fg-primary">
                {deleteTarget.referenceInfo?.name || '—'}
              </dd>
            </div>
            <div className="mt-3 grid gap-1">
              <dt className="text-body-sm text-fg-secondary">Email</dt>
              <dd className="text-body-md text-fg-primary">
                {deleteTarget.referenceInfo?.email || '—'}
              </dd>
            </div>
          </dl>
        ) : null}
      </FormDialog>
    </>
  )
}

AdminReferencesManageDrawer.propTypes = {
  open: PropTypes.bool.isRequired,
  workerUserId: PropTypes.string,
  workerName: PropTypes.string,
  onClose: PropTypes.func.isRequired,
}

export default AdminReferencesManageDrawer
