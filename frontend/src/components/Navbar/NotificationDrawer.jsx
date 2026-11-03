import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { notificationAPI } from '../../api/notifications';
import { notificationKeys, useUnreadCount } from '../../hooks/useNotifications';

const PAGE_SIZE = 15;

const timeAgo = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const NotificationDrawer = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const titleId = useId();
  const closeRef = useRef(null);
  const listRef = useRef(null);
  const sentinelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const [actionError, setActionError] = useState('');

  // Sidebar owns the poll interval; this only reads the shared cache.
  const unreadQuery = useUnreadCount({
    refetchInterval: false,
    refetchOnMount: false,
  });
  const unreadCount = unreadQuery.data?.data?.unreadCount || 0;

  const listQuery = useInfiniteQuery({
    queryKey: [...notificationKeys.lists(), 'drawer', session],
    queryFn: ({ pageParam }) => notificationAPI.getNotifications({
      mode: 'cursor',
      cursor: pageParam,
      limit: PAGE_SIZE,
      sortBy: 'createdAt',
      sortOrder: 'desc'
    }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage?.data?.pagination?.nextCursor || undefined,
    enabled: open,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false
  });

  const notifications = listQuery.data?.pages.flatMap((page) => page?.data?.notifications || []) || [];

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const node = sentinelRef.current;
    const root = listRef.current;
    if (!node || !root) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
        listQuery.fetchNextPage();
      }
    }, { root, rootMargin: '160px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, listQuery.hasNextPage, listQuery.isFetchingNextPage, listQuery.fetchNextPage, notifications.length]);

  const setUnread = (count) => {
    queryClient.setQueryData(notificationKeys.unreadCount(), (current) => ({
      ...(current || { status: 'success' }),
      data: {
        ...(current?.data || {}),
        unreadCount: Math.max(0, count)
      }
    }));
  };

  const markRead = async (notification) => {
    if (!notification || notification.read) return;
    setActionError('');
    const previous = unreadCount;
    queryClient.setQueryData([...notificationKeys.lists(), 'drawer', session], (current) => {
      if (!current) return current;
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          data: {
            ...page.data,
            notifications: (page.data?.notifications || []).map((item) => (
              item._id === notification._id ? { ...item, read: true } : item
            ))
          }
        }))
      };
    });
    setUnread(previous - 1);
    try {
      await notificationAPI.markAsRead(notification._id);
    } catch (error) {
      setUnread(previous);
      setActionError('That notification could not be marked as read. Try again.');
      listQuery.refetch();
    }
  };

  const markAllRead = async () => {
    if (unreadCount < 1) return;
    setActionError('');
    const previous = unreadCount;
    queryClient.setQueryData([...notificationKeys.lists(), 'drawer', session], (current) => {
      if (!current) return current;
      return {
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          data: {
            ...page.data,
            notifications: (page.data?.notifications || []).map((item) => ({ ...item, read: true }))
          }
        }))
      };
    });
    setUnread(0);
    try {
      await notificationAPI.markAllAsRead();
    } catch (error) {
      setUnread(previous);
      setActionError('Notifications could not be marked as read. Try again.');
      listQuery.refetch();
    }
  };

  const openDrawer = () => {
    setActionError('');
    setSession((value) => value + 1);
    setOpen(true);
  };

  const drawer = open ? createPortal(
    <div className="fixed inset-x-0 bottom-0 top-[84px] z-[990] min-[769px]:top-[70px]">
      <button
        type="button"
        className="absolute inset-0 cursor-pointer bg-bg-overlay"
        aria-label="Close notifications"
        onClick={() => setOpen(false)}
      />
      <section
        id="notification-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col border-l border-border-default bg-bg-elevated"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border-default px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-body-md font-medium text-fg-primary">Notifications</h2>
            <p className="text-body-sm tabular-nums text-fg-secondary">
              {unreadCount > 0 ? `${unreadCount} unread` : 'You are up to date'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                className="cursor-pointer rounded-sm px-2 py-1 text-body-sm font-medium text-fg-brand hover:bg-bg-brand-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                onClick={markAllRead}
              >
                Mark all read
              </button>
            )}
            <button
              ref={closeRef}
              type="button"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-secondary transition-colors hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto px-2 py-2 [scrollbar-color:var(--border-default)_transparent] [scrollbar-width:thin]"
        >
          {actionError && (
            <p className="mx-2 mb-2 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error" role="alert">
              {actionError}
            </p>
          )}

          {listQuery.isLoading && (
            <ul className="flex flex-col gap-2" aria-label="Loading notifications">
              {Array.from({ length: 4 }, (_, index) => (
                <li key={index} className="h-16 animate-pulse rounded-sm bg-bg-secondary" />
              ))}
            </ul>
          )}

          {listQuery.isError && (
            <div className="px-3 py-8 text-center">
              <p className="text-body-sm text-fg-secondary">Notifications could not be loaded.</p>
              <button
                type="button"
                className="mt-3 cursor-pointer rounded-sm px-3 py-2 text-body-sm font-medium text-fg-brand hover:bg-bg-brand-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                onClick={() => listQuery.refetch()}
              >
                Try again
              </button>
            </div>
          )}

          {!listQuery.isLoading && !listQuery.isError && notifications.length === 0 && (
            <p className="px-3 py-8 text-center text-body-sm text-fg-secondary">No notifications yet.</p>
          )}

          {notifications.length > 0 && (
            <ul className="flex flex-col gap-1">
              {notifications.map((notification) => (
                <li key={notification._id}>
                  <button
                    type="button"
                    className={`flex w-full cursor-pointer items-start gap-3 rounded-sm px-3 py-3 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                      notification.read ? 'hover:bg-bg-secondary' : 'bg-bg-brand-subtle hover:bg-bg-secondary'
                    }`}
                    onClick={() => markRead(notification)}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read ? 'bg-border-strong' : 'bg-fg-brand'}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`truncate text-body-sm ${notification.read ? 'text-fg-primary' : 'font-medium text-fg-primary'}`}>
                          {notification.title}
                        </span>
                        <span className="shrink-0 text-body-sm tabular-nums text-fg-tertiary">
                          {timeAgo(notification.createdAt)}
                        </span>
                      </span>
                      <span className="mt-1 line-clamp-2 block text-body-sm text-fg-secondary">
                        {notification.message}
                      </span>
                      <span className="mt-1 block text-body-sm text-fg-tertiary">
                        {notification.read ? 'Read' : 'Unread'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div ref={sentinelRef} className="h-8">
            {listQuery.isFetchingNextPage && (
              <p className="py-2 text-center text-body-sm text-fg-secondary">Loading more</p>
            )}
          </div>
        </div>

        <footer className="border-t border-border-default p-3">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center justify-center rounded-sm px-3 py-2 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            onClick={() => {
              setOpen(false);
              navigate('/notifications');
            }}
          >
            View all notifications
          </button>
        </footer>
      </section>
    </div>,
    document.body
  ) : null;

  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  return (
    <>
      <button
        type="button"
        className="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        aria-label={label}
        aria-expanded={open}
        aria-controls="notification-drawer"
        onClick={() => (open ? setOpen(false) : openDrawer())}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-bg-error-solid px-1 text-body-sm font-medium tabular-nums text-fg-on-error">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {drawer}
    </>
  );
};

export default NotificationDrawer;
