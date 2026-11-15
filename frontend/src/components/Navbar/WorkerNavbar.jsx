import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Clock, LogOut, Settings, UserRound } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import LogoImg from '../../assets/aecus-logo.png';
import NotificationDrawer from './NotificationDrawer';
import { SignOutConfirmDialog } from '../common/SignOutConfirmDialog';
import './css/WorkerNavbar.css';

const roleLabel = (role) => {
  if (role === 'admin') return 'Admin';
  if (role === 'client') return 'Client';
  if (role === 'worker') return 'Worker';
  return role ? String(role) : 'Account';
};

const menuItemsForRole = (role) => {
  if (role === 'admin') {
    return [
      { id: 'account', label: 'Account', description: 'Admin dashboard', path: '/admin-dashboard', Icon: UserRound },
      { id: 'settings', label: 'Settings', description: 'General and security', path: '/admin/settings/general', Icon: Settings },
    ];
  }
  if (role === 'client') {
    return [
      { id: 'account', label: 'Account', description: 'Your client profile', path: '/client/profile', Icon: UserRound },
      { id: 'settings', label: 'Settings', description: 'Preferences and security', path: '/client/settings/general', Icon: Settings },
    ];
  }
  // worker (default)
  return [
    { id: 'account', label: 'Account', description: 'Profile and details', path: '/my-profile', Icon: UserRound },
    { id: 'timesheet', label: 'Time sheet', description: 'Hours and progress notes', path: '/worker/timesheets', Icon: Clock },
  ];
};

const initialsOf = (user) =>
  `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || '?';

const Avatar = ({ user, size = 'md' }) => {
  const src = user?.profilePicture || user?.profilepicture || '';
  const [broken, setBroken] = useState(false);
  const sizeClass = size === 'lg' ? 'wrk-dashboard-avatar--lg' : 'wrk-dashboard-avatar--md';

  return (
    <span className={`wrk-dashboard-avatar ${sizeClass}`} aria-hidden="true">
      {src && !broken ? (
        <img
          src={src}
          alt=""
          className="wrk-dashboard-avatar-image"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="wrk-dashboard-avatar-fallback">{initialsOf(user)}</span>
      )}
    </span>
  );
};

const WorkerNavbar = ({ modalOpen, withSidebar = true }) => {
  const navigate = useNavigate();
  const auth = useAuth();
  const menuRef = useRef(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const contentClassName = [
    'wrk-dashboard-header-content',
    !withSidebar ? 'wrk-dashboard-header-content--page' : '',
  ].filter(Boolean).join(' ');

  const user = auth?.user;
  const menuItems = useMemo(() => menuItemsForRole(user?.role), [user?.role]);

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const onPointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (modalOpen) setIsMenuOpen(false);
  }, [modalOpen]);

  const confirmSignOut = async () => {
    setSigningOut(true);
    setIsMenuOpen(false);
    try {
      await auth?.signOut?.(false);
    } catch {
      // Still navigate even if logout API fails
    }
    setSignOutOpen(false);
    setSigningOut(false);
    navigate('/', { replace: true });
  };

  const goHome = () => {
    if (user?.role === 'admin') navigate('/admin-dashboard');
    else if (user?.role === 'client') navigate('/client-dashboard');
    else navigate('/overview');
  };

  if (!auth) {
    return (
      <header className="wrk-dashboard-header">
        <div className={contentClassName}>
          <div className="wrk-dashboard-header-inner">
            <div className="wrk-dashboard-logo-wrapper">
              <img src={LogoImg} alt="Aecus Care Logo" className="wrk-dashboard-logo-image" />
            </div>
            <div className="wrk-dashboard-user-actions">
              <span className="wrk-dashboard-user-name">Loading…</span>
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="wrk-dashboard-header">
      <div className={contentClassName}>
        <div className="wrk-dashboard-header-inner">
          <div className="wrk-dashboard-logo-wrapper" onClick={goHome}>
            <img
              src={LogoImg}
              alt="Aecus Care Logo"
              className="wrk-dashboard-logo-image"
            />
          </div>

          <div className="wrk-dashboard-user-actions">
            {!modalOpen && <NotificationDrawer />}

            {!modalOpen ? (
              <div className="wrk-dashboard-user-menu" ref={menuRef}>
                <button
                  type="button"
                  className="wrk-dashboard-user-menu-button"
                  aria-label="User menu"
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  onClick={() => setIsMenuOpen((open) => !open)}
                >
                  <Avatar user={user} />
                  <span className="wrk-dashboard-user-name">
                    {user?.firstName} {user?.lastName}
                  </span>
                  <ChevronDown
                    className={`wrk-dashboard-user-chevron${isMenuOpen ? ' is-open' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {isMenuOpen ? (
                  <div className="wrk-dashboard-dropdown-menu" role="menu" aria-label="Account menu">
                    <div className="wrk-dashboard-dropdown-header">
                      <Avatar user={user} size="lg" />
                      <div className="wrk-dashboard-dropdown-user-info">
                        <span className="wrk-dashboard-dropdown-name">
                          {user?.firstName} {user?.lastName}
                        </span>
                        <span className="wrk-dashboard-dropdown-email">{user?.email}</span>
                        <span className="wrk-dashboard-dropdown-role">{roleLabel(user?.role)}</span>
                      </div>
                    </div>

                    <div className="wrk-dashboard-dropdown-divider" />

                    <div className="wrk-dashboard-dropdown-list">
                      {menuItems.map(({ id, label, description, path, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          role="menuitem"
                          className="wrk-dashboard-dropdown-item"
                          onClick={() => {
                            setIsMenuOpen(false);
                            navigate(path);
                          }}
                        >
                          <Icon className="wrk-dashboard-dropdown-item-icon" aria-hidden="true" />
                          <span className="wrk-dashboard-dropdown-item-copy">
                            <span className="wrk-dashboard-dropdown-item-label">{label}</span>
                            <span className="wrk-dashboard-dropdown-item-desc">{description}</span>
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="wrk-dashboard-dropdown-divider" />

                    <button
                      type="button"
                      role="menuitem"
                      className="wrk-dashboard-dropdown-item wrk-dashboard-dropdown-item--danger"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setSignOutOpen(true);
                      }}
                    >
                      <LogOut className="wrk-dashboard-dropdown-item-icon" aria-hidden="true" />
                      <span className="wrk-dashboard-dropdown-item-copy">
                        <span className="wrk-dashboard-dropdown-item-label">Sign out</span>
                        <span className="wrk-dashboard-dropdown-item-desc">End this session</span>
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <SignOutConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        confirming={signingOut}
        onConfirm={confirmSignOut}
      />
    </header>
  );
};

export default WorkerNavbar;
