import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Briefcase,
  Calendar,
  ChevronDown,
  ClipboardList,
  Clock,
  ScrollText,
  Cloud,
  Folder,
  LayoutDashboard,
  Library,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UserPlus,
  Users
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { SignOutConfirmDialog } from '../common/SignOutConfirmDialog';
import { useAuth } from '../../hooks/useAuth';
import { prefetchAdminDashboard } from '../../api/adminDashboard';

const MENU = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: '/admin-dashboard' },
  {
    id: 'ops-queues',
    label: 'Operational queues',
    icon: ClipboardList,
    path: '/admin/queues',
  },
  {
    id: 'people',
    label: 'People & marketplace',
    icon: Users,
    children: [
      { id: 'all-users', label: 'All Users', icon: Users, path: '/admin/users' },
      { id: 'add-user', label: 'Add User', icon: UserPlus, path: '/users/add' },
      { id: 'workers', label: 'Workers', icon: Users, path: '/admin/workers' },
      { id: 'all-clients', label: 'All Clients', icon: Users, path: '/admin/clients' },
      {
        id: 'awaiting-verification',
        label: 'Awaiting verification',
        icon: ShieldCheck,
        path: '/admin/clients?status=submitted',
      },
      {
        id: 'matching-assignments',
        label: 'Matching & assignments',
        icon: Briefcase,
        path: '/admin/matching',
      },
      {
        id: 'matching-utilization',
        label: 'Utilization',
        icon: ClipboardList,
        path: '/admin/matching/utilization',
      },
      {
        id: 'roster-centre',
        label: 'Roster',
        icon: Calendar,
        path: '/admin/roster',
      },
      {
        id: 'worker-availability',
        label: 'Availability',
        icon: Calendar,
        path: '/admin/availability',
      },
      {
        id: 'marketplace-insights',
        label: 'Marketplace insights',
        icon: LayoutDashboard,
        path: '/admin/insights',
      },
    ],
  },
  {
    id: 'compliance-quality',
    label: 'Compliance & quality',
    icon: ShieldCheck,
    children: [
      {
        id: 'worker-compliance',
        label: 'Worker compliance',
        icon: ShieldCheck,
        path: '/admin/compliance/workers',
      },
      {
        id: 'doc-verification',
        label: 'Document verification',
        icon: Folder,
        path: '/admin/compliance/documents',
      },
      {
        id: 'doc-expiry',
        label: 'Document expiry',
        icon: Clock,
        path: '/admin/compliance/document-expiry',
      },
      { id: 'all-timesheets', label: 'Timesheets', icon: Clock, path: '/time-sheets' },
      {
        id: 'progress-note-reviews',
        label: 'Progress note reviews',
        icon: ClipboardList,
        path: '/time-sheets?view=progress-notes',
      },
      {
        id: 'care-record-compliance',
        label: 'Care record compliance',
        icon: ShieldCheck,
        path: '/admin/care-record-compliance',
      },
      {
        id: 'care-record-policy',
        label: 'Care record policy',
        icon: Settings,
        path: '/admin/care-record-policy',
      },
      {
        id: 'care-record-logs',
        label: 'Care record logs',
        icon: ScrollText,
        path: '/admin/care-record-logs',
      },
      {
        id: 'progress-note-templates',
        label: 'Note templates',
        icon: ClipboardList,
        path: '/admin/progress-note-templates',
      },
      { id: 'certification-types', label: 'Certification types', icon: Award, path: '/certification-types' },
      {
        id: 'cloudinary-documents',
        label: 'Cloudinary documents',
        icon: Cloud,
        path: '/admin/cleanup-documents',
      },
    ],
  },
  {
    id: 'Reference',
    label: 'References',
    icon: Library,
    children: [
      { id: 'questionnaire', label: 'Questionnaire', icon: ClipboardList, path: '/admin-reference/questions' },
      { id: 'allReferences', label: 'All references', icon: ClipboardList, path: '/admin/all-references' },
    ],
  },
  {
    id: 'governance',
    label: 'Governance',
    icon: ShieldCheck,
    children: [
      {
        id: 'platform-settings',
        label: 'Platform settings',
        icon: Settings,
        path: '/admin/settings/platform',
      },
      {
        id: 'compliance-requirements',
        label: 'Compliance requirements',
        icon: ShieldCheck,
        path: '/admin/compliance/requirements',
      },
      {
        id: 'consent-versions',
        label: 'Consent versions',
        icon: ScrollText,
        path: '/admin/settings/consent',
      },
      {
        id: 'incidents',
        label: 'Incidents',
        icon: ClipboardList,
        path: '/admin/incidents',
      },
      {
        id: 'platform-audit',
        label: 'Platform audit',
        icon: ScrollText,
        path: '/admin/platform-audit',
      },
    ],
  },
  {
    id: 'settings',
    label: 'Administration',
    icon: Settings,
    children: [
      { id: 'general', label: 'General', icon: Settings, path: '/admin/settings/general' },
      { id: 'security', label: 'Security', icon: ShieldCheck, path: '/admin/settings/security' },
    ],
  },
];

const pathMatchesLocation = (itemPath, { pathname, search }) => {
  if (!itemPath) return false;
  const [pathOnly, query = ''] = itemPath.split('?');
  if (pathOnly !== pathname) return false;
  if (!query) return true;
  const required = new URLSearchParams(query);
  const current = new URLSearchParams(search || '');
  return [...required].every(([key, value]) => current.get(key) === value);
};

