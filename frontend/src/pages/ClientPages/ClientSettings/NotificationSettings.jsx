import { useEffect, useState } from 'react';
import ClientSettingsShell from '../../../components/ClientComponents/ClientSettings/ClientSettingsShell';
import {
  SettingsCard,
  SettingsToggle,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import { TimeField } from '../../../components/ui/fields/TimeField';
import {
  NeedsOnboardingState,
  isNoProfileError,
} from '../../../components/ClientComponents/ClientSettings/SettingsEmptyStates';
import { useNotificationPreferences } from '../../../stores/useClientProfileStore';

const EMAIL_TOGGLES = [
  {
    key: 'sessionReminders',
    label: 'Session reminders',
    description: 'Upcoming support sessions and schedule changes.',
  },
  {
    key: 'timesheetUpdates',
    label: 'Timesheet updates',
    description: 'When a worker submits or an admin reviews a timesheet.',
  },
  {
    key: 'progressNoteUpdates',
    label: 'Progress note updates',
    description: 'When notes about your care are shared or reviewed.',
  },
  {
    key: 'matchingAlerts',
    label: 'Matching alerts',
    description: 'Talent-pool matches and worker interest after your profile is verified.',
  },
  {
    key: 'documentAlerts',
    label: 'Document alerts',
    description: 'Verification results and documents nearing expiry.',
  },
  {
    key: 'billingAlerts',
    label: 'Billing alerts',
    description: 'Invoices and funding reminders.',
  },
  {
    key: 'marketing',
    label: 'Product updates',
    description: 'Occasional product news. Synced with marketing consent.',
  },
];

const NotificationSettings = () => {
  const { data, isLoading, isError, error, refetch, updateAsync, isUpdating } =
    useNotificationPreferences();
  const needsOnboarding = isError && isNoProfileError(error);
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (data) setDraft(structuredClone(data));
  }, [data]);

  const setEmail = (key, value) => {
    setDraft((prev) => ({
      ...prev,
      email: { ...prev.email, [key]: value },
    }));
  };

  const setSms = (key, value) => {
    setDraft((prev) => ({
      ...prev,
      sms: { ...prev.sms, [key]: value },
    }));
  };

  const setQuiet = (patch) => {
    setDraft((prev) => ({
      ...prev,
      quietHours: { ...prev.quietHours, ...patch },
    }));
  };

  const onSave = async () => {
    if (!draft) return;
    await updateAsync({
      email: draft.email,
      sms: draft.sms,
      inApp: draft.inApp,
      quietHours: draft.quietHours,
    });
  };

  return (
    <ClientSettingsShell
      title="Notifications"
      description="Choose how you hear about sessions, care records, and matching. Quiet hours pause non-urgent alerts."
    >
      {isLoading || !draft ? (
        <div className="h-48 animate-pulse rounded-md bg-bg-tertiary" aria-hidden="true" />
      ) : null}

      {needsOnboarding ? <NeedsOnboardingState /> : null}

      {isError && !needsOnboarding ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>Notification preferences could not be loaded.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && draft ? (
        <div className="flex flex-col gap-5">
          <SettingsCard title="In-app" description="Bell notifications inside the portal.">
            <SettingsToggle
              id="inapp-enabled"
              label="Enable in-app notifications"
              description="Show unread alerts in the navigation bar."
              checked={Boolean(draft.inApp?.enabled)}
              disabled={isUpdating}
              onChange={(value) =>
                setDraft((prev) => ({ ...prev, inApp: { ...prev.inApp, enabled: value } }))
              }
            />
          </SettingsCard>

          <SettingsCard title="Email" description="Sent to the email on your account.">
            {EMAIL_TOGGLES.map((item) => (
              <SettingsToggle
                key={item.key}
                id={`email-${item.key}`}
                label={item.label}
                description={item.description}
                checked={Boolean(draft.email?.[item.key])}
                disabled={isUpdating}
                onChange={(value) => setEmail(item.key, value)}
              />
            ))}
          </SettingsCard>

          <SettingsCard title="SMS" description="Mobile alerts for time-sensitive care events.">
            <SettingsToggle
              id="sms-session"
              label="Session reminders"
              description="Text reminders before scheduled sessions."
              checked={Boolean(draft.sms?.sessionReminders)}
              disabled={isUpdating}
              onChange={(value) => setSms('sessionReminders', value)}
            />
            <SettingsToggle
              id="sms-urgent"
              label="Urgent alerts"
              description="Critical schedule or safety notices."
              checked={Boolean(draft.sms?.urgentAlerts)}
              disabled={isUpdating}
              onChange={(value) => setSms('urgentAlerts', value)}
            />
          </SettingsCard>

          <SettingsCard
            title="Quiet hours"
            description="Non-urgent email and SMS pause during this window (your timezone)."
            footer={
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="cursor-pointer"
                  disabled={isUpdating}
                  onClick={() => setDraft(structuredClone(data))}
                >
                  Reset
                </Button>
                <Button type="button" className="cursor-pointer" disabled={isUpdating} onClick={onSave}>
                  {isUpdating ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            }
          >
            <SettingsToggle
              id="quiet-enabled"
              label="Enable quiet hours"
              description="Urgent SMS can still come through."
              checked={Boolean(draft.quietHours?.enabled)}
              disabled={isUpdating}
              onChange={(value) => setQuiet({ enabled: value })}
            />
            <div className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-2">
              <TimeField
                id="client-quiet-start"
                label="Starts"
                value={draft.quietHours?.start || '21:00'}
                disabled={isUpdating || !draft.quietHours?.enabled}
                onChange={(nextTime) => setQuiet({ start: nextTime })}
              />
              <TimeField
                id="client-quiet-end"
                label="Ends"
                value={draft.quietHours?.end || '07:00'}
                disabled={isUpdating || !draft.quietHours?.enabled}
                onChange={(nextTime) => setQuiet({ end: nextTime })}
              />
            </div>
          </SettingsCard>
        </div>
      ) : null}
    </ClientSettingsShell>
  );
};

export default NotificationSettings;
