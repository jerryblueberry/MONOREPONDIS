import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import OpsPaginationFooter from '../../../components/admin/OpsPaginationFooter';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { fetchMatchingAvailability, fetchWorkerEligibility } from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const AdminAvailability = () => {
  const navigate = useNavigate();
  const [day, setDay] = useState('');
  const [search, setSearch] = useState('');
  const [searchApplied, setSearchApplied] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [eligibilityWorker, setEligibilityWorker] = useState(null);

  useEffect(() => {
    document.title = 'Worker availability | Admin';
  }, []);

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-matching-availability', day, searchApplied, page, limit],
    queryFn: () =>
      fetchMatchingAvailability({
        day: day || undefined,
        search: searchApplied || undefined,
        page,
        limit,
      }),
  });

  const eligibilityQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-worker-eligibility', eligibilityWorker?.workerProfileId],
    queryFn: () => fetchWorkerEligibility(eligibilityWorker.workerProfileId),
    enabled: Boolean(eligibilityWorker?.workerProfileId),
  });

  const workers = listQuery.data?.data?.workers || [];
  const pagination = listQuery.data?.data?.pagination || {};
  const decision = eligibilityQuery.data?.data || {};

  return (
    <AdminPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-4">
      <div className="shrink-0">
        <AdminBreadcrumb
          items={[
            { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
            { label: 'Matching', onClick: () => navigate('/admin/matching') },
            { label: 'Availability' },
          ]}
        />
        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Worker availability</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Who has slots on the board — suburb, days, and live eligibility for matching ops.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={listQuery.isFetching}
            onClick={() => listQuery.refetch()}
          >
            Refresh
          </Button>
        </header>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-[10rem] text-body-sm font-medium text-fg-primary">
            Day
            <select
              className={`${filterSelectClass} mt-1.5`}
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by day"
            >
              <option value="">Any day</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-[14rem] flex-1 text-body-sm font-medium text-fg-primary">
            Search
            <Input
              className="mt-1.5"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or suburb"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setSearchApplied(search.trim());
                  setPage(1);
                }
              }}
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="h-10"
            onClick={() => {
              setSearchApplied(search.trim());
              setPage(1);
            }}
          >
            Apply
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="h-10"
            onClick={() => {
              setDay('');
              setSearch('');
              setSearchApplied('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
      </div>

      <Table
        aria-label="Worker availability"
        className="min-w-[800px]"
        containerClassName="min-h-0 flex-1"
        footer={
          <OpsPaginationFooter
            page={pagination.page || page}
            totalPages={pagination.totalPages || 1}
            total={pagination.total}
            limit={limit}
            onPageChange={setPage}
            onLimitChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
          />
        }
      >
        <TableHeader>
          <TableRow>
            <TableHead>Worker</TableHead>
            <TableHead>Suburb</TableHead>
            <TableHead>Slots</TableHead>
            <TableHead>Days</TableHead>
            <TableHead>Eligibility</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listQuery.isLoading ? (
            <TableRow>
              <TableCell colSpan={6}>
                <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
              </TableCell>
            </TableRow>
          ) : workers.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <OpsEmptyState
                  title="No workers match these filters"
                  description="Try clearing the day filter or search for a different suburb."
                />
              </TableCell>
            </TableRow>
          ) : (
            workers.map((w) => (
              <TableRow key={w.workerProfileId}>
                <TableCell>
                  <p className="text-body-md font-medium text-fg-primary">{w.name}</p>
                  <p className="text-body-sm text-fg-secondary">{w.user?.email || '—'}</p>
                </TableCell>
                <TableCell className="text-body-sm">{w.suburb || '—'}</TableCell>
                <TableCell className="tabular-nums text-body-sm">{w.slotCount ?? 0}</TableCell>
                <TableCell className="text-body-sm">
                  {(w.availableDays || []).slice(0, 4).join(', ') || '—'}
                  {(w.availableDays || []).length > 4 ? '…' : ''}
                </TableCell>
                <TableCell>
                  {w.eligible == null ? (
                    <Badge size="lg" fill="subtle" variant="gray">
                      Unknown
                    </Badge>
                  ) : (
                    <Badge size="lg" fill="subtle" variant={w.eligible ? 'success' : 'error'}>
                      {w.eligible ? 'Eligible' : 'Ineligible'}
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setEligibilityWorker(w)}
                    >
                      Eligibility
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/worker-details/${w.workerProfileId}`)}
                    >
                      Profile
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <FormDrawer
        open={Boolean(eligibilityWorker)}
        onOpenChange={(open) => {
          if (!open) setEligibilityWorker(null);
        }}
        title={eligibilityWorker?.name || 'Eligibility'}
        description="Live evaluateWorkerEligibility dimensions for this worker."
        footer={
          eligibilityWorker ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => navigate(`/worker-details/${eligibilityWorker.workerProfileId}`)}
            >
              Open worker profile
            </Button>
          ) : null
        }
      >
        {eligibilityQuery.isLoading ? (
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
        ) : eligibilityQuery.isError ? (
          <p className="text-body-sm text-fg-error">Could not load eligibility.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge
                size="lg"
                fill="subtle"
                variant={decision.eligible ? 'success' : 'error'}
              >
                {decision.eligible ? 'Eligible' : 'Ineligible'}
              </Badge>
              <span className="text-body-sm text-fg-secondary">
                {decision.policyVersion || '—'}
              </span>
            </div>
            {(decision.blockers || []).length > 0 ? (
              <div>
                <p className="text-body-sm font-medium text-fg-primary">Blockers</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-body-sm text-fg-error">
                  {decision.blockers.map((b) => (
                    <li key={b.code}>{b.reason || b.code}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {(decision.warnings || []).length > 0 ? (
              <div>
                <p className="text-body-sm font-medium text-fg-primary">Warnings</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-body-sm text-fg-secondary">
                  {decision.warnings.map((w) => (
                    <li key={w.code}>{w.reason || w.code}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <p className="text-body-sm font-medium text-fg-primary">Dimensions</p>
              <ul className="mt-2 space-y-1 text-body-sm text-fg-secondary">
                {Object.entries(decision.dimensions || {}).map(([key, value]) => (
                  <li key={key}>
                    <span className="font-medium text-fg-primary">{key}</span>
                    {': '}
                    {typeof value === 'object'
                      ? value?.status || value?.overall || JSON.stringify(value)
                      : String(value)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </FormDrawer>
    </AdminPage>
  );
};

export default AdminAvailability;
