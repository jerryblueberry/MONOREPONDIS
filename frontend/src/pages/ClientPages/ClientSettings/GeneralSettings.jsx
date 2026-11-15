import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import ClientSettingsShell from '../../../components/ClientComponents/ClientSettings/ClientSettingsShell';
import {
  SettingsCard,
  SettingsRow,
  StatusBanner,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { NeedsOnboardingState } from '../../../components/ClientComponents/ClientSettings/SettingsEmptyStates';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { useGeneralSettings } from '../../../stores/useClientProfileStore';

const statusVariant = {
  draft: 'gray',
  submitted: 'warning',
  verified: 'success',
  active: 'success',
  suspended: 'error',
};

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy · HH:mm');
};

const GeneralSettings = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useGeneralSettings();

  const needsOnboarding = Boolean(data?.needsOnboarding || data?.hasProfile === false);
  const profileStatus = data?.profile?.status || 'draft';
  const isVerified = profileStatus === 'verified' || profileStatus === 'active';

  return (
    <ClientSettingsShell
      title="General"
      description="Account overview for your care portal. Language, notifications, and security live in the tabs above."
      statusBanner={
        data && needsOnboarding ? (
          <StatusBanner variant="warning" title="Profile setup incomplete">
            You can change your password now. Other preferences unlock after onboarding.
          </StatusBanner>
        ) : data && !isVerified ? (
          <StatusBanner
            variant="warning"
            title="Matching unlocks after verification"
            badge={profileStatus}
          >
            You can still manage settings now. Matching features become available once an admin
            verifies your profile.
          </StatusBanner>
        ) : null
      }
    >
      {isLoading ? (
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-md bg-bg-tertiary" />
          ))}
        </div>
      ) : null}

      {isError ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>Settings could not be loaded.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && data ? (
        <div className="flex flex-col gap-5">
          {needsOnboarding ? <NeedsOnboardingState /> : null}

          <SettingsCard
            title="Account"
            description="Signed-in identity for this portal."
            footer={
              <Button
                type="button"
                variant="secondary"
                className="cursor-pointer"
                onClick={() => navigate(needsOnboarding ? '/client-onboarding' : '/client/profile')}
              >
                {needsOnboarding ? 'Start onboarding' : 'Open profile'}
              </Button>
            }
          >
            <SettingsRow label="Name">
              <p className="text-body-md text-fg-primary">
                {[data.account?.firstName, data.account?.lastName].filter(Boolean).join(' ') || '—'}
              </p>
            </SettingsRow>
            <SettingsRow label="Email">
              <p className="text-body-md tabular-nums text-fg-primary">{data.account?.email || '—'}</p>
            </SettingsRow>
            <SettingsRow label="Phone">
              <p className="text-body-md tabular-nums text-fg-primary">{data.account?.phone || '—'}</p>
            </SettingsRow>
            {!needsOnboarding ? (
              <>
                <SettingsRow label="Account type">
                  <Badge variant="brand" size="lg" className="capitalize">
                    {data.profile?.accountType || 'individual'}
                  </Badge>
                </SettingsRow>
                <SettingsRow label="Profile status">
                  <Badge variant={statusVariant[profileStatus] || 'gray'} size="lg" className="capitalize">
                    {profileStatus}
                  </Badge>
                </SettingsRow>
              </>
            ) : null}
          </SettingsCard>

          {!needsOnboarding ? (
            <SettingsCard
              title="Preferences snapshot"
              description="Quick view of locale and alerts. Edit them in their own sections."
            >
              <SettingsRow label="Language & region">
                <p className="text-body-md text-fg-primary">
                  {data.localeSettings?.locale || 'en-AU'} · {data.localeSettings?.timezone || 'Australia/Sydney'}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2 cursor-pointer"
                  onClick={() => navigate('/client/settings/locale')}
                >
                  Manage
                </Button>
              </SettingsRow>
              <SettingsRow label="In-app alerts">
                <p className="text-body-md text-fg-primary">
                  {data.notificationPreferences?.inApp?.enabled ? 'On' : 'Off'}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2 cursor-pointer"
                  onClick={() => navigate('/client/settings/notifications')}
                >
                  Manage
                </Button>
              </SettingsRow>
              <SettingsRow label="Last profile change">
                <p className="text-body-md tabular-nums text-fg-primary">
                  {formatWhen(data.profile?.lastModifiedAt)}
                </p>
              </SettingsRow>
            </SettingsCard>
          ) : (
            <SettingsCard
              title="Available now"
              description="These account actions do not need a care profile."
            >
              <SettingsRow label="Security" description="Change password and end other sessions.">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => navigate('/client/settings/security')}
                >
                  Open security
                </Button>
              </SettingsRow>
            </SettingsCard>
          )}
        </div>
      ) : null}
    </ClientSettingsShell>
  );
};

export default GeneralSettings;
