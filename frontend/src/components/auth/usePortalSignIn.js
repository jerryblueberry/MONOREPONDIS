import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useGoogleLogin } from '@react-oauth/google';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { instructionsPathForPortal } from '../../utils/authPortal';

export function usePortalSignIn({ portal, pathname, hash, defaultFrom, signInWithGoogle }) {
  const { signIn, authError, isAuthenticated, clearAuthError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [toast, setToast] = useState(null);
  const [lastErrorMessage, setLastErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const toastTimeoutRef = useRef(null);
  const shownErrorRef = useRef(null);

  const from = useMemo(() => {
    const returnTo = new URLSearchParams(location.search).get('returnTo');
    return location.state?.from?.pathname || returnTo || defaultFrom;
  }, [location.state?.from?.pathname, location.search, defaultFrom]);

  useEffect(() => {
    const hashValue = hash.replace(/^#/, '');
    if (location.hash === `#${hashValue}`) return;
    navigate(
      { pathname, search: location.search, hash: hashValue },
      { replace: true, state: location.state }
    );
  }, [hash, location.hash, location.search, location.state, navigate, pathname]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, from]);

  const showErrorToast = useCallback((message) => {
    if (message === lastErrorMessage && toast) return;
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setLastErrorMessage(message);
    const newToast = { message, type: 'error', duration: 4000, id: Date.now() };
    setToast(newToast);
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
      setLastErrorMessage('');
      toastTimeoutRef.current = null;
      shownErrorRef.current = null;
    }, newToast.duration);
  }, [lastErrorMessage, toast]);

  const hideToast = useCallback(() => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setToast(null);
    setLastErrorMessage('');
    shownErrorRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (authError && authError.message) {
      const errorId = authError.message + (authError.response || '');
      if (shownErrorRef.current !== errorId) {
        shownErrorRef.current = errorId;
        if (!/verify your email/i.test(authError.message)) {
          showErrorToast('Invalid email or password. Please check your credentials and try again.');
        }
        clearAuthError();
      }
    }
  }, [authError, showErrorToast, clearAuthError]);

  const { isLoading, error: mutationError } = useMutation({
    mutationFn: signIn,
    onSuccess: () => {
      clearAuthError();
      navigate(from, { replace: true });
    },
    onError: () => {
      showErrorToast('Invalid email or password. Please check your credentials and try again.');
      setIsSubmitting(false);
    },
  });

  const googleLogin = useGoogleLogin({
    flow: 'implicit',
    onSuccess: async (response) => {
      setIsGoogleLoading(true);
      try {
        const authResult = await signInWithGoogle(response.access_token);
        await signIn(authResult.data, true, true);
        clearAuthError();
        navigate(from, { replace: true });
      } catch (error) {
        console.error('Google auth failed:', error);
        const errorMessage = error.response?.data?.message
          || error.message
          || 'Unable to sign in with Google. Please try again.';
        showErrorToast(errorMessage);
      } finally {
        setIsGoogleLoading(false);
      }
    },
    onError: (error) => {
      console.error('Google login error:', error);
      showErrorToast('Google sign-in was cancelled or failed. Please try again.');
      setIsGoogleLoading(false);
    },
  });

  const handleLoginSubmit = useCallback(async (credentials, error) => {
    if (error) {
      showErrorToast('Please check your credentials and try again.');
      setIsSubmitting(false);
      return;
    }
    setIsSubmitting(true);
    try {
      await signIn(credentials);
      navigate(from, { replace: true });
    } catch (submitError) {
      console.error('Login error:', submitError);
      const errorMessage = submitError.response?.data?.message || submitError.message || '';
      if (submitError.response?.status === 403 && /verify your email/i.test(errorMessage)) {
        const email = credentials?.email?.trim();
        if (email) {
          try {
            localStorage.setItem('pending_verification_email', email);
          } catch (storageError) {
            console.warn('Failed to store verification email:', storageError);
          }
        }
        navigate(instructionsPathForPortal(portal), {
          state: { email, pendingVerification: true },
        });
        return;
      }
      showErrorToast(errorMessage || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }, [signIn, navigate, from, showErrorToast, portal]);

  const handleGoogleButtonClick = useCallback((event) => {
    event.preventDefault();
    googleLogin();
  }, [googleLogin]);

  return {
    toast,
    hideToast,
    handleLoginSubmit,
    handleGoogleButtonClick,
    isGoogleLoading,
    isSubmitting,
    isLoading,
    mutationError,
    portal,
  };
}
