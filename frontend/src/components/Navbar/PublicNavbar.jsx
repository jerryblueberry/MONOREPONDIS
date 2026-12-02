import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, Menu, X } from 'lucide-react'
import { buttonVariants } from '../ui/button/button'
import { cn } from '../../lib/cn'
import AECUSLogo from '../../assets/aecus-logo.png'

const shell = 'mx-auto w-full max-w-6xl px-4 md:px-10 lg:px-16'

const workerLinks = [
  {
    name: 'Professional profile',
    desc: 'Biography, skills, languages, and your CV for matching.',
    to: '/register#worker',
  },
  {
    name: 'Certifications',
    desc: 'Upload credentials with AI assist and expiry tracking.',
    to: '/register#worker',
  },
  {
    name: 'Availability & travel',
    desc: 'Hours, suburbs, and distance that shape shift offers.',
    to: '/register#worker',
  },
  {
    name: 'Jobs & timesheets',
    desc: 'Browse Available Jobs, apply, then record hours.',
    to: '/login',
  },
  {
    name: 'Roster & messages',
    desc: 'Shift offers, your roster, and client conversations.',
    to: '/login',
  },
]

const clientLinks = [
  {
    name: 'Care preferences',
    desc: 'Support categories and regions saved once on your account.',
    to: '/client/register#client',
  },
  {
    name: 'Talent pool',
    desc: 'Browse verified workers ranked by match relevance.',
    to: '/client/register#client',
  },
  {
    name: 'Job requests',
    desc: 'Post roles, review applicants, shortlist, and hire.',
    to: '/client/login',
  },
  {
    name: 'Schedule & sessions',
    desc: 'Keep visits and workforce sessions in one place.',
    to: '/client/login',
  },
]

const primaryLinks = [
  { name: 'How it works', to: '/#how-it-works' },
  { name: 'For workers', to: '/#for-workers' },
  { name: 'For clients', to: '/#for-clients' },
]

const MenuLinks = ({ items, onNavigate }) => (
  <ul className="flex flex-col">
    {items.map((item) => (
      <li key={item.name}>
        <Link
          to={item.to}
          onClick={onNavigate}
          className="block cursor-pointer rounded-sm px-3 py-2.5 hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        >
          <span className="block text-body-sm font-medium text-fg-primary">{item.name}</span>
          <span className="mt-0.5 block text-body-sm text-fg-secondary">{item.desc}</span>
        </Link>
      </li>
    ))}
  </ul>
)

const DesktopMenu = ({
  id,
  label,
  open,
  onToggle,
  align = 'left',
  triggerClassName,
  children,
}) => (
  <div className="relative">
    <button
      type="button"
      id={`${id}-button`}
      aria-expanded={open}
      aria-controls={id}
      onClick={onToggle}
      className={cn(
        'inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm px-3 text-body-sm font-medium text-fg-secondary transition-colors hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
        open && 'bg-bg-secondary text-fg-primary',
        triggerClassName,
      )}
    >
      {label}
      <ChevronDown
        className={cn('size-4 transition-transform duration-200', open && 'rotate-180')}
        aria-hidden="true"
      />
    </button>
    {open ? (
      <div
        id={id}
        role="region"
        aria-labelledby={`${id}-button`}
        className={cn(
          'absolute top-full z-50 mt-2 w-[22rem] rounded-sm border border-border-default bg-bg-elevated p-2 shadow-md',
          align === 'right' ? 'right-0' : 'left-0',
        )}
      >
        {children}
      </div>
    ) : null}
  </div>
)

/**
 * Public marketing navbar — sticky Paubha chrome with clear CTAs.
 */
