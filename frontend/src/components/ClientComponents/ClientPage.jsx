import { useNavigate } from 'react-router-dom';
import WorkerNavbar from '../Navbar/WorkerNavbar';
import ClientSidebar from './ClientSidebar/ClientSidebar';
import { cn } from '../../lib/cn';

/**
 * Shared client portal chrome — navbar + sidebar + scrollable main.
 * Matches ClientSessions / UX_UI.md shell rules (one shell, no nesting).
 */
const ClientPage = ({ children, mainClassName, contentClassName }) => {
  const navigate = useNavigate();

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <ClientSidebar navigate={navigate} reserveSpace={false} />
        <main
          className={cn(
            'ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]',
            mainClassName,
          )}
        >
          <div className={cn('flex w-full flex-col gap-6', contentClassName)}>{children}</div>
        </main>
      </div>
    </>
  );
};

export default ClientPage;
