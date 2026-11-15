import { useState } from 'react';
import PropTypes from 'prop-types';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button/button';
import api from '../../api/axios';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy · HH:mm');
};

const actionVariant = (action) => {
  const key = String(action || '').toLowerCase();
  if (['submitted', 'approved', 'created'].includes(key)) return 'success';
  if (['rejected', 'deleted'].includes(key)) return 'error';
  if (['status_changed'].includes(key)) return 'warning';
  return 'gray';
};

const sectionHint = (changes) => {
  if (!changes || typeof changes !== 'object') return null;
  if (changes.source === 'client_settings' && changes.section) {
    return `Settings · ${String(changes.section)}`;
  }
  if (changes.source === 'security' && changes.section) {
    return `Security · ${String(changes.section)}`;
  }
  if (changes.section) return String(changes.section);
  if (changes.source === 'onboarding' && changes.step != null) {
    return `Step ${changes.step}`;
  }
  if (changes.source === 'admin_account') return 'Account flags';
  return null;
};

/**
 * Paginated compliance activity for one account (Account tab).
 */
const AccountActivityFeed = ({ userId }) => {
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['admin-user-activity', userId, page],
    queryFn: async () => {
      const response = await api.get(`/admin/users/${userId}/activity`, {
        params: { page, limit: 10 },
      });
      return response.data?.data;
    },
    enabled: Boolean(userId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const activities = data?.activities || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <section aria-labelledby="account-activity-heading" className="border-t border-border-default pt-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="account-activity-heading" className="text-ui-lg font-medium text-fg-primary">
            Activity
          </h2>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Onboarding saves, profile edits, client settings, password changes, and account flags for this user.
          </p>
        </div>
        {!isLoading ? (
          <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
            {pagination.total} event{pagination.total === 1 ? '' : 's'}
            {isFetching ? ' · updating' : ''}
          </p>
        ) : null}
      </div>

      {isLoading ? (
        <ul className="mt-4 space-y-3" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <li key={index} className="h-12 animate-pulse rounded-sm bg-bg-tertiary" />
          ))}
        </ul>
      ) : null}

      {isError ? (
        <div className="mt-4 rounded-sm border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error" role="alert">
          <p>Activity could not be loaded.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && activities.length === 0 ? (
        <p className="mt-4 text-body-sm text-fg-secondary">
          No activity recorded yet. New onboarding saves and account changes will appear here.
        </p>
      ) : null}

      {!isLoading && activities.length > 0 ? (
        <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
          {activities.map((item) => {
            const hint = sectionHint(item.changes);
            return (
              <li key={item.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-body-md text-fg-primary">{item.description || item.action}</p>
                    <Badge variant={actionVariant(item.action)} size="lg" fill="subtle" className="capitalize">
                      {String(item.action || '').replace(/_/g, ' ')}
                    </Badge>
                    {hint ? (
                      <Badge variant="brand" size="lg" fill="subtle">{hint}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-body-sm text-fg-secondary">
                    {item.actor?.name || item.actor?.email || 'System'}
                    {item.entityType ? ` · ${item.entityType}` : ''}
                  </p>
                </div>
                <p className="shrink-0 text-body-sm tabular-nums text-fg-secondary">
                  {formatWhen(item.createdAt)}
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}

      {pagination.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            disabled={page <= 1 || isFetching}
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          >
            Previous
          </Button>
          <span className="text-body-sm tabular-nums text-fg-secondary">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            disabled={page >= pagination.totalPages || isFetching}
            onClick={() => setPage((prev) => prev + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </section>
  );
};

AccountActivityFeed.propTypes = {
  userId: PropTypes.oneOfType([PropTypes.string, PropTypes.object]).isRequired,
};

export default AccountActivityFeed;
