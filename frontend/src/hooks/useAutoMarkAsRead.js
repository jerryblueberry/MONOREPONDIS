/**
 * @deprecated Prefer useMarkAsRead from ./useNotifications (click-to-read).
 * Thin wrapper kept so older call sites keep working.
 */
import { useCallback } from 'react';
import { useMarkAsRead } from './useNotifications';

export const useAutoMarkAsRead = () => {
  const markAsRead = useMarkAsRead();

  const markAsReadImmediate = useCallback((notificationId, isRead) => {
    if (isRead || !notificationId) return;
    markAsRead.mutate({ _id: notificationId, read: false });
  }, [markAsRead]);

  const markAsReadOnHover = useCallback(() => {
    // Hover-to-read removed — mark on explicit click only.
  }, []);

  const markMultipleAsRead = useCallback((ids = []) => {
    ids.forEach((id) => markAsReadImmediate(id, false));
  }, [markAsReadImmediate]);

  const clearViewedCache = useCallback(() => {}, []);

  return {
    markAsReadOnHover,
    markAsReadImmediate,
    markMultipleAsRead,
    clearViewedCache,
    isProcessing: markAsRead.isPending,
    pendingCount: 0,
    processedCount: 0,
  };
};

export default useAutoMarkAsRead;
