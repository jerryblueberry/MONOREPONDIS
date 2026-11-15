import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input/input';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { useTeamInvitations } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';
const ROLES = ['manager', 'staff', 'viewer'];

export default function ClientTeamInvitations() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch, inviteAsync, isInviting, cancelAsync, isCancelling } =
    useTeamInvitations();
  const invitations = data?.invitations || [];
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');

  useEffect(() => {
    document.title = 'Team invitations | Client';
  }, []);

  const onInvite = async (event) => {
    event.preventDefault();
    await inviteAsync({ email: email.trim(), role });
    setOpen(false);
    setEmail('');
    setRole('staff');
  };

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Team', onClick: () => navigate('/client/team/members') },
              { label: 'Invitations' },
            ]}
          />
          <header className="mt-6 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">Invitations</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Invite by email. Existing accounts become pending members; new emails get a 7-day
                accept link after they register.
              </p>
            </div>
            <Button type="button" variant="primary" size="md" className="cursor-pointer" onClick={() => setOpen(true)}>
              New invitation
            </Button>
          </header>
        </div>

        {isError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Invitations could not be loaded</p>
            <p className="mt-1 text-body-sm">{error?.response?.data?.message || error?.message}</p>
            <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table aria-label="Pending invitations" className="min-w-[44rem]" containerClassName="min-h-0 flex-1">
            <TableHeader>
              <TableRow>
                <TableHead>Invitee</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Invited</TableHead>
                <TableHead className="w-28">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading…
                    </span>
                  </TableCell>
                </TableRow>
              ) : invitations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">No pending invitations.</p>
                  </TableCell>
                </TableRow>
              ) : (
                invitations.map((invite) => {
                  const user = invite.user || {};
                  const email = user.email || invite.email || '—';
                  const name =
                    invite.kind === 'email'
                      ? email
                      : ([user.firstName, user.lastName].filter(Boolean).join(' ')
                        || user.name
                        || email
                        || '—');
                  return (
                    <TableRow key={invite._id}>
                      <TableCell className={cellRule}>
                        <p className="text-body-md text-fg-primary">{name}</p>
                        <p className="text-body-sm text-fg-secondary">
                          {email}
                          {invite.kind === 'email' ? ' · awaiting signup' : ''}
                        </p>
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Badge variant="brand" size="lg" className="capitalize">
                          {invite.role || 'staff'}
                        </Badge>
                      </TableCell>
                      <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                        {invite.invitedAt ? format(new Date(invite.invitedAt), 'd MMM yyyy') : '—'}
                      </TableCell>
                      <TableCell className={cellRule}>
                        <Button
                          type="button"
                          variant="tertiary"
                          size="sm"
                          destructive
                          className="cursor-pointer"
                          disabled={isCancelling}
                          onClick={() => cancelAsync(invite._id)}
                        >
                          Cancel
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>

      <FormDrawer
        open={open}
        onOpenChange={(value) => {
          if (!value) setOpen(false);
        }}
        title="Invite team member"
        description="They must already have a registered client account."
        onClose={() => setOpen(false)}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="secondary" size="lg" className="w-full cursor-pointer" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="team-invite-form"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={isInviting}
            >
              Send invite
            </Button>
          </div>
        )}
      >
        <form id="team-invite-form" className="flex flex-col gap-4" onSubmit={onInvite}>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Email</span>
            <Input
              type="email"
              required
              size="md"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@example.com"
              className="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Role</span>
            <select className={filterSelectClass} value={role} onChange={(event) => setRole(event.target.value)}>
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </form>
      </FormDrawer>
    </ClientPage>
  );
}
