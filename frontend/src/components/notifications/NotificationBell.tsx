import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BellIcon, CheckIcon, TrashIcon, Cog6ToothIcon } from '@heroicons/react/24/outline';
import { BellAlertIcon } from '@heroicons/react/24/solid';
import { notificationsApi } from '../../lib/api';
import { formatRelativeTimeFromNow } from '../../lib/date';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { loadNotifications, notificationLink, type Notification } from './notification';

const severityIcons = {
  info: '💬',
  success: '✅',
  warning: '⚠️',
  error: '🚨',
};

export default function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  // Fetch unread count
  const { data: countData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.getUnreadCount(),
    refetchInterval: 30000, // Refresh every 30 seconds
  });
  // Fetch notifications when dropdown is open
  const {
    data: notificationsData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => loadNotifications(10, false),
    enabled: isOpen,
    refetchInterval: isOpen ? 15000 : false,
  });
  const unreadCount = countData?.data?.count ?? notificationsData?.data?.unreadCount ?? 0;
  const notifications: Notification[] = notificationsData?.data?.notifications || [];

  // Mark as read mutation
  const markReadMutation = useMutation({
    mutationFn: ({ id, markAll }: { id?: string; markAll?: boolean }) => {
      if (markAll) {
        return notificationsApi.markAsRead(undefined, true);
      }
      return notificationsApi.markOneAsRead(id!);
    },
    onError: () => {
      toast.error('Could not mark notifications as read.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.delete(id),
    onError: () => {
      toast.error('Could not delete notification.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      dropdownRef.current?.querySelector('button')?.focus();
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', dismiss);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', dismiss);
    };
  }, [isOpen]);

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markReadMutation.mutate({ id: notification.id });
    }
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-surface-600 hover:text-surface-900 hover:bg-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500 transition-colors"
        aria-label="Notifications"
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'notification-panel' : undefined}
      >
        {unreadCount > 0 ? (
          <BellAlertIcon className="h-5 w-5 text-brand-700" />
        ) : (
          <BellIcon className="h-5 w-5" />
        )}

        {/* Badge */}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center h-4 w-4 text-[10px] font-bold text-white bg-red-500 rounded-full">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div
          id="notification-panel"
          className="fixed top-16 inset-x-2 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80 max-h-[calc(100dvh-5rem)] overflow-y-auto bg-white rounded-xl shadow-2xl border border-surface-300 z-[100]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-surface-100 border-b border-surface-300">
            <h3 className="text-sm font-semibold text-surface-900">Notifications</h3>
            <div className="flex items-center space-x-2">
              {unreadCount > 0 && !isError && (
                <button
                  onClick={() => markReadMutation.mutate({ markAll: true })}
                  className="text-xs text-brand-700 hover:text-brand-800 flex items-center space-x-1"
                  title="Mark all as read"
                >
                  <CheckIcon className="h-3 w-3" />
                  <span>Mark all read</span>
                </button>
              )}
              <Link
                to="/settings/notifications"
                onClick={() => setIsOpen(false)}
                className="p-1 text-surface-600 hover:text-surface-900 rounded"
                title="Notification settings"
              >
                <Cog6ToothIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Notifications List */}
          <div className="max-h-80 overflow-y-auto">
            {isLoading ? (
              <div role="status" className="p-4 text-center text-surface-600">
                <div className="animate-spin h-5 w-5 border-2 border-brand-500 border-t-transparent rounded-full mx-auto"></div>
                <p className="mt-2 text-xs">Loading...</p>
              </div>
            ) : isError ? (
              <div role="alert" className="p-4 text-center text-sm">
                Could not load notifications.{' '}
                <button
                  type="button"
                  className="text-brand-700 underline"
                  onClick={() => refetch()}
                >
                  Try again
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-surface-600">
                <BellIcon className="h-10 w-10 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              <ul className="divide-y divide-surface-300">
                {notifications.map((notification) => {
                  const link = notificationLink(notification);
                  const content = (
                    <span className="flex items-start space-x-2">
                      {/* Severity Icon */}
                      <span className="text-sm flex-shrink-0">
                        {severityIcons[notification.severity]}
                      </span>

                      <span className="flex-1 min-w-0">
                        {/* Title with unread indicator */}
                        <span className="flex items-center justify-between">
                          <span
                            className={`text-xs font-medium truncate ${notification.isRead ? 'text-surface-700' : 'text-surface-900'}`}
                          >
                            {notification.title}
                          </span>
                          {!notification.isRead && (
                            <span className="ml-2 h-1.5 w-1.5 bg-brand-500 rounded-full flex-shrink-0"></span>
                          )}
                        </span>

                        {/* Message */}
                        <span className="text-xs text-surface-600 mt-0.5 line-clamp-2">
                          {notification.message}
                        </span>

                        {/* Timestamp */}
                        <span className="text-[10px] text-surface-500 mt-1 block">
                          {formatRelativeTimeFromNow(notification.createdAt)}
                        </span>
                      </span>
                    </span>
                  );
                  const actionProps = {
                    onClick: () => handleNotificationClick(notification),
                    className:
                      'flex-1 min-w-0 text-left p-3 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500',
                  };
                  return (
                    <li
                      key={notification.id}
                      className={`flex items-start hover:bg-surface-100 transition-colors ${!notification.isRead ? 'bg-surface-100/50' : ''}`}
                    >
                      {link ? (
                        <Link to={link} {...actionProps}>
                          {content}
                        </Link>
                      ) : (
                        <button type="button" {...actionProps}>
                          {content}
                        </button>
                      )}
                      {/* Actions */}
                      <div className="flex items-center space-x-1 flex-shrink-0 pt-3 pr-3">
                        {!notification.isRead && (
                          <button
                            onClick={() => markReadMutation.mutate({ id: notification.id })}
                            className="p-1 text-surface-500 hover:text-emerald-700 rounded"
                            title="Mark as read"
                          >
                            <CheckIcon className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteMutation.mutate(notification.id)}
                          className="p-1 text-surface-500 hover:text-red-600 rounded"
                          title="Delete"
                        >
                          <TrashIcon className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="px-3 py-2 bg-surface-100 border-t border-surface-300 text-center">
              <Link
                to="/settings/notifications"
                onClick={() => setIsOpen(false)}
                className="text-xs text-brand-700 hover:text-brand-800"
              >
                View all & settings →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
