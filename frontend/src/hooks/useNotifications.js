import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { notificationAPI } from '../api/notifications';
import {
  notificationKeys,
  optimisticMarkAllRead,
  optimisticMarkRead,
  rollbackUnreadCount,
} from './notificationCache';

export { notificationKeys };

/** List query for the full inbox page. */
export const useNotifications = (params = {}) => {
  const {
    page = 1,
    limit = 20,
    unreadOnly = false,
    type = null,
    since = null,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    enabled = true,
    refetchInterval = false,
    refetchOnWindowFocus = true,
  } = params;

  return useQuery({
    queryKey: notificationKeys.list({
      page,
      limit,
      unreadOnly,
      type,
      since,
      sortBy,
      sortOrder,
    }),
    queryFn: () => notificationAPI.getNotifications({
      page,
      limit,
      unreadOnly,
      type,
      since,
      sortBy,
      sortOrder,
    }),
    enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus,
    refetchOnMount: true,
    refetchInterval,
    refetchIntervalInBackground: false,
  });
};

/**
 * Shared unread count. Navbar owns polling; other surfaces pass
 * `{ refetchInterval: false }` and read the same cache key.
 */
export const useUnreadCount = (options = {}) => {
  const {
    refetchInterval = 60_000,
    refetchIntervalInBackground = false,
    refetchOnWindowFocus = true,
    refetchOnMount = true,
    enabled = true,
    staleTime = 30_000,
  } = options;

  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: notificationAPI.getUnreadCount,
    enabled,
    refetchInterval,
    refetchIntervalInBackground,
    refetchOnWindowFocus,
    refetchOnMount,
    staleTime,
    gcTime: 5 * 60_000,
  });
};

const resolveMarkReadInput = (input) => {
  if (!input) return { id: null, wasUnread: false };
  if (typeof input === 'string') return { id: input, wasUnread: true };
  return {
    id: input._id || input.id,
    wasUnread: input.read === false || input.read == null,
  };
};

/** Mark one notification read — optimistic list + badge update. */
export const useMarkAsRead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input) => {
      const { id } = resolveMarkReadInput(input);
      return notificationAPI.markAsRead(id);
    },
    onMutate: async (input) => {
      const { id, wasUnread } = resolveMarkReadInput(input);
      if (!id || !wasUnread) return { previousUnread: null, wasUnread: false, id };

      await queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount() });
      await queryClient.cancelQueries({ queryKey: notificationKeys.lists() });

      const previousUnread = optimisticMarkRead(queryClient, id, true);
      return { previousUnread, wasUnread: true, id };
    },
    onError: (_error, _input, context) => {
      if (context?.wasUnread) {
        rollbackUnreadCount(queryClient, context.previousUnread);
        queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: notificationKeys.unreadCount(),
        refetchType: 'active',
      });
    },
  });
};

/** Mark every notification read — optimistic. */
export const useMarkAllAsRead = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => notificationAPI.markAllAsRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.all });
      const previousUnread = optimisticMarkAllRead(queryClient);
      return { previousUnread };
    },
    onError: (_error, _vars, context) => {
      if (context) rollbackUnreadCount(queryClient, context.previousUnread);
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: notificationKeys.unreadCount(),
        refetchType: 'active',
      });
    },
  });
};

export const useMarkAsUnread = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId) => notificationAPI.markAsUnread(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      toast.success('Notification marked as unread');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to mark notification as unread');
    },
  });
};

export const useDeleteNotification = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId) => notificationAPI.deleteNotification(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      toast.success('Notification deleted');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to delete notification');
    },
  });
};

export const useDeleteAllNotifications = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => notificationAPI.deleteAllNotifications(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      toast.success('All notifications deleted');
    },
    onError: (error) => {
      toast.error(error.message || 'Failed to delete all notifications');
    },
  });
};

export default useUnreadCount;
