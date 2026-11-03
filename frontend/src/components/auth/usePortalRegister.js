import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useGoogleLogin } from '@react-oauth/google';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../../hooks/useAuth';
import { instructionsPathForPortal } from '../../utils/authPortal';

const rememberEmail = (email) => {
  if (!email) return;
  try {
    localStorage.setItem('pending_verification_email', email.trim());
  } catch (error) {
    console.warn('Failed to store email in localStorage:', error);
  }
};

const duplicateMessage = (error) => {
  const message = error.response?.data?.message || 'Registration failed';
  const status = error.response?.status;
  if ((status === 400 || status === 409) && message === 'Email already in use') {
    return 'This email is already registered. Please use a different email.';
  }
  return message;
};

export function usePortalRegister({
  pathname,
  hash,
  portal,
  registerUser,
  signInWithGoogle,
  successMessage,
  afterGoogle,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsError, setTermsError] = useState('');

  useEffect(() => {
    const hashValue = hash.replace(/^#/, '');
    if (location.hash === `#${hashValue}`) return;
    navigate(
      { pathname, search: location.search, hash: hashValue },
      { replace: true, state: location.state }
    );
  }, [hash, location.hash, location.search, location.state, navigate, pathname]);

  const { mutate: submitRegistration, error: registerError } = useMutation({
    mutationFn: registerUser,
    onSuccess: (response) => {
      toast.success(successMessage);
      const emailToStore = response.data?.user?.email || response.data?.data?.user?.email;
      const verificationUrl = response.data?.verificationUrl || response.data?.data?.verificationUrl;
      rememberEmail(emailToStore);
      navigate(instructionsPathForPortal(portal), {
        state: { email: emailToStore, verificationUrl },
      });
    },
    onError: (error) => {
      toast.error(duplicateMessage(error));
      setIsLoading(false);
    },
  });

  const googleLogin = useGoogleLogin({
    flow: 'implicit',
    onSuccess: async (response) => {
      setIsGoogleLoading(true);
      try {
        const authResult = await signInWithGoogle(response.access_token);
        await signIn(authResult.data, true, true);
        afterGoogle(navigate);
      } catch (error) {
        console.error('Google auth failed:', error);
        toast.error(error.message || 'Google authentication failed');
        setIsGoogleLoading(false);
      }
    },
    onError: (error) => {
      console.error('Google login error:', error);
      toast.error(error.message || 'Google login failed');
      setIsGoogleLoading(false);
    },
  });

  const handleRegister = (formData) => {
    rememberEmail(formData.email);
    setLoadingMessage(portal === 'client' ? 'Creating your client account...' : 'Creating your account...');
    setIsLoading(true);
    submitRegistration(formData);
  };

  const handleGoogleRegister = () => {
    if (!termsAccepted) {
      setTermsError('You must agree to the Terms and Conditions');
      return;
    }
    setTermsError('');
    googleLogin();
  };

  const errorMessage = registerError ? duplicateMessage(registerError) : null;

  return {
    portal,
    isLoading,
    isGoogleLoading,
    loadingMessage,
    termsAccepted,
    setTermsAccepted,
    termsError,
    setTermsError,
    errorMessage,
    handleRegister,
    handleGoogleRegister,
  };
}
