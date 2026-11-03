import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import LogoImg from '../../assets/aecus-logo.png';
import NotificationDrawer from './NotificationDrawer';
import './css/WorkerNavbar.css';

const WorkerNavbar = ({ modalOpen, withSidebar = true }) => {
  const navigate = useNavigate();
  const auth = useAuth();
  const contentClassName = [
    'wrk-dashboard-header-content',
    !withSidebar ? 'wrk-dashboard-header-content--page' : '',
  ].filter(Boolean).join(' ');

  // Handle case where auth context might not be available
  if (!auth) {
    return (
      <header className="wrk-dashboard-header">
        <div className={contentClassName}>
          <div className="wrk-dashboard-header-inner">
            <div className="wrk-dashboard-logo-wrapper" onClick={() => navigate('/dashboard')}>
              <img
                src={LogoImg}
                alt="Aecus Care Logo"
                className="wrk-dashboard-logo-image"
              />
            </div>
            <div className="wrk-dashboard-user-actions">
              <div className="wrk-dashboard-user-info">
                <span className="wrk-dashboard-user-name">Loading...</span>
              </div>
            </div>
          </div>
        </div>
      </header>
    );
  }

  const { signOut, user } = auth;
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      await signOut(false);
      // Navigate to home page after successful logout
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Logout failed:', error);
      // Still navigate even if logout API fails
      navigate('/', { replace: true });
    }
  };

  const toggleMenu = () => {
    setIsMenuOpen(!isMenuOpen);
  };

  return (
    <header className="wrk-dashboard-header">
      <div className={contentClassName}>
        <div className="wrk-dashboard-header-inner">
          <div className="wrk-dashboard-logo-wrapper" onClick={() => navigate('/dashboard')}>
            <img
              src={LogoImg}
              alt="Aecus Care Logo"
              className="wrk-dashboard-logo-image"
            />
          </div>

          <div className="wrk-dashboard-user-actions">
            {!modalOpen && <NotificationDrawer />}

            <div className="wrk-dashboard-user-menu">
              {!modalOpen && (
                <button
                  className="wrk-dashboard-user-menu-button"
                  aria-label="User menu"
                  onClick={toggleMenu}
                  aria-expanded={isMenuOpen}
                >
                  <div className="wrk-dashboard-user-avatar">
                    {(user?.profilePicture || user?.profilepicture) ? (
                      <img
                        src={user.profilePicture || user.profilepicture}
                        alt={`${user?.firstName} ${user?.lastName}`}
                        className="wrk-dashboard-user-avatar-image"
                        onError={(e) => {
                          console.log('Profile picture failed to load:', user.profilePicture || user.profilepicture);
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <div
                      style={{
                        display: (user?.profilePicture || user?.profilepicture) ? 'none' : 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '100%',
                        height: '100%',
                        backgroundColor: '#e0e0e0',
                        borderRadius: '50%',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        color: '#666'
                      }}
                    >
                      {user?.firstName?.[0]}
                      {user?.lastName?.[0]}
                    </div>
                  </div>
                  <span className="wrk-dashboard-user-name">
                    {user?.firstName} {user?.lastName}
                  </span>
                </button>
              )}
              {!modalOpen && isMenuOpen && ( // Only show menu if modal is not open
                <div className="wrk-dashboard-dropdown-menu">
                  <div className="wrk-dashboard-dropdown-header">
                    <div className="wrk-dashboard-dropdown-avatar">
                      {(user?.profilePicture || user?.profilepicture) ? (
                        <img
                          src={user.profilePicture || user.profilepicture}
                          alt={`${user?.firstName} ${user?.lastName}`}
                          className="wrk-dashboard-dropdown-avatar-image"
                          onError={(e) => {
                            console.log('Dropdown profile picture failed to load:', user.profilePicture || user.profilepicture);
                            e.target.style.display = 'none';
                            e.target.nextSibling.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <div
                        style={{
                          display: (user?.profilePicture || user?.profilepicture) ? 'none' : 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '100%',
                          height: '100%',
                          backgroundColor: '#e0e0e0',
                          borderRadius: '50%',
                          fontSize: '16px',
                          fontWeight: 'bold',
                          color: '#666'
                        }}
                      >
                        {user?.firstName?.[0]}
                        {user?.lastName?.[0]}
                      </div>
                    </div>
                    <div className="wrk-dashboard-dropdown-user-info">
                      <span className="wrk-dashboard-dropdown-name">
                        {user?.firstName} {user?.lastName}
                      </span>
                      <span className="wrk-dashboard-dropdown-email">
                        {user?.email}
                      </span>
                    </div>
                  </div>
                  <div className="wrk-dashboard-dropdown-divider" />
                  <button
                    className="wrk-dashboard-dropdown-item"
                    onClick={handleSignOut}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default WorkerNavbar;
