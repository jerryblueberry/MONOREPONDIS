import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useInView } from 'react-intersection-observer'
import toast from 'react-hot-toast'
import { Loader2, RefreshCw, Search, Users } from 'lucide-react'
import ClientPage from '../../../components/ClientComponents/ClientPage'
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb'
import { Badge } from '../../../components/ui/badge'
import { Button } from '../../../components/ui/button/button'
import { Input } from '../../../components/ui/input/input'
import { FormDialog, FormDrawer } from '../../../components/ui/dialog'
import { StatusBanner } from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives'
import {
  filterSelectClass,
  labelOf,
  statusVariant,
} from '../../../components/admin/RecordCard'
import {
  MATCHING_SORT_OPTIONS,
  relevanceBadgeVariant,
  useMatchingWorkersInfinite,
} from '../../../hooks/useMatchingWorkers'
import {
  cancelJob,
  createJob,
  fillJob,
  listMyJobs,
  publishJob,
  fetchJobMatches,
  listJobApplicants,
  updateJobApplicant,
} from '../../../api/jobs'
import { useClientProfile } from '../../../stores/clientStores'
import { formatApiError } from '../../../utils/errorFormatter'
import RichTextField, { plainTextLength } from '../../../components/ui/rich-text/RichTextField'

const PANEL = 'rounded-sm border border-border-default bg-bg-elevated p-5 sm:p-6'

const JOB_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'draft', label: 'Draft' },
  { id: 'filled', label: 'Filled' },
  { id: 'cancelled', label: 'Cancelled' },
]

const formatAppliedAt = (value) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

const jobStatusVariant = (status) => {
  const key = String(status || '').toLowerCase()
  if (key === 'open') return 'success'
  if (key === 'filled') return 'brand'
  if (key === 'cancelled') return 'error'
  if (key === 'draft') return 'warning'
  return statusVariant(status)
}

/**
 * Client Job Requests — post/manage jobs, review applicants, browse talent pool.
 */
