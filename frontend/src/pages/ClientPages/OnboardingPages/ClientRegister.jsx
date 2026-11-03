import { BadgeCheck, Calendar, Shield, ShieldCheck, Users } from 'lucide-react';
import { googleAuthClient, registerClient } from '../../../api/auth';
import PortalRegister from '../../../components/auth/PortalRegister';
import { usePortalRegister } from '../../../components/auth/usePortalRegister';

const ClientRegister = () => {
  const auth = usePortalRegister({
    portal: 'client',
    pathname: '/client/register',
    hash: '#client',
    registerUser: (formData) => registerClient({ ...formData, role: 'client' }),
    signInWithGoogle: (token) => googleAuthClient(token, { termsAndConditionsAccepted: true }),
    successMessage: 'Client account created! Please verify your email.',
    afterGoogle: (navigate) => navigate('/client-onboarding', { replace: true }),
  });

  return (
    <PortalRegister
      auth={auth}
      title="Client Care Portal"
      description="Create an account to record the care you need. Workers are introduced after their credentials and health clearance are on file."
      features={[
        { icon: Users, text: 'Support workers you can review', detail: 'Credentials are recorded before a worker is introduced.' },
        { icon: Calendar, text: 'A schedule you control', detail: 'Keep the times that fit the care you need.' },
        { icon: ShieldCheck, text: 'Details you do not repeat', detail: 'Your preferences stay on the account for the next visit.' },
      ]}
      trust={[
        { icon: Shield, label: 'Secure' },
        { icon: BadgeCheck, label: 'Verified' },
      ]}
      signIn={{
        to: '/client/login#client',
        label: 'Sign in',
        lead: 'Create a client account and record the care you need once.',
        detail: 'Sign in to the care account you already created.',
      }}
      other={{ prompt: 'Are you a support worker?', to: '/register#worker', label: 'Worker registration' }}
    />
  );
};

export default ClientRegister;
