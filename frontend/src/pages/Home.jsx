import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Briefcase,
  CalendarRange,
  ClipboardCheck,
  MessageSquare,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import PublicNavbar from '../components/Navbar/PublicNavbar'
import { buttonVariants } from '../components/ui/button/button'
import { cn } from '../lib/cn'
import { destinationAfterVerification } from '../utils/authPortal'
import careWalk from '../assets/care-walk.jpg'
import carePlan from '../assets/care-plan.jpg'
import careHome from '../assets/care-home.jpg'

const shell = 'mx-auto w-full max-w-6xl px-4 md:px-10 lg:px-16'
const footerLink =
  'cursor-pointer text-body-sm text-fg-secondary transition-colors hover:text-fg-primary hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]'

const platformFeatures = [
  {
    icon: Users,
    title: 'Talent matching',
    detail:
      'Clients browse verified workers ranked by relevance, rating, rate, or recent activity — with search and infinite scroll.',
  },
  {
    icon: ShieldCheck,
    title: 'Credentials that stay current',
    detail:
      'Workers upload certifications with document intelligence. Expiry and NDIS screening feed eligibility before a match.',
  },
  {
    icon: Briefcase,
    title: 'Jobs and applications',
    detail:
      'Clients post job requests. Workers apply from Available Jobs. Applicants are shortlisted, rejected, or hired in one place.',
  },
  {
    icon: CalendarRange,
    title: 'Roster and schedule',
    detail:
      'Shift offers, worker roster, client schedule, and sessions keep the next visit visible after a hire.',
  },
  {
    icon: ClipboardCheck,
    title: 'Timesheets',
    detail:
      'Workers record hours against the work they took. Clients and ops see the same completed care trail.',
  },
  {
    icon: MessageSquare,
    title: 'Workforce messaging',
    detail:
      'Start a conversation from the talent pool or a job thread without leaving the portal.',
  },
]

const workerOffers = [
  {
    title: 'Profile clients read first',
    detail: 'Biography, skills, languages, CV, and work history that power match scores.',
  },
  {
    title: 'Certifications & clearance',
    detail: 'NDIS screening, police check, WWCC, and health docs with AI-assisted review.',
  },
  {
    title: 'Availability that decides offers',
    detail: 'Custom hours, suburb, and travel range so only suitable shifts reach you.',
  },
  {
    title: 'Jobs, roster, timesheets',
    detail: 'Apply to roles, manage shift offers, and submit hours from one worker portal.',
  },
]

const clientOffers = [
  {
    title: 'Care preferences once',
    detail: 'Support categories and preferred regions saved on the account — not repeated per job.',
  },
  {
    title: 'Verified talent pool',
    detail: 'Fully verified, high-completeness workers with relevance labels you can trust.',
  },
  {
    title: 'Job requests end to end',
    detail: 'Draft, publish, review applicants, shortlist, and hire without leaving Job Requests.',
  },
  {
    title: 'Schedule after the match',
    detail: 'Sessions, roster, and messages keep ongoing care organised.',
  },
]

const FooterColumn = ({ title, children }) => (
  <div className="flex flex-col gap-3">
    <h2 className="text-body-md font-medium text-fg-primary">{title}</h2>
    {children}
  </div>
)

const PathColumn = ({
  id,
  eyebrow,
  title,
  summary,
  offers,
  image,
  imageAlt,
  createTo,
  createLabel,
  signInTo,
}) => (
  <article className="flex h-full flex-col" aria-labelledby={id}>
    <div className="overflow-hidden rounded-sm border border-border-default">
      <img
        src={image}
        alt={imageAlt}
        className="aspect-[4/3] w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
      />
    </div>
    <p className="mt-6 text-body-sm font-medium text-fg-brand">{eyebrow}</p>
    <h2 id={id} className="mt-2 text-display-xs font-semibold text-fg-primary">
      {title}
    </h2>
    <p className="mt-3 max-w-[65ch] text-body-md text-fg-secondary">{summary}</p>
    <ul className="mt-6 flex flex-col gap-4 border-t border-border-default pt-6">
      {offers.map((offer) => (
        <li key={offer.title}>
          <p className="text-body-md font-medium text-fg-primary">{offer.title}</p>
          <p className="mt-1 text-body-sm text-fg-secondary">{offer.detail}</p>
        </li>
      ))}
    </ul>
    <div className="mt-auto flex flex-col gap-3 pt-8 min-[1100px]:flex-row">
      <Link
        to={createTo}
        className={cn(
          buttonVariants({ variant: 'primary', size: 'lg' }),
          'w-full cursor-pointer min-[1100px]:w-auto',
        )}
      >
        {createLabel}
      </Link>
      <Link
        to={signInTo}
        className={cn(
          buttonVariants({ variant: 'secondary', size: 'lg' }),
          'w-full cursor-pointer min-[1100px]:w-auto',
        )}
      >
        Sign in
      </Link>
    </div>
  </article>
)

