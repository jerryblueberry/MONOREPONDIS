import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileText,
  Flag,
  FolderOpen,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  User,
  Users,
  Heart,
} from 'lucide-react';
import { Badge } from '../../ui/badge';
import { SignOutConfirmDialog } from '../../common/SignOutConfirmDialog';
import { useAuth } from '../../../hooks/useAuth';
import { getClientProfile, listMyTeamMemberships } from '../../../api/clientProfile';
import { filterSelectClass } from '../../admin/RecordCard';

const SIDEBAR_KEY = 'client-sidebar-collapsed';
const RAIL_WIDTH = '72px';
const FULL_WIDTH = '280px';

/** Phase-2 product surfaces — ungated once routes + pages ship. */
const CLIENT_NAV_FLAGS = {
  workforceMessages: true,
  documents: true,
  team: true,
  analytics: true,
};

const itemClass = (selected, compact) =>
  [
    'flex w-full cursor-pointer items-center rounded-sm py-2 text-left text-body-sm',
    'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
    compact ? 'justify-center px-3' : 'gap-3 px-3',
    selected
      ? 'bg-bg-brand-subtle font-medium text-fg-brand'
      : 'text-fg-primary hover:bg-bg-secondary',
  ].join(' ');

const childClass = (selected) =>
  [
    'flex w-full cursor-pointer items-center gap-3 rounded-sm py-2 pl-10 pr-3 text-left text-body-sm',
    'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
    selected
      ? 'bg-bg-brand-subtle font-medium text-fg-brand'
      : 'text-fg-secondary hover:bg-bg-secondary hover:text-fg-primary',
  ].join(' ');

const ORG_STORAGE_KEY = 'actingOrgProfileId';

