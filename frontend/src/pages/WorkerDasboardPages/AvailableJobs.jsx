import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, RefreshCw } from 'lucide-react';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button/button';
import { StatusBanner } from '../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { applyToJob, fetchAvailableJobs } from '../../api/jobs';

/**
 * Worker Available Jobs — scored open jobs from matchIndex.
 */
const AvailableJobs = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    document.title = 'Available jobs';
  }, []);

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
  });

  const applyMutation = useMutation({
    mutationFn: applyToJob,
    onSuccess: () => {
      toast.success('Application submitted');
      queryClient.invalidateQueries({ queryKey: ['available-jobs'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not apply');
    },
  });

  const jobs = data?.data || [];
  const meta = data?.meta || {};
  const screeningBlocked = error?.response?.data?.code === 'SCREENING_EXPIRED';

  return (
    <div className="flex min-h-dvh flex-col bg-bg-secondary">
      <WorkerNavbar />
      <div className="flex min-h-0 flex-1">
        <DashboardSidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-display-xs font-semibold text-fg-primary">Available jobs</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Open roles ranked for your skills, location, and screening status.
              </p>
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </header>

          {meta.matchabilityScore != null ? (
            <div className="mb-4">
              <StatusBanner variant="info" title="Match readiness">
                Your profile matchability score is {meta.matchabilityScore}/100.
                {meta.screening?.hasNdisScreening
                  ? ' NDIS screening on file.'
                  : ' Add NDIS worker screening to unlock more roles.'}
              </StatusBanner>
            </div>
          ) : null}

          {screeningBlocked ? (
            <StatusBanner variant="warning" title="Screening expired">
              {error?.response?.data?.message ||
                'Update your certifications before browsing jobs.'}
            </StatusBanner>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 text-body-sm text-fg-secondary">
              <Loader2 className="size-5 animate-spin text-fg-brand" />
              Loading jobs…
            </div>
          ) : null}

          {isError && !screeningBlocked ? (
            <p className="text-body-sm text-fg-error" role="alert">
              {error?.response?.data?.message || 'Could not load jobs.'}
            </p>
          ) : null}

          {!isLoading && !screeningBlocked && jobs.length === 0 ? (
            <p className="text-body-sm text-fg-secondary">
              No open jobs right now. Check back soon or keep your availability up to date.
            </p>
          ) : null}

          <ul className="flex flex-col gap-3">
            {jobs.map((job) => (
              <li
                key={job._id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-body-md font-semibold text-fg-primary">{job.title}</h2>
                    <Badge size="lg" fill="subtle" variant="brand">
                      {job.jobType || 'casual'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-body-sm text-fg-secondary">
                    {job.location?.suburb}, {job.location?.state}
                    {job.hourlyRate?.min != null
                      ? ` · $${job.hourlyRate.min}–$${job.hourlyRate.max}/hr`
                      : ''}
                  </p>
                  <p className="mt-2 line-clamp-2 text-body-sm text-fg-secondary">
                    {job.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(job.workerCriteria?.required?.skills || []).slice(0, 6).map((s) => (
                      <Badge key={s} size="lg" fill="subtle" variant="gray">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {job.matchScore != null ? (
                    <p className="text-body-md font-semibold tabular-nums text-fg-brand">
                      {Math.round(job.matchScore)}% match
                    </p>
                  ) : null}
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => applyMutation.mutate(job._id)}
                    loading={applyMutation.isPending}
                  >
                    Apply
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </main>
      </div>
    </div>
  );
};

export default AvailableJobs;
