import { useEffect, useState } from 'react';
import ClientSettingsShell from '../../../components/ClientComponents/ClientSettings/ClientSettingsShell';
import {
  SettingsCard,
  SettingsToggle,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import {
  NeedsOnboardingState,
  isNoProfileError,
} from '../../../components/ClientComponents/ClientSettings/SettingsEmptyStates';
import { useConsents } from '../../../stores/useClientProfileStore';

const ConsentsSettings = () => {
  const { data, isLoading, isError, error, refetch, updateAsync, isUpdating } = useConsents();
  const needsOnboarding = isError && isNoProfileError(error);
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (data) setDraft({ ...data });
  }, [data]);

  const onSave = async () => {
    if (!draft) return;
    await updateAsync({
      dataSharing: Boolean(draft.dataSharing),
      marketingEmails: Boolean(draft.marketingEmails),
      analyticsTracking: Boolean(draft.analyticsTracking),
    });
  };

  return (
    <ClientSettingsShell
      title="Consents & privacy"
      description="Control how your profile data is used for matching, product improvement, and optional marketing."
    >
      {isLoading || !draft ? (
        <div className="h-40 animate-pulse rounded-md bg-bg-tertiary" aria-hidden="true" />
      ) : null}

      {needsOnboarding ? <NeedsOnboardingState /> : null}

      {isError && !needsOnboarding ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>Consent settings could not be loaded.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && draft ? (
        <SettingsCard
          title="Privacy choices"
          description={`Consent version ${draft.consentVersion || '1.0'}. Changes are recorded for compliance.`}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                className="cursor-pointer"
                disabled={isUpdating}
                onClick={() => setDraft({ ...data })}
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
            id="consent-data-sharing"
            label="Share profile with matched workers"
            description="Lets verified workers see the details needed to propose support after admin approval."
            checked={Boolean(draft.dataSharing)}
            disabled={isUpdating}
            onChange={(value) => setDraft((prev) => ({ ...prev, dataSharing: value }))}
          />
          <SettingsToggle
            id="consent-analytics"
            label="Product analytics"
            description="Anonymous usage signals that help us improve the portal experience."
            checked={Boolean(draft.analyticsTracking)}
            disabled={isUpdating}
            onChange={(value) => setDraft((prev) => ({ ...prev, analyticsTracking: value }))}
          />
          <SettingsToggle
            id="consent-marketing"
            label="Marketing emails"
            description="Optional product news. Also controls the marketing toggle under Notifications."
            checked={Boolean(draft.marketingEmails)}
            disabled={isUpdating}
            onChange={(value) => setDraft((prev) => ({ ...prev, marketingEmails: value }))}
          />
        </SettingsCard>
      ) : null}
    </ClientSettingsShell>
  );
};

export default ConsentsSettings;
