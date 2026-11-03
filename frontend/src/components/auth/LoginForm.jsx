import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Button } from '../ui/button/button';
import { Checkbox } from '../ui/checkbox';
import { EmailField, PasswordField } from '../ui/fields';

const REMEMBER_ME_KEY = 'rememberedEmail';

const getRememberedEmail = () => {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) || '';
  } catch {
    return '';
  }
};

const LoginForm = ({ onSubmit, loading, error, onInputChange, portal = 'worker' }) => {
  const rememberedEmail = getRememberedEmail();
  const [formData, setFormData] = useState({
    email: rememberedEmail,
    password: '',
    rememberMe: !!rememberedEmail,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});

  useEffect(() => {
    try {
      if (formData.rememberMe && formData.email) {
        localStorage.setItem(REMEMBER_ME_KEY, formData.email);
      } else if (!formData.rememberMe) {
        localStorage.removeItem(REMEMBER_ME_KEY);
      }
    } catch (storageError) {
      console.warn('Failed to save remember me preference:', storageError);
    }
  }, [formData.rememberMe, formData.email]);

  const validateForm = useCallback(() => {
    const errors = {};
    if (!formData.email.trim()) {
      errors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errors.email = 'Please enter a valid email address';
    }
    if (!formData.password) {
      errors.password = 'Password is required';
    } else if (formData.password.length < 3) {
      errors.password = 'Password must be at least 3 characters';
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  }, [formData.email, formData.password]);

  const handleChange = useCallback((event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (onInputChange) onInputChange();
    if (validationErrors[name]) {
      setValidationErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }, [onInputChange, validationErrors]);

  const handleSubmit = useCallback(async (event) => {
    event.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);
    try {
      const credentialsWithPortal = { ...formData, portal };
      if (onSubmit) await onSubmit(credentialsWithPortal);
    } catch (submitError) {
      console.error('Login error:', submitError);
      if (onSubmit) onSubmit({ ...formData, portal }, submitError);
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, validateForm, onSubmit, portal]);

  const isBusy = Boolean(loading || isSubmitting);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-5" aria-label="Login form">
      <EmailField
        label="Email"
        required
        name="email"
        error={validationErrors.email}
        value={formData.email}
        onChange={handleChange}
        disabled={isBusy}
      />

      <PasswordField
        label="Password"
        required
        name="password"
        error={validationErrors.password}
        value={formData.password}
        onChange={handleChange}
        disabled={isBusy}
      />

      <div className="flex items-center justify-between gap-3">
        <Checkbox
          checked={formData.rememberMe}
          onCheckedChange={(checked) => {
            setFormData((prev) => ({ ...prev, rememberMe: checked === true }));
            if (onInputChange) onInputChange();
          }}
          disabled={isBusy}
          label="Remember me"
          className="cursor-pointer"
        />
        <Link
          to="/forgot-password"
          className="cursor-pointer text-body-sm font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" size="lg" className="w-full cursor-pointer" loading={isSubmitting} disabled={isBusy}>
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </Button>

      {error ? (
        <div className="flex items-start gap-2 rounded-sm border border-border-error bg-bg-error-subtle p-3" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-fg-error" aria-hidden="true" />
          <p className="text-body-sm text-fg-primary">
            Invalid email or password. Please check your credentials and try again.
          </p>
        </div>
      ) : null}
    </form>
  );
};

export default LoginForm;
