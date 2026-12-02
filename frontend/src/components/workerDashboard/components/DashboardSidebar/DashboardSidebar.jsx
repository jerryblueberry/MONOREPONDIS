import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  Calendar,
  CalendarRange,
  ClipboardList,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Badge } from '../../../ui/badge';
import { SignOutConfirmDialog } from '../../../common/SignOutConfirmDialog';
import { useAuth } from '../../../../hooks/useAuth';
import { useUnreadCount } from '../../../../hooks/useNotifications';
import { useOnboardingQuery } from '../../../../stores/useOnboardingStore';

const NAV_GROUPS = [
  {
    id: 'home',
    label: null,
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, path: '/overview' },
    ],
  },
  {
    id: 'work',
    label: 'Work',
    items: [
      { id: 'jobs', label: 'Available Jobs', icon: Briefcase, path: '/available-jobs' },
      { id: 'schedule', label: 'My Schedule', icon: Calendar, path: '/my-schedule' },
      { id: 'shiftOffers', label: 'Shift Offers', icon: ClipboardList, path: '/worker/shift-offers' },
      { id: 'myRoster', label: 'My Roster', icon: CalendarRange, path: '/worker/roster' },
      { id: 'timesheet', label: 'Timesheets', icon: Clock, path: '/worker/timesheets' },
      // Direct client↔worker chat is off for now
    ],
  },
  {
    id: 'profile',
    label: 'Profile',
    items: [
      { id: 'profile', label: 'My Profile', icon: User, path: '/my-profile' },
      { id: 'certifications', label: 'Certifications', icon: ShieldCheck, path: '/my-certifications' },
      { id: 'workHistory', label: 'Work History', icon: History, path: '/work-history' },
    ],
  },
  {
    id: 'alerts',
    label: 'Alerts',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell, path: '/notifications' },
      { id: 'notifSettings', label: 'Alert Preferences', icon: Settings, path: '/worker/settings/notifications' },
    ],
  },
];

const NAV = NAV_GROUPS.flatMap((group) => group.items);

const SIDEBAR_KEY = 'worker-sidebar-collapsed';
const RAIL_WIDTH = '72px';
const FULL_WIDTH = '280px';

const itemClass = (selected, compact) =>
  [
    'flex w-full min-h-10 cursor-pointer items-center rounded-sm text-left text-body-sm transition-colors',
    'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
    compact ? 'justify-center px-3 py-2.5' : 'gap-3 px-3 py-2.5',
    selected
      ? 'bg-bg-brand-subtle font-medium text-fg-brand'
      : 'text-fg-secondary hover:bg-bg-secondary hover:text-fg-primary',
  ].join(' ');