const findByLocation = (items, location) => {
  // Prefer exact query matches first (e.g. awaiting verification).
  for (const item of items) {
    if (item.path?.includes('?') && pathMatchesLocation(item.path, location)) return item.id;
    if (item.children) {
      const match = findByLocation(item.children, location);
      if (match) return match;
    }
  }
  for (const item of items) {
    if (item.path && !item.path.includes('?') && pathMatchesLocation(item.path, location)) {
      return item.id;
    }
    if (item.children) {
      const match = findByLocation(item.children, location);
      if (match) return match;
    }
  }
  return null;
};

const findParent = (items, childId) => {
  for (const item of items) {
    if (item.children?.some((child) => child.id === childId)) return item.id;
  }
  return null;
};

const SIDEBAR_KEY = 'admin-sidebar-collapsed';
const RAIL_WIDTH = '72px';
const FULL_WIDTH = '280px';

const itemClass = (selected, compact) =>
  [
    'flex w-full cursor-pointer items-center rounded-sm py-2 text-left text-body-sm',
    'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
    compact ? 'justify-center px-3' : 'gap-3 px-3',
    selected
      ? 'bg-bg-brand-subtle font-medium text-fg-brand'
      : 'text-fg-primary hover:bg-bg-secondary'
  ].join(' ');

const AdminSidebar = ({ navigate }) => {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const go = navigate || routerNavigate;
  const queryClient = useQueryClient();
  const auth = useAuth();
  const user = auth?.user;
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
  const [selectedItem, setSelectedItem] = useState('dashboard');
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const showLabels = isNarrow ? overlayOpen : !collapsed;

  useLayoutEffect(() => {
    document.documentElement.style.setProperty(
      '--admin-sidebar-width',
      collapsed ? RAIL_WIDTH : FULL_WIDTH
    );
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
    const matchingItemId = findByLocation(MENU, location);
    if (matchingItemId) {
      setSelectedItem(matchingItemId);
      const parentMenuId = findParent(MENU, matchingItemId);
      if (parentMenuId) setOpenMenus((prev) => ({ ...prev, [parentMenuId]: true }));
      return;
    }
    if (location.pathname.includes('admin-dashboard')) setSelectedItem('dashboard');
    else if (location.pathname.includes('admin-reference')) setSelectedItem('questionnaire');
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (user?.role !== 'admin') return undefined;
    const timer = window.setTimeout(() => prefetchAdminDashboard(queryClient), 400);
    return () => window.clearTimeout(timer);
  }, [queryClient, user?.role]);

  const handleItemClick = async (itemId, path) => {
    setSelectedItem(itemId);
    if (isNarrow) setOverlayOpen(false);
    if (path) go(path);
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
    go('/', { replace: true });
  };

  const toggleSidebar = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (window.matchMedia('(max-width: 899px)').matches) setOverlayOpen((value) => !value);
    else setCollapsed((value) => !value);
  };

  const openGroup = (menuId) => {
    if (!showLabels) {
      if (isNarrow) setOverlayOpen(true);
      else setCollapsed(false);
      setOpenMenus((prev) => ({ ...prev, [menuId]: true }));
      return;
    }
    setOpenMenus((prev) => ({ ...prev, [menuId]: !prev[menuId] }));
  };

  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Admin';
  const roleLabel = user?.role === 'admin' ? 'Super Admin' : (user?.role || 'Admin');
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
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
        aria-label="Admin navigation"
      >
        <div
          className={`flex border-b border-border-default px-3 py-3 ${
            showLabels ? 'items-center gap-2' : 'flex-col items-center gap-2'
          }`}
        >
          {showLabels ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <Badge variant="gray" fill="subtle" size="lg" className="capitalize">
                {roleLabel}
              </Badge>
              <Badge variant="brand" fill="subtle" size="lg">
                Pro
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

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2 [scrollbar-color:var(--border-default)_transparent] [scrollbar-width:thin]">
          <ul className="flex flex-col gap-0.5">
            {MENU.map((item) => {
              const Icon = item.icon;
              const expanded = Boolean(openMenus[item.id]);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={itemClass(selectedItem === item.id, !showLabels)}
                    aria-label={item.label}
                    aria-expanded={item.children ? expanded : undefined}
                    title={showLabels ? undefined : item.label}
                    onMouseEnter={
                      item.id === 'dashboard'
                        ? () => prefetchAdminDashboard(queryClient)
                        : undefined
                    }
                    onFocus={
                      item.id === 'dashboard'
                        ? () => prefetchAdminDashboard(queryClient)
                        : undefined
                    }
                    onClick={() => (item.children ? openGroup(item.id) : handleItemClick(item.id, item.path))}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {showLabels && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                    {showLabels && item.children && (
                      <ChevronDown className={`h-4 w-4 shrink-0 text-fg-tertiary transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                    )}
                  </button>
                  {showLabels && item.children && expanded && (
                    <ul className="mt-0.5 flex flex-col gap-0.5 pl-4">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <li key={child.id}>
                            <button
                              type="button"
                              className={itemClass(selectedItem === child.id, false)}
                              onClick={() => handleItemClick(child.id, child.path)}
                            >
                              <ChildIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 flex-1 truncate">{child.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border-default p-3">
          <div
            className={`mb-2 flex border-b border-border-default pb-3 ${
              showLabels ? 'items-center gap-3 px-1' : 'justify-center'
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg-secondary text-body-sm font-medium text-fg-primary ring-1 ring-border-default">
              {initials}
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

export default AdminSidebar;
