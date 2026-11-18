import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ArrowRight,
  CheckCheck,
  Clock,
  User,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { notificationsApi } from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';

const TYPE_LABELS = {
  COURSE: 'Khóa học',
  CATALOG: 'Danh mục mới',
  CERTIFICATE: 'Chứng chỉ PQC',
  WALLET: 'Ví & Giao dịch',
  ORDER: 'Đơn hàng',
  FORUM_REPLY: 'Thảo luận',
  SANDBOX_AC: 'CodeSandbox',
  DEGREE: 'Bằng cấp',
  WEBINAR: 'Webinar',
  SECURITY: 'Bảo mật',
  SYSTEM: 'Hệ thống',
};

function formatNotifDate(raw) {
  if (!raw) return 'Vừa xong';
  try {
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return String(raw);
    return dt.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return String(raw);
  }
}

export default function UpdatesPage() {
  const navigate = useNavigate();
  const {
    notifications = [],
    unreadCount: storeUnreadCount,
    isAuthenticated,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    addToast,
    openAuthModal,
  } = useAppStore();

  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'unread' | 'courses'
  const [loading, setLoading] = useState(false);

  const loadNotifications = async () => {
    if (!localStorage.getItem('access_token')) return;
    setLoading(true);
    try {
      await fetchNotifications({ limit: 100 });
      await notificationsApi.list({ limit: 100 }).catch(() => null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const handleRefresh = () => {
      fetchNotifications({ limit: 100 });
    };
    const offCatalog = realtimeClient.on('CATALOG_UPDATED', handleRefresh);
    const offNotif = realtimeClient.on('NOTIFICATION', () => {
      // useAgentStore already pushes NOTIFICATION into useAppStore.notifications
    });
    const handleDomRealtime = (evt) => {
      const evtType = String(evt?.detail?.type || '').toUpperCase();
      if (evtType === 'CATALOG_UPDATED') {
        fetchNotifications({ limit: 100 });
      }
    };
    window.addEventListener('nexalearn:realtime', handleDomRealtime);
    return () => {
      offCatalog();
      offNotif();
      window.removeEventListener('nexalearn:realtime', handleDomRealtime);
    };
  }, [isAuthenticated]);

  const updates = useMemo(() => {
    return (notifications || []).map((n) => {
      const typeKey = String(n.type || 'SYSTEM').toUpperCase();
      return {
        id: n.id,
        type: typeKey,
        badge: TYPE_LABELS[typeKey] || typeKey,
        courseTitle: n.meta_json?.course_title || n.meta_json?.program_title || 'NexaLearn Platform',
        instructor: n.meta_json?.sender_name || 'Hệ thống NexaLearn',
        title: n.title || 'Thông báo hệ thống',
        content: n.message || '',
        date: formatNotifDate(n.created_at || n.timestamp),
        read: Boolean(n.is_read ?? n.read),
        route: n.link || '/catalog',
      };
    });
  }, [notifications]);

  const unreadCount = storeUnreadCount ?? updates.filter((u) => !u.read).length;

  const handleMarkAllAsRead = async () => {
    await markAllNotificationsRead();
    addToast({
      type: 'success',
      title: 'Đã cập nhật',
      message: 'Tất cả thông báo đã được đánh dấu là đã đọc.',
      duration: 2000,
    });
  };

  const handleGoToCourse = async (updateItem) => {
    if (!updateItem.read) {
      await markNotificationRead(updateItem.id);
    }
    navigate(updateItem.route || '/catalog');
  };

  const filteredUpdates = updates.filter((item) => {
    if (activeFilter === 'unread') return !item.read;
    if (activeFilter === 'courses') {
      return ['COURSE', 'CATALOG', 'CERTIFICATE', 'FORUM_REPLY', 'SANDBOX_AC'].includes(item.type);
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* HEADER & ACTIONS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Cập nhật & Thông báo hệ thống
              </h1>
              {unreadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0056D2] text-white">
                  {unreadCount} mới
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Đồng bộ thời gian thực thông báo khóa học, chứng chỉ NIST PQC, giao dịch ví và hoạt động học tập.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {isAuthenticated && (
              <button
                type="button"
                onClick={loadNotifications}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            )}
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-2xs cursor-pointer"
              >
                <CheckCheck className="w-4 h-4 text-[#0056D2]" />
                <span>Đánh dấu tất cả là đã đọc</span>
              </button>
            )}
          </div>
        </div>

        {/* FILTER TABS */}
        <div className="flex items-center gap-2 overflow-x-auto py-1">
          {[
            { id: 'all', label: `Tất cả cập nhật (${updates.length})` },
            { id: 'unread', label: `Chưa đọc (${unreadCount})` },
            { id: 'courses', label: 'Khóa học & Học tập' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                activeFilter === tab.id
                  ? 'bg-[#0056D2] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* UPDATES FEED */}
        {!isAuthenticated ? (
          <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <Bell className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
              Đăng nhập để xem thông báo cá nhân
            </h3>
            <p className="text-xs text-slate-500">
              Hệ thống sẽ đồng bộ toàn bộ thông báo khóa học, thanh toán và chứng chỉ theo thời gian thực.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="px-4 py-2 rounded-xl bg-[#0056D2] text-white text-xs font-bold cursor-pointer"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredUpdates.map((item) => (
              <div
                key={item.id}
                className={`p-6 rounded-2xl border transition-all shadow-2xs space-y-4 ${
                  item.read
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    : 'bg-white dark:bg-slate-900 border-blue-300 dark:border-blue-800 ring-1 ring-blue-500/20'
                }`}
              >
                {/* Metadata Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded bg-blue-50 text-[#0056D2] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      {item.badge}
                    </span>
                    <span className="font-bold text-xs text-slate-700 dark:text-slate-300">
                      {item.courseTitle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{item.date}</span>
                    <button
                      type="button"
                      onClick={() => deleteNotification(item.id)}
                      className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                      title="Xóa thông báo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Title & Content */}
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h2>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Nguồn: <strong>{item.instructor}</strong></span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
                    {item.content}
                  </p>
                </div>

                {/* Bottom Action */}
                <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    {!item.read && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        Mới
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleGoToCourse(item)}
                    className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#0056D2] hover:bg-[#00419e] transition flex items-center gap-2 shadow-xs cursor-pointer active:scale-98"
                  >
                    <span>Đi tới nội dung</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {filteredUpdates.length === 0 && (
              <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <Bell className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">Không có cập nhật nào</h3>
                <p className="text-xs text-slate-500">Bạn đã xem hết toàn bộ các cập nhật gần đây.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

