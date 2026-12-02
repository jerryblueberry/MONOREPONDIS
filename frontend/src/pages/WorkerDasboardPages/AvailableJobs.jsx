import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { CheckCircle2, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react'
import WorkerNavbar from '../../components/Navbar/WorkerNavbar'
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button/button'
import { FormDialog } from '../../components/ui/dialog/FormDialog'
import { StatusBanner } from '../../components/ClientComponents/ClientSettings/SettingsPrimitives'
import { plainTextLength } from '../../components/ui/rich-text/RichTextField'
import { applyToJob, fetchAvailableJobs, withdrawJobApplication } from '../../api/jobs'
import { formatApiError } from '../../utils/errorFormatter'
import { labelOf, statusVariant } from '../../components/admin/RecordCard'

const FILTERS = [
  { id: 'open', label: 'Open to apply' },
  { id: 'applied', label: 'Applied' },
  { id: 'all', label: 'All jobs' },
]

const stripHtml = (html) => {
  if (!html) return ''
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const formatRate = (hourlyRate) => {
  if (hourlyRate?.min == null) return null
  const min = Number(hourlyRate.min)
  const max = Number(hourlyRate.max)
  if (!Number.isFinite(min)) return null
  if (Number.isFinite(max) && max !== min) return `$${min}–$${max}/hr`
  return `$${min}/hr`
}

const formatAppliedAt = (value) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

const JobsSkeleton = () => (
  <ul className="flex flex-col gap-3" aria-hidden="true">
    {[0, 1, 2].map((key) => (
      <li
        key={key}
        className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-48 max-w-full animate-pulse rounded-sm bg-bg-tertiary" />
            <div className="h-3.5 w-64 max-w-full animate-pulse rounded-sm bg-bg-tertiary" />
            <div className="h-3.5 w-full max-w-xl animate-pulse rounded-sm bg-bg-tertiary" />
            <div className="mt-2 flex gap-1.5">
              <div className="h-6 w-16 animate-pulse rounded-sm bg-bg-tertiary" />
              <div className="h-6 w-20 animate-pulse rounded-sm bg-bg-tertiary" />
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="h-5 w-20 animate-pulse rounded-sm bg-bg-tertiary" />
            <div className="h-10 w-20 animate-pulse rounded-sm bg-bg-tertiary" />
          </div>
        </div>
      </li>
    ))}
  </ul>
)

/**
 * Worker Available Jobs — scored open jobs from matchIndex.
 * Marketplace job applications (not roster shift offers).
 */
const AvailableJobs = () => {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('open')
  const [expandedId, setExpandedId] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null)

  useEffect(() => {
    document.title = 'Available jobs | Worker'
  }, [])

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['available-jobs'],
    queryFn: fetchAvailableJobs,
    retry: false,
  })

  const applyMutation = useMutation({
    mutationFn: applyToJob,
    onSuccess: (_result, jobId) => {
      toast.success('Application submitted. The client can now review your profile.')
      queryClient.setQueryData(['available-jobs'], (previous) => {
        if (!previous?.data) return previous
        return {
          ...previous,
          data: previous.data.map((job) => (
            String(job._id) === String(jobId)
              ? {
                  ...job,
                  hasApplied: true,
                  canWithdraw: true,
                  applicationStatus: 'pending',
                  appliedAt: new Date().toISOString(),
                  applicantCount: Number(job.applicantCount || 0) + 1,
                }
              : job
          )),
        }
      })
      queryClient.invalidateQueries({ queryKey: ['available-jobs'] })
      setConfirmAction(null)
    },
    onError: (err) => {
      const code = err?.response?.data?.code
      const message = formatApiError(err)
      if (code === 'ALREADY_APPLIED' || err?.response?.status === 409) {
        toast(message || 'You have already applied for this job.', { icon: '✓' })
        queryClient.invalidateQueries({ queryKey: ['available-jobs'] })
        setConfirmAction(null)
        return
      }
      toast.error(message || 'Could not apply right now. Please try again.')
    },
  })

  const withdrawMutation = useMutation({
    mutationFn: withdrawJobApplication,
    onSuccess: (_result, jobId) => {
      toast.success('Application withdrawn. You can apply again later if the role is still open.')
      queryClient.setQueryData(['available-jobs'], (previous) => {
        if (!previous?.data) return previous
        return {
          ...previous,
          data: previous.data.map((job) => (
            String(job._id) === String(jobId)
              ? {
                  ...job,
                  hasApplied: false,
                  canWithdraw: false,
                  applicationStatus: null,
                  appliedAt: null,
                  applicantCount: Math.max(0, Number(job.applicantCount || 1) - 1),
                }
              : job
          )),
        }
      })
      queryClient.invalidateQueries({ queryKey: ['available-jobs'] })
      setConfirmAction(null)
    },
    onError: (err) => {
      toast.error(formatApiError(err) || 'Could not withdraw this application. Please try again.')
      queryClient.invalidateQueries({ queryKey: ['available-jobs'] })
    },
  })

  const actionPending = applyMutation.isPending || withdrawMutation.isPending

  const jobs = useMemo(
    () => (Array.isArray(data?.data) ? data.data : []),
    [data?.data],
  )
  const meta = data?.meta || {}
  const screeningBlocked = error?.response?.data?.code === 'SCREENING_EXPIRED'

  const counts = useMemo(() => {
    const applied = jobs.filter((job) => job.hasApplied).length
    return {
      all: jobs.length,
      applied,
      open: jobs.length - applied,
    }
  }, [jobs])

  const visibleJobs = useMemo(() => {
    if (filter === 'applied') return jobs.filter((job) => job.hasApplied)
    if (filter === 'open') return jobs.filter((job) => !job.hasApplied)
    return jobs
  }, [filter, jobs])

  const handleConfirmAction = () => {
    if (!confirmAction?.job?._id) return
    if (confirmAction.type === 'withdraw') {
      withdrawMutation.mutate(confirmAction.job._id)
      return
    }
    applyMutation.mutate(confirmAction.job._id)
  }

  const confirmJob = confirmAction?.job || null
  const isWithdrawConfirm = confirmAction?.type === 'withdraw'

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh max-h-dvh flex-col overflow-clip bg-bg-secondary pt-[84px] contain-paint min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain px-4 pb-10 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-col gap-5">
            <header className="flex flex-wrap items-start justify-between gap-4 pt-6">
              <div className="min-w-0 max-w-2xl">
                <h1 className="text-display-xs font-semibold text-fg-primary">Available jobs</h1>
                <p className="mt-2 text-body-sm text-fg-secondary">
                  Open roles ranked for your skills, location, and screening status. Shift offers from
                  ops appear under Shift Offers.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh available jobs"
              >
                <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh
              </Button>
            </header>

            {meta.matchabilityScore != null ? (
              <StatusBanner variant="info" title="Match readiness">
                Your profile matchability score is {meta.matchabilityScore}/100.
                {meta.screening?.hasNdisScreening
                  ? ' NDIS screening on file.'
                  : ' Add NDIS worker screening to unlock more roles.'}
              </StatusBanner>
            ) : null}

            {screeningBlocked ? (
              <StatusBanner variant="warning" title="Screening expired">
                {error?.response?.data?.message ||
                  'Update your certifications before browsing jobs.'}
              </StatusBanner>
            ) : null}

            {!isLoading && !screeningBlocked && !isError && jobs.length > 0 ? (
              <div
                className="flex flex-wrap gap-2"
                role="tablist"
                aria-label="Filter jobs"
              >
                {FILTERS.map((item) => {
                  const selected = filter === item.id
                  const count = counts[item.id] ?? 0
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setFilter(item.id)}
                      className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-sm border px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                        selected
                          ? 'border-border-brand bg-bg-brand-subtle font-medium text-fg-brand'
                          : 'border-border-default bg-bg-elevated text-fg-secondary hover:border-border-strong hover:text-fg-primary'
                      }`}
                    >
                      {item.label}
                      <span className="tabular-nums text-fg-tertiary">{count}</span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            {isLoading ? <JobsSkeleton /> : null}

            {isError && !screeningBlocked ? (
              <div
                className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
                role="alert"
              >
                <p>{formatApiError(error) || 'Could not load jobs.'}</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="mt-3 cursor-pointer"
                  onClick={() => refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : null}

            {!isLoading && !screeningBlocked && !isError && jobs.length === 0 ? (
              <div className="rounded-sm border border-border-default bg-bg-elevated px-4 py-8 sm:px-5">
                <p className="text-body-md font-medium text-fg-primary">No open jobs right now</p>
                <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                  Check back soon, keep your availability up to date, or watch Shift Offers for rostered
                  support requests.
                </p>
              </div>
            ) : null}

            {!isLoading && !screeningBlocked && !isError && jobs.length > 0 && visibleJobs.length === 0 ? (
              <div className="rounded-sm border border-border-default bg-bg-elevated px-4 py-8 sm:px-5">
                <p className="text-body-md font-medium text-fg-primary">
                  {filter === 'applied' ? 'No applications yet' : 'No jobs in this view'}
                </p>
                <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                  {filter === 'applied'
                    ? 'When you apply, those roles move here so you can track them.'
                    : 'Try another filter to see more roles.'}
                </p>
                {filter !== 'all' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="mt-3 cursor-pointer"
                    onClick={() => setFilter('all')}
                  >
                    Show all jobs
                  </Button>
                ) : null}
              </div>
            ) : null}

            {!isLoading && !screeningBlocked && visibleJobs.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {visibleJobs.map((job) => {
                  const preview = stripHtml(job.description)
                  const rate = formatRate(job.hourlyRate)
                  const location = [job.location?.suburb, job.location?.state]
                    .filter(Boolean)
                    .join(', ')
                  const skills = (job.workerCriteria?.required?.skills || []).slice(0, 6)
                  const applying =
                    applyMutation.isPending && String(applyMutation.variables) === String(job._id)
                  const withdrawing =
                    withdrawMutation.isPending
                    && String(withdrawMutation.variables) === String(job._id)
                  const hasApplied = Boolean(job.hasApplied)
                  const canWithdraw = hasApplied && Boolean(job.canWithdraw)
                  const expanded = expandedId === job._id
                  const appliedLabel = formatAppliedAt(job.appliedAt)
                  const longDescription = plainTextLength(job.description || '') > 180

                  return (
                    <li
                      key={job._id}
                      className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-body-md font-medium text-fg-primary">{job.title}</h2>
                            <Badge size="lg" fill="subtle" variant="brand">
                              {job.jobType || 'casual'}
                            </Badge>
                            {hasApplied ? (
                              <Badge
                                size="lg"
                                fill="subtle"
                                variant={statusVariant(job.applicationStatus || 'pending')}
                              >
                                {!job.applicationStatus || job.applicationStatus === 'pending'
                                  ? 'Applied'
                                  : labelOf(job.applicationStatus)}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                            {[location, rate].filter(Boolean).join(' · ') || 'Location TBC'}
                            {typeof job.applicantCount === 'number' && job.applicantCount > 0
                              ? ` · ${job.applicantCount} applicant${job.applicantCount === 1 ? '' : 's'}`
                              : null}
                          </p>
                          {preview ? (
                            <p className={`mt-2 text-body-sm text-fg-secondary ${expanded ? '' : 'line-clamp-2'}`}>
                              {preview}
                            </p>
                          ) : null}
                          {longDescription ? (
                            <button
                              type="button"
                              className="mt-2 inline-flex cursor-pointer items-center gap-1 text-body-sm font-medium text-fg-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => setExpandedId(expanded ? null : job._id)}
                              aria-expanded={expanded}
                            >
                              {expanded ? (
                                <>
                                  Show less
                                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                                </>
                              ) : (
                                <>
                                  Read more
                                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                </>
                              )}
                            </button>
                          ) : null}
                          {skills.length ? (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {skills.map((skill) => (
                                <Badge key={skill} size="lg" fill="subtle" variant="gray">
                                  {skill}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                          {hasApplied && appliedLabel ? (
                            <p className="mt-3 text-body-sm text-fg-secondary">
                              Applied {appliedLabel}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                          {job.matchScore != null ? (
                            <p className="text-body-md font-semibold tabular-nums text-fg-brand">
                              {Math.round(job.matchScore)}% match
                            </p>
                          ) : null}
                          {hasApplied ? (
                            <div className="flex flex-col items-stretch gap-2 sm:items-end">
                              <p className="inline-flex items-center gap-1.5 text-body-sm font-medium text-fg-success">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                Application sent
                              </p>
                              {canWithdraw ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="md"
                                  className="cursor-pointer"
                                  onClick={() => setConfirmAction({ type: 'withdraw', job })}
                                  loading={withdrawing}
                                  disabled={actionPending}
                                >
                                  Withdraw
                                </Button>
                              ) : (
                                <p className="max-w-[12rem] text-right text-body-sm text-fg-secondary">
                                  This application can no longer be withdrawn.
                                </p>
                              )}
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="primary"
                              size="md"
                              className="cursor-pointer"
                              onClick={() => setConfirmAction({ type: 'apply', job })}
                              loading={applying}
                              disabled={actionPending}
                            >
                              Apply
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        </main>
      </div>

      <FormDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && !actionPending) setConfirmAction(null)
        }}
        title={isWithdrawConfirm ? 'Withdraw application?' : 'Apply for this job?'}
        description={
          confirmJob
            ? (isWithdrawConfirm
              ? `Remove your application for “${confirmJob.title}”. You can apply again later while the role is still open.`
              : `Submit your application for “${confirmJob.title}”. The client will see your profile and match score.`)
            : undefined
        }
        onClose={() => {
          if (!actionPending) setConfirmAction(null)
        }}
        closeDisabled={actionPending}
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={actionPending}
              onClick={() => setConfirmAction(null)}
            >
              Keep {isWithdrawConfirm ? 'application' : 'browsing'}
            </Button>
            <Button
              type="button"
              variant="primary"
              destructive={isWithdrawConfirm}
              size="lg"
              className="cursor-pointer"
              loading={actionPending}
              onClick={handleConfirmAction}
            >
              {isWithdrawConfirm ? 'Withdraw application' : 'Submit application'}
            </Button>
          </div>
        }
      />
    </>
  )
}

export default AvailableJobs