const Home = () => {
  const { isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [authAlert, setAuthAlert] = useState(null)

  useEffect(() => {
    document.title = 'AecusCare | NDIS support matching'
  }, [])

  useEffect(() => {
    const state = location.state
    if (state?.sessionExpired) {
      setAuthAlert({
        title: 'Your session ended',
        detail:
          'Sign in again to pick up where you left off. For safety, signed-in pages close when a session expires.',
      })
      window.history.replaceState({}, document.title)
    } else if (state?.requiresAuth) {
      setAuthAlert({
        title: 'Sign in to continue',
        detail:
          'That page is for signed-in accounts. Use Sign in in the header, or create an account if you are new here.',
      })
      window.history.replaceState({}, document.title)
    }
  }, [location.state])

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(destinationAfterVerification(user), { replace: true })
    }
  }, [isAuthenticated, user, navigate])

  useEffect(() => {
    if (!location.hash) return
    const id = location.hash.replace('#', '')
    const node = document.getElementById(id)
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [location.hash])

  if (isAuthenticated) {
    return null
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

        <section
          aria-labelledby="hero-heading"
          className="relative isolate min-h-[min(88dvh,52rem)] overflow-hidden border-b border-border-default"
        >
          <img
            src={careWalk}
            alt=""
            className="absolute inset-0 size-full object-cover motion-safe:animate-[fade-in_800ms_ease-out_both]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-bg-primary/95 via-bg-primary/80 to-bg-primary/25"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-bg-primary/60 via-transparent to-bg-primary/10"
            aria-hidden="true"
          />
          <div className={cn(shell, 'relative flex min-h-[min(88dvh,52rem)] flex-col justify-end pb-16 pt-24 md:pb-20 md:pt-28')}>
            <p className="text-display-xs font-semibold tracking-tight text-fg-brand motion-safe:animate-[fade-up_600ms_ease-out_both]">
              AecusCare
            </p>
            <h1
              id="hero-heading"
              className="mt-3 max-w-[16ch] text-balance text-display-sm font-semibold text-fg-primary motion-safe:animate-[fade-up_700ms_ease-out_both] md:text-display-lg"
            >
              Match NDIS support with credentials you can verify.
            </h1>
            <p className="mt-4 max-w-[42ch] text-body-lg text-fg-secondary motion-safe:animate-[fade-up_800ms_ease-out_both]">
              Workers build a complete profile. Clients review it, post jobs, and hire from a ranked talent pool.
            </p>
            <div className="mt-8 flex flex-col gap-3 motion-safe:animate-[fade-up_900ms_ease-out_both] sm:flex-row sm:flex-wrap">
              <Link
                to="/register#worker"
                className={cn(buttonVariants({ variant: 'primary', size: 'xl' }), 'cursor-pointer')}
              >
                Create a worker account
              </Link>
              <Link
                to="/client/register#client"
                className={cn(buttonVariants({ variant: 'secondary', size: 'xl' }), 'cursor-pointer')}
              >
                Create a client account
              </Link>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-24 border-b border-border-default bg-bg-primary"
          aria-labelledby="platform-heading"
        >
          <div className={cn(shell, 'py-16 md:py-20')}>
            <div className="max-w-2xl">
              <p className="text-body-sm font-medium text-fg-brand">What you get</p>
              <h2 id="platform-heading" className="mt-2 text-display-xs font-semibold text-fg-primary md:text-display-sm">
                Built for the care workflow already in AecusCare
              </h2>
              <p className="mt-3 text-body-md text-fg-secondary">
                Matching, compliance, job requests, rostering, timesheets, and messages — the same tools workers and clients use after they sign in.
              </p>
            </div>
            <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {platformFeatures.map((feature) => {
                const Icon = feature.icon
                return (
                  <li key={feature.title} className="flex flex-col gap-3">
                    <span className="inline-flex size-10 items-center justify-center rounded-sm bg-bg-brand-subtle text-fg-brand">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="text-body-md font-medium text-fg-primary">{feature.title}</h3>
                    <p className="text-body-sm text-fg-secondary">{feature.detail}</p>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        <section
          id="paths"
          className="scroll-mt-24 border-b border-border-default bg-bg-secondary"
          aria-labelledby="paths-heading"
        >
          <div className={cn(shell, 'py-16 md:py-20')}>
            <div className="max-w-2xl">
              <h2 id="paths-heading" className="text-display-xs font-semibold text-fg-primary md:text-display-sm">
                Choose your path
              </h2>
              <p className="mt-3 text-body-md text-fg-secondary">
                Support workers and clients share one marketplace. Each portal opens the tools that role needs.
              </p>
            </div>
            <div className="mt-12 grid items-stretch gap-x-12 gap-y-16 md:grid-cols-2">
              <div id="for-workers" className="scroll-mt-28">
                <PathColumn
                  id="worker-path"
                  eyebrow="Support workers"
                  title="A profile clients read before they accept a match"
                  summary="Create an account to start your profile, or sign in to finish certifications, availability, and jobs already underway."
                  offers={workerOffers}
                  image={carePlan}
                  imageAlt="A support worker and a client reviewing a weekly schedule at the kitchen table"
                  createTo="/register#worker"
                  createLabel="Create a worker account"
                  signInTo="/login"
                />
              </div>
              <div id="for-clients" className="scroll-mt-28">
                <PathColumn
                  id="client-path"
                  eyebrow="Clients"
                  title="Record care once. Hire from workers already cleared"
                  summary="Save preferences, browse the talent pool after verification, then post job requests and manage applicants."
                  offers={clientOffers}
                  image={careHome}
                  imageAlt="A support worker helping a client water a houseplant at home"
                  createTo="/client/register#client"
                  createLabel="Create a client account"
                  signInTo="/client/login"
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-default bg-bg-brand-subtle">
        <div className={cn(shell, 'grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4')}>
          <FooterColumn title="AecusCare">
            <p className="text-body-sm text-fg-secondary">
              NDIS marketplace-plus care: verified worker profiles, ranked matching, job requests, rostering, and timesheets in one place.
            </p>
            <p className="text-body-sm text-fg-secondary">Equal care, stronger community.</p>
          </FooterColumn>
          <FooterColumn title="Support workers">
            <Link to="/#for-workers" className={footerLink}>
              What you set up
            </Link>
            <Link to="/register#worker" className={footerLink}>
              Create a worker account
            </Link>
            <Link to="/login" className={footerLink}>
              Worker sign in
            </Link>
          </FooterColumn>
          <FooterColumn title="Clients">
            <Link to="/#for-clients" className={footerLink}>
              What you set up
            </Link>
            <Link to="/client/register#client" className={footerLink}>
              Create a client account
            </Link>
            <Link to="/client/login" className={footerLink}>
              Client sign in
            </Link>
          </FooterColumn>
          <FooterColumn title="Contact">
            <p className="text-body-sm text-fg-secondary">
              Sign in for help with an account. The terms explain how the service is used.
            </p>
            <Link to="/forgot-password" className={footerLink}>
              Reset a password
            </Link>
            <Link to="/terms-and-conditions" className={footerLink}>
              Terms and conditions
            </Link>
          </FooterColumn>
        </div>
        <div className="border-t border-border-default">
          <p className={cn(shell, 'py-4 text-body-sm text-fg-secondary')}>© 2026 AecusCare</p>
        </div>
      </footer>
    </div>
  )
}

export default Home
