import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Badge } from '../../../ui/badge/badge';
import { Button } from '../../../ui/button/button';
import { statusVariant, labelOf } from '../../../admin/RecordCard';

const money = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
};

const RecentTimesheetsCard = ({
  recent = [],
  active = null,
  period = {},
  isLoading = false,
}) => {
  const navigate = useNavigate();
  const last30 = period.last30Days || { hours: 0, pay: 0 };

  return (
    <section aria-labelledby="overview-timesheets-heading" className="min-w-0">
      <div className="flex min-h-11 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="overview-timesheets-heading" className="text-body-md font-semibold text-fg-primary">
            Timesheet activity
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Last 30 days:{' '}
            <span className="tabular-nums font-medium text-fg-primary">{last30.hours || 0} hrs</span>
            {' · '}
            <span className="tabular-nums font-medium text-fg-primary">{money(last30.pay)}</span>
          </p>
        </div>
        <Button
          type="button"
          variant="link"
          size="md"
          className="h-auto shrink-0 cursor-pointer px-0 py-0 text-fg-brand"
          trailingIcon={<ArrowRight aria-hidden="true" />}
          onClick={() => navigate('/worker/timesheets')}
        >
          View all
        </Button>
      </div>

      {active ? (
        <div className="mt-4 rounded-sm border border-border-brand bg-bg-brand-subtle px-3 py-2.5">
          <p className="text-body-sm font-medium text-fg-brand">Clocked in</p>
          <p className="mt-0.5 text-body-sm text-fg-secondary">
            {active.clientName || 'Current shift'} · since {formatWhen(active.clockIn)}
          </p>
        </div>
      ) : null}

      {isLoading ? (
        <div className="mt-5 grid gap-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-12 animate-pulse rounded-sm bg-bg-tertiary" />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <div className="mt-5">
          <p className="text-body-sm text-fg-secondary">
            No timesheets yet. Track shifts from your timesheets page when you start work.
          </p>
          <Button
            type="button"
            variant="link"
            size="md"
            className="mt-2 h-auto cursor-pointer px-0 py-0 text-fg-brand"
            trailingIcon={<ArrowRight aria-hidden="true" />}
            onClick={() => navigate('/worker/timesheets')}
          >
            Go to timesheets
          </Button>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-border-default border-t border-border-default">
          {recent.slice(0, 4).map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-body-md font-medium text-fg-primary">
                  {row.clientName || 'Shift'}
                </p>
                <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">
                  {formatWhen(row.clockIn || row.createdAt)}
                  {row.totalHours != null ? ` · ${row.totalHours} hrs` : ''}
                  {row.totalPay != null ? ` · ${money(row.totalPay)}` : ''}
                </p>
              </div>
              <Badge size="lg" variant={statusVariant(row.status)} fill="subtle">
                {labelOf(row.status)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

RecentTimesheetsCard.propTypes = {
  recent: PropTypes.array,
  active: PropTypes.object,
  period: PropTypes.object,
  isLoading: PropTypes.bool,
};

export default RecentTimesheetsCard;
