import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import PublicNavbar from '../components/Navbar/PublicNavbar';   
import { buttonVariants } from '../components/ui/button/button';
import { cn } from '../lib/cn';
import { destinationAfterVerification } from '../utils/authPortal';
import careWalk from '../assets/care-walk.jpg';
import carePlan from '../assets/care-plan.jpg';
import careHome from '../assets/care-home.jpg';

const workerOffers = [
  'A profile clients read first: biography, skills, languages, and your CV.',
  'Work history, hours, and travel range, which decide the shifts that can be offered.',
  'Certifications and health clearance. Then jobs, your schedule, and timesheets.',
];

const clientOffers = [
  'The care you need, saved on the account so you do not repeat it.',
  'Support workers you can review, with credentials already on file.',
  'A schedule you return to for the next visit.',
];

const shell = 'mx-auto w-full max-w-6xl px-4 md:px-10 lg:px-16';
const photo = 'aspect-[4/3] w-full rounded-sm border border-border-default object-cover';
const footerLink = 'cursor-pointer text-body-sm text-fg-secondary hover:text-fg-primary hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

function FooterColumn({ title, children }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-body-md font-medium text-fg-primary">{title}</h2>
      {children}
    </div>
  );
}

function PathColumn({ id, title, summary, offers, image, imageAlt, createTo, createLabel, signInTo }) {
  return (
    <article className="flex h-full flex-col" aria-labelledby={id}>
      <img src={image} alt={imageAlt} className={photo} />
      <h2 id={id} className="mt-6 text-display-xs font-semibold text-fg-primary">{title}</h2>
      <p className="mt-3 max-w-[65ch] text-body-md text-fg-secondary">{summary}</p>
      <ul className="mt-6 flex flex-col gap-3 border-t border-border-default pt-6">
        {offers.map((offer) => (
          <li key={offer} className="text-body-sm text-fg-primary">{offer}</li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-3 pt-8 min-[1100px]:flex-row">
        <Link to={createTo} className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full cursor-pointer min-[1100px]:w-auto')}>
          {createLabel}
        </Link>
        <Link to={signInTo} className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer min-[1100px]:w-auto')}>
          Sign in
        </Link>
      </div>
    </article>
  );
}

const Home = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [authAlert, setAuthAlert] = useState(null);

  useEffect(() => {
    const state = location.state;
    if (state?.sessionExpired) {
      setAuthAlert({
        title: 'Your session ended',
        detail: 'Sign in again to pick up where you left off. For safety, signed-in pages close when a session expires.',
      });
      window.history.replaceState({}, document.title);
    } else if (state?.requiresAuth) {
      setAuthAlert({
        title: 'Sign in to continue',
        detail: 'That page is for signed-in accounts. Use Sign in under your path below, or create an account if you are new here.',
      });
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(destinationAfterVerification(user), { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-dvh bg-bg-secondary text-fg-primary">
      <PublicNavbar />
      <main>
        {authAlert ? (
          <div className="border-b border-border-default bg-bg-primary" role="status">
            <div className={cn(shell, 'flex items-start justify-between gap-4 py-4')}>
              <div className="min-w-0 max-w-2xl">
                <p className="text-body-md font-medium text-fg-primary">{authAlert.title}</p>
                <p className="mt-1 text-body-sm text-fg-secondary">{authAlert.detail}</p>
              </div>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setAuthAlert(null)}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        <section className={cn(shell, 'py-16')}>
          <h1 className="max-w-[18ch] text-balance text-display-sm font-semibold text-fg-primary md:text-display-lg">
            A profile a client can read before they accept a match.
          </h1>
          <p className="mt-4 max-w-[62ch] text-body-lg text-fg-secondary">
            AecusCare is where support workers record their skills, hours, and credentials, and where clients review that record before care is arranged.
          </p>
          <img
            src={careWalk}
            alt="A support worker walking with a client along a suburban footpath"
            className="mt-10 aspect-[2/1] w-full rounded-sm border border-border-default object-cover"
          />
        </section>

        <section className="border-t border-border-default bg-bg-primary">
          <div className={cn(shell, 'grid items-stretch gap-x-12 gap-y-16 py-16 md:grid-cols-2')}>
            <PathColumn
              id="worker-path"
              title="For support workers"
              summary="Clients read your profile before they accept a match. Create an account to start it, or sign in to finish the sections already begun."
              offers={workerOffers}
              image={carePlan}
              imageAlt="A support worker and a client reviewing a weekly schedule at the kitchen table"
              createTo="/register#worker"
              createLabel="Create a worker account"
              signInTo="/login"
            />
            <PathColumn
              id="client-path"
              title="For clients"
              summary="Record the care you need once. Workers are introduced only after their credentials and health clearance are on file."
              offers={clientOffers}
              image={careHome}
              imageAlt="A support worker helping a client water a houseplant at home"
              createTo="/client/register#client"
              createLabel="Create a client account"
              signInTo="/client/login"
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-border-default bg-bg-brand-subtle">
        <div className={cn(shell, 'grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4')}>
          <FooterColumn title="About">
            <p className="text-body-sm text-fg-secondary">
              AecusCare keeps a support worker’s profile in one place: skills, hours, work history, and credentials. Clients read that record before care is arranged.
            </p>
            <p className="text-body-sm text-fg-secondary">Equal care, stronger community.</p>
          </FooterColumn>
          <FooterColumn title="Support workers">
            <Link to="/#worker-path" className={footerLink}>What you set up</Link>
            <Link to="/register#worker" className={footerLink}>Create a worker account</Link>
            <Link to="/login" className={footerLink}>Worker sign in</Link>
          </FooterColumn>
          <FooterColumn title="Clients">
            <Link to="/#client-path" className={footerLink}>What you set up</Link>
            <Link to="/client/register#client" className={footerLink}>Create a client account</Link>
            <Link to="/client/login" className={footerLink}>Client sign in</Link>
          </FooterColumn>
          <FooterColumn title="Contact">
            <p className="text-body-sm text-fg-secondary">
              Sign in for help with an account. The terms explain how the service is used.
            </p>
            <Link to="/forgot-password" className={footerLink}>Reset a password</Link>
            <Link to="/terms-and-conditions" className={footerLink}>Terms and conditions</Link>
          </FooterColumn>
        </div>
        <div className="border-t border-border-default">
          <p className={cn(shell, 'py-4 text-body-sm text-fg-secondary')}>© 2026 AecusCare</p>
        </div>
      </footer>
    </div>
  );
};

export default Home;
