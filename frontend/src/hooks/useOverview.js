import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { getCurrentUser } from '../api/auth';
import api from '../api/axios';

/**
 * Query Keys for Overview
 */
export const overviewKeys = {
  all: ['overview'],
  user: () => [...overviewKeys.all, 'user'],
  profileStatus: () => [...overviewKeys.all, 'profileStatus'],
  overviewData: () => [...overviewKeys.all, 'overviewData'],
  references: () => [...overviewKeys.all, 'references'],
  notifications: () => [...overviewKeys.all, 'notifications'],
  timesheets: () => [...overviewKeys.all, 'timesheets'],
};

/**
 * Current user — reuses AuthContext when already hydrated so pages
 * do not fire a second /auth/me on every mount.
 */
export const useCurrentUser = () => {
  const { signOut, user: authUser, isAuthenticated, loading: authLoading } = useAuth();

  return useQuery({
    queryKey: ['currentUser'],
    queryFn: getCurrentUser,
    enabled: Boolean(isAuthenticated) && !authLoading,
    initialData: authUser || undefined,
    initialDataUpdatedAt: authUser ? Date.now() : 0,
    staleTime: 10 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => {
      if (error?.response?.status === 401) {
        signOut();
        return false;
      }
      return failureCount < 2;
    },
  });
};

/**
 * Custom hook for fetching profile status (kept for other screens)
 */
