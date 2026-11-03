import api from './axios';

export const ADMIN_DASHBOARD_STALE_MS = 5 * 60 * 1000;

export const adminDashboardKpisKey = (period = '30d') => ['admin-dashboard-kpis', period];
export const adminDashboardDetailsKey = (period = '30d') => ['admin-dashboard-details', period];

export const fetchAdminDashboardKpis = async (period = '30d') => {
  const response = await api.get('/admin/dashboard/kpis', { params: { period } });
  return response.data?.data;
};

export const fetchAdminDashboardDetails = async (period = '30d') => {
  const response = await api.get('/admin/dashboard/details', { params: { period } });
  return response.data?.data;
};

/** Warm the default period while the admin shell is open. */
export const prefetchAdminDashboard = (queryClient, period = '30d') => {
  if (!queryClient) return;
  queryClient.prefetchQuery({
    queryKey: adminDashboardKpisKey(period),
    queryFn: () => fetchAdminDashboardKpis(period),
    staleTime: ADMIN_DASHBOARD_STALE_MS,
  });
  queryClient.prefetchQuery({
    queryKey: adminDashboardDetailsKey(period),
    queryFn: () => fetchAdminDashboardDetails(period),
    staleTime: ADMIN_DASHBOARD_STALE_MS,
  });
};