const ClientSidebar = ({ navigate: navigateProp, reserveSpace = true }) => {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const routerNavigate = useNavigate();
  const navigate = navigateProp || routerNavigate;
  const location = useLocation();
  const [actingOrgId, setActingOrgId] = useState(() => {
    try {
      return localStorage.getItem(ORG_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 899px)').matches);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [openMenus, setOpenMenus] = useState({});
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const showLabels = isNarrow ? overlayOpen : !collapsed;

  const { data: profileData } = useQuery({
    queryKey: ['clientProfile'],
    queryFn: async () => {
      try {
        const res = await getClientProfile();
        return res.data?.profile || null;
      } catch {
        return null;
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: membershipsData } = useQuery({
    queryKey: ['clientProfile', 'team', 'my-memberships'],
    queryFn: async () => {
      try {
        const res = await listMyTeamMemberships();
        return res.success ? res.data?.memberships || [] : [];
      } catch {
        return [];
      }
    },
    staleTime: 60_000,
  });

  const memberships = membershipsData || [];

  const onOrgChange = (orgProfileId) => {
    setActingOrgId(orgProfileId);
    try {
      if (orgProfileId) localStorage.setItem(ORG_STORAGE_KEY, orgProfileId);
      else localStorage.removeItem(ORG_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    queryClient.invalidateQueries({ queryKey: ['clientProfile'] });
  };

  const accountType = profileData?.accountType || 'individual';
  const isOrganization = accountType === 'organization';

  const menuItems = useMemo(() => {
    const profileChildren = [
      { id: 'basic-info', label: 'Basic Information', icon: User, path: '/client/profile' },
      ...(!isOrganization
        ? [
          { id: 'preferences', label: 'Care Preferences', icon: Heart, path: '/client/profile/preferences' },
          { id: 'care-plan', label: 'Care Plan', icon: ClipboardList, path: '/client/profile/care-plan' },
        ]
        : []),
      { id: 'communication', label: 'Communication', icon: MessageSquare, path: '/client/profile/communication' },
    ];

    const workforceChildren = [
      { id: 'requests', label: 'Job Requests', icon: ClipboardList, path: '/client/workforce/requests' },
      ...(CLIENT_NAV_FLAGS.workforceMessages
        ? [{ id: 'messages', label: 'Messages', icon: MessageSquare, path: '/client/workforce/messages' }]
        : []),
      { id: 'sessions', label: 'Sessions', icon: History, path: '/client/workforce/sessions' },
    ];

    return [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: '/client-dashboard' },
      { id: 'profile', label: 'Profile', icon: User, children: profileChildren },
      {
        id: 'workforce',
        label: 'Workforce',
        icon: Users,
        children: workforceChildren,
      },
      ...(CLIENT_NAV_FLAGS.documents
        ? [{
          id: 'documents',
          label: 'Documents',
          icon: FolderOpen,
          children: [
            { id: 'all-documents', label: 'All Documents', icon: FileText, path: '/client/documents' },
            { id: 'pending-verification', label: 'Pending Verification', icon: Flag, path: '/client/documents/pending' },
            { id: 'expiring-soon', label: 'Expiring Soon', icon: History, path: '/client/documents/expiring' },
          ],
        }]
        : []),
      {
        id: 'billing',
        label: 'Billing & Payments',
        icon: CreditCard,
        children: [
          { id: 'billing-preferences', label: 'Billing Preferences', icon: Receipt, path: '/client/billing/preferences' },
          { id: 'invoices', label: 'Invoices', icon: FileText, path: '/client/billing/invoices' },
        ],
      },
      ...(isOrganization && CLIENT_NAV_FLAGS.team
        ? [{
          id: 'team',
          label: 'Team Management',
          icon: Users,
          children: [
            { id: 'members', label: 'Team Members', icon: Users, path: '/client/team/members' },
            { id: 'invitations', label: 'Invitations', icon: ClipboardList, path: '/client/team/invitations' },
            { id: 'permissions', label: 'Roles & Permissions', icon: Shield, path: '/client/team/permissions' },
          ],
        }]
        : []),
      ...(CLIENT_NAV_FLAGS.analytics
        ? [{
          id: 'analytics',
          label: 'Analytics & Insights',
          icon: Activity,
          children: [
            { id: 'engagement', label: 'Engagement Metrics', icon: Activity, path: '/client/analytics/engagement' },
            { id: 'activity', label: 'Activity History', icon: History, path: '/client/analytics/activity' },
            { id: 'audit-log', label: 'Audit Log', icon: History, path: '/client/analytics/audit-log' },
          ],
        }]
        : []),
      {
        id: 'settings',
        label: 'Settings',
        icon: Settings,
        children: [
          { id: 'general', label: 'General Settings', icon: Settings, path: '/client/settings/general' },
          { id: 'security', label: 'Security & Privacy', icon: Shield, path: '/client/settings/security' },
          { id: 'notifications', label: 'Notifications', icon: Bell, path: '/client/settings/notifications' },
          { id: 'consents', label: 'Consents & Privacy', icon: ShieldCheck, path: '/client/settings/consents' },
          { id: 'locale', label: 'Language & Region', icon: Languages, path: '/client/settings/locale' },
        ],
      },
    ];
  }, [isOrganization]);

  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      '--client-sidebar-width',
      collapsed ? RAIL_WIDTH : FULL_WIDTH,
    );
    return () => {
      document.documentElement.style.removeProperty('--client-sidebar-width');
    };
  }, [collapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(collapsed));
    } catch {
      // Collapse still works for this visit if storage is blocked.
    }
  }, [collapsed]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 899px)');
    const onChange = () => setIsNarrow(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const currentPath = location.pathname;
    let selectedChildId = null;
    let parentId = null;

    menuItems.forEach((item) => {
      if (item.path === currentPath) {
        selectedChildId = item.id;
      }
      item.children?.forEach((child) => {
        if (child.path === currentPath) {
          selectedChildId = child.id;
          parentId = item.id;
        }
      });
    });

    if (!selectedChildId && currentPath.includes('client-dashboard')) {
      selectedChildId = 'dashboard';
    }

    if (parentId) {
      setOpenMenus((prev) => ({ ...prev, [parentId]: true }));
    }
  }, [location.pathname, menuItems]);

  const selectedId = useMemo(() => {
    const currentPath = location.pathname;
    for (const item of menuItems) {
      if (item.path === currentPath) return item.id;
      const child = item.children?.find((entry) => entry.path === currentPath);
      if (child) return child.id;
    }
    if (currentPath.includes('client-dashboard')) return 'dashboard';
    return '';
  }, [location.pathname, menuItems]);

  const user = auth?.user;
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || 'Client';
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const photoUrl = user?.profilePicture || user?.profilepicture || '';

  const go = async (path) => {
    if (isNarrow) setOverlayOpen(false);
    if (path) navigate(path);
  };

  const confirmSignOut = async () => {
    setSigningOut(true);
    if (isNarrow) setOverlayOpen(false);
    try {
      await auth?.signOut?.(false);
    } catch {
      // Leave the session screen even if the request fails.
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

  const onParentClick = (item) => {
    if (!item.children) {
      go(item.path);
      return;
    }
    if (!showLabels) {
      if (isNarrow) setOverlayOpen(true);
      else setCollapsed(false);
      setOpenMenus((prev) => ({ ...prev, [item.id]: true }));
      return;
    }
    setOpenMenus((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
  };

  return (
    <>
      {reserveSpace ? (
        <div
          aria-hidden="true"
          className="w-[72px] shrink-0 transition-[width] duration-200 ease-out min-[900px]:w-[var(--client-sidebar-width,280px)]"
        />
      ) : null}

      {isNarrow && overlayOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-[890] bg-bg-overlay min-[900px]:hidden"
          aria-label="Collapse sidebar"
          onClick={() => setOverlayOpen(false)}
        />
      ) : null}

      <aside
        className={`fixed bottom-0 left-0 z-[900] flex flex-col border-r border-border-default bg-bg-elevated top-[84px] min-[769px]:top-[70px] transition-[width] duration-200 ease-out ${
          showLabels ? 'w-[280px]' : 'w-[72px]'
        }`}
        aria-label="Client navigation"
      >
        <div
          className={`flex border-b border-border-default px-3 py-3 ${
            showLabels ? 'items-center gap-2' : 'flex-col items-center gap-2'
          }`}
        >
          {showLabels ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <Badge variant="gray" fill="subtle" size="lg">
                Client
              </Badge>
              <Badge variant="brand" fill="subtle" size="lg">
                {isOrganization ? 'Organization' : 'Individual'}
              </Badge>
            </div>
          ) : null}
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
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

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2 [scrollbar-color:var(--border-default)_transparent] [scrollbar-width:thin]">
          <ul className="flex flex-col gap-0.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isOpen = Boolean(openMenus[item.id]);
              const childSelected = item.children?.some((child) => child.id === selectedId);
              const selected = selectedId === item.id || Boolean(childSelected);

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={itemClass(selected, !showLabels)}
                    aria-label={item.label}
                    aria-expanded={item.children ? isOpen && showLabels : undefined}
                    aria-current={!item.children && selected ? 'page' : undefined}
                    title={showLabels ? undefined : item.label}
                    onClick={() => onParentClick(item)}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {showLabels ? <span className="min-w-0 flex-1 truncate">{item.label}</span> : null}
                    {showLabels && item.children ? (
                      isOpen
                        ? <ChevronDown className="h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
                        : <ChevronRight className="h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
                    ) : null}
                  </button>

                  {showLabels && item.children && isOpen ? (
                    <ul className="mt-0.5 flex flex-col gap-0.5">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        const childIsSelected = selectedId === child.id;
                        return (
                          <li key={child.id}>
                            <button
                              type="button"
                              className={childClass(childIsSelected)}
                              aria-label={child.label}
                              aria-current={childIsSelected ? 'page' : undefined}
                              onClick={() => go(child.path)}
                            >
                              <ChildIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 flex-1 truncate">{child.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border-default p-3">
          {memberships.length > 0 && showLabels ? (
            <label className="mb-3 block border-b border-border-default pb-3">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
                Acting as
              </span>
              <select
                className={filterSelectClass}
                value={actingOrgId}
                onChange={(event) => onOrgChange(event.target.value)}
                aria-label="Organisation context"
              >
                <option value="">My profile</option>
                {memberships.map((row) => (
                  <option key={row.orgProfileId} value={row.orgProfileId}>
                    {row.organizationName || 'Organisation'}
                    {row.role ? ` (${row.role})` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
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
            {showLabels ? 'Sign Out' : null}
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

export default ClientSidebar;
