import PropTypes from 'prop-types';
import { format } from 'date-fns';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button/button';
import { labelOf, RecordRows } from './RecordCard';
import AccountActivityFeed from './AccountActivityFeed';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const errorMessage = (error) =>
  error?.response?.data?.error?.message
  || error?.response?.data?.message
  || 'The account could not be updated.';

const AccessRow = ({
  label,
  status,
  statusVariant,
  helper,
  actionLabel,
  destructive = false,
  disabled,
  onClick,
}) => (
  <li className="flex flex-col gap-4 border-t border-border-default py-5 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="text-body-md font-medium text-fg-primary">{label}</p>
        <Badge size="lg" variant={statusVariant} fill="subtle">
          {status}
        </Badge>
      </div>
      {helper ? (
        <p className="mt-1.5 max-w-xl text-body-sm text-fg-secondary">{helper}</p>
      ) : null}
    </div>
    <Button
      type="button"
      variant="secondary"
      size="md"
      destructive={destructive}
      disabled={disabled}
      onClick={onClick}
      className="w-full cursor-pointer sm:w-auto sm:min-w-[11.5rem] sm:shrink-0"
    >
      {actionLabel}
    </Button>
  </li>
);

AccessRow.propTypes = {
  label: PropTypes.string.isRequired,
  status: PropTypes.string.isRequired,
  statusVariant: PropTypes.oneOf(['success', 'error', 'warning', 'gray', 'brand']).isRequired,
  helper: PropTypes.string,
  actionLabel: PropTypes.string.isRequired,
  destructive: PropTypes.bool,
  disabled: PropTypes.bool,
  onClick: PropTypes.func.isRequired,
};

/**
 * Account controls + identity fields for admin user/worker detail.
 * Kept flat (no nested cards) to match worker profile sections.
 */
const AccountAccessPanel = ({
  account,
  isSelf = false,
  mutation,
}) => {
  if (!account) return null;

  const pending = Boolean(mutation?.isPending);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="account-access-heading">
        <h2 id="account-access-heading" className="text-body-md font-medium text-fg-primary">
          Account access
        </h2>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
          These flags live on the user record. Role, email, and password stay on their existing screens.
        </p>

        <ul className="mt-5 border-y border-border-default">
          <AccessRow
            label="Account status"
            status={account.active ? 'Active' : 'Deactivated'}
            statusVariant={account.active ? 'success' : 'error'}
            helper={
              account.active
                ? 'Can sign in and use the product.'
                : 'Blocked from signing in until activated again.'
            }
            actionLabel={account.active ? 'Deactivate account' : 'Activate account'}
            destructive={Boolean(account.active)}
            disabled={pending || (isSelf && account.active)}
            onClick={() => mutation.mutate({ active: !account.active })}
          />
          <AccessRow
            label="Sign-in lock"
            status={account.accountLocked ? 'Locked' : 'Unlocked'}
            statusVariant={account.accountLocked ? 'error' : 'success'}
            helper={
              account.accountLocked
                ? 'Sign-in is blocked until an admin unlocks the account.'
                : 'Normal sign-in is allowed.'
            }
            actionLabel={account.accountLocked ? 'Unlock account' : 'Lock account'}
            destructive={!account.accountLocked}
            disabled={pending || (isSelf && !account.accountLocked)}
            onClick={() => mutation.mutate({ accountLocked: !account.accountLocked })}
          />
          <AccessRow
            label="Verification"
            status={account.isVerified ? 'Verified' : 'Unverified'}
            statusVariant={account.isVerified ? 'success' : 'warning'}
            helper={
              account.isVerified
                ? 'Email or identity verification is marked complete.'
                : 'Verification is still outstanding on this account.'
            }
            actionLabel={account.isVerified ? 'Mark unverified' : 'Mark verified'}
            destructive={Boolean(account.isVerified)}
            disabled={pending}
            onClick={() => mutation.mutate({ isVerified: !account.isVerified })}
          />
          {account.role === 'admin'
            ? [
                {
                  key: 'timesheet:forceApprove',
                  label: 'Force-approve timesheets',
                  helper:
                    'Allows approving a timesheet without a locked progress note when a written reason is provided. Prefer fixing the note first.',
                },
                {
                  key: 'document:verify',
                  label: 'Verify documents',
                  helper: 'Marks permission to verify worker/client credentials in ops queues.',
                },
                {
                  key: 'worker:approve',
                  label: 'Approve workers',
                  helper: 'Marks permission to approve worker verification outcomes.',
                },
                {
                  key: 'queues:manage',
                  label: 'Manage queues',
                  helper: 'Marks permission to work operational queues.',
                },
                {
                  key: 'compliance:read',
                  label: 'Read compliance centre',
                  helper: 'Marks permission to view worker compliance summaries.',
                },
              ].map((perm) => {
                const current = Array.isArray(account.permissions) ? account.permissions : [];
                const has = current.includes(perm.key);
                return (
                  <AccessRow
                    key={perm.key}
                    label={perm.label}
                    status={has ? 'Enabled' : 'Off'}
                    statusVariant={has ? 'warning' : 'gray'}
                    helper={perm.helper}
                    actionLabel={has ? 'Revoke permission' : 'Grant permission'}
                    destructive={has}
                    disabled={pending}
                    onClick={() => {
                      const next = has
                        ? current.filter((p) => p !== perm.key)
                        : [...current, perm.key];
                      mutation.mutate({ permissions: next });
                    }}
                  />
                );
              })
            : null}
        </ul>

        {isSelf ? (
          <p className="mt-4 text-body-sm text-fg-secondary">
            You cannot deactivate or lock your own account.
          </p>
        ) : null}
        {pending ? (
          <p className="mt-4 text-body-sm text-fg-secondary">Saving…</p>
        ) : null}
        {mutation?.isError ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">
            {errorMessage(mutation.error)}
          </p>
        ) : null}
        {mutation?.isSuccess && !pending ? (
          <p className="mt-4 text-body-sm text-fg-secondary">Saved.</p>
        ) : null}
      </section>

      <section aria-labelledby="account-details-heading" className="border-t border-border-default pt-5">
        <h2 id="account-details-heading" className="text-body-md font-medium text-fg-primary">
          Account details
        </h2>
        <div className="mt-4">
          <RecordRows
            rows={[
              ['Email', account.email || '—'],
              ['Phone', account.phone || '—'],
              ['Sign-in', account.authProvider === 'google' ? 'Google' : 'Email'],
              ['Onboarding', labelOf(account.onboardingStep)],
              ['Terms accepted', account.termsAccepted ? 'Yes' : 'No'],
              ['Open sessions', String(account.openSessions || 0)],
              ['Last active', formatWhen(account.lastActiveAt)],
              ['Joined', formatWhen(account.createdAt)],
            ]}
          />
        </div>
      </section>

      {account.id ? <AccountActivityFeed userId={account.id} /> : null}
    </div>
  );
};

AccountAccessPanel.propTypes = {
  account: PropTypes.object,
  isSelf: PropTypes.bool,
  mutation: PropTypes.shape({
    mutate: PropTypes.func.isRequired,
    isPending: PropTypes.bool,
    isError: PropTypes.bool,
    isSuccess: PropTypes.bool,
    error: PropTypes.any,
  }).isRequired,
};

export default AccountAccessPanel;
