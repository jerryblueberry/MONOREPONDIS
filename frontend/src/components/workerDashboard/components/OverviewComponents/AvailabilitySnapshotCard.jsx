import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../../ui/button/button';

const AvailabilitySnapshotCard = ({ availability = {} }) => {
  const navigate = useNavigate();
  const {
    hasAvailability = false,
    suburb = null,
    location = null,
    kmWillingToTravel = null,
    weeklyHours = 0,
    slotCount = 0,
  } = availability;
  const place = suburb || location;

  return (
    <section aria-labelledby="overview-availability-heading" className="flex h-full min-w-0 flex-col">
      <div className="flex min-h-11 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="overview-availability-heading" className="text-body-md font-semibold text-fg-primary">
            Availability
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            {hasAvailability ? 'Ready for bookings' : 'No schedule published yet'}
          </p>
        </div>
        <Button
          type="button"
          variant="link"
          size="md"
          className="h-auto shrink-0 cursor-pointer px-0 py-0 text-fg-brand"
          trailingIcon={<ArrowRight aria-hidden="true" />}
          onClick={() => navigate('/my-schedule')}
        >
          Manage
        </Button>
      </div>

      <dl className="mt-5 grid flex-1 grid-cols-2 content-start gap-x-6 gap-y-4">
        <div className="min-w-0 col-span-2 sm:col-span-1">
          <dt className="text-body-sm text-fg-secondary">Suburb</dt>
          <dd
            className="mt-1 break-words text-body-md font-medium text-fg-primary"
            title={place || undefined}
          >
            {place || '—'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-body-sm text-fg-secondary">Travel radius</dt>
          <dd className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
            {kmWillingToTravel != null ? `${kmWillingToTravel} km` : '—'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-body-sm text-fg-secondary">Weekly hours</dt>
          <dd className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
            {weeklyHours > 0 ? `${weeklyHours} hrs` : '—'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-body-sm text-fg-secondary">Time slots</dt>
          <dd className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
            {slotCount || 0}
          </dd>
        </div>
      </dl>
    </section>
  );
};

AvailabilitySnapshotCard.propTypes = {
  availability: PropTypes.object,
};

export default AvailabilitySnapshotCard;
