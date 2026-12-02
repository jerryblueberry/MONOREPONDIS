import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import DisplayStatusBadge from '../../components/rostering/DisplayStatusBadge';
import { Button } from '../../components/ui/button/button';
import { fetchWorkerOffers, respondWorkerOffer } from '../../api/rostering';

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

const deadlineLabel = (deadline) => {
  if (!deadline) return '';
  const ms = new Date(deadline).getTime() - Date.now();
  if (ms <= 0) return 'Deadline passed';
  const hours = Math.ceil(ms / 3600000);
  return `${hours}h left to respond`;
};

const ShiftOffers = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    document.title = 'Shift offers';
  }, []);

  const offersQuery = useQuery({
    queryKey: ['worker-shift-offers'],
    queryFn: fetchWorkerOffers,
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, accept, reasonCode }) =>
      respondWorkerOffer(id, {
        accept,
        reasonCode,
        idempotencyKey: `respond-${id}-${accept ? 'a' : 'd'}-${Date.now()}`,
      }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.accept
          ? 'Accepted. Waiting for admin approval.'
          : 'Offer declined',
      );
      queryClient.invalidateQueries({ queryKey: ['worker-shift-offers'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Could not respond'),
  });

  const offers = offersQuery.data?.data || [];

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
            <header>
              <h1 className="text-display-xs font-semibold text-fg-primary">Shift offers</h1>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Accepting does not confirm the shift. Admin approval is required.
              </p>
            </header>

            {offersQuery.isLoading ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-sm bg-bg-tertiary" />
                ))}
              </div>
            ) : !offers.length ? (
              <p className="text-body-sm text-fg-secondary">
                No offers yet. When ops sends you a shift, it will show here.
              </p>
            ) : (
              <ul className="space-y-4">
                {offers.map((offer) => {
                  const pending = offer.status === 'PENDING';
                  const accepted = offer.status === 'ACCEPTED';
                  return (
                    <li
                      key={offer.id}
                      className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-body-md font-medium text-fg-primary">
                            {offer.shift?.serviceType || 'Support shift'}
                          </p>
                          <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                            {formatWhen(offer.shift?.startAt)} · {offer.shift?.suburb || 'Suburb TBC'}
                          </p>
                          {pending ? (
                            <p className="mt-1 text-body-sm text-fg-warning">
                              {deadlineLabel(offer.responseDeadline)}
                            </p>
                          ) : null}
                          {accepted ? (
                            <p className="mt-1 text-body-sm font-medium text-fg-brand">
                              Accepted. Waiting for admin approval.
                            </p>
                          ) : null}
                        </div>
                        <DisplayStatusBadge
                          status={
                            accepted
                              ? 'AWAITING_APPROVAL'
                              : offer.status === 'PENDING'
                                ? 'OFFERED'
                                : offer.status
                          }
                        />
                      </div>
                      {pending ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="md"
                            variant="primary"
                            onClick={() =>
                              respondMutation.mutate({ id: offer.id, accept: true })
                            }
                          >
                            Accept
                          </Button>
                          <Button
                            type="button"
                            size="md"
                            variant="secondary"
                            onClick={() =>
                              respondMutation.mutate({
                                id: offer.id,
                                accept: false,
                                reasonCode: 'PERSONAL',
                              })
                            }
                          >
                            Decline
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </main>
      </div>
    </>
  );
};

export default ShiftOffers;
