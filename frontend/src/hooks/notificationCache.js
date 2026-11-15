export const notificationKeys = {
  all: ['notifications'],
  lists: () => [...notificationKeys.all, 'list'],
  list: (filters) => [...notificationKeys.lists(), { filters }],
  details: () => [...notificationKeys.all, 'detail'],
  detail: (id) => [...notificationKeys.details(), id],
  unreadCount: () => [...notificationKeys.all, 'unreadCount'],
  recent: () => [...notificationKeys.all, 'recent'],
  stats: () => [...notificationKeys.all, 'stats'],
  poll: (since) => [...notificationKeys.all, 'poll', { since }],
};

const isListQueryKey = (key) =>
  Array.isArray(key) && key[0] === 'notifications' && key[1] === 'list';

/** Read current unread count from the React Query cache. */
export const getUnreadCount = (queryClient) =>
  queryClient.getQueryData(notificationKeys.unreadCount())?.data?.unreadCount ?? 0;

/** Write unread count into the shared cache (navbar badge, sidebar, inbox). */
export const setUnreadCountCache = (queryClient, count) => {
  const next = Math.max(0, Number(count) || 0);
  queryClient.setQueryData(notificationKeys.unreadCount(), (current) => ({
    ...(current || { status: 'success' }),
    data: {
      ...(current?.data || {}),
      unreadCount: next,
    },
  }));
  return next;
};

const mapPagedNotifications = (data, mapFn) => {
  if (!data?.data && !Array.isArray(data?.pages)) return data;

  // Infinite query (drawer): { pages: [{ data: { notifications } }] }
  if (Array.isArray(data.pages)) {
    return {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        data: {
          ...page.data,
          notifications: (page.data?.notifications || []).map(mapFn),
        },
      })),
    };
  }

  // Page query (inbox): { data: { notifications } }
  if (data?.data && Array.isArray(data.data.notifications)) {
    return {
      ...data,
      data: {
        ...data.data,
        notifications: data.data.notifications.map(mapFn),
      },
    };
  }

  return data;
};

/** Patch every notification list/infinite cache entry. */
export const patchNotificationLists = (queryClient, mapFn) => {
  const queries = queryClient.getQueryCache().findAll({
    predicate: (query) => isListQueryKey(query.queryKey),
  });
  queries.forEach((query) => {
    queryClient.setQueryData(query.queryKey, (current) =>
      current ? mapPagedNotifications(current, mapFn) : current,
    );
  });
};

export const markIdReadInCache = (queryClient, notificationId) => {
  patchNotificationLists(queryClient, (item) =>
    item._id === notificationId
      ? { ...item, read: true, readAt: item.readAt || new Date().toISOString() }
      : item,
  );
};

export const markAllReadInCache = (queryClient) => {
  patchNotificationLists(queryClient, (item) =>
    item.read
      ? item
      : { ...item, read: true, readAt: item.readAt || new Date().toISOString() },
  );
  setUnreadCountCache(queryClient, 0);
};

/**
 * Optimistic single mark-read: updates lists + decrements unread once.
 * Returns previous unread for rollback.
 */
export const optimisticMarkRead = (queryClient, notificationId, wasUnread) => {
  const previous = getUnreadCount(queryClient);
  if (!wasUnread) return previous;
  markIdReadInCache(queryClient, notificationId);
  setUnreadCountCache(queryClient, previous - 1);
  return previous;
};

export const optimisticMarkAllRead = (queryClient) => {
  const previous = getUnreadCount(queryClient);
  markAllReadInCache(queryClient);
  return previous;
};

export const rollbackUnreadCount = (queryClient, previous) => {
  setUnreadCountCache(queryClient, previous);
};
