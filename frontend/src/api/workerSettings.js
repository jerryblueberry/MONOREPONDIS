import api from './axios';

export async function fetchWorkerNotificationPreferences() {
  const { data } = await api.get('/onboarding/settings/notifications');
  return data?.data?.notificationPreferences ?? data?.notificationPreferences ?? null;
}

export async function updateWorkerNotificationPreferences(updates) {
  const { data } = await api.patch('/onboarding/settings/notifications', {
    notificationPreferences: updates,
  });
  return data?.data?.notificationPreferences ?? data?.notificationPreferences ?? null;
}
