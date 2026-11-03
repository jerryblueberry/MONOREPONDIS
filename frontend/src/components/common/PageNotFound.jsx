import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard, LogIn } from 'lucide-react';
import { Helmet } from 'react-helmet';
import LogoImg from '../../assets/aecus-logo.png';
import { Button } from '../ui/button/button';
import { Badge } from '../ui/badge/badge';
import { useAuth } from '../../hooks/useAuth';

/** Home destinations that exist in App.jsx — keep in sync with role redirects. */
const HOME_BY_ROLE = {
  admin: { path: '/admin-dashboard', label: 'Go to admin dashboard' },
  client: { path: '/client-dashboard', label: 'Go to client dashboard' },
  worker: { path: '/overview', label: 'Go to overview' },
  employer: { path: '/overview', label: 'Go to overview' },
};

const PUBLIC_HOME = { path: '/', label: 'Go to home' };

const getHomeDestination = (user) => {
  if (!user?.role) return PUBLIC_HOME;
  return HOME_BY_ROLE[user.role] || HOME_BY_ROLE.worker;
};

const getSecondaryLinks = (user) => {
  if (!user) {
    return [
      { to: '/login', label: 'Support worker sign in' },
      { to: '/client/login', label: 'Client sign in' },
    ];
  }
  if (user.role === 'admin') {
    return [
      { to: '/admin/users', label: 'Users' },
      { to: '/admin/workers', label: 'Workers' },
    ];
  }
  if (user.role === 'client') {
    return [
      { to: '/client/profile', label: 'Profile' },
      { to: '/client-onboarding', label: 'Onboarding' },
    ];
  }
  return [
    { to: '/my-profile', label: 'My profile' },
    { to: '/my-schedule', label: 'My schedule' },
    { to: '/onboarding', label: 'Onboarding' },
  ];
};

const PageNotFound = () => {
  const navigate = useNavigate();
  const auth = useAuth();
  const user = auth?.user || null;
  const home = getHomeDestination(user);
  const secondaryLinks = getSecondaryLinks(user);

  return (
    <>
      <Helmet>
        <title>Page not found | Aecus Care</title>
        <meta
          name="description"
          content="The page you are looking for could not be found."
        />
      </Helmet>

      <div className="relative flex min-h-dvh w-full flex-col overflow-hidden bg-bg-secondary">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--color-bg-brand-subtle)_0%,transparent_58%)] opacity-80"
          aria-hidden="true"
        />

        <header className="relative z-10 border-b border-border-default bg-bg-primary">
          <div className="mx-auto flex h-20 w-full max-w-6xl items-center px-4 md:px-10 lg:px-16">
            <Link
              to={home.path}
              className="inline-flex cursor-pointer rounded-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
              aria-label="Aecus Care home"
            >
              <img
                src={LogoImg}
                alt="Aecus Care"
                className="h-14 w-auto object-contain"
              />
            </Link>
          </div>
        </header>

        <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-lg flex-col items-center text-center">
            <div className="relative mb-6 flex items-center justify-center">
              <span
                className="absolute inset-0 -m-6 rounded-full bg-bg-brand-subtle/70 blur-2xl"
                aria-hidden="true"
              />
              <img
                src={LogoImg}
                alt=""
                className="relative h-16 w-auto object-contain sm:h-20"
              />
            </div>

            <Badge size="lg" variant="brand" fill="subtle">
              404
            </Badge>

            <h1 className="mt-4 text-display-xs font-semibold text-fg-primary">
              Page not found
            </h1>
            <p className="mt-2 max-w-md text-body-sm text-fg-secondary">
              That address is not a page in Aecus Care. Use one of the links below to continue.
            </p>

            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full cursor-pointer sm:w-auto"
                leadingIcon={user ? <LayoutDashboard aria-hidden="true" /> : <LogIn aria-hidden="true" />}
                onClick={() => navigate(home.path)}
              >
                {home.label}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer sm:w-auto"
                leadingIcon={<ArrowLeft aria-hidden="true" />}
                onClick={() => {
                  if (window.history.length > 1) navigate(-1);
                  else navigate(home.path);
                }}
              >
                Go back
              </Button>
            </div>

            <div className="mt-10 w-full border-t border-border-strong pt-6">
              <p className="text-body-sm font-medium text-fg-primary">Helpful links</p>
              <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                {secondaryLinks.map((link) => (
                  <li key={link.to}>
                    <Link
                      to={link.to}
                      className="cursor-pointer text-body-sm text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </main>
      </div>
    </>
  );
};

export default PageNotFound;
