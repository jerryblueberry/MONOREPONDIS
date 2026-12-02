// src/App.jsx
import { Routes, Route, useNavigate, Navigate, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import PrivateRoute from './components/common/PrivateRoute';
import ClientRoute from './components/common/ClientRoute';
import WorkerRoute from './components/common/WorkerRoute';
import PublicRoute from './components/common/PublicRoute';
import Home from './pages/Home';
import Login from './pages/auth/Login';
import ClientLogin from './pages/auth/ClientLogin';
import Register from './pages/auth/Register';
import ClientRegister from './pages/ClientPages/OnboardingPages/ClientRegister';
import ClientDashboard from './pages/ClientPages/ClientDashboard/ClientDashboard';
import React, { Suspense } from 'react';
const ClientOnboarding = React.lazy(() => import('./pages/ClientPages/OnboardingPages/ClientOnboarding'));
import { useAuth } from './context/AuthContext';
import VerifyEmail from './pages/auth/VerifyEmail';


import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import EmailVerifyInstruction from './pages/auth/EmailVerifyInstruction';
import Onboarding from './pages/Workers/Onboarding';
import { GoogleOAuthProvider } from '@react-oauth/google';
// import { GOOGLE_CLIENT_ID, TOKEN_REFRESH_INTERVAL } from './config/env';
import ErrorBoundary from './components/common/ErrorBoundary';
import AuthErrorBoundary from './components/common/AuthErrorBoundary';
import PageNotFound from './components/common/PageNotFound';
import Profile from './pages/Workers/Profile';
// import CertificationManagement from './pages/CertificateCheck/CertificationManagement';
import CertificateSecond from './pages/CertificateCheck/CertificateSecond';

import ForgotPassword from './pages/auth/ForgotPassword';
import AdminDashboard from './pages/AdminPages/AdminDashboard/AdminDashboard';
import AdminRoute from './components/common/AdminRoute';
import WorkerDetails from './pages/AdminPages/WorkerDetails/WorkerDetails';
import CertificationTypes from './pages/AdminPages/CertificationType/CertificationTypes';

//  FOr hte Reference Check 
import CompleteReferenceCheck from './pages/ReferenceCheck/CompleteReferenceCheck/CompleteReferenceCheck';
import ReferenceQuestion from './pages/AdminPages/ReferenceQuestonnaire/ReferenceQuestion';
import WorkerManagementDashboard from './pages/AdminPages/AdminDashboard/WorkerManagementDashboard';
import TermsandConditions from './pages/TermsandConditions/TermsandConditions';
import ViewAllTimesheets from './pages/AdminPages/Timesheets/ViewAllTimesheets';
import CareRecordAuditLogs from './pages/AdminPages/Timesheets/CareRecordAuditLogs';
import CareRecordCompliance from './pages/AdminPages/Timesheets/CareRecordCompliance';
import CareRecordPolicySettings from './pages/AdminPages/Timesheets/CareRecordPolicySettings';
import ProgressNoteTemplates from './pages/AdminPages/ProgressNoteTemplates/ProgressNoteTemplates';
import AdminGeneralSettings from './pages/AdminPages/AdminSettings/AdminGeneralSettings';
import AdminSecuritySettings from './pages/AdminPages/AdminSettings/AdminSecuritySettings';
import PlatformSettings from './pages/AdminPages/AdminSettings/PlatformSettings';
import ConsentVersions from './pages/AdminPages/AdminSettings/ConsentVersions';
import ComplianceRequirements from './pages/AdminPages/OpsConsole/ComplianceRequirements';
import AdminIncidents from './pages/AdminPages/OpsConsole/AdminIncidents';
import PlatformAudit from './pages/AdminPages/OpsConsole/PlatformAudit';
import MarketplaceInsights from './pages/AdminPages/OpsConsole/MarketplaceInsights';
import AdminOperationalQueues from './pages/AdminPages/OpsConsole/AdminOperationalQueues';
import WorkerComplianceCentre from './pages/AdminPages/OpsConsole/WorkerComplianceCentre';
import MatchingAssignments from './pages/AdminPages/OpsConsole/MatchingAssignments';
import MatchingUtilization from './pages/AdminPages/OpsConsole/MatchingUtilization';
import AdminAvailability from './pages/AdminPages/OpsConsole/AdminAvailability';
import DocumentVerificationQueue from './pages/AdminPages/OpsConsole/DocumentVerificationQueue';
import DocumentExpiryCentre from './pages/AdminPages/OpsConsole/DocumentExpiryCentre';
import RosterCentre from './pages/AdminPages/OpsConsole/RosterCentre';
import ShiftOffers from './pages/WorkerDasboardPages/ShiftOffers';
import MyRoster from './pages/WorkerDasboardPages/MyRoster';
import ClientRoster from './pages/ClientPages/ClientRoster';
import WorkerTimesheet from './pages/Timesheet/WorkerTimesheet/WorkerTimesheet';
import ClientSessions from './pages/ClientPages/ClientSessions/ClientSessions';
import ClientWorkforceRequests from './pages/ClientPages/ClientWorkforce/ClientWorkforceRequests';
import ClientDocuments from './pages/ClientPages/ClientDocuments/ClientDocuments';
import ClientEngagement from './pages/ClientPages/ClientAnalytics/ClientEngagement';
import ClientActivity from './pages/ClientPages/ClientAnalytics/ClientActivity';
import ClientAuditLog from './pages/ClientPages/ClientAnalytics/ClientAuditLog';
import ClientTeamMembers from './pages/ClientPages/ClientTeam/ClientTeamMembers';
import ClientTeamInvitations from './pages/ClientPages/ClientTeam/ClientTeamInvitations';
import ClientTeamPermissions from './pages/ClientPages/ClientTeam/ClientTeamPermissions';
import AcceptTeamInvite from './pages/ClientPages/ClientTeam/AcceptTeamInvite';
import MyProfile from './pages/WorkerDasboardPages/MyProfile';
import AvailableJobs from './pages/WorkerDasboardPages/AvailableJobs';
import MySchedule from './pages/WorkerDasboardPages/MySchedule';
import EditAvailability from './pages/WorkerDasboardPages/EditAvailability';
import MyCertifications from './pages/WorkerDasboardPages/MyCertifications';
import WorkHistory from './pages/WorkerDasboardPages/WorkHistory';
import Overview from './pages/WorkerDasboardPages/Overview';
import WorkerNotification from './pages/WorkerNotifications/WorkerNotification';
import WorkerNotificationSettings from './pages/WorkerDasboardPages/WorkerNotificationSettings';
import ViewAllDocuments from './pages/AdminPages/CloudinaryDocuments/ViewAllDocuments';
import ViewAllReference from './pages/AdminPages/ReferenceSection/ViewAllReference/ViewAllReference';
import ViewAllClients from './pages/AdminPages/ClientManagement/ViewAllClients';
import AllUsers from './pages/AdminPages/UserManagement/AllUsers';
import AddUser from './pages/AdminPages/UserManagement/AddUser';
import UserDetail from './pages/AdminPages/UserManagement/UserDetail';
import ViewClientDetails from './pages/AdminPages/ClientManagement/ViewClientDetails';
import BasicInformation from './pages/ClientPages/ClientProfile/BasicInformation';
import Preferences from './pages/ClientPages/ClientProfile/Preferences';
import CarePlan from './pages/ClientPages/ClientProfile/CarePlan';
import Communication from './pages/ClientPages/ClientProfile/Communication';
import BillingPreferences from './pages/ClientPages/BillingAndPayment/BillingPreferences';
import Invoices from './pages/ClientPages/BillingAndPayment/Invoices';
import GeneralSettings from './pages/ClientPages/ClientSettings/GeneralSettings';
import LocaleSettings from './pages/ClientPages/ClientSettings/LocaleSettings';
import NotificationSettings from './pages/ClientPages/ClientSettings/NotificationSettings';
import ConsentsSettings from './pages/ClientPages/ClientSettings/ConsentsSettings';
import SecuritySettings from './pages/ClientPages/ClientSettings/SecuritySettings';

// Create React Query client with optimized settings    
const queryClient = new QueryClient({
  defaultOptions: { 
    queries: {
      retry: (failureCount, error) => {
        // Don't retry on 401/403 errors
        if (error?.response?.status === 401 || error?.response?.status === 403) {
          return false;
        }
        // Retry other errors up to 2 times
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
    },
  },
});

// Make queryClient available for auth logout
if (typeof window !== 'undefined') {
  window.queryClient = queryClient;
}

const AdminReferenceRedirect = () => {
  const { workerId } = useParams();
  return (
    <Navigate
      to={`/admin/users/${workerId}#references-and-work-history`}
      replace
    />
  );
};

function AppRoutes() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Global listeners for auth and API events with toast notifications
  useEffect(() => {
    const handleAuthExpired = () => {
      // Check if we're on a public route that doesn't require auth
      const publicRoutes = [
        '/login',
        '/client/login',
        '/register',
        '/client/register',
        '/reference-check',
        '/forgot-password',
        '/reset-password',
        '/verify-email',
        '/terms-and-conditions',
        '/',
      ];
      
      const currentPath = window.location.pathname;
      const isPublicRoute = publicRoutes.some(route => currentPath === route || currentPath.startsWith(route + '/'));
      
      // Don't redirect if we're already on a public route
      if (isPublicRoute) {
        console.log('Auth expired on public route, not redirecting');
        return;
      }
      
      // Clear any existing tokens
      localStorage.removeItem('accessToken');
      sessionStorage.clear();
      
      // Show user-friendly toast notification
      toast.info('Your session has expired. Please sign in to continue.', {
        position: 'top-right',
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
      });
      
      // Redirect to home page where users can choose their login type
      navigate('/', { replace: true, state: { sessionExpired: true } });
    };

    const handleConnectionError = (event) => {
      const { error, retryCount } = event.detail || {};
      
      // Only show warning if we've retried a few times
      if (retryCount >= 2) {
        toast.warning('Network issue detected. Retrying...', {
          position: 'top-right',
          autoClose: 3000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
        });
      }
    };

    const handleConnectionRestored = () => {
      toast.success('Connection restored!', {
        position: 'top-right',
        autoClose: 2000,
        hideProgressBar: true,
      });
    };

    // Register event listeners
    window.addEventListener('auth:expired', handleAuthExpired);
    window.addEventListener('api:connection-error', handleConnectionError);
    window.addEventListener('connection:restored', handleConnectionRestored);

    return () => {
      window.removeEventListener('auth:expired', handleAuthExpired);
      window.removeEventListener('api:connection-error', handleConnectionError);
      window.removeEventListener('connection:restored', handleConnectionRestored);
    };
  }, [navigate]);
  return (
    <Routes>
        {/* Public routes - accessible to anyone */}
        <Route index path="/" element={<Home />} />
        {/*  For the Forgot Password */}
        <Route path='/forgot-password' element={<ForgotPassword />} />
        {/* <Route path='/certificate' element  = {<CertificationManagement/>}/> */}
        <Route path='/certificate-2' element={<CertificateSecond />} />

        {/* Auth routes - only accessible when NOT logged in */}
        <Route path="/login" element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        } />
        <Route path="/register" element={
          <PublicRoute>
            <Register />
          </PublicRoute>
        } />
        <Route path="/client/login" element={
          <PublicRoute>
            <ClientLogin />
          </PublicRoute>
        } />
        <Route path="/client/register" element={
          <PublicRoute>
            <ClientRegister />
          </PublicRoute>
        } />
        <Route path="/verify-email/:token" element={
          <PublicRoute>
            <VerifyEmail />
          </PublicRoute>
        } />
        <Route
          path="/verify-email-instructions"
          element={
            <PublicRoute>
              <EmailVerifyInstruction />
            </PublicRoute>
          }
        />



        {/* Reference check - accessible to anyone (no auth required) */}
        <Route path='/reference-check/:token' element={<CompleteReferenceCheck />} />

        {/*  For terms and conditions */}
        <Route path='/terms-and-conditions' element={
          <PublicRoute>
            <TermsandConditions />
          </PublicRoute>
        }
        />



        {/* Protected routes - need authentication */}
        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              {user?.role === 'client' ? (
                <Navigate to="/client-dashboard" replace />
              ) : user?.role === 'admin' ? (
                <Navigate to="/admin-dashboard" replace />
              ) : (
                <Navigate to="/overview" replace />
              )}
            </PrivateRoute>
          }
        />
        <Route
          path="/client-dashboard"
          element={
            <ClientRoute>
              <ClientDashboard />
            </ClientRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <PrivateRoute>
              <Profile />
            </PrivateRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <PrivateRoute>
              <Onboarding />
            </PrivateRoute>
          }
        />
        {/* Admin Related Routes */}
        {/* FOr the refrence related */}
        {/* Reference question */}
        <Route path='/admin-reference/questions' element={
          <AdminRoute>
            <ReferenceQuestion />
          </AdminRoute>
        }
        />

        {/* Legacy worker reference page → user profile references tab + manage drawer */}
        <Route
          path="/admin-reference/:workerId"
          element={
            <AdminRoute>
              <AdminReferenceRedirect />
            </AdminRoute>
          }
        />

        <Route
          path="/admin-dashboard"
          element={
            <AdminRoute>
              <AdminDashboard />
            </AdminRoute>
          }
        />
        {/*  For the workers management  */}
        <Route path='/admin/workers'
          element={
            <AdminRoute>
              <WorkerManagementDashboard />
            </AdminRoute>
          }
        />

        {/*  For viewing worker details by admin*/}
        <Route path='/worker-details/:workerId' element={
          <AdminRoute>
            <WorkerDetails />
          </AdminRoute>
        }
        />
        {/*  for the certification types related */}
        <Route path='/certification-types' element={
          <AdminRoute>
            <CertificationTypes />
          </AdminRoute>
        }
        />

        <Route path='/admin/progress-note-templates' element={
          <AdminRoute>
            <ProgressNoteTemplates />
          </AdminRoute>
        }
        />

        {/* For the Timesheets  (Admin)*/}
        {/* Get all Timsheets */}
        <Route path='/time-sheets' element={
          <AdminRoute>
            <ViewAllTimesheets />
          </AdminRoute>
        }
        />

        <Route path='/admin/care-record-logs' element={
          <AdminRoute>
            <CareRecordAuditLogs />
          </AdminRoute>
        }
        />

        <Route path='/admin/care-record-compliance' element={
          <AdminRoute>
            <CareRecordCompliance />
          </AdminRoute>
        }
        />

        <Route path='/admin/care-record-policy' element={
          <AdminRoute>
            <CareRecordPolicySettings />
          </AdminRoute>
        }
        />

        <Route path='/admin/settings/general' element={
          <AdminRoute>
            <AdminGeneralSettings />
          </AdminRoute>
        }
        />
        <Route path='/admin/settings/security' element={
          <AdminRoute>
            <AdminSecuritySettings />
          </AdminRoute>
        }
        />
        <Route path='/admin/settings/platform' element={
          <AdminRoute>
            <PlatformSettings />
          </AdminRoute>
        }
        />
        <Route path='/admin/settings/consent' element={
          <AdminRoute>
            <ConsentVersions />
          </AdminRoute>
        }
        />
        <Route path='/admin/compliance/requirements' element={
          <AdminRoute>
            <ComplianceRequirements />
          </AdminRoute>
        }
        />
        <Route path='/admin/incidents' element={
          <AdminRoute>
            <AdminIncidents />
          </AdminRoute>
        }
        />
        <Route path='/admin/platform-audit' element={
          <AdminRoute>
            <PlatformAudit />
          </AdminRoute>
        }
        />
        <Route path='/admin/queues' element={
          <AdminRoute>
            <AdminOperationalQueues />
          </AdminRoute>
        }
        />
        <Route path='/admin/compliance/workers' element={
          <AdminRoute>
            <WorkerComplianceCentre />
          </AdminRoute>
        }
        />
        <Route path='/admin/compliance/documents' element={
          <AdminRoute>
            <DocumentVerificationQueue />
          </AdminRoute>
        }
        />
        <Route path='/admin/compliance/document-expiry' element={
          <AdminRoute>
            <DocumentExpiryCentre />
          </AdminRoute>
        }
        />
        <Route path='/admin/roster' element={
          <AdminRoute>
            <RosterCentre />
          </AdminRoute>
        }
        />
        <Route path='/admin/matching' element={
          <AdminRoute>
            <MatchingAssignments />
          </AdminRoute>
        }
        />
        <Route path='/admin/matching/utilization' element={
          <AdminRoute>
            <MatchingUtilization />
          </AdminRoute>
        }
        />
        <Route path='/admin/availability' element={
          <AdminRoute>
            <AdminAvailability />
          </AdminRoute>
        }
        />
        <Route path='/admin/insights' element={
          <AdminRoute>
            <MarketplaceInsights />
          </AdminRoute>
        }
        />


        {/* Worker timesheets + progress notes (author) */}
        <Route path='/worker/timesheets' element={
          <WorkerRoute>
            <WorkerTimesheet />
          </WorkerRoute>
        }
        />
        {/* Direct client↔worker chat disabled — keep paths for bookmarks, redirect away */}
        <Route path='/worker/messages' element={
          <WorkerRoute>
            <Navigate to="/overview" replace />
          </WorkerRoute>
        }
        />

        {/* Client workforce: matching browse + sessions */}
        <Route path='/client/workforce/requests' element={
          <ClientRoute>
            <ClientWorkforceRequests />
          </ClientRoute>
        }
        />
        <Route path='/client/workforce/sessions' element={
          <ClientRoute>
            <ClientSessions />
          </ClientRoute>
        }
        />
        <Route path='/client/roster' element={
          <ClientRoute>
            <ClientRoster />
          </ClientRoute>
        }
        />
        <Route path='/client/workforce/messages' element={
          <ClientRoute>
            <Navigate to="/client-dashboard" replace />
          </ClientRoute>
        }
        />

        <Route path='/client/documents' element={
          <ClientRoute>
            <ClientDocuments />
          </ClientRoute>
        }
        />
        <Route path='/client/documents/pending' element={
          <ClientRoute>
            <ClientDocuments />
          </ClientRoute>
        }
        />
        <Route path='/client/documents/expiring' element={
          <ClientRoute>
            <ClientDocuments />
          </ClientRoute>
        }
        />
        <Route path='/client/documents/expired' element={
          <ClientRoute>
            <ClientDocuments />
          </ClientRoute>
        }
        />
        <Route path='/client/documents/verified' element={
          <ClientRoute>
            <ClientDocuments />
          </ClientRoute>
        }
        />

        <Route path='/client/analytics/engagement' element={
          <ClientRoute>
            <ClientEngagement />
          </ClientRoute>
        }
        />
        <Route path='/client/analytics/activity' element={
          <ClientRoute>
            <ClientActivity />
          </ClientRoute>
        }
        />
        <Route path='/client/analytics/audit-log' element={
          <ClientRoute>
            <ClientAuditLog />
          </ClientRoute>
        }
        />

        <Route path='/client/team/members' element={
          <ClientRoute>
            <ClientTeamMembers />
          </ClientRoute>
        }
        />
        <Route path='/client/team/invitations' element={
          <ClientRoute>
            <ClientTeamInvitations />
          </ClientRoute>
        }
        />
        <Route path='/client/team/permissions' element={
          <ClientRoute>
            <ClientTeamPermissions />
          </ClientRoute>
        }
        />
        <Route path='/client/team/accept-invite' element={
          <ClientRoute>
            <AcceptTeamInvite />
          </ClientRoute>
        }
        />

        {/* Worker Dashboard — WorkerRoute so clients/admins cannot open worker shell pages */}
        <Route path='/my-profile' element={
          <WorkerRoute>
            <MyProfile />
          </WorkerRoute>
        }
        />

        <Route path='/available-jobs' element={
          <WorkerRoute>
            <AvailableJobs />
          </WorkerRoute>
        }
        />
        {/* Worker availability — view + edit (same AvailabilityForm as onboarding) */}
        <Route path='/my-schedule' element={
          <WorkerRoute>
            <MySchedule />
          </WorkerRoute>
        } />
        <Route path='/my-schedule/edit' element={
          <WorkerRoute>
            <EditAvailability />
          </WorkerRoute>
        } />
        <Route path='/worker/shift-offers' element={
          <WorkerRoute>
            <ShiftOffers />
          </WorkerRoute>
        } />
        <Route path='/worker/roster' element={
          <WorkerRoute>
            <MyRoster />
          </WorkerRoute>
        } />
        {/* For my Certifications seeing them */}
        <Route path='/my-certifications' element={
          <WorkerRoute>
            <MyCertifications/>
          </WorkerRoute>
        }
        />
        {/* For the work history */}
        <Route path='/work-history' element={
          <WorkerRoute>
            <WorkHistory/>
          </WorkerRoute>
        }
        />
        {/* For the Overview */}
        <Route path='/overview' element={
          <WorkerRoute>
            <Overview/>
          </WorkerRoute>
        }
        />

        {/* Worker notifications inbox */}
        <Route path='/notifications' element={
          <WorkerRoute>
            <WorkerNotification/>
          </WorkerRoute>
        }
        />
        <Route path='/worker/settings/notifications' element={
          <WorkerRoute>
            <WorkerNotificationSettings />
          </WorkerRoute>
        }
        />

        {/*  FOr admin cleanup the documents and cloduianry related cleanup */}
        <Route path='/admin/cleanup-documents' element = {
          <AdminRoute>
            <ViewAllDocuments/>
          </AdminRoute>
        }
        />

        {/*  View All Referebnces Page */}
        <Route path='/admin/all-references' element = {
          <AdminRoute>
            <ViewAllReference/>
          </AdminRoute>
        }
        />

        {/* 404 page */}
        <Route path="*" element={<PageNotFound />} />


        {/*  For the Client Onboarding */}
        <Route path="/client-onboarding" element={
          <ClientRoute>
            <Suspense fallback={<div />}> 
              <ClientOnboarding />
            </Suspense>
          </ClientRoute>
        }
        />
        {/* Client Profile Routes */}
        <Route path="/client/profile" element={
          <ClientRoute>
            <BasicInformation />
          </ClientRoute>
        }
        />
        <Route path="/client/profile/preferences" element={
          <ClientRoute>
            <Preferences />
          </ClientRoute>
        }
        />
        <Route path="/client/profile/care-plan" element={
          <ClientRoute>
            <CarePlan />
          </ClientRoute>
        }
        />
        <Route path="/client/profile/communication" element={
          <ClientRoute>
            <Communication />
          </ClientRoute>
        }
        />
        {/*  For the client billing and payment preferences */}
        <Route path="/client/billing/preferences" element={
          <ClientRoute>
            <BillingPreferences />
          </ClientRoute>
        }
        />
        <Route path="/client/billing/invoices" element={
          <ClientRoute>
            <Invoices />
          </ClientRoute>
        }
        />

        <Route path="/client/settings/general" element={
          <ClientRoute>
            <GeneralSettings />
          </ClientRoute>
        }
        />
        <Route path="/client/settings/locale" element={
          <ClientRoute>
            <LocaleSettings />
          </ClientRoute>
        }
        />
        <Route path="/client/settings/notifications" element={
          <ClientRoute>
            <NotificationSettings />
          </ClientRoute>
        }
        />
        <Route path="/client/settings/consents" element={
          <ClientRoute>
            <ConsentsSettings />
          </ClientRoute>
        }
        />
        <Route path="/client/settings/security" element={
          <ClientRoute>
            <SecuritySettings />
          </ClientRoute>
        }
        />

        <Route path='/users/add' element={
          <AdminRoute>
            <AddUser />
          </AdminRoute>
        }
        />
        <Route path='/admin/users' element={
          <AdminRoute>
            <AllUsers />
          </AdminRoute>
        }
        />
        <Route path='/admin/users/:id' element={
          <AdminRoute>
            <UserDetail />
          </AdminRoute>
        }
        />

        {/*  FOr the admin client management pages */}
        <Route path='/admin/clients' element={
          <AdminRoute>
            <ViewAllClients/> 
          </AdminRoute>
        }
        />
        <Route path='/admin/clients/:id' element={
          <AdminRoute>
            <ViewClientDetails/>
          </AdminRoute>
        }
        />
      </Routes>
  );
}
const Google_clientId = '160514014170-ogsg5uhsp0972687sq9j822pm5lhfd7j.apps.googleusercontent.com'

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthErrorBoundary>
            <GoogleOAuthProvider clientId={Google_clientId}>
              <AppRoutes />
              <ToastContainer
                position="top-right"
                autoClose={3000}
                hideProgressBar={false}
                newestOnTop
                closeOnClick
                rtl={false}
                pauseOnFocusLoss
                draggable
                pauseOnHover
                theme="light"
                style={{ zIndex: 9999 }}
              />
            </GoogleOAuthProvider>
          </AuthErrorBoundary>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;