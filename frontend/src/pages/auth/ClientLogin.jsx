import { BadgeCheck, Calendar, Shield, ShieldCheck, Users } from 'lucide-react';
import { googleAuthClient } from '../../api/auth';
import PortalSignIn from '../../components/auth/PortalSignIn';
import { usePortalSignIn } from '../../components/auth/usePortalSignIn';

const ClientLogin = () => {
  const auth = usePortalSignIn({
    portal: 'client',
    pathname: '/client/login',
    hash: '#client',
    defaultFrom: '/client-dashboard',
    signInWithGoogle: (token) => googleAuthClient(token, { termsAndConditionsAccepted: true }),
  });

  return (
    <PortalSignIn
      auth={auth}
      title="Client Care Portal"
      description="Sign in to see support workers, your schedule, and the care details saved on your account."
      features={[
        { icon: Users, text: 'Support workers you can review', detail: 'Credentials are recorded before a worker is introduced.' },
        { icon: Calendar, text: 'A schedule you control', detail: 'Keep the times that fit the care you need.' },
        { icon: ShieldCheck, text: 'Details you do not repeat', detail: 'Your preferences stay on the account for the next visit.' },
      ]}
      trust={[
        { icon: Shield, label: 'Secure' },
        { icon: BadgeCheck, label: 'Verified' },
      ]}
      signUp={{
        to: '/client/register#client',
        label: 'Create a client account',
        lead: 'Sign in to your care account, or create one if you are new.',
        detail: 'Create an account and tell us the care you need so the right support workers can be introduced.',
      }}
      other={{ prompt: 'Are you a support worker?', to: '/login', label: 'Worker login' }}
    />
  );
};

export default ClientLogin;
