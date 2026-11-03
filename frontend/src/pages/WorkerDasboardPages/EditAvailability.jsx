import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import AvailabilityForm from '../../components/workerForm/AvailabilityForm';

const EditAvailability = () => {
  const navigate = useNavigate();

  const handleCancel = useCallback(() => {
    navigate('/my-schedule');
  }, [navigate]);

  const handleSaved = useCallback(() => {
    navigate('/my-schedule');
  }, [navigate]);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <AvailabilityForm
            mode="edit"
            onCancel={handleCancel}
            onSaved={handleSaved}
          />
        </main>
      </div>
    </>
  );
};

export default EditAvailability;
