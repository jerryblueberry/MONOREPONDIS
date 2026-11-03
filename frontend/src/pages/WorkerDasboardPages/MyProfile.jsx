import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import WorkerProfileComponent from '../../components/workerDashboard/components/WorkerProfile/WorkerProfileComponent';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import { useCurrentUser } from '../../hooks/useOverview';
import { useOnboardingQuery } from '../../stores/useOnboardingStore';

const MyProfile = () => {
  const queryClient = useQueryClient();
  const { data: onboardingData, isLoading: isOnboardingLoading } = useOnboardingQuery();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { data: user, isLoading: isUserLoading } = useCurrentUser();

  const profile = onboardingData?.data?.profile;
  const storedStatus = profile?.verificationStatus;
  const verificationStatus = typeof storedStatus === 'object' ? storedStatus?.overall : storedStatus;

  const handleProfileUpdated = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['onboarding'] });
    queryClient.invalidateQueries({ queryKey: ['currentUser'] });
  }, [queryClient]);

  return (
    <>
      <WorkerNavbar modalOpen={isModalOpen} />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar modalOpen={isModalOpen} reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex w-full flex-col gap-6">
            <WorkerProfileComponent
              user={user}
              onboardingData={onboardingData}
              verificationStatus={verificationStatus}
              setModalOpen={setIsModalOpen}
              isLoading={isUserLoading || isOnboardingLoading}
              onProfileUpdated={handleProfileUpdated}
            />
          </div>
        </main>
      </div>
    </>
  );
};

export default MyProfile;
