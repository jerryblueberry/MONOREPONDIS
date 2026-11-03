import { BadgeCheck, Calendar, Shield, Star, TrendingUp } from 'lucide-react';
import { googleAuth } from '../../api/auth';
import PortalSignIn from '../../components/auth/PortalSignIn';
import { usePortalSignIn } from '../../components/auth/usePortalSignIn';

const Login = () => {
  const auth = usePortalSignIn({
    portal: 'worker',
    pathname: '/login',
    hash: '#worker',
    defaultFrom: '/dashboard',
    signInWithGoogle: (token) => googleAuth(token, { termsAndConditionsAccepted: true }, 'worker'),
  });

  return (
    <PortalSignIn
      auth={auth}
      title="Support Worker Portal"
      description="Sign in to keep your profile, hours, and shifts together. Clients read a finished profile before they accept a match."
      features={[
        { icon: TrendingUp, text: 'A profile clients can read', detail: 'Your biography, skills, and credentials stay in one place.' },
        { icon: Calendar, text: 'Hours you choose', detail: 'Set when you can work and how far you can travel.' },
        { icon: Star, text: 'Shifts that fit', detail: 'Jobs are offered from your availability and qualifications.' },
      ]}
      trust={[
        { icon: Shield, label: 'Secure' },
        { icon: BadgeCheck, label: 'Trusted' },
      ]}
      signUp={{
        to: '/register#worker',
        label: 'Create a worker account',
        lead: 'Sign in to continue your profile, or create an account if you are new.',
        detail: 'Create an account, then complete your profile so clients can be matched with you.',
      }}
      other={{ prompt: 'Looking for care services?', to: '/client/login', label: 'Client login' }}
    />
  );
};

export default Login;
