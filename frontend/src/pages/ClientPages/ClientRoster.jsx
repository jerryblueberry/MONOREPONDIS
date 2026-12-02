import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import ClientSidebar from '../../components/ClientComponents/ClientSidebar/ClientSidebar';
import DisplayStatusBadge from '../../components/rostering/DisplayStatusBadge';
import { Button } from '../../components/ui/button/button';
import { createClientChangeRequest, fetchClientRoster } from '../../api/rostering';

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

const ClientRoster = () => {
  const queryClient = useQueryClient();
  const [requestShiftId, setRequestShiftId] = useState(null);

  useEffect(() => {
    document.title = 'My schedule';
  }, []);

  const rosterQuery = useQuery({
    queryKey: ['client-roster'],
    queryFn: () => fetchClientRoster(),
  });

  const changeMutation = useMutation({
    mutationFn: (shiftId) =>
      createClientChangeRequest({
        shiftId,
        requestType: 'CANCEL',
        reasonCode: 'PARTICIPANT_REQUEST',
        reasonText: 'Change requested from schedule',
      }),
    onSuccess: () => {
      toast.success('Change request sent. Worker change pending review.');
      setRequestShiftId(null);
      queryClient.invalidateQueries({ queryKey: ['client-roster'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Request failed'),
  });

  const shifts = rosterQuery.data?.data || [];

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <ClientSidebar />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
            <header>
              <h1 className="text-display-xs font-semibold text-fg-primary">My schedule</h1>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Upcoming support sessions. Worker details appear after confirmation.
              </p>
            </header>

            {rosterQuery.isLoading ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-sm bg-bg-tertiary" />
                ))}
              </div>
            ) : !shifts.length ? (
              <p className="text-body-sm text-fg-secondary">
                No scheduled sessions yet. Your support coordinator will publish upcoming times.
              </p>
            ) : (
              <ul className="space-y-4">
                {shifts.map((shift) => (
                  <li
                    key={shift.id}
                    className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-body-md font-medium text-fg-primary">
                          {shift.serviceType || 'Support session'}
                        </p>
                        <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                          {formatWhen(shift.startAt)}
                        </p>
                        {shift.worker?.firstName ? (
                          <p className="mt-2 text-body-sm text-fg-primary">
                            Support worker: {shift.worker.firstName}
                          </p>
                        ) : (
                          <p className="mt-2 text-body-sm text-fg-tertiary">
                            Worker assigned after confirmation
                          </p>
                        )}
                      </div>
                      <DisplayStatusBadge shift={shift} />
                    </div>
                    {shift.status === 'CONFIRMED' ? (
                      <div className="mt-3">
                        <Button
                          type="button"
                          size="md"
                          variant="secondary"
                          onClick={() => {
                            setRequestShiftId(shift.id);
                            changeMutation.mutate(shift.id);
                          }}
                          disabled={changeMutation.isPending && requestShiftId === shift.id}
                        >
                          Request change
                        </Button>
                      </div>
                    ) : null}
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

export default ClientRoster;
