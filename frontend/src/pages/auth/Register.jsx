import { BadgeCheck, Calendar, Shield, Star, TrendingUp } from 'lucide-react';
import { googleAuth, register } from '../../api/auth';
import PortalRegister from '../../components/auth/PortalRegister';
import { usePortalRegister } from '../../components/auth/usePortalRegister';

const Register = () => {
  const auth = usePortalRegister({
    portal: 'worker',
    pathname: '/register',
    hash: '#worker',
    registerUser: register,
    signInWithGoogle: (token) => googleAuth(token, { termsAndConditionsAccepted: true }, 'worker'),
    successMessage: 'Account created successfully! Please verify your email.',
    afterGoogle: (navigate) => navigate('/onboarding'),
  });

  return (
    <PortalRegister
      auth={auth}
      title="Support Worker Portal"
      description="Create an account to record your skills, hours, and credentials. Clients read a finished profile before they accept a match."
      features={[
        { icon: TrendingUp, text: 'A profile clients can read', detail: 'Your biography, skills, and credentials stay in one place.' },
        { icon: Calendar, text: 'Hours you choose', detail: 'Set when you can work and how far you can travel.' },
        { icon: Star, text: 'Shifts that fit', detail: 'Jobs are offered from your availability and qualifications.' },
      ]}
      trust={[
        { icon: Shield, label: 'Secure' },
        { icon: BadgeCheck, label: 'Trusted' },
      ]}
      signIn={{
        to: '/login#worker',
        label: 'Sign in',
        lead: 'Create a worker account, then complete the profile clients read before a match.',
        detail: 'Sign in to finish the profile you already started.',
      }}
      other={{ prompt: 'Looking for care services?', to: '/client/register#client', label: 'Client registration' }}
    />
  );
};

export default Register;