export default function PublicNavbar() {
  const navRef = useRef(null)
  const menuBaseId = useId()
  const location = useLocation()
  const [openMenu, setOpenMenu] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const close = () => setOpenMenu(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setOpenMenu(null)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!openMenu && !mobileOpen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpenMenu(null)
        setMobileOpen(false)
      }
    }
    const onPointer = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [openMenu, mobileOpen])

  const toggle = (name) => setOpenMenu((current) => (current === name ? null : name))

  return (
    <header
      ref={navRef}
      className={cn(
        'sticky top-0 z-50 border-b border-border-default bg-bg-primary/95 backdrop-blur-md transition-shadow duration-200',
        scrolled && 'shadow-sm',
      )}
    >
      <div className={cn(shell, 'flex h-[4.5rem] items-center gap-3 md:h-20')}>
        <Link
          to="/"
          aria-label="AecusCare home"
          className="mr-auto flex min-w-0 cursor-pointer items-center rounded-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          onClick={() => {
            close()
            setMobileOpen(false)
          }}
        >
          <img
            src={AECUSLogo}
            alt="AecusCare"
            className="h-14 w-auto shrink-0 md:h-16"
          />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-0.5 lg:flex">
          {primaryLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="inline-flex h-10 cursor-pointer items-center rounded-sm px-3 text-body-sm font-medium text-fg-secondary transition-colors hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              {link.name}
            </Link>
          ))}
          <DesktopMenu
            id={`${menuBaseId}-workers`}
            label="Worker tools"
            open={openMenu === 'workers'}
            onToggle={() => toggle('workers')}
          >
            <MenuLinks items={workerLinks} onNavigate={close} />
          </DesktopMenu>
          <DesktopMenu
            id={`${menuBaseId}-clients`}
            label="Client tools"
            open={openMenu === 'clients'}
            onToggle={() => toggle('clients')}
          >
            <MenuLinks items={clientLinks} onNavigate={close} />
          </DesktopMenu>
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <DesktopMenu
            id={`${menuBaseId}-signin`}
            label="Sign in"
            open={openMenu === 'signin'}
            onToggle={() => toggle('signin')}
            align="right"
            triggerClassName={cn(
              buttonVariants({ variant: 'secondary', size: 'md' }),
              'gap-1 px-3',
            )}
          >
            <MenuLinks
              items={[
                {
                  name: 'Support worker',
                  desc: 'Profile, jobs, roster, and timesheets.',
                  to: '/login',
                },
                {
                  name: 'Client',
                  desc: 'Talent pool, job requests, and schedule.',
                  to: '/client/login',
                },
              ]}
              onNavigate={close}
            />
          </DesktopMenu>
          <DesktopMenu
            id={`${menuBaseId}-start`}
            label="Create account"
            open={openMenu === 'start'}
            onToggle={() => toggle('start')}
            align="right"
            triggerClassName={cn(
              buttonVariants({ variant: 'primary', size: 'md' }),
              'gap-1 px-3',
            )}
          >
            <MenuLinks
              items={[
                {
                  name: 'Support worker',
                  desc: 'Build the profile clients review before a match.',
                  to: '/register#worker',
                },
                {
                  name: 'Client',
                  desc: 'Save care needs and browse verified workers.',
                  to: '/client/register#client',
                },
              ]}
              onNavigate={close}
            />
          </DesktopMenu>
        </div>

        <button
          type="button"
          className="inline-flex size-10 cursor-pointer items-center justify-center rounded-sm text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] md:hidden"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          onClick={() => {
            setMobileOpen((current) => !current)
            close()
          }}
        >
          {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-border-default bg-bg-primary px-4 py-4 md:hidden">
          <div className="flex flex-col gap-1">
            {primaryLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="rounded-sm px-3 py-2.5 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary"
              >
                {link.name}
              </Link>
            ))}
          </div>
          <p className="mt-5 px-3 text-body-sm font-medium text-fg-tertiary">Worker tools</p>
          <MenuLinks items={workerLinks} onNavigate={() => setMobileOpen(false)} />
          <p className="mt-4 px-3 text-body-sm font-medium text-fg-tertiary">Client tools</p>
          <MenuLinks items={clientLinks} onNavigate={() => setMobileOpen(false)} />
          <div className="mt-5 grid grid-cols-1 gap-2 border-t border-border-default pt-4">
            <Link
              to="/register#worker"
              onClick={() => setMobileOpen(false)}
              className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full cursor-pointer')}
            >
              Create a worker account
            </Link>
            <Link
              to="/client/register#client"
              onClick={() => setMobileOpen(false)}
              className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer')}
            >
              Create a client account
            </Link>
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="cursor-pointer px-3 py-2 text-center text-body-sm font-medium text-fg-brand hover:underline"
            >
              Sign in as a worker
            </Link>
            <Link
              to="/client/login"
              onClick={() => setMobileOpen(false)}
              className="cursor-pointer px-3 py-2 text-center text-body-sm font-medium text-fg-brand hover:underline"
            >
              Sign in as a client
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  )
}
