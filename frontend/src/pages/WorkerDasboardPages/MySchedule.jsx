import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useOnboardingQuery } from '../../stores/useOnboardingStore';
import DashboardAvailability from '../../components/workerDashboard/components/WorkerDashboardAvailability/DashboardAvailability';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import { Button } from '../../components/ui/button/button';

const MySchedule = () => {
  const navigate = useNavigate();
  const { data: onboardingData, isLoading } = useOnboardingQuery();

  const goToEdit = useCallback(() => {
    navigate('/my-schedule/edit');
  }, [navigate]);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex w-full flex-col gap-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 max-w-2xl">
                <h1 className="text-display-xs font-semibold text-fg-primary">My Availability</h1>
                <p className="mt-1 text-body-sm text-fg-secondary">
                  Review your schedule the same way you set it up in onboarding.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="lg"
                leadingIcon={<Pencil aria-hidden="true" />}
                onClick={goToEdit}
                disabled={isLoading || !onboardingData}
                className="w-full shrink-0 cursor-pointer sm:w-auto"
              >
                Edit availability
              </Button>
            </header>

            <DashboardAvailability
              onboardingData={onboardingData}
              isLoading={isLoading}
              onEditOpen={goToEdit}
            />
          </div>
        </main>
      </div>
    </>
  );
};

export default MySchedule;
