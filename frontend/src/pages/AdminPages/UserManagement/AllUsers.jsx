import { useEffect, useState } from 'react';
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

const ROLE_BADGE = {
  admin: 'gray',
  worker: 'brand',
  client: 'success',
  employer: 'warning'
};

const selectClass =
  'h-10 appearance-none rounded-sm border border-border-default bg-bg-elevated pl-3 pr-10 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const errorMessage = (error) =>
  error?.response?.data?.error?.message ||
  error?.response?.data?.message ||
  'The user directory could not be loaded.';

const AllUsers = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const searchFromUrl = params.get('search') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    document.title = 'All users | Admin';
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchInput === searchFromUrl) return;
      const next = new URLSearchParams(params);
      if (searchInput.trim()) next.set('search', searchInput.trim());
      else next.delete('search');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, searchFromUrl, params, setParams]);

  const query = {
    page: params.get('page') || '1',
    limit: params.get('limit') || '20',
    sort: params.get('sort') || 'newest',
    search: searchFromUrl || undefined,
    role: params.get('role') || undefined,
    isVerified: params.get('isVerified') || undefined,
    active: params.get('active') || undefined,
    accountLocked: params.get('accountLocked') || undefined,
    authProvider: params.get('authProvider') || undefined
  };

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['admin-users', query],
    queryFn: async () => {
      const response = await api.get('/admin/users', { params: query });
      return response.data;
    }
  });

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setParams(next);
  };

  const goToPage = (page) => {
    const next = new URLSearchParams(params);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    setParams(next);
  };

  const users = data?.data || [];
  const meta = data?.meta;
  const roles = data?.filters?.roles || [];
  const providers = data?.filters?.authProviders || [];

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
                    className="inline-flex items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  >
                    <Home className="h-4 w-4" aria-hidden="true" />
                    Dashboard
                  </button>
                </li>
                <li aria-hidden="true" className="text-fg-tertiary">/</li>
                <li className="font-medium text-fg-primary">All users</li>
              </ol>
            </nav>

            <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-display-xs font-semibold text-fg-primary">All users</h1>
                <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
                  Every account in the directory. Search by name, email, or phone, then narrow by the account types stored on the user record.
                </p>
              </div>
              <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                {meta ? `${meta.total} account${meta.total === 1 ? '' : 's'}` : ' '}
                {isFetching && !isLoading ? ' · Updating' : ''}
              </p>
            </header>

            <form
              className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              onSubmit={(event) => event.preventDefault()}
            >
              <label className="relative sm:col-span-2">
                <span className="sr-only">Search users</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                <input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search name, email, or phone"
                  className="h-10 w-full rounded-sm border border-border-default bg-bg-elevated pl-9 pr-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                />
              </label>
              <FilterSelect label="Role" value={params.get('role') || ''} onChange={(value) => setFilter('role', value)}>
                <option value="">All roles</option>
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label} ({role.count})
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect label="Sign-in" value={params.get('authProvider') || ''} onChange={(value) => setFilter('authProvider', value)}>
                <option value="">All sign-in methods</option>
                {providers.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label} ({provider.count})
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect label="Verification" value={params.get('isVerified') || ''} onChange={(value) => setFilter('isVerified', value)}>
                <option value="">Verification</option>
                <option value="true">Verified</option>
                <option value="false">Unverified</option>
              </FilterSelect>
              <FilterSelect label="Account status" value={params.get('active') || ''} onChange={(value) => setFilter('active', value)}>
                <option value="">Account status</option>
                <option value="true">Active</option>
                <option value="false">Deactivated</option>
              </FilterSelect>
              <FilterSelect label="Lock" value={params.get('accountLocked') || ''} onChange={(value) => setFilter('accountLocked', value)}>
                <option value="">Lock</option>
                <option value="false">Unlocked</option>
                <option value="true">Locked</option>
              </FilterSelect>
              <FilterSelect label="Sort" value={params.get('sort') || 'newest'} onChange={(value) => setFilter('sort', value === 'newest' ? '' : value)}>
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="name">Name</option>
                <option value="email">Email</option>
                <option value="lastActive">Last active</option>
              </FilterSelect>
            </form>
            </div>

            {error ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Users could not be loaded</p>
                <p className="mt-1 text-body-sm">{errorMessage(error)}</p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="mt-3 h-9 rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  Try again
                </button>
              </div>
            ) : (
              <Table
                aria-label="User accounts"
                className="min-w-[1080px]"
                containerClassName="min-h-0 flex-1"
                footer={
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <label className="relative flex items-center gap-3 text-body-sm text-fg-secondary">
                    Rows
                    <span className="relative">
                    <select
                      className={`${selectClass} min-w-[5.5rem] cursor-pointer`}
                      value={params.get('limit') || '20'}
                      onChange={(event) => setFilter('limit', event.target.value === '20' ? '' : event.target.value)}
                    >
                      <option value="10">10</option>
                      <option value="20">20</option>
                      <option value="50">50</option>
                      <option value="100">100</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="inline-flex h-10 items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                      onClick={() => goToPage((meta?.page || 1) - 1)}
                      disabled={!meta?.hasPrevPage}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      Previous
                    </button>
                    <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                      Page {meta?.page || 1} of {meta?.totalPages || 1}
                    </span>
                    <button
                      type="button"
                      className="inline-flex h-10 items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                      onClick={() => goToPage((meta?.page || 1) + 1)}
                      disabled={!meta?.hasNextPage}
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
                      {['Name', 'Email', 'Phone', 'Role', 'Status', 'Sign-in', 'Last active', 'Joined'].map((heading) => (
                        <TableHead key={heading}>{heading}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading &&
                      Array.from({ length: 6 }).map((_, index) => (
                        <TableRow key={index}>
                          <TableCell colSpan={8}>
                            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                          </TableCell>
                        </TableRow>
                      ))}
                    {!isLoading && users.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="h-32 text-center text-fg-secondary">
                          No accounts match these filters.
                        </TableCell>
                      </TableRow>
                    )}
                    {!isLoading &&
                      users.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell>
                            <button
                              type="button"
                              className="cursor-pointer text-left font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => navigate(`/admin/users/${user.id}`)}
                            >
                              {user.fullName || 'Unnamed account'}
                            </button>
                          </TableCell>
                          <TableCell className="text-body-sm">{user.email || '—'}</TableCell>
                          <TableCell className="tabular-nums text-body-sm">{user.phone || '—'}</TableCell>
                          <TableCell>
                            <Badge variant={ROLE_BADGE[user.role] || 'gray'} size="lg" className="capitalize">
                              {user.role}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={user.isVerified ? 'success' : 'gray'} size="lg">
                                {user.isVerified ? 'Verified' : 'Unverified'}
                              </Badge>
                              <Badge variant={user.active ? 'brand' : 'error'} size="lg">
                                {user.active ? 'Active' : 'Deactivated'}
                              </Badge>
                              {user.accountLocked && <Badge variant="error" size="lg">Locked</Badge>}
                            </div>
                          </TableCell>
                          <TableCell>{user.authProvider === 'google' ? 'Google' : 'Email'}</TableCell>
                          <TableCell className="tabular-nums">{formatWhen(user.lastActiveAt)}</TableCell>
                          <TableCell className="tabular-nums">{formatWhen(user.createdAt)}</TableCell>
                        </TableRow>
                      ))}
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

export default AllUsers;
