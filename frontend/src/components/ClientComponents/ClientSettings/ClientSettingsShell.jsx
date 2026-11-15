import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Languages, Settings, Shield, ShieldCheck, Bell } from 'lucide-react';
import WorkerNavbar from '../../Navbar/WorkerNavbar';
import ClientSidebar from '../ClientSidebar/ClientSidebar';
import { cn } from '../../../lib/cn';

const NAV = [
  { id: 'general', label: 'General', path: '/client/settings/general', Icon: Settings },
  { id: 'locale', label: 'Language & region', path: '/client/settings/locale', Icon: Languages },
  { id: 'notifications', label: 'Notifications', path: '/client/settings/notifications', Icon: Bell },
  { id: 'consents', label: 'Consents & privacy', path: '/client/settings/consents', Icon: ShieldCheck },
  { id: 'security', label: 'Security', path: '/client/settings/security', Icon: Shield },
];

const ClientSettingsShell = ({ title, description, children, statusBanner = null }) => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.title = `${title} | Settings`;
  }, [title]);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh max-h-dvh flex-col overflow-hidden contain-paint bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <ClientSidebar reserveSpace={false} navigate={navigate} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain px-4 pb-10 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]">
          <div className="flex w-full flex-col">
            <header className="min-w-0 pb-6 pt-6">
              <p className="text-body-sm text-fg-secondary">Settings</p>
              <h1 className="mt-1 text-display-xs font-semibold text-fg-primary">{title}</h1>
              {description ? (
                <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
              ) : null}
            </header>

            <nav
              aria-label="Settings sections"
              className="sticky top-0 z-10 -mx-4 mb-6 flex flex-wrap gap-0 border-y border-border-default bg-bg-secondary px-4"
            >
              {NAV.map(({ id, label, path, Icon }) => {
                const selected = location.pathname === path;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(path)}
                    className={cn(
                      '-mb-px inline-flex h-12 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                      selected
                        ? 'border-border-brand font-medium text-fg-brand'
                        : 'border-transparent text-fg-secondary hover:border-border-strong hover:text-fg-primary',
                    )}
                    aria-current={selected ? 'page' : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* Banners stay below sticky tabs so tab position does not jump between sections. */}
            {statusBanner ? <div className="mb-6">{statusBanner}</div> : null}

            <div className="min-w-0 w-full">{children}</div>
          </div>
        </main>
      </div>
    </>
  );
};

export default ClientSettingsShell;
