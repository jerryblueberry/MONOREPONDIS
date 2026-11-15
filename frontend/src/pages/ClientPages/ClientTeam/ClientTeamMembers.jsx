import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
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
import { useTeamMembers } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const statusVariant = (status) => {
  const key = String(status || '').toLowerCase();
  if (key === 'active') return 'success';
  if (key === 'pending') return 'warning';
  if (key === 'inactive' || key === 'removed') return 'error';
  return 'gray';
};

const personOf = (member) => {
  const user = member?.user;
  if (!user) return { name: '—', email: '' };
  const name =
    user.name
    || [user.firstName, user.lastName].filter(Boolean).join(' ')
    || user.email
    || '—';
  return { name, email: user.email || '' };
};

export default function ClientTeamMembers() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch, removeAsync, isRemoving } = useTeamMembers();
  const members = data?.members || [];

  useEffect(() => {
    document.title = 'Team members | Client';
  }, []);

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Team' },
              { label: 'Members' },
            ]}
          />
          <header className="mt-6 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">Team members</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                People who can help manage this organisation account. Invite new members from
                Invitations.
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="cursor-pointer"
              onClick={() => navigate('/client/team/invitations')}
            >
              Invite member
            </Button>
          </header>
        </div>

        {isError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Team could not be loaded</p>
            <p className="mt-1 text-body-sm">
              {error?.response?.data?.message || error?.message || 'Organisation accounts only'}
            </p>
            <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table aria-label="Team members" className="min-w-[48rem]" containerClassName="min-h-0 flex-1">
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Invited</TableHead>
                <TableHead className="w-28">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading…
                    </span>
                  </TableCell>
                </TableRow>
              ) : members.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">
                      No team members yet. Invite a colleague who already has a client account.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                members.map((member) => {
                  const person = personOf(member);
                  return (
                    <TableRow key={member._id}>
                      <TableCell className={cellRule}>
                        <p className="text-body-md text-fg-primary">{person.name}</p>
                        {person.email ? (
                          <p className="text-body-sm text-fg-secondary">{person.email}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Badge variant="brand" size="lg" className="capitalize">
                          {member.role || 'staff'}
                        </Badge>
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Badge variant={statusVariant(member.status)} size="lg" className="capitalize">
                          {member.status || 'pending'}
                        </Badge>
                      </TableCell>
                      <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                        {member.invitedAt ? format(new Date(member.invitedAt), 'd MMM yyyy') : '—'}
                      </TableCell>
                      <TableCell className={cellRule}>
                        {member.role !== 'owner' ? (
                          <Button
                            type="button"
                            variant="tertiary"
                            size="sm"
                            destructive
                            className="cursor-pointer"
                            disabled={isRemoving}
                            onClick={async () => {
                              if (!window.confirm(`Remove ${person.name} from the team?`)) return;
                              await removeAsync(member._id);
                            }}
                          >
                            Remove
                          </Button>
                        ) : (
                          <span className="text-body-sm text-fg-tertiary">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </ClientPage>
  );
}
