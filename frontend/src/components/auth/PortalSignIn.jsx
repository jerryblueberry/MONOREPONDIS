import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { Badge } from '../ui/badge';
import { Button, buttonVariants } from '../ui/button/button';
import { Divider } from '../ui/divider';
import Toast from '../common/Toast';
import LoginForm from './LoginForm';
import AECUSLogo from '../../assets/aecus-logo.png';

const googleMark = (
  <svg viewBox="0 0 24 24" width="20" height="20">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
    <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.4 7.4 24 12 24z" />
    <path fill="#FBBC05" d="M5.4 14.4c-.2-.7-.4-1.4-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1z" />
    <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.6 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8z" />
  </svg>
);

const PortalSignIn = ({
  title,
  description,
  features,
  trust,
  signUp,
  other,
  auth,
}) => {
  const formBusy = Boolean(auth.isLoading || auth.isSubmitting);

  return (
    <>
      {auth.toast && (
        <Toast
          key={auth.toast.id}
          message={auth.toast.message}
          type={auth.toast.type}
          onClose={auth.hideToast}
          duration={auth.toast.duration}
        />
      )}

      <div className="min-h-dvh bg-bg-secondary">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-x-12 gap-y-8 px-4 py-8 md:grid-cols-2 md:gap-y-10 md:px-10 md:py-14 lg:gap-x-16 lg:px-16">
          <Link
            to="/"
            className="w-fit cursor-pointer rounded-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] md:self-center"
          >
            <img src={AECUSLogo} alt="AecusCare home" className="h-auto w-56 max-w-full md:w-64" />
          </Link>
          <div className="hidden self-center md:block">
            <h2 className="text-display-xs font-semibold text-fg-primary">Welcome back</h2>
            <p className="mt-2 max-w-md text-body-sm text-fg-secondary">{signUp.lead}</p>
          </div>

          <section className="hidden max-w-md md:block">
            <h1 className="text-display-sm font-semibold text-fg-primary">{title}</h1>
            <p className="mt-3 text-body-md text-fg-secondary">{description}</p>
            <ul className="mt-8 flex flex-col gap-5">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <li key={feature.text} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-sm bg-bg-brand-subtle text-fg-brand">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-body-md font-medium text-fg-primary">{feature.text}</span>
                      <span className="mt-1 block text-body-sm text-fg-secondary">{feature.detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <ul className="mt-8 flex flex-wrap gap-2">
              {trust.map((item) => (
                <li key={item.label}>
                  <Badge variant="gray" size="lg" leadingIcon={<item.icon />}>{item.label}</Badge>
                </li>
              ))}
            </ul>
          </section>

          <section className="flex w-full max-w-md flex-col">
            <div className="mb-8 md:hidden">
              <h1 className="text-display-xs font-semibold text-fg-primary">{title}</h1>
              <p className="mt-2 text-body-sm text-fg-secondary">{signUp.lead}</p>
            </div>

            <LoginForm
                onSubmit={auth.handleLoginSubmit}
                loading={formBusy}
                error={auth.mutationError}
                portal={auth.portal}
              />

              <Divider className="my-6" label={<span className="text-body-sm">Or</span>} />

              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer"
                loading={auth.isGoogleLoading}
                disabled={auth.isGoogleLoading || formBusy}
                onClick={auth.handleGoogleButtonClick}
                leadingIcon={auth.isGoogleLoading ? undefined : googleMark}
              >
                {auth.isGoogleLoading ? 'Connecting...' : 'Continue with Google'}
              </Button>

              <div className="mt-8 flex flex-col gap-4 border-t border-border-default pt-6">
                <div className="flex flex-col gap-1">
                  <p className="text-body-md font-medium text-fg-primary">New to AecusCare?</p>
                  <p className="text-body-sm text-fg-secondary">{signUp.detail}</p>
                </div>
                <Link
                  to={signUp.to}
                  className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer')}
                >
                  {signUp.label}
                </Link>
                <p className="text-body-sm text-fg-secondary">
                  {other.prompt}{' '}
                  <Link
                    to={other.to}
                    className="cursor-pointer font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  >
                    {other.label}
                  </Link>
                </p>
              </div>
          </section>
        </div>
      </div>
    </>
  );
};

PortalSignIn.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  features: PropTypes.arrayOf(PropTypes.shape({
    icon: PropTypes.elementType.isRequired,
    text: PropTypes.string.isRequired,
    detail: PropTypes.string.isRequired,
  })).isRequired,
  trust: PropTypes.arrayOf(PropTypes.shape({
    icon: PropTypes.elementType.isRequired,
    label: PropTypes.string.isRequired,
  })).isRequired,
  signUp: PropTypes.shape({
    to: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    lead: PropTypes.string.isRequired,
    detail: PropTypes.string.isRequired,
  }).isRequired,
  other: PropTypes.shape({
    prompt: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  }).isRequired,
  auth: PropTypes.shape({
    toast: PropTypes.object,
    hideToast: PropTypes.func.isRequired,
    handleLoginSubmit: PropTypes.func.isRequired,
    handleGoogleButtonClick: PropTypes.func.isRequired,
    isGoogleLoading: PropTypes.bool,
    isSubmitting: PropTypes.bool,
    isLoading: PropTypes.bool,
    mutationError: PropTypes.any,
    portal: PropTypes.string.isRequired,
  }).isRequired,
};

export default PortalSignIn;
