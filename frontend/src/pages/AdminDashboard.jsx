import React, { useState, useEffect } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminApi } from '../api/endpoints';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { SkeletonLoader } from '../components/CommonUI';
import AICrawlerModal from '../components/AICrawlerModal';
import {
  BarChart3,
  Coins,
  Cpu,
  Users,
  AlertTriangle,
  Activity,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Send,
  Zap,
  Database,
  Sparkles,
  ExternalLink,
  Globe,
  Youtube,
  Github,
  FileText,
  ShoppingBag,
  BookOpen,
  Trash2,
  UserCog,
} from 'lucide-react';

export default function AdminDashboard() {
  const { addToast } = useAppStore();

  const [telemetry, setTelemetry] = useState(null);
  const [stats, setStats] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [ordersInfo, setOrdersInfo] = useState({
    items: [],
    total_revenue_vnd: 0,
    paid_orders_count: 0,
    pending_orders_count: 0,
    all_orders_count: 0,
  });
  const [adminCourses, setAdminCourses] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [deletingCourseId, setDeletingCourseId] = useState(null);
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [restartingService, setRestartingService] = useState(null);
  const [interveningStudentId, setInterveningStudentId] = useState(null);
  const [isCrawlerModalOpen, setIsCrawlerModalOpen] = useState(false);

  useEffect(() => {
    fetchDashboardData();

    realtimeClient.subscribeTopic('admin:telemetry');

    const unsubTelemetry = realtimeClient.on('ADMIN_TELEMETRY_UPDATED', (payload) => {
      const data = payload?.data ?? payload;
      if (data && typeof data === 'object') {
        setTelemetry((prev) => ({ ...(prev || {}), ...data }));
      }
      fetchDashboardData(true);
    });

    const unsubStats = realtimeClient.on('ADMIN_STATS_UPDATED', (payload) => {
      const data = payload?.data ?? payload;
      if (data && typeof data === 'object') {
        setStats((prev) => ({ ...(prev || {}), ...data }));
      }
      fetchDashboardData(true);
    });

    const unsubOrder = realtimeClient.on('ADMIN_ORDER_UPDATE', () => {
      fetchDashboardData(true);
    });

    const unsubAudit = realtimeClient.on('ADMIN_AUDIT_LOG', (payload) => {
      const data = payload?.data ?? payload;
      if (data?.action) {
        setAuditLogs((prev) => [data, ...prev.filter((l) => l.id !== data.id)].slice(0, 20));
      } else {
        fetchDashboardData(true);
      }
    });

    const unsubSecurity = realtimeClient.on('ADMIN_SECURITY_ALERT', (payload) => {
      const data = payload?.data ?? payload;
      addToast({
        type: 'warning',
        title: 'Cảnh báo bảo mật hệ thống',
        message: data?.message || data?.detail || payload?.message || 'Phát hiện sự kiện bảo mật mới từ Admin Security Monitor.',
        duration: 5500,
      });
      fetchDashboardData(true);
    });

    const unsubCatalog = realtimeClient.on('CATALOG_UPDATED', () => {
      fetchDashboardData(true);
      useAgentStore.getState().fetchCourses?.();
    });

    const unsubInquiry = realtimeClient.on('DEGREE_INQUIRY_CREATED', () => {
      fetchDashboardData(true);
    });

    const unsubWebinar = realtimeClient.on('WEBINAR_REGISTERED', () => {
      fetchDashboardData(true);
    });

    const unsubPartner = realtimeClient.on('PARTNER_PROPOSAL_UPDATED', () => {
      fetchDashboardData(true);
    });

    const unsubService = realtimeClient.on('ADMIN_SERVICE_STATUS_UPDATED', () => {
      fetchDashboardData(true);
    });

    return () => {
      unsubTelemetry();
      unsubStats();
      unsubOrder();
      unsubAudit();
      unsubSecurity();
      unsubCatalog();
      unsubInquiry();
      unsubWebinar();
      unsubPartner();
      unsubService();
      realtimeClient.unsubscribeTopic('admin:telemetry');
    };
  }, []);

  const fetchDashboardData = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const [teleRes, statsRes, auditRes, ordersRes, coursesRes, usersRes] = await Promise.allSettled([
        adminApi.getTelemetry(),
        axiosClient.get('/admin/stats').then((r) => r.data),
        axiosClient.get('/admin/audit-logs', { params: { limit: 20 } }).then((r) => r.data),
        adminApi.getOrders({ limit: 30 }),
        adminApi.getCourses({ limit: 100 }),
        axiosClient.get('/admin/users', { params: { limit: 50 } }).then((r) => r.data),
      ]);

      if (teleRes.status === 'fulfilled' && teleRes.value) {
        setTelemetry(teleRes.value);
      }
      if (statsRes.status === 'fulfilled' && statsRes.value) {
        setStats(statsRes.value);
      }
      if (auditRes.status === 'fulfilled' && Array.isArray(auditRes.value)) {
        setAuditLogs(auditRes.value);
      }
      if (ordersRes.status === 'fulfilled' && ordersRes.value) {
        setOrdersInfo({
          items: Array.isArray(ordersRes.value.items) ? ordersRes.value.items : [],
          total_revenue_vnd: Number(ordersRes.value.total_revenue_vnd || 0),
          paid_orders_count: Number(ordersRes.value.paid_orders_count || 0),
          pending_orders_count: Number(ordersRes.value.pending_orders_count || 0),
          all_orders_count: Number(ordersRes.value.all_orders_count || 0),
        });
      }
      if (coursesRes.status === 'fulfilled' && coursesRes.value) {
        const items = Array.isArray(coursesRes.value) ? coursesRes.value : coursesRes.value.items || [];
        setAdminCourses(items);
      }
      if (usersRes.status === 'fulfilled' && usersRes.value) {
        const usersList = Array.isArray(usersRes.value) ? usersRes.value : usersRes.value.items || [];
        setAdminUsers(usersList);
      }

      if (
        !silent &&
        teleRes.status === 'rejected' &&
        statsRes.status === 'rejected' &&
        auditRes.status === 'rejected'
      ) {
        const errMsg = parseFastAPIError(teleRes.reason || statsRes.reason);
        setLoadError(errMsg);
        addToast({
          type: 'error',
          title: 'Lỗi nạp dữ liệu quản trị',
          message: errMsg,
        });
      }
    } catch (err) {
      if (!silent) {
        const errMsg = parseFastAPIError(err);
        setLoadError(errMsg);
        addToast({
          type: 'error',
          title: 'Lỗi nạp Telemetry',
          message: errMsg,
        });
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const handleRestartService = async (serviceName) => {
    setRestartingService(serviceName);
    try {
      const res = await adminApi.restartService(serviceName);
      setTelemetry((prev) =>
        prev
          ? {
            ...prev,
            services: (prev.services || []).map((svc) =>
              svc.name === serviceName ? { ...svc, status: res?.status || 'Healthy' } : svc
            ),
          }
          : prev
      );
      addToast({
        type: 'success',
        title: 'Tự Phục Hồi Thành Công',
        message: res.message || `Dịch vụ ${serviceName} đã được tái lập kết nối và khôi phục trạng thái Healthy.`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi khởi động lại',
        message: parseFastAPIError(err),
      });
    } finally {
      setRestartingService(null);
    }
  };

  const handleInterveneStudent = async (studentId, studentName, reason = '') => {
    setInterveningStudentId(studentId);
    try {
      const res = await adminApi.interveneStudent(studentId, studentName, reason);
      setTelemetry((prev) =>
        prev
          ? {
            ...prev,
            at_risk_students: (prev.at_risk_students || []).map((s) =>
              s.id === studentId ? { ...s, action_status: 'n8n Workflow Sent' } : s
            ),
          }
          : prev
      );
      addToast({
        type: 'success',
        title: 'Kích Hoạt n8n Delivery Thật',
        message: res.message || `Đã kích hoạt luồng tự động hóa n8n thành công cho học viên ${studentName}!`,
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi kích hoạt n8n',
        message: parseFastAPIError(err),
      });
    } finally {
      setInterveningStudentId(null);
    }
  };

  const handleDeleteCourse = async (course) => {
    if (!course?.id) return;
    setDeletingCourseId(course.id);
    try {
      const res = await adminApi.deleteCourse(course.id);
      setAdminCourses((prev) => prev.filter((c) => c.id !== course.id));
      useAgentStore.getState().fetchCourses?.();
      fetchDashboardData(true);
      addToast({
        type: 'success',
        title: 'Đã xóa khóa học',
        message: res?.message || `Đã xóa khóa học "${course.title}" khỏi hệ thống.`,
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể xóa khóa học',
        message: parseFastAPIError(err),
      });
    } finally {
      setDeletingCourseId(null);
    }
  };

  const handleUpdateUserRole = async (userId, nextRole) => {
    setUpdatingRoleUserId(userId);
    try {
      const res = await adminApi.updateUserRole(userId, nextRole);
      setAdminUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: res?.role || nextRole } : u))
      );
      fetchDashboardData(true);
      addToast({
        type: 'success',
        title: 'Đã cập nhật vai trò',
        message: res?.message || `Vai trò của tài khoản #${userId} đã chuyển sang ${nextRole}.`,
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Cập nhật vai trò thất bại',
        message: parseFastAPIError(err),
      });
    } finally {
      setUpdatingRoleUserId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
        <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <SkeletonLoader count={4} type="card" />
        </div>
      </div>
    );
  }

  if (loadError || (!telemetry && !stats)) {
    return (
      <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Không thể tải bảng điều khiển quản trị
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          {loadError || 'Không nhận được dữ liệu từ máy chủ quản trị (/admin/telemetry, /admin/stats).'}
        </p>
        <button
          onClick={fetchDashboardData}
          className="px-4 py-2 rounded-xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const servicesList = Array.isArray(telemetry?.services) ? telemetry.services : [];
  const healthyServicesCount = servicesList.filter(
    (s) => String(s.status || '').toLowerCase() === 'healthy'
  ).length;

  const totalInputTokens = stats?.llm_usage?.total_input_tokens ?? 0;
  const totalOutputTokens = stats?.llm_usage?.total_output_tokens ?? 0;
  const statsTokensSum = stats?.llm_usage ? totalInputTokens + totalOutputTokens : null;
  const displayTokens =
    statsTokensSum !== null && statsTokensSum > 0
      ? statsTokensSum
      : telemetry?.total_tokens ?? statsTokensSum ?? 0;
  const displayCostUsd =
    stats?.llm_usage?.total_estimated_cost_usd && stats.llm_usage.total_estimated_cost_usd > 0
      ? stats.llm_usage.total_estimated_cost_usd
      : telemetry?.total_cost_usd ?? stats?.llm_usage?.total_estimated_cost_usd ?? 0;
  const displayUsers = stats?.total_users ?? telemetry?.active_students ?? 0;
  const displayPassRate = telemetry?.pass_rate_percentage;
  const n8nUrl = import.meta.env.VITE_N8N_URL;

  return (
    <div className="space-y-8 pb-16">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold border border-blue-500/30 mb-2">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Master Enterprise Admin Console & FinOps</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Quản Trị Hệ Thống, Giám Sát LLM & Tự Phục Hồi
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Theo dõi thời gian thực lưu lượng Tokens, chi phí API Gemini, dự báo học viên có nguy cơ rớt môn (ML Dropout Forecaster) và kiểm soát trạng thái tự phục hồi Self-Healing Microservices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setIsCrawlerModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500 hover:from-orange-500 hover:to-amber-500 text-white text-xs font-black transition flex items-center gap-2 shadow-lg shadow-orange-500/25 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-200 animate-pulse" />
            <span>🤖 Cào Học Liệu (AI Hub)</span>
          </button>

          <div className="flex items-center gap-2 bg-black/40 px-3.5 py-2 rounded-xl border border-slate-700">
            <span className={`w-2.5 h-2.5 rounded-full ${servicesList.length > 0 && healthyServicesCount === servicesList.length ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`} />
            <span className={`text-xs font-mono font-bold ${servicesList.length > 0 && healthyServicesCount === servicesList.length ? 'text-emerald-400' : 'text-amber-300'}`}>
              {servicesList.length > 0
                ? `${healthyServicesCount}/${servicesList.length} Services Healthy`
                : 'Chưa có trạng thái dịch vụ'}
            </span>
          </div>
        </div>
      </div>

      {/* ==================== ADMIN AI CRAWLER & N8N INGESTION HUB ==================== */}
      <div className="p-6 rounded-2xl bg-gradient-to-br from-[#0F172A] via-[#16213A] to-[#1E293B] border border-orange-500/30 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-[11px] font-black uppercase text-[#FF9D1E]">
            <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] animate-spin" />
            <span>Chức Năng Dành Riêng Cho Quản Trị Viên (Admin Ingestion Portal)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
            <Cpu className="w-6 h-6 text-[#FF6A00]" />
            <span>Trung Tâm Tự Động Cào & Nạp Học Liệu (YouTube, GitHub, Web)</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Công cụ quản trị độc quyền cho phép Admin dán URL video/playlist YouTube, GitHub repo hoặc tài liệu web để hệ thống AI tự động bóc tách transcript, tạo đề cương chi tiết, sinh câu hỏi phỏng vấn kỹ thuật và nạp trực tiếp vào hệ thống học tập.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><Youtube className="w-4 h-4 text-red-400" /> YouTube Transcripts</span>
            <span className="flex items-center gap-1.5"><Github className="w-4 h-4 text-slate-300" /> GitHub Repo README</span>
            <span className="flex items-center gap-1.5"><Globe className="w-4 h-4 text-blue-400" /> Web Scraper Engine</span>
            <span className="flex items-center gap-1.5"><Database className="w-4 h-4 text-emerald-400" /> Đồng bộ CSDL tự động</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
          <button
            onClick={() => setIsCrawlerModalOpen(true)}
            className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-extrabold text-xs sm:text-sm shadow-xl shadow-orange-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <Sparkles className="w-4 h-4" />
            <span>Mở Trung Tâm Cào Học Liệu</span>
          </button>
          {n8nUrl ? (
            <a
              href={n8nUrl}
              target="_blank"
              rel="noreferrer"
              className="px-6 py-3 rounded-xl bg-[#090E1A] hover:bg-[#16213A] text-slate-300 hover:text-white border border-slate-700 hover:border-orange-500/50 text-xs font-bold transition flex items-center justify-center gap-2"
            >
              <span>Mở n8n Automation Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <button
              onClick={fetchDashboardData}
              className="px-6 py-3 rounded-xl bg-[#090E1A] hover:bg-[#16213A] text-slate-300 hover:text-white border border-slate-700 hover:border-orange-500/50 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Làm Mới Telemetry & Stats</span>
            </button>
          )}
        </div>
      </div>

      {/* 1. 4 KPI STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tổng Tokens Tiêu Thụ</span>
            <Cpu className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono">
            {Number(displayTokens).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            {stats?.llm_usage
              ? `In: ${totalInputTokens.toLocaleString()} • Out: ${totalOutputTokens.toLocaleString()}`
              : 'Dữ liệu từ LLMRequestLog'}
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Chi Phí LLM (FinOps)</span>
            <Coins className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono">
            ${Number(displayCostUsd).toFixed(2)} USD
          </div>
          <div className="text-[11px] text-slate-400 font-medium">
            {stats ? `${stats.total_tasks ?? 0} tác vụ AI đã ghi nhận` : 'Chi phí ước tính thực tế'}
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Người Dùng Hệ Thống</span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono">
            {Number(displayUsers).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            {stats ? 'Tổng tài khoản trên DB' : 'Học viên hoạt động'}
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tỷ Lệ Đạt Chứng Chỉ PQC</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 font-mono">
            {displayPassRate !== undefined && displayPassRate !== null ? `${displayPassRate}%` : '—'}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
            NIST PQC Verified
          </div>
        </div>
      </div>

      {/* 2. RECHARTS TELEMETRY & COST CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Token Consumption Curve (AreaChart) */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
              <span>Lưu Lượng Tokens Gemini Gọi Theo Ngày</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">LLMRequestLog</span>
          </div>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetry?.chart_data || []}>
                <defs>
                  <linearGradient id="tokenGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0056D2" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#0056D2" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.15} />
                <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="tokens" stroke="#0056D2" fillOpacity={1} fill="url(#tokenGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cost & Latency Chart (BarChart) */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Coins className="w-4 h-4 text-emerald-500" />
              <span>Chi Phí ($ USD) & Độ Trễ Phản Hồi (ms)</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400">FinOps Monitor</span>
          </div>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={telemetry?.chart_data || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.15} />
                <XAxis dataKey="date" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="cost" fill="#10B981" radius={[4, 4, 0, 0]} name="Chi phí ($)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3. AT-RISK STUDENT FORECASTER (ML DROPOUT PREDICTION) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Dự Báo Học Viên Có Nguy Cơ Bỏ Học / Rớt Môn (At-Risk Forecaster)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mô hình học máy phân tích tần suất xem video, điểm quiz và thời gian ngừng hoạt động để cảnh báo sớm.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Mã HV</th>
                <th className="p-3">Họ và Tên</th>
                <th className="p-3">Nguy Cơ (Risk Score)</th>
                <th className="p-3">Nguyên Nhân Cảnh Báo</th>
                <th className="p-3">Trạng Thái Xử Lý</th>
                <th className="p-3 text-right">Hành Động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {telemetry?.at_risk_students?.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                  <td className="p-3 font-mono font-bold text-[#0056D2] dark:text-blue-400">{st.id}</td>
                  <td className="p-3 font-semibold">{st.name}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono font-bold text-[11px] ${st.risk_score >= 80
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                    >
                      {st.risk_score}% High Risk
                    </span>
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400">{st.reason}</td>
                  <td className="p-3">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">{st.action_status}</span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => handleInterveneStudent(st.id, st.name, st.reason)}
                      disabled={interveningStudentId === st.id}
                      className="px-3 py-1.5 rounded-lg bg-[#0056D2] hover:bg-[#00419e] text-white text-[11px] font-bold transition flex items-center gap-1.5 ml-auto shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>{interveningStudentId === st.id ? 'Đang kích hoạt n8n...' : 'Kích Hoạt n8n Can Thiệp'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. SELF-HEALING MICROSERVICES MONITOR */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-500" />
              <span>Giám Sát Hạ Tầng & Tự Phục Hồi (Self-Healing Microservices)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động khởi động lại node container và giải phóng connection pool khi phát hiện tắc nghẽn.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {servicesList.map((svc) => (
            <div
              key={svc.name}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate pr-2">
                  {svc.name}
                </span>
                <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded shrink-0">
                  <CheckCircle2 className="w-3 h-3" /> {svc.status}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                <span>Uptime: <strong className="text-slate-700 dark:text-slate-300">{svc.uptime}</strong></span>
                <span>Latency: <strong className="text-[#0056D2] dark:text-blue-400">{svc.latency}</strong></span>
              </div>

              <button
                onClick={() => handleRestartService(svc.name)}
                disabled={restartingService === svc.name}
                className="w-full py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${restartingService === svc.name ? 'animate-spin' : ''}`} />
                <span>{restartingService === svc.name ? 'Đang phục hồi...' : 'Tự Phục Hồi (Auto-Restart)'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 5. DOANH THU & ĐƠN HÀNG THỜI GIAN THỰC (/admin/orders) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#FF6A00]" />
              <span>Doanh Thu & Đơn Hàng Thanh Toán (/api/v1/admin/orders)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng doanh thu đã xác thực:{' '}
              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                {ordersInfo.total_revenue_vnd.toLocaleString('vi-VN')} ₫
              </strong>{' '}
              • {ordersInfo.paid_orders_count} PAID • {ordersInfo.pending_orders_count} PENDING
            </p>
          </div>
          <button
            onClick={() => fetchDashboardData(true)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Làm mới đơn hàng</span>
          </button>
        </div>

        {ordersInfo.items.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">Chưa có đơn hàng nào được ghi nhận.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">Mã Đơn</th>
                  <th className="p-3">Học Viên</th>
                  <th className="p-3">Khóa Học / Nội Dung</th>
                  <th className="p-3">Số Tiền</th>
                  <th className="p-3">Cổng</th>
                  <th className="p-3">Trạng Thái</th>
                  <th className="p-3">Thời Gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {ordersInfo.items.map((ord) => (
                  <tr key={ord.id || ord.order_code} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono font-bold text-[#0056D2] dark:text-blue-400">{ord.order_code}</td>
                    <td className="p-3">
                      <div className="font-semibold">{ord.user_name || '—'}</div>
                      <div className="text-[11px] text-slate-400">{ord.user_email || ''}</div>
                    </td>
                    <td className="p-3 max-w-xs truncate">{ord.course_title || ord.course_id || '—'}</td>
                    <td className="p-3 font-mono font-bold">{Number(ord.amount || 0).toLocaleString('vi-VN')} ₫</td>
                    <td className="p-3 text-slate-500">{ord.payment_method || ord.bank_gateway || '—'}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${ord.status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                      >
                        {ord.status}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500 font-mono">
                      {ord.created_at ? new Date(ord.created_at).toLocaleString('vi-VN') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. QUẢN LÝ KHÓA HỌC & DANH MỤC (/admin/courses) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-500" />
              <span>Quản Lý Khóa Học Hệ Thống ({adminCourses.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Đồng bộ trực tiếp với PostgreSQL (/api/v1/admin/courses) & cập nhật Catalog toàn nền tảng.
            </p>
          </div>
        </div>

        {adminCourses.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">Chưa có khóa học nào trên hệ thống.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">Tên Khóa Học</th>
                  <th className="p-3">Danh Mục</th>
                  <th className="p-3">Học Phí</th>
                  <th className="p-3">Học Viên</th>
                  <th className="p-3 text-right">Hành Động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {adminCourses.map((course) => (
                  <tr key={course.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono text-slate-500">#{course.id}</td>
                    <td className="p-3 font-semibold max-w-xs truncate">{course.title}</td>
                    <td className="p-3 text-slate-500">{course.category || 'General'}</td>
                    <td className="p-3 font-mono font-bold">
                      {course.is_free || Number(course.price || 0) === 0
                        ? 'Miễn phí'
                        : `${Number(course.price || 0).toLocaleString('vi-VN')} ₫`}
                    </td>
                    <td className="p-3 font-mono">{Number(course.enrollment_count || 0)}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        disabled={deletingCourseId === course.id}
                        onClick={() => handleDeleteCourse(course)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-600 dark:text-rose-300 text-[11px] font-bold transition inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{deletingCourseId === course.id ? 'Đang xóa...' : 'Xóa'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. QUẢN LÝ VAI TRÒ NGƯỜI DÙNG (/admin/users/{id}/role) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserCog className="w-4 h-4 text-purple-500" />
              <span>Phân Quyền & Quản Lý Tài Khoản ({adminUsers.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cập nhật vai trò người dùng trực tiếp và ghi nhận vào nhật ký kiểm toán.
            </p>
          </div>
        </div>

        {adminUsers.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">Không có tài khoản nào được tải.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">Họ Tên</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Trạng Thái</th>
                  <th className="p-3 text-right">Vai Trò (Role)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {adminUsers.map((usr) => (
                  <tr key={usr.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono text-slate-500">#{usr.id}</td>
                    <td className="p-3 font-semibold">{usr.full_name || '—'}</td>
                    <td className="p-3 text-slate-500">{usr.email}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${usr.is_active !== false
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                      >
                        {usr.is_active !== false ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <select
                        value={String(usr.role || 'STUDENT').toUpperCase()}
                        disabled={updatingRoleUserId === usr.id}
                        onChange={(e) => handleUpdateUserRole(usr.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        <option value="STUDENT">STUDENT</option>
                        <option value="INSTRUCTOR">INSTRUCTOR</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 8. AUDIT LOGS (/admin/audit-logs) */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
              <span>Nhật Ký Kiểm Toán Hệ Thống (Audit Logs)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Truy xuất trực tiếp từ bảng AuditLog (/api/v1/admin/audit-logs).
            </p>
          </div>
          <button
            onClick={fetchDashboardData}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tải lại</span>
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Chưa có bản ghi kiểm toán nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">ID</th>
                  <th className="p-3">Hành Động</th>
                  <th className="p-3">User ID</th>
                  <th className="p-3">Chi Tiết</th>
                  <th className="p-3">Thời Gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                    <td className="p-3 font-mono text-slate-500">#{log.id}</td>
                    <td className="p-3 font-mono font-bold text-[#0056D2] dark:text-blue-400">{log.action}</td>
                    <td className="p-3 font-mono">{log.user_id ?? '—'}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400 max-w-md truncate">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                    <td className="p-3 text-slate-500 font-mono">
                      {log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ==================== 5. AI CRAWLER & INGESTION MODAL ==================== */}
      <AICrawlerModal
        isOpen={isCrawlerModalOpen}
        onClose={() => setIsCrawlerModalOpen(false)}
        onCourseCreated={() => {
          fetchDashboardData(true);
          useAgentStore.getState().fetchCourses?.();
          addToast({
            type: 'success',
            title: '🎉 Nạp Học Liệu Thành Công!',
            message: 'Đã hoàn tất bóc tách dữ liệu, đồng bộ CSDL và làm mới bảng điều khiển.',
            duration: 4000,
          });
        }}
      />
    </div>
  );
}
