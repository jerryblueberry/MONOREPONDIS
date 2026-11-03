import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, Home, Search } from 'lucide-react';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../components/adminSidebar/AdminSidebar';
import { Badge } from '../../../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '../../../components/ui/table';
import api from '../../../api/axios';

const selectClass =
  'h-10 appearance-none rounded-sm border border-border-default bg-bg-elevated pl-3 pr-10 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const RESIDENCY = [
  ['Citizen', 'Citizen'],
  ['NZCitizen', 'New Zealand citizen'],
  ['PermanentResident', 'Permanent resident'],
  ['StudentVisa', 'Student visa'],
  ['TemporaryGraduateVisa', 'Temporary graduate visa'],
  ['TSS', 'TSS'],
  ['BridgingVisa', 'Bridging visa'],
  ['WorkingHoliday', 'Working holiday'],
  ['TemporaryVisa', 'Temporary visa'],
  ['Other', 'Other']
];

const verificationVariant = (status) => {
  if (status === 'Fully Verified') return 'success';
  if (status === 'Partially Verified') return 'warning';
  if (status === 'Unverified') return 'error';
  return 'gray';
};

const residencyLabel = (value) => RESIDENCY.find(([key]) => key === value)?.[1] || value || 'Not specified';

const availabilityText = (availability) => {
  if (!availability?.length) return 'Not available';
  const slots = [...new Set(availability.flatMap((day) => day.slots || []))];
  return slots.length ? slots.join(', ') : 'Not available';
};

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const fieldText = (value) => (!value || value === 'N/A' ? '—' : value);