export const useProfileStatus = (enabled = true) => {
  return useQuery({
    queryKey: ['workerProfileStatus'],
    queryFn: async () => {
      const response = await api.get('/onboarding/status');
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
    enabled,
  });
};

export const fetchOverviewData = async () => {
  const response = await api.get('/onboarding/overview');
  return response.data;
};

/**
 * Drop stale dashboard queries and load a fresh overview after profile writes
 * (onboarding complete, profile edits). Needed because overview uses a long
 * staleTime and refetchOnMount:false.
 *
 * @param {import('@tanstack/react-query').QueryClient} queryClient
 * @param {{ invalidateOnboarding?: boolean }} [options]
 *   invalidateOnboarding — also refetch /onboarding/resume. Default true for
 *   mid-flow edits; set false on the final complete hop to avoid a redundant
 *   resume fetch while leaving onboarding.
 */
export const refreshWorkerOverview = async (queryClient, options = {}) => {
  if (!queryClient) return null;
  const { invalidateOnboarding = true } = options;
  queryClient.removeQueries({ queryKey: overviewKeys.all });
  queryClient.removeQueries({ queryKey: ['workerProfileStatus'] });
  if (invalidateOnboarding) {
    await queryClient.invalidateQueries({ queryKey: ['onboarding'] });
  }
  return queryClient.fetchQuery({
    queryKey: overviewKeys.overviewData(),
    queryFn: fetchOverviewData,
    staleTime: 5 * 60 * 1000,
  });
};

/**
 * Custom hook for fetching overview data
 */
export const useOverviewData = (enabled = true) => {
  return useQuery({
    queryKey: overviewKeys.overviewData(),
    queryFn: fetchOverviewData,
    // Keep dashboard warm across route remounts; backend also caches ~45s.
    // Call refreshWorkerOverview() after profile/onboarding writes.
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (previous) => previous,
    retry: 1,
    enabled,
  });
};

/**
 * Custom hook for fetching references overview (legacy callers)
 */
export const useReferencesOverview = (enabled = true) => {
  return useQuery({
    queryKey: overviewKeys.references(),
    queryFn: async () => {
      const response = await api.get('/references/overview');
      return response.data;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
    enabled,
    select: (data) => ({
      stats: data?.stats || {},
      recent: Array.isArray(data?.recent) ? data.recent : [],
    }),
  });
};

/**
 * Custom hook for fetching notifications overview
 */
export const useNotificationsOverview = (enabled = true) => {
  return useQuery({
    queryKey: overviewKeys.notifications(),
    queryFn: async () => {
      const response = await api.get('/notifications/overview');
      return response.data;
    },
    staleTime: 3 * 60 * 1000,
    retry: false,
    enabled,
    select: (data) => ({
      recent: Array.isArray(data?.recent) ? data.recent : [],
      unreadCount: Number(data?.unreadCount || 0),
    }),
  });
};

/**
 * Custom hook for fetching timesheets overview (legacy callers)
 */
export const useTimesheetsOverview = (enabled = true) => {
  return useQuery({
    queryKey: overviewKeys.timesheets(),
    queryFn: async () => {
      const response = await api.get('/timesheet/overview');
      return response.data;
    },
    staleTime: 3 * 60 * 1000,
    retry: false,
    enabled,
    select: (data) => ({
      stats: data?.stats || {},
      recent: Array.isArray(data?.recent) ? data.recent : [],
    }),
  });
};

/**
 * Main hook — prefers the enriched GET /onboarding/overview payload
 * so the page loads with one dashboard round-trip after auth.
 */
export const useOverview = () => {
  const { user: authUser, loading: authLoading } = useAuth();
  const { data: user, isLoading: isUserLoading, error: userError } = useCurrentUser();
  const resolvedUser = user || authUser;
  const isUserReady = Boolean(resolvedUser) && !authLoading;

  const {
    data: overviewData,
    isLoading: isOverviewLoading,
    isFetching: isOverviewFetching,
    error: overviewError,
    refetch,
  } = useOverviewData(isUserReady);

  const completenessDetail = overviewData?.profileCompletenessDetail || null;
  const profileCompleteness =
    completenessDetail?.percentage ??
    (typeof overviewData?.profileCompleteness === 'number'
      ? overviewData.profileCompleteness
      : 0);

  const completedSections = completenessDetail?.completedSections || {};
  const onboardingComplete = Boolean(
    overviewData?.onboardingComplete || profileCompleteness >= 100
  );
  const needsOnboarding = Boolean(overviewData) && !onboardingComplete;
  const nextOnboardingStep = completenessDetail?.nextStep ?? (needsOnboarding ? 1 : null);

  const verificationDetail = overviewData?.verificationStatus || {};
  const verificationStatus = verificationDetail.overall || 'Unverified';

  const certStats = overviewData?.certifications?.stats || {};
  const timesheetStats = overviewData?.timesheets?.stats || {};
  const referenceStats = overviewData?.references?.stats || {};

  return {
    user: resolvedUser,
    overviewData,
    profileStatus: completenessDetail
      ? {
          profileCompleteness: {
            percentage: profileCompleteness,
            completedSections,
          },
          verificationStatus: verificationDetail,
          unverifiedCertifications: overviewData?.certifications?.unverified || null,
        }
      : null,
    verificationStatus,
    verificationDetail,
    profileCompleteness,
    completedSections,
    needsOnboarding,
    nextOnboardingStep,
    certStats,
    unverifiedCertifications: overviewData?.certifications?.unverified || [],
    expiringNext: overviewData?.certifications?.expiringNext || null,
    expiringWithin30Days: overviewData?.certifications?.expiringWithin30Days || 0,
    referenceStats,
    recentReferences: overviewData?.references?.recent || [],
    timesheetStats,
    recentTimesheets: overviewData?.timesheets?.recent || [],
    activeTimesheet: overviewData?.timesheets?.active || null,
    timesheetPeriod: overviewData?.timesheets?.period || {
      last7Days: { hours: 0, pay: 0 },
      last30Days: { hours: 0, pay: 0 },
    },
    hourlyRate: overviewData?.expectedHourlyRate || 0,
    workHistory: overviewData?.workHistory || { count: 0, currentRole: null, totalExperienceMonths: 0 },
    workHistoryCount: overviewData?.workHistory?.count || 0,
    availability: overviewData?.availability || {},
    ratings: overviewData?.ratings || { average: 0, count: 0 },
    skills: overviewData?.skills || { tagCount: 0, topTags: [] },
    alerts: overviewData?.alerts || [],
    notifications: overviewData?.notifications || { unreadCount: 0, recent: [] },
    isUserLoading: authLoading || isUserLoading,
    isOverviewLoading,
    isOverviewFetching,
    isReferencesLoading: false,
    isTimesheetsLoading: false,
    isLoading: authLoading || (isUserReady && isOverviewLoading && !overviewData),
    userError,
    overviewError,
    hasError: Boolean(userError || overviewError),
    refetch,
  };
};