const ClientWorkforceRequests = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const profile = useClientProfile()
  const prefs = profile?.preferences || {}

  const [jobFilter, setJobFilter] = useState('all')
  const [showTalentFilters, setShowTalentFilters] = useState(true)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [location, setLocation] = useState(prefs.preferredRegions?.[0] || '')
  const [debouncedLocation, setDebouncedLocation] = useState(prefs.preferredRegions?.[0] || '')
  const [maxRate, setMaxRate] = useState('')
  const [requireNdis, setRequireNdis] = useState(true)
  const [sortBy, setSortBy] = useState('relevance')

  const [selectedJobId, setSelectedJobId] = useState(null)
  const [applicantsJob, setApplicantsJob] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null)
  const [postOpen, setPostOpen] = useState(false)
  const [postForm, setPostForm] = useState({
    title: '',
    description: '',
    suburb: '',
    state: '',
  })

  useEffect(() => {
    document.title = 'Job Requests | Client'
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedLocation(location.trim()), 300)
    return () => clearTimeout(timer)
  }, [location])

  useEffect(() => {
    if (prefs.preferredRegions?.[0] && !location) {
      setLocation(prefs.preferredRegions[0])
    }
  }, [prefs.preferredRegions, location])

  const {
    workers,
    pagination: workersPagination,
    sortOptions,
    totalResults,
    isLoading: workersLoading,
    isError: workersError,
    error: workersErr,
    refetch: refetchWorkers,
    isFetching: workersFetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    verifiedBlocked,
  } = useMatchingWorkersInfinite({
    search: debouncedSearch,
    location: debouncedLocation,
    maxHourlyRate: maxRate,
    skills: (prefs.supportCategories || []).join(','),
    requireNdisScreening: requireNdis,
    sortBy,
    limit: 20,
  })

  const { ref: talentLoadMoreRef, inView: talentInView } = useInView({
    rootMargin: '120px',
    threshold: 0,
  })

  useEffect(() => {
    if (!talentInView || !hasNextPage || isFetchingNextPage) return
    fetchNextPage()
  }, [talentInView, hasNextPage, isFetchingNextPage, fetchNextPage])

  const {
    data: jobsRes,
    isLoading: jobsLoading,
    isFetching: jobsFetching,
    refetch: refetchJobs,
  } = useQuery({
    queryKey: ['client-my-jobs'],
    queryFn: listMyJobs,
  })

  const createMutation = useMutation({
    mutationFn: createJob,
    onSuccess: (res) => {
      toast.success('Job draft created. Publish it when you are ready.')
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] })
      if (res?.data?._id) setSelectedJobId(res.data._id)
      setPostOpen(false)
      setPostForm({ title: '', description: '', suburb: '', state: '' })
    },
    onError: (err) => toast.error(formatApiError(err) || 'Could not create job'),
  })

  const publishMutation = useMutation({
    mutationFn: publishJob,
    onSuccess: () => {
      toast.success('Job published — workers can now apply')
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] })
      setConfirmAction(null)
    },
    onError: (err) => toast.error(formatApiError(err) || 'Could not publish'),
  })

  const cancelMutation = useMutation({
    mutationFn: cancelJob,
    onSuccess: () => {
      toast.success('Job cancelled')
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] })
      setConfirmAction(null)
      if (applicantsJob?._id === confirmAction?.jobId) setApplicantsJob(null)
    },
    onError: (err) => toast.error(formatApiError(err) || 'Could not cancel job'),
  })

  const fillMutation = useMutation({
    mutationFn: (jobId) => fillJob(jobId),
    onSuccess: () => {
      toast.success('Job marked filled')
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] })
      setConfirmAction(null)
    },
    onError: (err) => toast.error(formatApiError(err) || 'Could not mark job filled'),
  })

  const { data: jobMatchesRes, isFetching: matchesFetching } = useQuery({
    queryKey: ['job-matches', selectedJobId],
    queryFn: () => fetchJobMatches(selectedJobId),
    enabled: Boolean(selectedJobId),
  })

  const {
    data: applicantsRes,
    isFetching: applicantsFetching,
  } = useQuery({
    queryKey: ['job-applicants', applicantsJob?._id],
    queryFn: () => listJobApplicants(applicantsJob._id),
    enabled: Boolean(applicantsJob?._id),
  })

  const applicantMutation = useMutation({
    mutationFn: ({ jobId, workerUserId, status }) =>
      updateJobApplicant(jobId, workerUserId, { status }),
    onSuccess: (_data, vars) => {
      const labels = {
        shortlisted: 'Applicant shortlisted',
        rejected: 'Applicant rejected',
        hired: 'Worker hired — job marked filled',
      }
      toast.success(labels[vars.status] || `Applicant ${vars.status}`)
      queryClient.invalidateQueries({ queryKey: ['job-applicants', vars.jobId] })
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] })
      setConfirmAction(null)
    },
    onError: (err) => toast.error(formatApiError(err) || 'Could not update applicant'),
  })

  const jobs = useMemo(
    () => (Array.isArray(jobsRes?.data) ? jobsRes.data : []),
    [jobsRes?.data],
  )

  const talentSortOptions = sortOptions?.length ? sortOptions : MATCHING_SORT_OPTIONS

  const applicants = useMemo(
    () => (Array.isArray(applicantsRes?.data?.applicants) ? applicantsRes.data.applicants : []),
    [applicantsRes?.data?.applicants],
  )

  const jobCounts = useMemo(() => {
    const counts = { all: jobs.length, open: 0, draft: 0, filled: 0, cancelled: 0 }
    jobs.forEach((job) => {
      const key = String(job.status || '').toLowerCase()
      if (counts[key] != null) counts[key] += 1
    })
    return counts
  }, [jobs])

  const visibleJobs = useMemo(() => {
    if (jobFilter === 'all') return jobs
    return jobs.filter((job) => String(job.status || '').toLowerCase() === jobFilter)
  }, [jobs, jobFilter])

  const actionPending =
    publishMutation.isPending
    || cancelMutation.isPending
    || fillMutation.isPending
    || applicantMutation.isPending
    || createMutation.isPending

  const resetTalentFilters = () => {
    const nextLocation = prefs.preferredRegions?.[0] || ''
    setSearch('')
    setDebouncedSearch('')
    setLocation(nextLocation)
    setDebouncedLocation(nextLocation)
    setMaxRate('')
    setRequireNdis(true)
    setSortBy('relevance')
  }

  const openPostDrawer = () => {
    setPostForm({
      title: '',
      description: 'Looking for a qualified support worker matched to our care preferences.',
      suburb: prefs.preferredRegions?.[0] || profile?.address?.suburb || '',
      state: profile?.address?.state || 'VIC',
    })
    setPostOpen(true)
  }

  const handleCreateJob = () => {
    if (!postForm.title.trim() || plainTextLength(postForm.description || '') < 1) {
      toast.error('Title and description are required')
      return
    }
    if (!postForm.suburb.trim() || !postForm.state.trim()) {
      toast.error('Suburb and state are required')
      return
    }
    createMutation.mutate({
      title: postForm.title.trim(),
      description: postForm.description.trim(),
      location: {
        suburb: postForm.suburb.trim(),
        state: postForm.state.trim().toUpperCase(),
      },
      supportDetails: {
        categories: prefs.supportCategories || ['core_supports'],
        serviceRegions: prefs.preferredRegions || [postForm.suburb.trim()],
      },
      workerCriteria: {
        required: {
          skills: prefs.supportCategories || ['Personal Care'],
          backgroundCheck: { required: true, type: 'ndis_screening' },
        },
      },
    })
  }

  const handleConfirm = () => {
    if (!confirmAction) return
    const { type, jobId, workerUserId } = confirmAction
    if (type === 'publish') publishMutation.mutate(jobId)
    else if (type === 'cancel') cancelMutation.mutate(jobId)
    else if (type === 'fill') fillMutation.mutate(jobId)
    else if (type === 'shortlist' || type === 'reject' || type === 'hire') {
      applicantMutation.mutate({ jobId, workerUserId, status: type === 'hire' ? 'hired' : type === 'reject' ? 'rejected' : 'shortlisted' })
    }
  }

  const confirmCopy = useMemo(() => {
    if (!confirmAction) return { title: '', description: '', confirmLabel: 'Confirm', destructive: false }
    const jobTitle = confirmAction.jobTitle || 'this job'
    const workerName = confirmAction.workerName || 'this worker'
    switch (confirmAction.type) {
      case 'publish':
        return {
          title: 'Publish this job?',
          description: `“${jobTitle}” will appear on Available Jobs for matched workers.`,
          confirmLabel: 'Publish',
          destructive: false,
        }
      case 'cancel':
        return {
          title: 'Cancel this job?',
          description: `“${jobTitle}” will close and workers will no longer be able to apply.`,
          confirmLabel: 'Cancel job',
          destructive: true,
        }
      case 'fill':
        return {
          title: 'Mark job filled?',
          description: `“${jobTitle}” will close as filled without hiring from this applicants list.`,
          confirmLabel: 'Mark filled',
          destructive: false,
        }
      case 'shortlist':
        return {
          title: 'Shortlist applicant?',
          description: `${workerName} will be marked shortlisted for “${jobTitle}”.`,
          confirmLabel: 'Shortlist',
          destructive: false,
        }
      case 'reject':
        return {
          title: 'Reject applicant?',
          description: `${workerName} will be rejected for “${jobTitle}”.`,
          confirmLabel: 'Reject',
          destructive: true,
        }
      case 'hire':
        return {
          title: 'Hire this worker?',
          description: `${workerName} will be hired for “${jobTitle}” and the job will be marked filled.`,
          confirmLabel: 'Hire',
          destructive: false,
        }
      default:
        return { title: 'Confirm', description: '', confirmLabel: 'Confirm', destructive: false }
    }
  }, [confirmAction])

  const refreshAll = () => {
    refetchJobs()
    refetchWorkers()
  }

  return (
    <ClientPage>
      <ClientBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
          { label: 'Workforce' },
          { label: 'Job Requests' },
        ]}
      />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-display-xs font-semibold text-fg-primary">Job Requests</h1>
          <p className="mt-2 text-body-sm text-fg-secondary">
            Post roles, review applications from workers, and browse the talent pool using your care preferences.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            onClick={refreshAll}
            disabled={jobsFetching || workersFetching}
            aria-label="Refresh job requests"
          >
            <RefreshCw
              className={`size-4 ${(jobsFetching || workersFetching) ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            className="cursor-pointer"
            onClick={openPostDrawer}
          >
            Post a job
          </Button>
        </div>
      </header>

      {verifiedBlocked ? (
        <StatusBanner variant="warning" title="Verification required">
          Complete client verification before browsing the talent pool.
        </StatusBanner>
      ) : null}

      <section className={PANEL} aria-labelledby="job-requests-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="job-requests-heading" className="text-body-md font-semibold text-fg-primary">
              Your job requests
            </h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              <span className="tabular-nums font-medium text-fg-primary">{jobs.length}</span>
              {' '}total
              {jobCounts.open > 0 ? (
                <>
                  {' · '}
                  <span className="tabular-nums font-medium text-fg-success">{jobCounts.open}</span>
                  {' '}open
                </>
              ) : null}
            </p>
          </div>
        </div>

        {jobs.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter jobs by status">
            {JOB_FILTERS.map((item) => {
              const selected = jobFilter === item.id
              const count = jobCounts[item.id] ?? 0
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setJobFilter(item.id)}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-sm border px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                    selected
                      ? 'border-border-brand bg-bg-brand-subtle font-medium text-fg-brand'
                      : 'border-border-default bg-bg-secondary text-fg-secondary hover:border-border-strong hover:text-fg-primary'
                  }`}
                >
                  {item.label}
                  <span className="tabular-nums text-fg-tertiary">{count}</span>
                </button>
              )
            })}
          </div>
        ) : null}

        {jobsLoading ? (
          <div className="mt-5 flex items-center gap-2 text-body-sm text-fg-secondary">
            <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
            Loading jobs…
          </div>
        ) : null}

        {!jobsLoading && jobs.length === 0 ? (
          <div className="mt-5">
            <p className="text-body-md font-medium text-fg-primary">No job requests yet</p>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Post a role to start receiving applications from matched support workers.
            </p>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="mt-3 cursor-pointer"
              onClick={openPostDrawer}
            >
              Post a job
            </Button>
          </div>
        ) : null}

        {!jobsLoading && jobs.length > 0 && visibleJobs.length === 0 ? (
          <p className="mt-5 text-body-sm text-fg-secondary">
            No jobs in this filter. Try another status.
          </p>
        ) : null}

        {!jobsLoading && visibleJobs.length > 0 ? (
          <ul className="mt-5 divide-y divide-border-default border-t border-border-default">
            {visibleJobs.map((job) => {
              const applicantCount = Array.isArray(job.applicants) ? job.applicants.length : 0
              const place = [job.location?.suburb, job.location?.state].filter(Boolean).join(', ')
              const isSelectedMatches = selectedJobId === job._id

              return (
                <li key={job._id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-body-md font-medium text-fg-primary">{job.title}</p>
                      <Badge size="lg" fill="subtle" variant={jobStatusVariant(job.status)} className="capitalize">
                        {labelOf(job.status)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-body-sm text-fg-secondary">
                      {place || 'Location TBC'}
                      {applicantCount > 0 ? (
                        <span className="tabular-nums">
                          {' · '}
                          {applicantCount} applicant{applicantCount === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </p>
                    {isSelectedMatches && jobMatchesRes?.data ? (
                      <p className="mt-2 text-body-sm text-fg-secondary">
                        {matchesFetching
                          ? 'Loading matches…'
                          : `${jobMatchesRes.data.count ?? jobMatchesRes.data.workers?.length ?? 0} workers matched for this job.`}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {job.status === 'draft' ? (
                      <Button
                        type="button"
                        size="md"
                        variant="primary"
                        className="cursor-pointer"
                        onClick={() => setConfirmAction({
                          type: 'publish',
                          jobId: job._id,
                          jobTitle: job.title,
                        })}
                        disabled={actionPending}
                      >
                        Publish
                      </Button>
                    ) : null}
                    {job.status === 'open' ? (
                      <>
                        <Button
                          type="button"
                          size="md"
                          variant="secondary"
                          className="cursor-pointer"
                          onClick={() => setConfirmAction({
                            type: 'fill',
                            jobId: job._id,
                            jobTitle: job.title,
                          })}
                          disabled={actionPending}
                        >
                          Mark filled
                        </Button>
                        <Button
                          type="button"
                          size="md"
                          variant="secondary"
                          className="cursor-pointer"
                          onClick={() => setConfirmAction({
                            type: 'cancel',
                            jobId: job._id,
                            jobTitle: job.title,
                          })}
                          disabled={actionPending}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      size="md"
                      variant="secondary"
                      className="cursor-pointer"
                      onClick={() => setSelectedJobId(isSelectedMatches ? null : job._id)}
                    >
                      {isSelectedMatches ? 'Hide matches' : 'Matches'}
                    </Button>
                    <Button
                      type="button"
                      size="md"
                      variant="secondary"
                      className="cursor-pointer"
                      leadingIcon={<Users aria-hidden="true" />}
                      onClick={() => setApplicantsJob(job)}
                    >
                      Applicants
                      {applicantCount > 0 ? (
                        <span className="tabular-nums"> ({applicantCount})</span>
                      ) : null}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>

      <section className={PANEL} aria-labelledby="talent-pool-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="talent-pool-heading" className="text-body-md font-semibold text-fg-primary">
              Talent pool
            </h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Ranked workers from matching preferences. Invite via a published job request.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="lg" fill="subtle" variant="brand" className="tabular-nums">
              {totalResults} result{totalResults === 1 ? '' : 's'}
            </Badge>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              onClick={() => setShowTalentFilters((value) => !value)}
            >
              {showTalentFilters ? 'Hide filters' : 'Show filters'}
            </Button>
          </div>
        </div>

        {showTalentFilters ? (
          <div className="mt-4 rounded-sm border border-border-default bg-bg-primary p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end">
              <label className="min-w-0 flex-1 basis-[12rem]">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Search</span>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                  <Input
                    size="md"
                    className="bg-bg-secondary pl-9 focus-within:bg-bg-primary"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Skills, name, suburb"
                  />
                </div>
              </label>
              <label className="min-w-0 flex-1 basis-[10rem]">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Location</span>
                <Input
                  size="md"
                  className="bg-bg-secondary focus-within:bg-bg-primary"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Suburb"
                />
              </label>
              <label className="min-w-0 flex-1 basis-[8rem]">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Max rate</span>
                <Input
                  size="md"
                  type="number"
                  min={20}
                  max={100}
                  className="bg-bg-secondary focus-within:bg-bg-primary"
                  value={maxRate}
                  onChange={(event) => setMaxRate(event.target.value)}
                  placeholder="e.g. 55"
                />
              </label>
              <label className="min-w-0 flex-1 basis-[10rem]">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Sort by</span>
                <select
                  className={filterSelectClass}
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                >
                  {talentSortOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-0 flex-1 basis-[12rem]">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">NDIS screening</span>
                <select
                  className={filterSelectClass}
                  value={requireNdis ? 'yes' : 'no'}
                  onChange={(event) => setRequireNdis(event.target.value === 'yes')}
                >
                  <option value="yes">Required</option>
                  <option value="no">Any</option>
                </select>
              </label>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="h-10 cursor-pointer"
                onClick={resetTalentFilters}
              >
                Reset
              </Button>
            </div>
          </div>
        ) : null}

        {workersLoading ? (
          <div className="mt-5 flex items-center gap-2 text-body-sm text-fg-secondary">
            <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
            Loading workers…
          </div>
        ) : null}

        {workersError && !verifiedBlocked ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">
            {formatApiError(workersErr) || 'Could not load workers.'}
          </p>
        ) : null}

        {!workersLoading && workers.length === 0 && !verifiedBlocked ? (
          <p className="mt-4 text-body-sm text-fg-secondary">
            No workers match these filters yet. Try widening location or rate.
          </p>
        ) : null}

        {!workersLoading && workers.length > 0 ? (
          <>
            <ul className="mt-5 divide-y divide-border-default border-t border-border-default">
              {workers.map((worker) => {
                const name = [
                  worker.user?.firstName || worker.firstName,
                  worker.user?.lastName || worker.lastName,
                ].filter(Boolean).join(' ') || 'Support worker'

                return (
                  <li
                    key={worker._id}
                    className="flex flex-wrap items-start justify-between gap-3 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-body-md font-medium text-fg-primary">{name}</p>
                        {worker.relevanceLabel ? (
                          <Badge
                            size="lg"
                            fill="subtle"
                            variant={relevanceBadgeVariant(worker.relevanceLabel)}
                          >
                            {worker.relevanceLabel}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                        {worker.availability?.suburb || '—'}
                        {worker.expectedHourlyRate != null
                          ? ` · $${worker.expectedHourlyRate}/hr`
                          : ''}
                      </p>
                      {(worker.skillTags || []).length ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {worker.skillTags.slice(0, 5).map((tag) => (
                            <Badge key={tag} size="lg" fill="subtle" variant="gray">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                      {worker.screening ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {worker.screening.hasNdisScreening ? (
                            <Badge size="lg" fill="subtle" variant="success">NDIS screening</Badge>
                          ) : null}
                          {worker.screening.hasPoliceCheck ? (
                            <Badge size="lg" fill="subtle" variant="success">Police check</Badge>
                          ) : null}
                          {worker.screening.hasWwcc ? (
                            <Badge size="lg" fill="subtle" variant="success">WWCC</Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="text-right">
                      {worker.matchScore != null ? (
                        <p className="text-body-md font-semibold tabular-nums text-fg-brand">
                          {Math.round(worker.matchScore)}% match
                        </p>
                      ) : null}
                      {worker.matchabilityScore != null ? (
                        <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                          Readiness {worker.matchabilityScore}
                        </p>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
            {hasNextPage ? (
              <div
                ref={talentLoadMoreRef}
                className="mt-4 flex items-center justify-center gap-2 py-3 text-body-sm text-fg-secondary"
              >
                {isFetchingNextPage ? (
                  <>
                    <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
                    Loading more workers…
                  </>
                ) : (
                  'Scroll for more'
                )}
              </div>
            ) : workersPagination?.totalPages > 1 ? (
              <p className="mt-4 text-center text-body-sm text-fg-tertiary">
                Showing all {workers.length} loaded workers
              </p>
            ) : null}
          </>
        ) : null}
      </section>

      <FormDrawer
        open={Boolean(applicantsJob)}
        onOpenChange={(open) => {
          if (!open) setApplicantsJob(null)
        }}
        title="Applicants"
        description={
          applicantsJob
            ? `Review workers who applied for “${applicantsJob.title}”.`
            : undefined
        }
        onClose={() => setApplicantsJob(null)}
        footer={
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full cursor-pointer sm:ml-auto sm:w-auto"
            onClick={() => setApplicantsJob(null)}
          >
            Close
          </Button>
        }
      >
        {applicantsFetching && applicants.length === 0 ? (
          <div className="flex items-center gap-2 text-body-sm text-fg-secondary">
            <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
            Loading applicants…
          </div>
        ) : null}

        {!applicantsFetching && applicants.length === 0 ? (
          <p className="text-body-sm text-fg-secondary">
            No applications yet for this job. Publish the role and wait for workers to apply from Available Jobs.
          </p>
        ) : null}

        {applicants.length > 0 ? (
          <ul className="divide-y divide-border-default border-t border-border-default">
            {applicants.map((applicant) => {
              const name = [applicant.worker?.firstName, applicant.worker?.lastName]
                .filter(Boolean)
                .join(' ') || 'Worker'
              const uid = applicant.workerUserId || applicant.worker?._id || applicant.worker
              const appliedLabel = formatAppliedAt(applicant.appliedAt)
              const canAct = applicant.status === 'pending' || applicant.status === 'shortlisted'

              return (
                <li key={`${uid}-${applicant.appliedAt}`} className="flex flex-col gap-3 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-body-md font-medium text-fg-primary">{name}</p>
                      <p className="mt-1 text-body-sm text-fg-secondary">
                        {applicant.workerProfile?.suburb || '—'}
                        {applicant.matchScore != null
                          ? ` · ${Math.round(applicant.matchScore)}% fit`
                          : ''}
                        {appliedLabel ? ` · Applied ${appliedLabel}` : ''}
                      </p>
                    </div>
                    <Badge
                      size="lg"
                      fill="subtle"
                      variant={statusVariant(applicant.status)}
                      className="capitalize"
                    >
                      {labelOf(applicant.status)}
                    </Badge>
                  </div>
                  {canAct ? (
                    <div className="flex flex-wrap gap-2">
                      {applicant.status === 'pending' ? (
                        <Button
                          type="button"
                          size="md"
                          variant="secondary"
                          className="cursor-pointer"
                          disabled={actionPending}
                          onClick={() => setConfirmAction({
                            type: 'shortlist',
                            jobId: applicantsJob._id,
                            jobTitle: applicantsJob.title,
                            workerUserId: uid,
                            workerName: name,
                          })}
                        >
                          Shortlist
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="md"
                        variant="secondary"
                        className="cursor-pointer"
                        disabled={actionPending}
                        onClick={() => setConfirmAction({
                          type: 'reject',
                          jobId: applicantsJob._id,
                          jobTitle: applicantsJob.title,
                          workerUserId: uid,
                          workerName: name,
                        })}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="md"
                        variant="primary"
                        className="cursor-pointer"
                        disabled={actionPending}
                        onClick={() => setConfirmAction({
                          type: 'hire',
                          jobId: applicantsJob._id,
                          jobTitle: applicantsJob.title,
                          workerUserId: uid,
                          workerName: name,
                        })}
                      >
                        Hire
                      </Button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : null}
      </FormDrawer>

      <FormDrawer
        open={postOpen}
        onOpenChange={(open) => {
          if (!open && !createMutation.isPending) setPostOpen(false)
        }}
        title="Post a job"
        description="Create a draft job request. Publish it when the details are ready for workers."
        onClose={() => {
          if (!createMutation.isPending) setPostOpen(false)
        }}
        closeDisabled={createMutation.isPending}
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={createMutation.isPending}
              onClick={() => setPostOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="cursor-pointer"
              loading={createMutation.isPending}
              onClick={handleCreateJob}
            >
              Create draft
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="min-w-0">
            <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
              Title <span className="text-fg-error" aria-hidden="true">*</span>
            </span>
            <Input
              size="md"
              className="bg-bg-secondary focus-within:bg-bg-primary"
              value={postForm.title}
              onChange={(event) => setPostForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="e.g. Weekend personal care – Carlton"
              required
            />
          </label>
          <div className="min-w-0">
            <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
              Description <span className="text-fg-error" aria-hidden="true">*</span>
            </span>
            <RichTextField
              value={postForm.description}
              onChange={(value) => setPostForm((prev) => ({ ...prev, description: value }))}
              placeholder="What support do you need?"
              aria-label="Job description"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="min-w-0">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
                Suburb <span className="text-fg-error" aria-hidden="true">*</span>
              </span>
              <Input
                size="md"
                className="bg-bg-secondary focus-within:bg-bg-primary"
                value={postForm.suburb}
                onChange={(event) => setPostForm((prev) => ({ ...prev, suburb: event.target.value }))}
                placeholder="Suburb"
                required
              />
            </label>
            <label className="min-w-0">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
                State <span className="text-fg-error" aria-hidden="true">*</span>
              </span>
              <Input
                size="md"
                className="bg-bg-secondary focus-within:bg-bg-primary"
                value={postForm.state}
                onChange={(event) => setPostForm((prev) => ({ ...prev, state: event.target.value }))}
                placeholder="VIC"
                required
              />
            </label>
          </div>
        </div>
      </FormDrawer>

      <FormDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open && !actionPending) setConfirmAction(null)
        }}
        title={confirmCopy.title}
        description={confirmCopy.description}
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
              Keep as is
            </Button>
            <Button
              type="button"
              variant="primary"
              destructive={confirmCopy.destructive}
              size="lg"
              className="cursor-pointer"
              loading={actionPending}
              onClick={handleConfirm}
            >
              {confirmCopy.confirmLabel}
            </Button>
          </div>
        }
      />
    </ClientPage>
  )
}

export default ClientWorkforceRequests
