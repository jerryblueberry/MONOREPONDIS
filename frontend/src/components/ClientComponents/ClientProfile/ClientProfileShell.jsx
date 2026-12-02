import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Heart, MessageSquare, User } from 'lucide-react';
import WorkerNavbar from '../../Navbar/WorkerNavbar';
import ClientSidebar from '../ClientSidebar/ClientSidebar';
import { cn } from '../../../lib/cn';
import {
  prefetchClientProfileSections,
  useClientProfile,
} from '../../../stores/useClientProfileStore';
import { Skeleton } from '../../ui/skeleton';

const ClientProfileShell = ({ title, description, actions = null, children, statusBanner = null }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: profile, isLoading: isProfileLoading } = useClientProfile();

  const isOrganization = (profile?.accountType || 'individual') === 'organization';

  const nav = useMemo(() => {
    const items = [
      { id: 'basic', label: 'Basic information', path: '/client/profile', Icon: User },
    ];
    if (!isOrganization) {
      items.push(
        {
          id: 'preferences',
          label: 'Care preferences',
          path: '/client/profile/preferences',
          Icon: Heart,
        },
        {
          id: 'care-plan',
          label: 'Care plan',
          path: '/client/profile/care-plan',
          Icon: ClipboardList,
        },
      );
    }
    items.push({
      id: 'communication',
      label: 'Communication',
      path: '/client/profile/communication',
      Icon: MessageSquare,
    });
    return items;
  }, [isOrganization]);

  useEffect(() => {
    document.title = `${title} | Profile`;
  }, [title]);

  useEffect(() => {
    prefetchClientProfileSections(queryClient);
  }, [queryClient]);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh max-h-dvh flex-col overflow-hidden contain-paint bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <ClientSidebar reserveSpace={false} navigate={navigate} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain px-4 pb-10 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]">
          <div className="flex w-full flex-col">
            <header className="min-w-0 pb-6 pt-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-body-sm text-fg-secondary">Profile</p>
                  <h1 className="mt-1 text-display-xs font-semibold text-fg-primary">{title}</h1>
                  {description ? (
                    <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
                  ) : null}
                </div>
                {actions ? (
                  <div className="flex shrink-0 flex-wrap items-center gap-2 pt-1 sm:pt-6">
                    {actions}
                  </div>
                ) : null}
              </div>
            </header>

            {isProfileLoading ? (
              <div
                className="sticky top-0 z-10 -mx-4 mb-6 flex h-12 items-center gap-6 border-y border-border-default bg-bg-secondary px-4"
                aria-hidden="true"
              >
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-4 w-28" />
              </div>
            ) : (
              <nav
                aria-label="Profile sections"
                className="sticky top-0 z-10 -mx-4 mb-6 flex gap-0 border-y border-border-default bg-bg-secondary px-4"
              >
                {nav.map(({ id, label, path, Icon }) => {
                  const selected =
                    path === '/client/profile'
                      ? location.pathname === '/client/profile'
                      : location.pathname.startsWith(path);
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
            )}

            {/* Banners stay below sticky tabs so tab position does not jump between sections. */}
            {statusBanner ? <div className="mb-6">{statusBanner}</div> : null}

            <div className="min-w-0 w-full">{children}</div>
          </div>
        </main>
      </div>
    </>
  );
};

export default ClientProfileShell;
