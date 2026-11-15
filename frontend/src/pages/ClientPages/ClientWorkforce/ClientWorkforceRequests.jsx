import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import ClientSidebar from '../../../components/ClientComponents/ClientSidebar/ClientSidebar';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { Input } from '../../../components/ui/input/input';
import { StatusBanner } from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { fetchMatchingWorkers } from '../../../api/matching';
import {
  cancelJob,
  createJob,
  fillJob,
  listMyJobs,
  publishJob,
  fetchJobMatches,
} from '../../../api/jobs';
import { useClientProfile } from '../../../stores/clientStores';

/**
 * Talent-pool browse + light job posting for clients.
 * Prefills filters from client preferences when available.
 */
const ClientWorkforceRequests = () => {
  const queryClient = useQueryClient();
  const profile = useClientProfile();
  const prefs = profile?.preferences || {};

  const [search, setSearch] = useState('');
  const [location, setLocation] = useState(prefs.preferredRegions?.[0] || '');
  const [maxRate, setMaxRate] = useState('');
  const [requireNdis, setRequireNdis] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState(null);

  useEffect(() => {
    document.title = 'Workforce | Find workers';
  }, []);

  useEffect(() => {
    if (prefs.preferredRegions?.[0] && !location) {
      setLocation(prefs.preferredRegions[0]);
    }
  }, [prefs.preferredRegions, location]);

  const filterParams = useMemo(
    () => ({
      search: search || undefined,
      location: location || undefined,
      maxHourlyRate: maxRate || undefined,
      skills: (prefs.supportCategories || []).join(',') || undefined,
      requireNdisScreening: requireNdis ? 'true' : undefined,
      sortBy: 'relevance',
      limit: 20,
    }),
    [search, location, maxRate, prefs.supportCategories, requireNdis]
  );

  const {
    data: workersRes,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['client-matching-workers', filterParams],
    queryFn: () => fetchMatchingWorkers(filterParams),
    retry: false,
  });

  const { data: jobsRes } = useQuery({
    queryKey: ['client-my-jobs'],
    queryFn: listMyJobs,
  });

  const createMutation = useMutation({
    mutationFn: createJob,
    onSuccess: (res) => {
      toast.success('Job draft created');
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] });
      if (res?.data?._id) setSelectedJobId(res.data._id);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || err.message || 'Could not create job');
    },
  });

  const publishMutation = useMutation({
    mutationFn: publishJob,
    onSuccess: () => {
      toast.success('Job published');
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not publish');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelJob,
    onSuccess: () => {
      toast.success('Job cancelled');
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not cancel job');
    },
  });

  const fillMutation = useMutation({
    mutationFn: (jobId) => fillJob(jobId),
    onSuccess: () => {
      toast.success('Job marked filled');
      queryClient.invalidateQueries({ queryKey: ['client-my-jobs'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not mark job filled');
    },
  });

  const { data: jobMatchesRes } = useQuery({
    queryKey: ['job-matches', selectedJobId],
    queryFn: () => fetchJobMatches(selectedJobId),
    enabled: Boolean(selectedJobId),
  });

  const workers = workersRes?.data?.workers || workersRes?.data || [];
  const jobs = jobsRes?.data || [];
  const verifiedBlocked =
    error?.response?.status === 403 ||
    String(error?.response?.data?.message || '').toLowerCase().includes('verification');

  const handleQuickPost = () => {
    createMutation.mutate({
      title: 'Support worker needed',
      description:
        'Looking for a qualified support worker matched to our care preferences.',
      supportDetails: {
        categories: prefs.supportCategories || ['core_supports'],
        serviceRegions: prefs.preferredRegions || [],
      },
      workerCriteria: {
        required: {
          skills: prefs.supportCategories || ['Personal Care'],
          backgroundCheck: { required: true, type: 'ndis_screening' },
        },
      },
    });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg-secondary">
      <WorkerNavbar />
      <div className="flex min-h-0 flex-1">
        <ClientSidebar />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-display-xs font-semibold text-fg-primary">Find workers</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Ranked matches from the talent pool using your preferences, skills, location, and screening.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleQuickPost}
                loading={createMutation.isPending}
              >
                Post job from preferences
              </Button>
            </div>
          </header>

          {verifiedBlocked ? (
            <StatusBanner variant="warning" title="Verification required">
              Complete client verification before browsing the talent pool.
            </StatusBanner>
          ) : null}

          <section className="mb-6 rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
            <h2 className="text-body-md font-semibold text-fg-primary">Filters</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="min-w-0">
                <span className="text-body-sm font-medium text-fg-primary">Search</span>
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" />
                  <Input
                    className="pl-9"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Skills, name, suburb"
                  />
                </div>
              </label>
              <label className="min-w-0">
                <span className="text-body-sm font-medium text-fg-primary">Location</span>
                <Input
                  className="mt-1.5"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Suburb"
                />
              </label>
              <label className="min-w-0">
                <span className="text-body-sm font-medium text-fg-primary">Max hourly rate</span>
                <Input
                  className="mt-1.5"
                  type="number"
                  min={20}
                  max={100}
                  value={maxRate}
                  onChange={(e) => setMaxRate(e.target.value)}
                  placeholder="e.g. 55"
                />
              </label>
              <label className="flex items-end gap-2 pb-2">
                <input
                  type="checkbox"
                  checked={requireNdis}
                  onChange={(e) => setRequireNdis(e.target.checked)}
                  className="size-4 accent-[var(--bg-brand)]"
                />
                <span className="text-body-sm text-fg-primary">NDIS screening required</span>
              </label>
            </div>
          </section>

          {jobs.length > 0 ? (
            <section className="mb-6 rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
              <h2 className="text-body-md font-semibold text-fg-primary">Your job requests</h2>
              <ul className="mt-4 flex flex-col gap-3">
                {jobs.map((job) => (
                  <li
                    key={job._id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default pb-3 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-body-md font-medium text-fg-primary">{job.title}</p>
                      <p className="text-body-sm text-fg-secondary">
                        {job.location?.suburb}, {job.location?.state}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        size="lg"
                        fill="subtle"
                        variant={job.status === 'open' ? 'success' : 'gray'}
                      >
                        {job.status}
                      </Badge>
                      {job.status === 'draft' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => publishMutation.mutate(job._id)}
                          loading={publishMutation.isPending}
                        >
                          Publish
                        </Button>
                      ) : null}
                      {job.status === 'open' ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => fillMutation.mutate(job._id)}
                            loading={fillMutation.isPending}
                          >
                            Mark filled
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => cancelMutation.mutate(job._id)}
                            loading={cancelMutation.isPending}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : null}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedJobId(job._id)}
                      >
                        Matches
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              {selectedJobId && jobMatchesRes?.data?.workers ? (
                <p className="mt-3 text-body-sm text-fg-secondary">
                  {jobMatchesRes.data.count} workers matched for selected job.
                </p>
              ) : null}
            </section>
          ) : null}

          <section className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-body-md font-semibold text-fg-primary">Matched workers</h2>
              {isLoading ? (
                <Loader2 className="size-5 animate-spin text-fg-brand" aria-label="Loading" />
              ) : (
                <Badge size="lg" fill="subtle" variant="brand">
                  {Array.isArray(workers) ? workers.length : 0} results
                </Badge>
              )}
            </div>

            {isError && !verifiedBlocked ? (
              <p className="mt-4 text-body-sm text-fg-error" role="alert">
                {error?.response?.data?.message || 'Could not load workers.'}
              </p>
            ) : null}

            {!isLoading && Array.isArray(workers) && workers.length === 0 && !verifiedBlocked ? (
              <p className="mt-4 text-body-sm text-fg-secondary">
                No workers match these filters yet. Try widening location or rate.
              </p>
            ) : null}

            <ul className="mt-4 flex flex-col gap-3">
              {(Array.isArray(workers) ? workers : []).map((w) => {
                const name = [w.user?.firstName || w.firstName, w.user?.lastName || w.lastName]
                  .filter(Boolean)
                  .join(' ') || 'Support worker';
                return (
                  <li
                    key={w._id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-sm border border-border-default px-4 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-body-md font-medium text-fg-primary">{name}</p>
                      <p className="mt-1 text-body-sm text-fg-secondary">
                        {w.availability?.suburb || '—'}
                        {w.expectedHourlyRate != null
                          ? ` · $${w.expectedHourlyRate}/hr`
                          : ''}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(w.skillTags || []).slice(0, 5).map((tag) => (
                          <Badge key={tag} size="lg" fill="subtle" variant="gray">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                      {w.screening ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {w.screening.hasNdisScreening ? (
                            <Badge size="lg" fill="subtle" variant="success">NDIS screening</Badge>
                          ) : null}
                          {w.screening.hasPoliceCheck ? (
                            <Badge size="lg" fill="subtle" variant="success">Police check</Badge>
                          ) : null}
                          {w.screening.hasWwcc ? (
                            <Badge size="lg" fill="subtle" variant="success">WWCC</Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="text-right">
                      {w.matchScore != null ? (
                        <p className="text-body-md font-semibold tabular-nums text-fg-brand">
                          {Math.round(w.matchScore)}% match
                        </p>
                      ) : null}
                      {w.matchabilityScore != null ? (
                        <p className="text-body-sm text-fg-secondary">
                          Readiness {w.matchabilityScore}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </main>
      </div>
    </div>
  );
};

export default ClientWorkforceRequests;
