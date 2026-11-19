import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellOff,
  CheckCheck,
  Trash2,
  Clock,
  PlayCircle,
  Award,
  AlertTriangle,
  MessageSquare,
  Sparkles,
  ExternalLink,
  Wallet,
  GraduationCap,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useTranslation } from '../i18n/I18nContext';

function formatNotifTimestamp(rawTs) {
  if (!rawTs) return '';
  const d = new Date(rawTs);
  if (Number.isNaN(d.getTime())) return String(rawTs);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationDropdown() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    addToast,
    isAuthenticated,
    notifications = [],
    unreadCount = 0,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useAppStore();

  const [isOpen, setIsOpen] = useState(false);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread'

  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleEscKey = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscKey);
    };
  }, [isOpen]);

  const handleToggleOpen = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen && isAuthenticated) {
      fetchNotifications?.();
    }
  };

  const isItemRead = (item) => Boolean(item?.is_read ?? item?.read);
  const computedUnreadCount =
    typeof unreadCount === 'number'
      ? unreadCount
      : notifications.filter((n) => !isItemRead(n)).length;

  const filteredNotifications =
    filterMode === 'unread'
      ? notifications.filter((n) => !isItemRead(n))
      : notifications;

  const handleMarkAsRead = async (id, e) => {
    if (e) e.stopPropagation();
    await markNotificationRead?.(id);
  };

  const handleMarkAllAsRead = async (e) => {
    if (e) e.stopPropagation();
    await markAllNotificationsRead?.();
    addToast({
      type: 'success',
      title: t('notifications'),
      message: t('markAllAsRead'),
      duration: 2000,
    });
  };

  const handleClearAll = async (e) => {
    if (e) e.stopPropagation();
    await clearNotifications?.();
    addToast({
      type: 'info',
      title: t('clearAllNotifs'),
      message: t('noNotifs'),
      duration: 2000,
    });
  };

  const handleNotificationClick = (item) => {
    if (!isItemRead(item)) {
      markNotificationRead?.(item.id);
    }
    setIsOpen(false);
    const targetLink = item.link || item.route;
    if (targetLink) {
      navigate(targetLink);
    }
  };

  const renderIcon = (type) => {
    const norm = String(type || '').toUpperCase();
    switch (norm) {
      case 'ASSIGNMENT':
      case 'SECURITY':
      case 'WARNING':
        return <AlertTriangle className="w-4 h-4 text-amber-500" />;
      case 'COURSE_UPDATE':
      case 'COURSE':
      case 'CATALOG':
        return <PlayCircle className="w-4 h-4 text-blue-500" />;
      case 'CERTIFICATE':
      case 'SANDBOX':
        return <Award className="w-4 h-4 text-emerald-500" />;
      case 'FORUM':
        return <MessageSquare className="w-4 h-4 text-purple-500" />;
      case 'PAYMENT':
      case 'WALLET':
        return <Wallet className="w-4 h-4 text-emerald-500" />;
      case 'DEGREE':
      case 'WEBINAR':
        return <GraduationCap className="w-4 h-4 text-indigo-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-[#FF6A00]" />;
    }
  };

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      {/* TRIGGER: NÚT CHUÔNG THÔNG BÁO TRÊN HEADER */}
      <button
        type="button"
        onClick={handleToggleOpen}
        className={`p-1.5 sm:p-2 rounded-full transition relative cursor-pointer ${
          isOpen
            ? 'bg-slate-100 dark:bg-slate-800 text-[#FF6A00]'
            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        title={t('notifications')}
        aria-label={t('notifications')}
        aria-expanded={isOpen}
      >
        <Bell className="w-4 h-4" />

        {computedUnreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900 animate-pulse">
            {computedUnreadCount > 99 ? '99+' : computedUnreadCount}
          </span>
        )}
      </button>

      {/* DROPDOWN BOX */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 max-w-[calc(100vw-24px)] z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="absolute -top-1.5 right-3.5 w-3 h-3 bg-white dark:bg-slate-900 border-t border-l border-slate-200 dark:border-slate-800 transform rotate-45 pointer-events-none" />

          {/* Header */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {t('notifications')}
              </h3>
              {computedUnreadCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-orange-50 text-[#FF6A00] dark:bg-orange-950/60 dark:text-orange-300 border border-orange-200 dark:border-orange-900/40">
                  {computedUnreadCount} {t('unreadCountSuffix', 'mới')}
                </span>
              )}
            </div>

            {notifications.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs">
                {computedUnreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllAsRead}
                    className="p-1 rounded-md text-slate-400 hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    title={t('markAllAsRead')}
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  title={t('clearAllNotifs')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* List or Empty State */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredNotifications.length > 0 ? (
              filteredNotifications.map((item) => {
                const read = isItemRead(item);
                const tsLabel = formatNotifTimestamp(item.created_at || item.timestamp);
                return (
                  <div
                    key={item.id}
                    onClick={() => handleNotificationClick(item)}
                    className={`p-4 transition cursor-pointer flex items-start gap-3 relative group ${
                      read
                        ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60 opacity-80 hover:opacity-100'
                        : 'bg-orange-50/20 dark:bg-orange-950/10 hover:bg-orange-50/40 dark:hover:bg-orange-950/20'
                    }`}
                  >
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 mt-0.5">
                      {renderIcon(item.type)}
                    </div>

                    <div className="flex-1 min-w-0 pr-4">
                      <h4
                        className={`text-xs sm:text-sm leading-snug line-clamp-1 ${
                          read
                            ? 'font-medium text-slate-800 dark:text-slate-200'
                            : 'font-bold text-slate-900 dark:text-white'
                        }`}
                      >
                        {t(item.title)}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                        {t(item.message)}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
                        <Clock className="w-3 h-3" />
                        <span>{tsLabel}</span>
                      </div>
                    </div>

                    {!read && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(item.id, e)}
                        title="Đánh dấu đã đọc"
                        className="w-2.5 h-2.5 rounded-full bg-[#FF6A00] absolute top-5 right-4 hover:scale-125 transition"
                      />
                    )}
                  </div>
                );
              })
            ) : (
              <div className="py-12 px-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                  <BellOff className="w-6 h-6 stroke-[1.5]" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {t('noNotifs')}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed max-w-[240px] mx-auto">
                    {t('noNotifsDesc')}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                navigate('/dashboard');
              }}
              className="text-[#FF6A00] hover:underline font-bold text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <span>{t('viewProgressDashboard')}</span>
              <ExternalLink className="w-3 h-3" />
            </button>

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => setFilterMode(filterMode === 'all' ? 'unread' : 'all')}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] font-semibold cursor-pointer"
              >
                {filterMode === 'all' ? t('unreadOnly') : t('allNotifs')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
