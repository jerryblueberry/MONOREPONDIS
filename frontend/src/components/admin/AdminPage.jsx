import { useNavigate } from 'react-router-dom';
import WorkerNavbar from '../Navbar/WorkerNavbar';
import AdminSidebar from '../adminSidebar/AdminSidebar';
import { cn } from '../../lib/cn';

const AdminPage = ({ children, mainClassName, contentClassName }) => {
  const navigate = useNavigate();

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <AdminSidebar navigate={navigate} />
        <main
          className={cn(
            'ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]',
            mainClassName
          )}
        >
          <div className={cn('flex min-h-0 w-full flex-1 flex-col gap-6', contentClassName)}>
            {children}
          </div>
        </main>
      </div>
    </>
  );
};

export default AdminPage;
