import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import PublicNavbar from '../../components/Navbar/PublicNavbar';
import Toast from '../../components/common/Toast';
import { Badge } from '../../components/ui/badge';
import { Button, buttonVariants } from '../../components/ui/button/button';
import { EmailField } from '../../components/ui/fields/EmailField';
import { PasswordField } from '../../components/ui/fields/PasswordField';
import { TextField } from '../../components/ui/fields/TextField';
import { cn } from '../../lib/cn';
import { forgotPassword, resetPasswordWithToken, verifyPasswordOtp } from '../../api/auth';

const STEPS = [
  { id: 1, label: 'Email', short: 'Email' },
  { id: 2, label: 'Verify code', short: 'Code' },
  { id: 3, label: 'New password', short: 'Password' },
];

const FEATURES = [
  {
    icon: Mail,
    text: 'A code to your inbox',
    detail: 'We email a one-time code so only you can continue the reset.',
  },
  {
    icon: KeyRound,
    text: 'Confirm it is you',
    detail: 'Enter the six-digit code before you choose a new password.',
  },
  {
    icon: LockKeyhole,
    text: 'Set a strong password',
    detail: 'At least 8 characters with upper, lower, number, and a special character.',
  },
];

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function validatePassword(password) {
  const errors = [];
  if (!password || password.length < 8) errors.push('at least 8 characters');
  if (!/[A-Z]/.test(password || '')) errors.push('one uppercase letter');
  if (!/[a-z]/.test(password || '')) errors.push('one lowercase letter');
  if (!/\d/.test(password || '')) errors.push('one number');
  if (!/[^A-Za-z0-9]/.test(password || '')) errors.push('one special character');
  return { isValid: errors.length === 0, errors };
}