const WorkerManagementDashboard = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const searchFromUrl = params.get('search') || '';
  const skillsFromUrl = params.get('skills') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [skillsInput, setSkillsInput] = useState(skillsFromUrl);

  const page = Math.max(1, Number(params.get('page') || '1') || 1);
  const rowsPerPage = Number(params.get('limit') || '10') || 10;
  const sort = params.get('sort') || '-lastActiveDate';
  const verificationStatus = params.get('verificationStatus') || '';
  const residencyStatus = params.get('residencyStatus') || '';
  const availability = params.get('availability') || '';

  const listQuery = useMemo(() => ({
    page,
    limit: rowsPerPage,
    sort,
    search: searchFromUrl || undefined,
    skillTags: skillsFromUrl || undefined,
    verificationStatus: verificationStatus || undefined,
    residencyStatus: residencyStatus || undefined,
    availability: availability || undefined,
  }), [availability, page, residencyStatus, rowsPerPage, searchFromUrl, skillsFromUrl, sort, verificationStatus]);

  const {
    data,
    isLoading,
    isFetching,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: ['admin-workers', listQuery],
    queryFn: async () => {
      const response = await api.get('/admin/workers', { params: listQuery });
      return response.data;
    },
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    placeholderData: (previous) => previous,
  });

  const workers = data?.data?.workers || [];
  const totalWorkers = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const loading = isLoading && !data;
  const error = queryError
    ? (queryError.response?.data?.message || 'Workers could not be loaded. Try again.')
    : null;

  useEffect(() => {
    document.title = 'Workers | Admin';
  }, []);

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    setSkillsInput(skillsFromUrl);
  }, [skillsFromUrl]);

  useEffect(() => {
    const handle = setTimeout(() => {
      const search = searchInput.trim();
      const skills = skillsInput.trim();
      if (search === searchFromUrl && skills === skillsFromUrl) return;
      const next = new URLSearchParams(params);
      if (search) next.set('search', search);
      else next.delete('search');
      if (skills) next.set('skills', skills);
      else next.delete('skills');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, skillsInput, searchFromUrl, skillsFromUrl, params, setParams]);

  const setFilter = (key, value, defaultValue = '') => {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setParams(next);
  };

  const goToPage = (nextPage) => {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  };

  const resetFilters = () => {
    setSearchInput('');
    setSkillsInput('');
    setParams(new URLSearchParams());
  };

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <AdminSidebar navigate={navigate} />
        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] flex-col overflow-hidden px-4 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out min-[769px]:pt-[94px] min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-6">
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
                  <li className="font-medium text-fg-primary">Workers</li>
                </ol>
              </nav>

              <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-display-xs font-semibold text-fg-primary">Workers</h1>
                  <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
                    Manage and monitor all registered workers.
                  </p>
                </div>
                <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                  {loading
                    ? ' '
                    : `${totalWorkers} worker${totalWorkers === 1 ? '' : 's'}${isFetching && !loading ? ' · updating' : ''}`}
                </p>
              </header>

              <form
                className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(event) => event.preventDefault()}
              >
                <label className="relative sm:col-span-2">
                  <span className="sr-only">Search workers</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                  <input
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search name, email, or skills"
                    className="h-10 w-full rounded-sm border border-border-default bg-bg-elevated pl-9 pr-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  />
                </label>
                <label className="relative block">
                  <span className="sr-only">Skills</span>
                  <input
                    value={skillsInput}
                    onChange={(event) => setSkillsInput(event.target.value)}
                    placeholder="Skills, separated by commas"
                    className="h-10 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  />
                </label>
                <FilterSelect label="Verification" value={verificationStatus} onChange={(value) => setFilter('verificationStatus', value)}>
                  <option value="">Verification</option>
                  <option value="Fully Verified">Fully verified</option>
                  <option value="Partially Verified">Partially verified</option>
                  <option value="Unverified">Unverified</option>
                </FilterSelect>
                <FilterSelect label="Residency" value={residencyStatus} onChange={(value) => setFilter('residencyStatus', value)}>
                  <option value="">Residency</option>
                  {RESIDENCY.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </FilterSelect>
                <FilterSelect label="Availability" value={availability} onChange={(value) => setFilter('availability', value)}>
                  <option value="">Availability</option>
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="night">Night</option>
                </FilterSelect>
                <FilterSelect label="Sort" value={sort} onChange={(value) => setFilter('sort', value, '-lastActiveDate')}>
                  <option value="-lastActiveDate">Last active</option>
                  <option value="firstName">Name</option>
                  <option value="verificationStatus.overall">Verification</option>
                  <option value="-expectedHourlyRate">Hourly rate</option>
                </FilterSelect>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-10 cursor-pointer rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  Reset
                </button>
              </form>
            </div>

            {error ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Workers could not be loaded</p>
                <p className="mt-1 text-body-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  Try again
                </button>
              </div>
            ) : (
              <Table
                aria-label="Workers"
                className="min-w-[1400px]"
                containerClassName="min-h-0 flex-1"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <label className="relative flex items-center gap-3 text-body-sm text-fg-secondary">
                      Rows
                      <span className="relative">
                        <select
                          className={`${selectClass} min-w-[5.5rem] cursor-pointer`}
                          value={String(rowsPerPage)}
                          onChange={(event) => setFilter('limit', event.target.value, '10')}
                        >
                          <option value="10">10</option>
                          <option value="25">25</option>
                          <option value="50">50</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(page - 1)}
                        disabled={page <= 1}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                      <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                        Page {page} of {totalPages || 1}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(page + 1)}
                        disabled={page >= totalPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                }
              >
                <TableHeader>
                  <TableRow>
                    {['Name', 'Email', 'Phone', 'Skills', 'Residency', 'Hourly rate', 'Verification', 'Availability', 'Last active'].map((heading) => (
                      <TableHead key={heading}>{heading}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading &&
                    Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={9}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))}
                  {!loading && workers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center text-fg-secondary">
                        No workers match these filters.
                      </TableCell>
                    </TableRow>
                  )}
                  {!loading &&
                    workers.map((worker) => {
                      const available = availabilityText(worker.availability);
                      const skills = worker.skills || [];
                      return (
                        <TableRow key={worker.id}>
                          <TableCell>
                            <button
                              type="button"
                              className="cursor-pointer whitespace-nowrap text-left font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => navigate(`/worker-details/${worker.id}`)}
                            >
                              {worker.name || 'Unnamed worker'}
                            </button>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-body-sm">{fieldText(worker.email)}</TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-body-sm">{fieldText(worker.phone)}</TableCell>
                          <TableCell>
                            {skills.length ? (
                              <div className="flex flex-wrap gap-1">
                                {skills.slice(0, 2).map((skill) => (
                                  <Badge key={skill} variant="brand" size="lg">{skill}</Badge>
                                ))}
                                {skills.length > 2 && <Badge variant="gray" size="lg">+{skills.length - 2}</Badge>}
                              </div>
                            ) : (
                              <span className="text-body-sm text-fg-secondary">No skills listed</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="gray" size="lg">{residencyLabel(worker.residencyStatus)}</Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums">${Number(worker.hourlyRate || 0).toFixed(0)}/hr</TableCell>
                          <TableCell>
                            <Badge variant={verificationVariant(worker.verificationStatus)} size="lg">
                              {worker.verificationStatus || 'Unverified'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={available === 'Not available' ? 'gray' : 'success'} size="lg" className="capitalize">
                              {available}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums">{formatWhen(worker.lastActive)}</TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            )}
          </div>
        </main>
      </div>
    </>
  );
};

const FilterSelect = ({ label, value, onChange, children }) => (
  <label className="relative block">
    <span className="sr-only">{label}</span>
    <select className={`${selectClass} w-full cursor-pointer`} value={value} onChange={(event) => onChange(event.target.value)}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
  </label>
);

export default WorkerManagementDashboard;
