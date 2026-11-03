import React, { useState, useMemo, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Loader2,
  RefreshCw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useMarkAllAsRead,
  useNotifications,
  useUnreadCount,
} from '../../hooks/useNotifications';
import { useAutoMarkAsRead } from '../../hooks/useAutoMarkAsRead';
import { useConnectionStatus } from '../../hooks/useConnectionStatus';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button/button';
import { TextField } from '../../components/ui/fields';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../components/ui/select/select';
import {
  getPriorityBadge,
  getTypeBadgeVariant,
  getTypeLabel,
  NOTIFICATION_TYPE_FILTER_OPTIONS,
  NotificationTypeIcon,
  SORT_BY_OPTIONS,
} from './notificationUi';

function FilterSelect({ label, value, onValueChange, children, allValue = 'all', allLabel = 'All' }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-[200px]">
      <p className="text-body-sm font-medium text-fg-primary">{label}</p>
      <SelectV2 value={value || allValue} onValueChange={onValueChange}>
        <SelectTriggerV2 size="lg" className="w-full bg-bg-secondary">
          <SelectValue placeholder={allLabel} />
        </SelectTriggerV2>
        <SelectContentV2>{children}</SelectContentV2>
      </SelectV2>
    </div>
  );
}

const WorkerNotification = () => {
  const [filterType, setFilterType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [expandedNotification, setExpandedNotification] = useState(null);
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 899px)');
    const update = () => setItemsPerPage(mq.matches ? 15 : 20);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Shared unread query (sidebar/drawer use the same key — no extra poll here)
  const unreadCountQuery = useUnreadCount({
    refetchInterval: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  const unreadCount = unreadCountQuery.data?.data?.unreadCount || 0;
  const markAllAsReadMutation = useMarkAllAsRead();

  const {
    markAsReadOnHover,
    markAsReadImmediate,
    clearViewedCache,
  } = useAutoMarkAsRead({
    debounceMs: 800,
    batchSize: 5,
    enableOptimistic: true,
    enableRetry: true,
    maxRetries: 2,
  });

  const { isOnline } = useConnectionStatus();

  const {
    data: notificationsData,
    isLoading: isLoadingNotifications,
    error,
    refetch: refetchNotifications,
  } = useNotifications({
    page: currentPage,
    limit: itemsPerPage,
    unreadOnly: false,
    type: filterType === 'all' ? null : filterType,
    sortBy,
    sortOrder,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const notifications = notificationsData?.data?.notifications || [];
  const paginationTotal = notificationsData?.data?.pagination?.total || 0;
  const totalPages = Math.ceil(paginationTotal / itemsPerPage) || 1;
  const displayTotal = paginationTotal;

  const filteredNotifications = useMemo(() => {
    let filtered = notifications;

    if (showUnreadOnly) {
      filtered = filtered.filter((n) => !n.read);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (notification) =>
          notification.title.toLowerCase().includes(q)
          || notification.message.toLowerCase().includes(q),
      );
    }

    return filtered.sort((a, b) => {
      if (a.read === b.read) return 0;
      return a.read ? 1 : -1;
    });
  }, [notifications, searchQuery, showUnreadOnly]);

  useEffect(() => {
    clearViewedCache();
  }, [currentPage, filterType, searchQuery, clearViewedCache]);

  useEffect(() => {
    setExpandedNotification(null);
  }, [filterType, searchQuery, showUnreadOnly]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, sortBy, sortOrder, itemsPerPage]);

  const hasActiveFilters =
    Boolean(searchQuery)
    || filterType !== 'all'
    || sortBy !== 'createdAt'
    || sortOrder !== 'desc'
    || showUnreadOnly;

  const activeFiltersCount = [
    Boolean(searchQuery),
    filterType !== 'all',
    sortBy !== 'createdAt',
    sortOrder !== 'desc',
    showUnreadOnly,
  ].filter(Boolean).length;

  const handleMarkAllAsRead = () => {
    markAllAsReadMutation.mutate(undefined, {
      onSuccess: () => {
        refetchNotifications();
        unreadCountQuery.refetch();
      },
    });
  };

  const handleRefresh = () => {
    refetchNotifications();
    unreadCountQuery.refetch();
  };

  const handleNotificationClick = (notification) => {
    setExpandedNotification(
      expandedNotification === notification._id ? null : notification._id,
    );

    if (!notification.read) {
      markAsReadImmediate(notification._id, notification.read);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setSortBy('createdAt');
    setSortOrder('desc');
    setShowUnreadOnly(false);
  };

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex min-h-0 flex-1 flex-col gap-6">
            {!isOnline ? (
              <div
                className="flex flex-wrap items-center gap-3 rounded-sm border border-border-warning bg-bg-warning-subtle px-4 py-3"
                role="status"
              >
                <WifiOff className="h-4 w-4 shrink-0 text-fg-warning" aria-hidden="true" />
                <p className="min-w-0 flex-1 text-body-sm text-fg-primary">
                  You appear to be offline. Notifications may be out of date until your connection returns.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="cursor-pointer shrink-0"
                  onClick={handleRefresh}
                >
                  Retry
                </Button>
              </div>
            ) : null}

            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 max-w-2xl">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-display-xs font-semibold text-fg-primary">Notifications</h1>
                  {unreadCount > 0 ? (
                    <Badge variant="error" size="lg">
                      {unreadCount > 99 ? '99+' : unreadCount} unread
                    </Badge>
                  ) : (
                    <Badge variant="success" size="lg" fill="outline">
                      Up to date
                    </Badge>
                  )}
                </div>
                <p className="mt-2 text-body-sm text-fg-secondary">
                  {filteredNotifications.length} shown
                  {displayTotal > 0 ? ` · ${displayTotal} total` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="cursor-pointer"
                  aria-expanded={showFiltersPanel}
                  aria-controls="notification-filters"
                  onClick={() => setShowFiltersPanel((prev) => !prev)}
                >
                  <ListFilter className="h-4 w-4" aria-hidden="true" />
                  {showFiltersPanel ? 'Hide filters' : 'Show filters'}
                  {activeFiltersCount > 0 ? (
                    <Badge variant="brand" size="sm" className="ml-0.5 tabular-nums">
                      {activeFiltersCount}
                    </Badge>
                  ) : null}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="cursor-pointer"
                  onClick={handleRefresh}
                  disabled={isLoadingNotifications}
                  aria-label="Refresh notifications"
                >
                  {isLoadingNotifications ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  )}
                  Refresh
                </Button>
                {unreadCount > 0 ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    className="cursor-pointer"
                    onClick={handleMarkAllAsRead}
                    disabled={markAllAsReadMutation.isPending}
                  >
                    <CheckCheck className="h-4 w-4" aria-hidden="true" />
                    Mark all read
                  </Button>
                ) : null}
              </div>
            </header>

            {showFiltersPanel ? (
              <section
                id="notification-filters"
                className="rounded-sm border border-border-default bg-bg-elevated p-4"
                aria-label="Notification filters"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <ListFilter className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
                    <p className="text-body-md font-semibold text-fg-primary">Filters</p>
                    {activeFiltersCount > 0 ? (
                      <Badge variant="brand" size="sm" className="tabular-nums">
                        {activeFiltersCount} active
                      </Badge>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="tertiary"
                    size="sm"
                    className="cursor-pointer shrink-0"
                    onClick={() => setShowFiltersPanel(false)}
                  >
                    Hide
                  </Button>
                </div>

                <div className="flex flex-col gap-4">
                  <TextField
                    label="Search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search notifications…"
                    inputClassName="bg-bg-secondary"
                    leadingIcon={<Search className="text-fg-tertiary" aria-hidden="true" />}
                    trailingIcon={
                      searchQuery ? (
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center justify-center rounded-sm text-fg-tertiary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                          aria-label="Clear search"
                          onClick={() => setSearchQuery('')}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : undefined
                    }
                  />

                  <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end">
                    <div className="flex flex-col gap-1.5">
                      <p className="text-body-sm font-medium text-fg-primary">Show</p>
                      <div
                        className="inline-flex rounded-sm border border-border-default bg-bg-secondary p-0.5"
                        role="group"
                        aria-label="Read filter"
                      >
                        <button
                          type="button"
                          className={`cursor-pointer rounded-sm px-3 py-2 text-body-sm font-medium focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                            !showUnreadOnly
                              ? 'bg-bg-elevated text-fg-primary shadow-sm'
                              : 'text-fg-secondary hover:text-fg-primary'
                          }`}
                          aria-pressed={!showUnreadOnly}
                          onClick={() => setShowUnreadOnly(false)}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          className={`cursor-pointer rounded-sm px-3 py-2 text-body-sm font-medium focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                            showUnreadOnly
                              ? 'bg-bg-elevated text-fg-primary shadow-sm'
                              : 'text-fg-secondary hover:text-fg-primary'
                          }`}
                          aria-pressed={showUnreadOnly}
                          onClick={() => setShowUnreadOnly(true)}
                        >
                          Unread
                        </button>
                      </div>
                    </div>

                    <FilterSelect
                      label="Type"
                      value={filterType}
                      onValueChange={setFilterType}
                      allValue="all"
                      allLabel="All types"
                    >
                      {NOTIFICATION_TYPE_FILTER_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </FilterSelect>

                    <FilterSelect
                      label="Sort"
                      value={sortBy}
                      onValueChange={setSortBy}
                      allValue="createdAt"
                      allLabel="Sort by date"
                    >
                      {SORT_BY_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </FilterSelect>

                    <div className="flex flex-col gap-1.5">
                      <p className="text-body-sm font-medium text-fg-primary">Order</p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        className="cursor-pointer"
                        aria-label={sortOrder === 'desc' ? 'Sort descending' : 'Sort ascending'}
                        onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
                      >
                        {sortOrder === 'desc' ? (
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        )}
                        {sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
                      </Button>
                    </div>

                    {hasActiveFilters ? (
                      <Button
                        type="button"
                        variant="tertiary"
                        size="lg"
                        className="cursor-pointer lg:mb-0.5"
                        onClick={handleClearFilters}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Clear filters
                      </Button>
                    ) : null}
                  </div>
                </div>
              </section>
            ) : null}

            <section
              className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated"
              aria-label="Notifications list"
            >
              {isLoadingNotifications ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16">
                  <Loader2 className="h-8 w-8 animate-spin text-fg-brand" aria-hidden="true" />
                  <p className="text-body-sm text-fg-secondary">Loading notifications…</p>
                </div>
              ) : error ? (
                <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
                  <p className="text-body-sm text-fg-error" role="alert">
                    Failed to load notifications. Please try again.
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    onClick={handleRefresh}
                  >
                    Retry
                  </Button>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-bg-secondary text-fg-tertiary">
                    <Bell className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <p className="text-body-md font-medium text-fg-primary">
                    {hasActiveFilters ? 'No notifications found' : "You're all caught up!"}
                  </p>
                  <p className="max-w-md text-body-sm text-fg-secondary">
                    {hasActiveFilters
                      ? 'Try adjusting your search or filters to see more results.'
                      : 'You have no new notifications at the moment. Check back later.'}
                  </p>
                  {hasActiveFilters ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      className="cursor-pointer"
                      onClick={handleClearFilters}
                    >
                      Clear all filters
                    </Button>
                  ) : null}
                </div>
              ) : (
                <ul className="min-h-0 flex-1 divide-y divide-border-default overflow-y-auto">
                  {filteredNotifications.map((notification) => {
                    const isExpanded = expandedNotification === notification._id;
                    const priorityBadge = getPriorityBadge(notification.priority);
                    return (
                      <li key={notification._id}>
                        <button
                          type="button"
                          className={`flex w-full cursor-pointer items-start gap-3 border-l-[3px] px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                            notification.read
                              ? 'border-l-transparent hover:bg-bg-secondary'
                              : 'border-l-border-brand bg-bg-brand-subtle hover:bg-bg-secondary'
                          }`}
                          onClick={() => handleNotificationClick(notification)}
                          onMouseEnter={() => markAsReadOnHover(notification._id, notification.read)}
                          onTouchStart={() => {
                            if (!notification.read) {
                              markAsReadOnHover(notification._id, notification.read);
                            }
                          }}
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                              notification.read ? 'bg-border-strong' : 'bg-fg-brand'
                            }`}
                            aria-hidden="true"
                          />

                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-3">
                              <span className="flex min-w-0 items-start gap-2">
                                <NotificationTypeIcon type={notification.type} className="mt-0.5 h-4 w-4" />
                                <span
                                  className={`text-body-md ${
                                    notification.read ? 'text-fg-primary' : 'font-semibold text-fg-primary'
                                  }`}
                                >
                                  {notification.title}
                                </span>
                              </span>
                              <span className="shrink-0 text-body-sm tabular-nums text-fg-tertiary">
                                {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
                              </span>
                            </span>

                            <span
                              className={`mt-1 block text-body-sm text-fg-secondary ${
                                isExpanded ? '' : 'line-clamp-2'
                              }`}
                            >
                              {notification.message}
                            </span>

                            <span className="mt-2 flex flex-wrap items-center gap-2">
                              <Badge variant={getTypeBadgeVariant(notification.type)} size="lg" fill="outline">
                                {getTypeLabel(notification.type)}
                              </Badge>
                              {priorityBadge ? (
                                <Badge variant={priorityBadge.variant} size="lg">
                                  {priorityBadge.label}
                                </Badge>
                              ) : null}
                              {!notification.read ? (
                                <Badge variant="brand" size="lg">
                                  New
                                </Badge>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {totalPages > 1 && !isLoadingNotifications && !error ? (
                <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-default px-4 py-3 sm:px-5">
                  <p className="text-body-sm text-fg-secondary">
                    {paginationTotal > 0
                      ? `${paginationTotal} notification${paginationTotal === 1 ? '' : 's'} total`
                      : 'Notifications'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      Previous
                    </button>
                    <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage >= totalPages}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </footer>
              ) : null}
            </section>
          </div>
        </main>
      </div>
    </>
  );
};

export default WorkerNotification;