const ForgotPassword = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formData, setFormData] = useState({
    email: '',
    otp: '',
    newPassword: '',
    confirmPassword: '',
    resetToken: '',
  });

  useEffect(() => {
    document.title = 'Reset password | AecusCare';
  }, []);

  const showToast = useCallback((message, type = 'error') => {
    setToast({ message, type, duration: 4000, id: Date.now() });
  }, []);

  const hideToast = useCallback(() => setToast(null), []);

  const setField = (name, value) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const stepCopy = useMemo(() => {
    if (step === 1) {
      return {
        title: 'Reset your password',
        description: 'Enter the email on your account. If we find a match, we send a one-time code.',
      };
    }
    if (step === 2) {
      return {
        title: 'Enter the code',
        description: `Check ${formData.email || 'your inbox'} for a six-digit code. It expires soon.`,
      };
    }
    return {
      title: 'Choose a new password',
      description: 'Use a password you have not used here before. You will sign in with it next.',
    };
  }, [step, formData.email]);

  const handleRequestOtp = async (event) => {
    event.preventDefault();
    const email = formData.email.trim();
    if (!validateEmail(email)) {
      setFieldErrors({ email: 'Enter a valid email address' });
      return;
    }

    setLoading(true);
    try {
      const response = await forgotPassword(email);
      showToast(
        response?.message || 'If an account exists with this email, an OTP has been sent',
        'success',
      );
      setStep(2);
    } catch (error) {
      showToast(
        error?.response?.data?.message || 'Could not send the code. Try again in a moment.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    const otp = formData.otp.trim();
    if (!/^\d{6}$/.test(otp)) {
      setFieldErrors({ otp: 'Enter the 6-digit code from your email' });
      return;
    }

    setLoading(true);
    try {
      const response = await verifyPasswordOtp(formData.email.trim(), otp);
      const token = response?.resetToken;
      if (!token) {
        showToast('Could not verify that code. Request a new one.');
        return;
      }
      setFormData((prev) => ({ ...prev, resetToken: token }));
      showToast(response?.message || 'Code verified', 'success');
      setStep(3);
    } catch (error) {
      showToast(error?.response?.data?.message || 'Invalid or expired code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    const passwordCheck = validatePassword(formData.newPassword);
    const errors = {};
    if (!passwordCheck.isValid) {
      errors.newPassword = `Must include ${passwordCheck.errors.join(', ')}`;
    }
    if (formData.newPassword !== formData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      await resetPasswordWithToken({
        token: formData.resetToken,
        newPassword: formData.newPassword,
        confirmPassword: formData.confirmPassword,
      });
      showToast('Password updated. Choose how you sign in.', 'success');
      setTimeout(() => navigate('/login'), 1600);
    } catch (error) {
      const message =
        error?.response?.data?.message || 'Could not reset the password. Try again.';
      showToast(message);
      if (/token|expired/i.test(message)) {
        setStep(1);
        setFormData((prev) => ({
          ...prev,
          otp: '',
          newPassword: '',
          confirmPassword: '',
          resetToken: '',
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const response = await forgotPassword(formData.email.trim());
      showToast(
        response?.message || 'If an account exists with this email, an OTP has been sent',
        'success',
      );
    } catch (error) {
      showToast(error?.response?.data?.message || 'Could not resend the code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-bg-secondary text-fg-primary">
      {toast ? (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={hideToast}
          duration={toast.duration}
        />
      ) : null}

      <PublicNavbar />

      <main className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-x-12 gap-y-8 px-4 py-8 md:grid-cols-2 md:gap-y-10 md:px-10 md:py-14 lg:gap-x-16 lg:px-16">
        <section className="hidden max-w-md md:block md:pt-2">
          <h1 className="text-display-sm font-semibold text-fg-primary">Forgot your password?</h1>
          <p className="mt-3 max-w-[65ch] text-body-md text-fg-secondary">
            Reset it in three short steps. The code expires quickly so your account stays protected.
          </p>
          <ol className="mt-8 flex flex-col gap-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.text} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-sm bg-bg-brand-subtle text-fg-brand">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-body-md font-medium text-fg-primary">{feature.text}</span>
                    <span className="mt-1 block text-body-sm text-fg-secondary">{feature.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mt-8">
            <Badge variant="gray" size="lg" leadingIcon={<ShieldCheck />}>
              Secure reset
            </Badge>
          </div>
        </section>

        <section className="flex w-full max-w-md flex-col md:justify-self-end">
          <div className="mb-6 md:hidden">
            <h1 className="text-display-xs font-semibold text-fg-primary">{stepCopy.title}</h1>
            <p className="mt-2 max-w-[65ch] text-body-sm text-fg-secondary">{stepCopy.description}</p>
          </div>

          <nav aria-label="Reset steps" className="mb-8">
            <ol className="flex items-center gap-2">
              {STEPS.map((item, index) => {
                const done = step > item.id;
                const current = step === item.id;
                return (
                  <li key={item.id} className="flex min-w-0 flex-1 items-center gap-2">
                    <div
                      className={cn(
                        'flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-sm border px-2',
                        current && 'border-border-brand bg-bg-primary text-fg-brand',
                        done && 'border-border-default bg-bg-brand-subtle text-fg-brand',
                        !current && !done && 'border-border-default bg-bg-primary text-fg-secondary',
                      )}
                      aria-current={current ? 'step' : undefined}
                    >
                      <span className="text-body-sm font-medium tabular-nums">{item.id}</span>
                      <span className="truncate text-body-sm font-medium">{item.short}</span>
                    </div>
                    {index < STEPS.length - 1 ? (
                      <span className="hidden h-px w-3 shrink-0 bg-border-default sm:block" aria-hidden="true" />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="mb-6 hidden md:block">
            <h2 className="text-display-xs font-semibold text-fg-primary">{stepCopy.title}</h2>
            <p className="mt-2 max-w-[65ch] text-body-sm text-fg-secondary">{stepCopy.description}</p>
          </div>

          {step === 1 ? (
            <form onSubmit={handleRequestOtp} noValidate className="flex flex-col gap-5" aria-label="Request reset code">
              <EmailField
                label="Email"
                required
                name="email"
                value={formData.email}
                onChange={(event) => setField('email', event.target.value)}
                error={fieldErrors.email}
                disabled={loading}
                autoComplete="email"
              />
              <Button type="submit" size="lg" className="w-full cursor-pointer" loading={loading} disabled={loading}>
                {loading ? 'Sending code…' : 'Send code'}
              </Button>
            </form>
          ) : null}

          {step === 2 ? (
            <form onSubmit={handleVerifyOtp} noValidate className="flex flex-col gap-5" aria-label="Verify reset code">
              <TextField
                label="One-time code"
                required
                name="otp"
                value={formData.otp}
                onChange={(event) => setField('otp', event.target.value.replace(/\D/g, '').slice(0, 6))}
                error={fieldErrors.otp}
                description={fieldErrors.otp ? undefined : 'Six digits from the email we just sent'}
                disabled={loading}
                inputMode="numeric"
                autoComplete="one-time-code"
                leadingIcon={<KeyRound />}
                placeholder="000000"
              />
              <Button type="submit" size="lg" className="w-full cursor-pointer" loading={loading} disabled={loading}>
                {loading ? 'Verifying…' : 'Verify code'}
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setFormData((prev) => ({ ...prev, otp: '', resetToken: '' }));
                  }}
                  className="cursor-pointer text-body-sm font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  disabled={loading}
                >
                  Change email
                </button>
                <button
                  type="button"
                  onClick={resendCode}
                  className="cursor-pointer text-body-sm font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                  disabled={loading}
                >
                  Resend code
                </button>
              </div>
            </form>
          ) : null}

          {step === 3 ? (
            <form onSubmit={handleResetPassword} noValidate className="flex flex-col gap-5" aria-label="Set new password">
              <PasswordField
                label="New password"
                required
                name="newPassword"
                value={formData.newPassword}
                onChange={(event) => setField('newPassword', event.target.value)}
                error={fieldErrors.newPassword}
                description={
                  fieldErrors.newPassword
                    ? undefined
                    : '8+ characters with upper, lower, number, and special character'
                }
                disabled={loading}
                autoComplete="new-password"
                placeholder="Create a new password"
              />
              <PasswordField
                label="Confirm password"
                required
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={(event) => setField('confirmPassword', event.target.value)}
                error={fieldErrors.confirmPassword}
                disabled={loading}
                autoComplete="new-password"
                placeholder="Repeat the new password"
              />
              <Button type="submit" size="lg" className="w-full cursor-pointer" loading={loading} disabled={loading}>
                {loading ? 'Updating password…' : 'Update password'}
              </Button>
            </form>
          ) : null}

          <div className="mt-8 flex flex-col gap-4 border-t border-border-default pt-6">
            <p className="text-body-md font-medium text-fg-primary">Remembered it?</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login"
                className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer sm:flex-1')}
              >
                Worker sign in
              </Link>
              <Link
                to="/client/login"
                className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full cursor-pointer sm:flex-1')}
              >
                Client sign in
              </Link>
            </div>
            <p className="text-body-sm text-fg-secondary">
              Or go back to{' '}
              <Link
                to="/"
                className="cursor-pointer font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
              >
                Home
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default ForgotPassword;
