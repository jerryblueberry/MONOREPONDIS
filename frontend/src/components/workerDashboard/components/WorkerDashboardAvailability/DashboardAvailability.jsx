import React, { useMemo, useState, useCallback } from 'react';
import PropTypes from 'prop-types';
import { useQuery } from '@tanstack/react-query';
import WeeklyAvailabilityCalendar from './Components/DashboardAvailability/WeeklyAvailabilityCalendar';
import TimeslotList from './Components/DashboardAvailability/TimeslotList';
import AvailabilityHeader from './AvailabilityHeader';
import { fetchUserUpcomingHolidays } from '../../../../api/holidays';
import { Button } from '../../../ui/button/button';
import { RecordCard, RecordRows, EmptyRecord } from '../../../admin/RecordCard';

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const formatHolidayRange = (startDate, endDate) => {
  if (!startDate) return '—';
  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : null;
  if (Number.isNaN(start.getTime())) return '—';
  const startLabel = start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  if (!end || Number.isNaN(end.getTime()) || start.toDateString() === end.toDateString()) {
    return startLabel;
  }
  const endLabel = end.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${startLabel} – ${endLabel}`;
};

const DashboardAvailability = React.memo(function DashboardAvailability({
  onboardingData,
  isLoading = false,
  onEditOpen,
}) {
  const { availability, customTimeSlots } = useMemo(() => {
    const avail = onboardingData?.data?.profile?.availability || {};
    return {
      availability: avail,
      customTimeSlots: Array.isArray(avail.customTimeSlots) ? avail.customTimeSlots : [],
    };
  }, [onboardingData]);

  const [viewMode, setViewMode] = useState('calendar');

  const { data: upcomingHolidays = [], isLoading: holidaysLoading } = useQuery({
    queryKey: ['userHolidays'],
    queryFn: fetchUserUpcomingHolidays,
    staleTime: 1000 * 60 * 5,
    enabled: Boolean(onboardingData),
  });

  const handleViewModeChange = useCallback((mode) => {
    setViewMode(mode);
  }, []);

  const { groupedSlots, totalSlots, totalHours, availableDays } = useMemo(() => {
    const groups = DAYS_OF_WEEK.reduce((acc, day) => {
      acc[day] = [];
      return acc;
    }, {});
    let slotCount = 0;
    let totalMinutes = 0;

    customTimeSlots.forEach((slot) => {
      if (!slot?.dayOfWeek || !slot?.startTime || !slot?.endTime || !groups[slot.dayOfWeek]) return;
      groups[slot.dayOfWeek].push(slot);
      slotCount += 1;
      const [startH, startM] = slot.startTime.split(':').map(Number);
      const [endH, endM] = slot.endTime.split(':').map(Number);
      if ([startH, startM, endH, endM].every((part) => !Number.isNaN(part))) {
        const minutes = (endH * 60 + endM) - (startH * 60 + startM);
        if (minutes > 0) totalMinutes += minutes;
      }
    });

    DAYS_OF_WEEK.forEach((day) => {
      groups[day].sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
    });

    return {
      groupedSlots: groups,
      totalSlots: slotCount,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      availableDays: DAYS_OF_WEEK.filter((day) => groups[day].length > 0),
    };
  }, [customTimeSlots]);

  if (isLoading || !onboardingData) {
    return (
      <div className="flex w-full flex-col gap-6" aria-hidden="true">
        <div className="h-28 animate-pulse rounded-md border border-border-default bg-bg-elevated" />
        <div className="h-64 animate-pulse rounded-md border border-border-default bg-bg-elevated" />
      </div>
    );
  }

  const summary = {
    totalSlots,
    totalHours,
    availableDays: availableDays.length,
    suburb: availability.suburb || '',
    travelKm: availability.kmWillingToTravel ?? null,
  };

  const locationRows = [
    ['Suburb', availability.suburb || 'Not set'],
    [
      'Travel radius',
      availability.kmWillingToTravel != null
        ? `${availability.kmWillingToTravel} km`
        : 'Not set',
    ],
    ['Weekly hours', totalHours > 0 ? `${totalHours} hrs` : '—'],
  ];

  return (
    <div className="flex w-full flex-col gap-6">
      <AvailabilityHeader
        summary={summary}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
      />

      {viewMode === 'calendar' ? (
        <WeeklyAvailabilityCalendar
          groupedSlots={groupedSlots}
          onEditOpen={onEditOpen}
          isLoading={false}
          error={null}
        />
      ) : (
        <TimeslotList
          groupedSlots={groupedSlots}
          onEditOpen={onEditOpen}
          isLoading={false}
          error={null}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch">
        <RecordCard title="Location and travel">
          <RecordRows rows={locationRows} />
          {onEditOpen ? (
            <div className="mt-4">
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                className="cursor-pointer"
                onClick={onEditOpen}
              >
                Edit location
              </Button>
            </div>
          ) : null}
        </RecordCard>

        <RecordCard title="Upcoming time off">
          {holidaysLoading ? (
            <div className="h-20 animate-pulse rounded-sm bg-bg-secondary" aria-hidden="true" />
          ) : upcomingHolidays.length === 0 ? (
            <EmptyRecord>No time off blocked. Optional — add dates when you edit.</EmptyRecord>
          ) : (
            <ul className="grid gap-3">
              {upcomingHolidays.slice(0, 4).map((holiday) => (
                <li
                  key={holiday._id || `${holiday.name}-${holiday.startDate}`}
                  className="border-b border-border-default pb-3 last:border-0 last:pb-0"
                >
                  <p className="text-body-md font-medium text-fg-primary">
                    {holiday.name || 'Time off'}
                  </p>
                  <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">
                    {formatHolidayRange(holiday.startDate, holiday.endDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {onEditOpen ? (
            <div className="mt-4">
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                className="cursor-pointer"
                onClick={onEditOpen}
              >
                Manage time off
              </Button>
            </div>
          ) : null}
        </RecordCard>
      </div>
    </div>
  );
}, (prevProps, nextProps) => (
  prevProps.onboardingData?.data?.profile?.availability === nextProps.onboardingData?.data?.profile?.availability
  && prevProps.isLoading === nextProps.isLoading
  && prevProps.onEditOpen === nextProps.onEditOpen
));

DashboardAvailability.propTypes = {
  onboardingData: PropTypes.object,
  isLoading: PropTypes.bool,
  onEditOpen: PropTypes.func,
};

export default DashboardAvailability;
