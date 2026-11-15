import { useNavigate } from 'react-router-dom';
import { Button } from '../../ui/button/button';

/**
 * Shown when settings APIs return NO_PROFILE (onboarding not started).
 */
export const NeedsOnboardingState = ({
  title = 'Finish onboarding to use these settings',
  description = 'Language, notifications, and privacy preferences are saved on your care profile. Complete basic information first.',
}) => {
  const navigate = useNavigate();
  return (
    <div
      className="rounded-md border border-border-warning bg-bg-warning-subtle px-4 py-5 text-fg-warning"
      role="status"
    >
      <p className="text-body-md font-medium text-fg-primary">{title}</p>
      <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" className="cursor-pointer" onClick={() => navigate('/client-onboarding')}>
          Continue onboarding
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="cursor-pointer"
          onClick={() => navigate('/client/settings/security')}
        >
          Change password
        </Button>
      </div>
    </div>
  );
};

export const isNoProfileError = (error) => {
  const code = error?.response?.data?.code;
  const status = error?.response?.status;
  const message = error?.response?.data?.message || error?.message || '';
  return (
    code === 'NO_PROFILE' ||
    (status === 404 && /onboarding|no profile/i.test(String(message)))
  );
};