const DashboardSidebar = ({ setActiveTab, modalOpen = false, reserveSpace = true }) => {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 899px)').matches);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const showLabels = isNarrow ? overlayOpen : !collapsed;

  // Navbar owns the poll; sidebar only reads the shared cache.
  const { data: unreadData } = useUnreadCount({
    refetchInterval: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    enabled: Boolean(auth?.user),
  });
  const unreadCount = unreadData?.data?.unreadCount || 0;

  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      '--worker-sidebar-width',
      collapsed ? RAIL_WIDTH : FULL_WIDTH
    );
    return () => {
      document.documentElement.style.removeProperty('--worker-sidebar-width');
    };
  }, [collapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(collapsed));
    } catch {
      // The sidebar still collapses for this visit if storage is blocked.
    }
  }, [collapsed]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 899px)');
    const onChange = () => setIsNarrow(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (modalOpen) setOverlayOpen(false);
  }, [modalOpen]);

  useEffect(() => {
    const match = NAV.find((item) => item.path === location.pathname);
    setActiveTab?.(match?.id || 'overview');
  }, [location.pathname, setActiveTab]);

  const go = async (item) => {
    if (isNarrow) setOverlayOpen(false);
    if (item.path) navigate(item.path);
  };

  const confirmSignOut = async () => {
    setSigningOut(true);
    if (isNarrow) setOverlayOpen(false);
    try {
      await auth?.signOut?.(false);
    } catch {
      // Still leave the session screen if the request fails.
    }
    setSignOutOpen(false);
    setSigningOut(false);
    navigate('/', { replace: true });
  };

  const toggleSidebar = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (window.matchMedia('(max-width: 899px)').matches) setOverlayOpen((value) => !value);
    else setCollapsed((value) => !value);
  };

  const { data: onboardingData } = useOnboardingQuery();
  const user = auth?.user;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || 'Worker';
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const photoUrl = user?.profilePicture
    || user?.profilepicture
    || onboardingData?.data?.profile?.profilePicture
    || '';
  const selectedId = NAV.find((item) => item.path === location.pathname)?.id || 'overview';

  return (
    <>
      {reserveSpace && (
        <div
          aria-hidden="true"
          className="w-[72px] shrink-0 transition-[width] duration-200 ease-out min-[900px]:w-[var(--worker-sidebar-width,280px)]"
        />
      )}

      {isNarrow && overlayOpen && (
        <button
          type="button"
          className="fixed inset-0 z-[890] bg-bg-overlay min-[900px]:hidden"
          aria-label="Collapse sidebar"
          onClick={() => setOverlayOpen(false)}
        />
      )}

      <aside
        className={`fixed bottom-0 left-0 z-[900] flex flex-col border-r border-border-default bg-bg-elevated top-[84px] min-[769px]:top-[70px] transition-[width] duration-200 ease-out ${
          showLabels ? 'w-[280px]' : 'w-[72px]'
        }`}
        aria-label="Worker navigation"
      >
        <div
          className={`flex border-b border-border-default px-3 py-3 ${
            showLabels ? 'items-center gap-2' : 'flex-col items-center gap-2'
          }`}
        >
          {showLabels ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <Badge variant="gray" fill="subtle" size="lg">
                Worker
              </Badge>
            </div>
          ) : null}
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            aria-label={showLabels ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={showLabels}
            onClick={toggleSidebar}
          >
            {showLabels ? (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3 [scrollbar-color:var(--border-default)_transparent] [scrollbar-width:thin]">
          <div className={`flex flex-col ${showLabels ? 'gap-4' : 'gap-1'}`}>
            {NAV_GROUPS.map((group) => (
              <div key={group.id}>
                {showLabels && group.label ? (
                  <p className="mb-1.5 px-3 text-body-sm font-medium text-fg-tertiary">
                    {group.label}
                  </p>
                ) : null}
                {!showLabels && group.id !== 'home' ? (
                  <div className="mx-auto my-1.5 h-px w-6 bg-border-default" aria-hidden="true" />
                ) : null}
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = selectedId === item.id;
                    const isNotifications = item.id === 'notifications';
                    const countLabel = unreadCount > 99 ? '99+' : String(unreadCount);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={itemClass(selected, !showLabels)}
                          aria-label={
                            isNotifications && unreadCount > 0
                              ? `${item.label}, ${unreadCount} unread`
                              : item.label
                          }
                          aria-current={selected ? 'page' : undefined}
                          title={showLabels ? undefined : item.label}
                          onClick={() => go(item)}
                        >
                          <span className="relative inline-flex shrink-0">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {isNotifications && !showLabels && unreadCount > 0 ? (
                              <span
                                className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-bg-error-solid"
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                          {showLabels ? (
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          ) : null}
                          {isNotifications && showLabels && unreadCount > 0 ? (
                            <Badge variant="error" size="lg" className="tabular-nums">
                              {countLabel}
                            </Badge>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="border-t border-border-default p-3">
          <div
            className={`mb-2 flex border-b border-border-default pb-3 ${
              showLabels ? 'items-center gap-3 px-1' : 'justify-center'
            }`}
          >
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full bg-bg-secondary ring-1 ring-border-default">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                    const fallback = event.currentTarget.nextElementSibling;
                    if (fallback) fallback.hidden = false;
                  }}
                />
              ) : null}
              <div
                hidden={Boolean(photoUrl)}
                className="flex h-full w-full items-center justify-center text-body-sm font-medium text-fg-primary"
                aria-hidden="true"
              >
                {initials}
              </div>
            </div>
            {showLabels ? (
              <p className="min-w-0 flex-1 truncate text-body-md font-medium text-fg-primary" title={name}>
                {name}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className={`flex w-full cursor-pointer items-center rounded-sm py-2 text-body-sm font-medium text-fg-error hover:bg-bg-error-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
              showLabels ? 'gap-3 px-3' : 'justify-center px-3'
            }`}
            aria-label="Sign Out"
            title={showLabels ? undefined : 'Sign Out'}
            onClick={() => setSignOutOpen(true)}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {showLabels && 'Sign Out'}
          </button>
        </div>
      </aside>

      <SignOutConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        confirming={signingOut}
        onConfirm={confirmSignOut}
      />
    </>
  );
};

export default DashboardSidebar;
