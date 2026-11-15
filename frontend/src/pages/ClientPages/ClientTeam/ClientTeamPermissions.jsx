import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { useTeamPermissions } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const PERM_LABELS = [
  ['canEditProfile', 'Edit profile'],
  ['canPostJobs', 'Post jobs'],
  ['canManageWorkers', 'Manage workers'],
  ['canViewDocuments', 'View documents'],
  ['canManageTeam', 'Manage team'],
];

export default function ClientTeamPermissions() {
  const navigate = useNavigate();
  const { data: matrix, isLoading, isError, error, refetch } = useTeamPermissions();
  const roles = matrix ? Object.keys(matrix) : [];

  useEffect(() => {
    document.title = 'Roles & permissions | Client';
  }, []);

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Team', onClick: () => navigate('/client/team/members') },
              { label: 'Permissions' },
            ]}
          />
          <header className="mt-6 mb-4">
            <h1 className="text-display-xs font-semibold text-fg-primary">Roles & permissions</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Default capability matrix for organisation roles. Assign roles when inviting members.
            </p>
          </header>
        </div>

        {isLoading ? (
          <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading…
          </p>
        ) : isError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Permissions could not be loaded</p>
            <p className="mt-1 text-body-sm">{error?.message}</p>
            <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table aria-label="Permissions matrix" className="min-w-[40rem]" containerClassName="min-h-0 flex-1">
            <TableHeader>
              <TableRow>
                <TableHead>Capability</TableHead>
                {roles.map((role) => (
                  <TableHead key={role} className="capitalize">
                    {role}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {PERM_LABELS.map(([key, label]) => (
                <TableRow key={key}>
                  <TableCell className={`${cellRule} text-body-md text-fg-primary`}>{label}</TableCell>
                  {roles.map((role) => (
                    <TableCell key={`${role}-${key}`} className={cellRule}>
                      <Badge variant={matrix[role]?.[key] ? 'success' : 'gray'} size="lg">
                        {matrix[role]?.[key] ? 'Yes' : 'No'}
                      </Badge>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </ClientPage>
  );
}
