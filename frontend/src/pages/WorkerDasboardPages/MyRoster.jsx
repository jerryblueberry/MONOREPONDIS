import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import DisplayStatusBadge from '../../components/rostering/DisplayStatusBadge';
import { Button } from '../../components/ui/button/button';
import { fetchWorkerRoster, workerCheckIn, workerCheckOut } from '../../api/rostering';

const formatWhen = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const buildIcs = (shift) => {
  const uid = `${shift._id || shift.id}@aecuscare`;
  const dt = (d) =>
    new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTART:${dt(shift.startAt)}`,
    `DTEND:${dt(shift.endAt)}`,
    `SUMMARY:${shift.serviceType || 'Support shift'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
};

const MyRoster = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    document.title = 'My roster';
  }, []);

  const rosterQuery = useQuery({
    queryKey: ['worker-roster'],
    queryFn: () => fetchWorkerRoster(),
  });

  const checkInMutation = useMutation({
    mutationFn: (id) => workerCheckIn(id),
    onSuccess: () => {
      toast.success('Checked in');
      queryClient.invalidateQueries({ queryKey: ['worker-roster'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Check-in blocked'),
  });

  const checkOutMutation = useMutation({
    mutationFn: (id) => workerCheckOut(id),
    onSuccess: () => {
      toast.success('Checked out');
      queryClient.invalidateQueries({ queryKey: ['worker-roster'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Check-out failed'),
  });

  const shifts = rosterQuery.data?.data || [];

  const handleDownloadIcs = (shift) => {
    const blob = new Blob([buildIcs(shift)], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-${shift._id || shift.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
            <header>
              <h1 className="text-display-xs font-semibold text-fg-primary">My roster</h1>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Confirmed shifts only. Add to calendar after confirmation.
              </p>
            </header>

            {!shifts.length && !rosterQuery.isLoading ? (
              <p className="text-body-sm text-fg-secondary">
                No confirmed shifts yet. Check Shift offers for pending requests.
              </p>
            ) : (
              <ul className="space-y-4">
                {shifts.map((shift) => (
                  <li
                    key={shift._id || shift.id}
                    className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-body-md font-medium text-fg-primary">
                          {shift.serviceType}
                        </p>
                        <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                          {formatWhen(shift.startAt)} · {shift.timezone}
                        </p>
                        {shift.handoverNotes ? (
                          <p className="mt-2 text-body-sm text-fg-secondary">
                            Handover: {shift.handoverNotes}
                          </p>
                        ) : null}
                      </div>
                      <DisplayStatusBadge shift={shift} />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {shift.status === 'CONFIRMED' ? (
                        <>
                          <Button
                            type="button"
                            size="md"
                            variant="primary"
                            onClick={() => checkInMutation.mutate(shift._id || shift.id)}
                          >
                            Check in
                          </Button>
                          <Button
                            type="button"
                            size="md"
                            variant="secondary"
                            onClick={() => handleDownloadIcs(shift)}
                          >
                            Add to calendar
                          </Button>
                        </>
                      ) : null}
                      {shift.status === 'IN_PROGRESS' ? (
                        <Button
                          type="button"
                          size="md"
                          variant="primary"
                          onClick={() => checkOutMutation.mutate(shift._id || shift.id)}
                        >
                          Check out
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
      </div>
    </>
  );
};

export default MyRoster;
