import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import { buttonVariants } from '../ui/button/button';
import { cn } from '../../lib/cn';
import AECUSLogo from '../../assets/aecus-logo.png';

const workerLinks = [
  { name: 'Professional profile', desc: 'Biography, skills, languages, and your CV.', to: '/register#worker' },
  { name: 'Work experience', desc: 'Employment history and references.', to: '/register#worker' },
  { name: 'Availability', desc: 'The hours you can work and how far you travel.', to: '/register#worker' },
  { name: 'Credentials', desc: 'Certifications, documents, and health clearance.', to: '/register#worker' },
  { name: 'Shifts and timesheets', desc: 'Jobs you take and the hours you record.', to: '/login' },
];

const clientLinks = [
  { name: 'Care details', desc: 'The support you need, saved on your account.', to: '/client/register#client' },
  { name: 'Support workers', desc: 'Profiles and credentials you can review.', to: '/client/register#client' },
  { name: 'Schedule', desc: 'Visits arranged from your account.', to: '/client/login' },
];

function MenuLinks({ items, onNavigate }) {
  return (
    <ul className="flex flex-col">
      {items.map((item) => (
        <li key={item.name}>
          <Link
            to={item.to}
            onClick={onNavigate}
            className="block cursor-pointer rounded-sm px-3 py-2 hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            <span className="block text-body-sm font-medium text-fg-primary">{item.name}</span>
            <span className="mt-0.5 block text-body-sm text-fg-secondary">{item.desc}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DesktopMenu({ id, label, open, onToggle, align = 'left', children }) {
  return (
    <div className="relative">
      <button
        type="button"
        id={`${id}-button`}
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm px-3 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
      >
        {label}
        <ChevronDown className={cn('size-4 text-fg-secondary transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open ? (
        <div
          id={id}
          role="region"
          aria-labelledby={`${id}-button`}
          className={cn(
            'absolute top-full z-50 mt-2 w-80 rounded-sm border border-border-default bg-bg-primary p-2 shadow-sm',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export default function PublicNavbar() {
  const navRef = useRef(null);
  const menuBaseId = useId();
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const close = () => setOpenMenu(null);

  useEffect(() => {
    if (!openMenu && !mobileOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onPointer = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [openMenu, mobileOpen]);

  const toggle = (name) => setOpenMenu((current) => (current === name ? null : name));

  return (
    <header ref={navRef} className="sticky top-0 z-50 border-b border-border-default bg-bg-primary">
      <div className="mx-auto flex h-20 w-full max-w-6xl items-center gap-2 px-4 md:px-10 lg:px-16">
        <Link
          to="/"
          className="mr-auto cursor-pointer rounded-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          onClick={() => { close(); setMobileOpen(false); }}
        >
          <img src={AECUSLogo} alt="AecusCare home" className="h-14 w-auto" />
        </Link>

        <nav aria-label="Primary" className="hidden items-center md:flex">
          <Link
            to="/"
            className="inline-flex h-10 cursor-pointer items-center rounded-sm px-3 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            Home
          </Link>
          <DesktopMenu id={`${menuBaseId}-workers`} label="Support workers" open={openMenu === 'workers'} onToggle={() => toggle('workers')}>
            <MenuLinks items={workerLinks} onNavigate={close} />
          </DesktopMenu>
          <DesktopMenu id={`${menuBaseId}-clients`} label="Clients" open={openMenu === 'clients'} onToggle={() => toggle('clients')}>
            <MenuLinks items={clientLinks} onNavigate={close} />
          </DesktopMenu>
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <DesktopMenu id={`${menuBaseId}-signin`} label="Sign in" open={openMenu === 'signin'} onToggle={() => toggle('signin')} align="right">
            <MenuLinks
              items={[
                { name: 'Support worker', desc: 'Your profile, shifts, and timesheets.', to: '/login' },
                { name: 'Client', desc: 'Your care details and schedule.', to: '/client/login' },
              ]}
              onNavigate={close}
            />
          </DesktopMenu>
          <DesktopMenu id={`${menuBaseId}-start`} label="Create account" open={openMenu === 'start'} onToggle={() => toggle('start')} align="right">
            <MenuLinks
              items={[
                { name: 'Support worker', desc: 'Record your skills, hours, and credentials.', to: '/register#worker' },
                { name: 'Client', desc: 'Tell us the care you need.', to: '/client/register#client' },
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
          onClick={() => { setMobileOpen((current) => !current); close(); }}
        >
          {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-border-default bg-bg-primary px-4 py-4 md:hidden">
          <Link to="/" onClick={() => setMobileOpen(false)} className="block rounded-sm px-3 py-2 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary">Home</Link>
          <p className="mt-4 px-3 text-body-sm font-medium text-fg-primary">Support workers</p>
          <MenuLinks items={workerLinks} onNavigate={() => setMobileOpen(false)} />
          <p className="mt-4 px-3 text-body-sm font-medium text-fg-primary">Clients</p>
          <MenuLinks items={clientLinks} onNavigate={() => setMobileOpen(false)} />
          <div className="mt-4 grid grid-cols-1 gap-2">
            <Link to="/register#worker" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'w-full cursor-pointer')}>
              Create a worker account
            </Link>
            <Link to="/client/register#client" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer')}>
              Create a client account
            </Link>
            <Link to="/login" onClick={() => setMobileOpen(false)} className="cursor-pointer px-3 py-2 text-body-sm font-medium text-fg-brand hover:underline">
              Sign in as a worker
            </Link>
            <Link to="/client/login" onClick={() => setMobileOpen(false)} className="cursor-pointer px-3 py-2 text-body-sm font-medium text-fg-brand hover:underline">
              Sign in as a client
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
