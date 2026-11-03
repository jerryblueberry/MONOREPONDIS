import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import { useOnboardingQuery } from '../../stores/useOnboardingStore';
import DashboardCertification from '../../components/workerDashboard/components/DashboardCertificates/DashboardCertification';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const MyCertifications = () => {
  const { data: onboardingData, isLoading } = useOnboardingQuery();

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center py-16">
              <LoadingSpinner
                size="lg"
                showLogo
                logoSize="md"
                text="Loading certifications…"
              />
            </div>
          ) : (
            <DashboardCertification onboardingData={onboardingData} />
          )}
        </main>
      </div>
    </>
  );
};

export default MyCertifications;
