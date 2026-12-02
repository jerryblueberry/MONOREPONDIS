import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FileText, Scale, Settings, ShieldCheck } from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { cn } from '../../../lib/cn';

const NAV = [
  { id: 'general', label: 'General', path: '/admin/settings/general', Icon: Settings },
  { id: 'platform', label: 'Platform', path: '/admin/settings/platform', Icon: Scale },
  { id: 'consent', label: 'Consent versions', path: '/admin/settings/consent', Icon: FileText },
  { id: 'security', label: 'Security', path: '/admin/settings/security', Icon: ShieldCheck },
];

const AdminSettingsShell = ({ title, description, children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.title = `${title} | Admin settings`;
  }, [title]);

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Settings' },
          { label: title },
        ]}
      />
      <header className="min-w-0">
        <p className="text-body-sm text-fg-secondary">Admin settings</p>
        <div className="mt-1 flex min-w-0 flex-col gap-2 md:flex-row md:items-baseline md:gap-4">
          <h1 className="shrink-0 text-display-xs font-semibold text-fg-primary">{title}</h1>
          {description ? (
            <p className="min-w-0 flex-1 text-body-sm text-fg-secondary">{description}</p>
          ) : null}
        </div>
      </header>

      <nav
        aria-label="Admin settings sections"
        className="sticky top-0 z-10 -mx-4 flex flex-wrap gap-0 border-y border-border-default bg-bg-secondary px-4"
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

      <div className="min-w-0 w-full">{children}</div>
    </AdminPage>
  );
};

export default AdminSettingsShell;
