import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Bell,
  ChevronDown,
  ClipboardList,
  Clock,
  Cloud,
  DatabaseBackup,
  Folder,
  KeyRound,
  Languages,
  LayoutDashboard,
  Library,
  LogOut,
  Mail,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  ShieldCheck,
  UserPlus,
  Users
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { useAuth } from '../../hooks/useAuth';
import { prefetchAdminDashboard } from '../../api/adminDashboard';

const MENU = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: '/admin-dashboard' },
  { id: 'questionnaire', label: 'Manage Questionnaire', icon: ClipboardList, path: '/admin-reference/questions' },
  {
    id: 'Reference',
    label: 'Reference',
    icon: Library,
    children: [
      { id: 'allReferences', label: 'All References', icon: ClipboardList, path: '/admin/all-references' }
    ]
  },
  {
    id: 'users',
    label: 'User Management',
    icon: Users,
    children: [
      { id: 'all-users', label: 'All Users', icon: Users, path: '/admin/users' },
      { id: 'add-user', label: 'Add User', icon: UserPlus, path: '/users/add' },
      { id: 'user-roles', label: 'Roles & Permissions', icon: Shield, path: '/users/roles' }
    ]
  },
  {
    id: 'clients',
    label: 'Client Management',
    icon: Users,
    children: [
      { id: 'all-clients', label: 'All Clients', icon: Users, path: '/admin/clients' },
      { id: 'add-client', label: 'Add Client', icon: UserPlus, path: '/clients/add' },
      { id: 'client-roles', label: 'Roles & Permissions', icon: Shield, path: '/clients/roles' }
    ]
  },
  {
    id: 'timesheet',
    label: 'Timesheets',
    icon: Clock,
    children: [
      { id: 'all-timesheets', label: 'View All TimeSheets', icon: Clock, path: '/time-sheets' }
    ]
  },
  {
    id: 'certifications',
    label: 'Certifications',
    icon: Award,
    children: [
      { id: 'certification-types', label: 'Certification Types', icon: Award, path: '/certification-types' }
    ]
  },
  {
    id: 'documents',
    label: 'Document Management',
    icon: Folder,
    children: [
      { id: 'cloudinary-documents', label: 'Cloudinary Documents', icon: Cloud, path: '/admin/cleanup-documents' }
    ]
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    children: [
      { id: 'general', label: 'General', icon: Settings, path: '/settings/general' },
      { id: 'security', label: 'Security', icon: ShieldCheck, path: '/settings/security' },
      { id: 'backup', label: 'Backup', icon: DatabaseBackup, path: '/settings/backup' },
      { id: 'integrations', label: 'Integrations', icon: Cloud, path: '/settings/integrations' },
      { id: 'api-keys', label: 'API Keys', icon: KeyRound, path: '/settings/api' },
      { id: 'notifications', label: 'Notifications', icon: Bell, path: '/settings/notifications' },
      { id: 'email', label: 'Email Settings', icon: Mail, path: '/settings/email' },
      { id: 'sms', label: 'SMS Settings', icon: MessageSquare, path: '/settings/sms' },
      { id: 'localization', label: 'Localization', icon: Languages, path: '/settings/localization' },
      { id: 'appearance', label: 'Appearance', icon: Palette, path: '/settings/appearance' }
    ]
  }
];

const findByPath = (items, path) => {
  for (const item of items) {
    if (item.path === path) return item.id;
    if (item.children) {
      const match = findByPath(item.children, path);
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
    const matchingItemId = findByPath(MENU, location.pathname);
    if (matchingItemId) {
      setSelectedItem(matchingItemId);
      const parentMenuId = findParent(MENU, matchingItemId);
      if (parentMenuId) setOpenMenus((prev) => ({ ...prev, [parentMenuId]: true }));
      return;
    }
    if (location.pathname.includes('admin-dashboard')) setSelectedItem('dashboard');
    else if (location.pathname.includes('admin-reference')) setSelectedItem('questionnaire');
  }, [location.pathname]);

  useEffect(() => {
    if (user?.role !== 'admin') return undefined;
    const timer = window.setTimeout(() => prefetchAdminDashboard(queryClient), 400);
    return () => window.clearTimeout(timer);
  }, [queryClient, user?.role]);

  const handleItemClick = async (itemId, path) => {
    setSelectedItem(itemId);
    if (isNarrow) setOverlayOpen(false);
    if (itemId === 'logout') {
      try {
        await auth?.signOut?.(false);
      } catch {
        // Still leave the session screen if the request fails.
      }
      go('/', { replace: true });
      return;
    }
    if (path) go(path);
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
        <div className={`flex border-b border-border-default py-3 ${showLabels ? 'items-center gap-3 px-4' : 'flex-col items-center gap-2 px-2'}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg-secondary text-body-sm font-medium text-fg-primary">
            {initials}
          </div>
          {showLabels && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-body-md font-medium text-fg-primary">{name}</p>
                <p className="truncate text-body-sm capitalize text-fg-secondary">{roleLabel}</p>
              </div>
              <Badge variant="gray" size="lg">Pro</Badge>
            </>
          )}
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            aria-label={showLabels ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={showLabels}
            onClick={toggleSidebar}
          >
            {showLabels ? <PanelLeftClose className="h-4 w-4" aria-hidden="true" /> : <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />}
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
          <button
            type="button"
            className={`flex w-full cursor-pointer items-center rounded-sm py-2 text-body-sm font-medium text-fg-error hover:bg-bg-error-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
              showLabels ? 'gap-3 px-3' : 'justify-center px-3'
            }`}
            aria-label="Logout"
            title={showLabels ? undefined : 'Logout'}
            onClick={() => handleItemClick('logout')}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {showLabels && 'Logout'}
          </button>
        </div>
      </aside>
    </>
  );
};

export default AdminSidebar;
