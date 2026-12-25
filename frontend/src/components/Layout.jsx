import React, { useState, useEffect, useRef } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  BookOpen,
  GraduationCap,
  Award,
  MessageSquare,
  Mic,
  FileText,
  Store,
  Terminal,
  BarChart3,
  Sun,
  Moon,
  Search,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
  LayoutDashboard,
  ShoppingCart,
  Globe,
  Check,
  Smartphone,
  Download,
  Building2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { useTranslation } from '../i18n/I18nContext';
import { smartLogin } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';
import NexaLogo from './NexaLogo';
import Footer from './Footer';
import CourseraAuthModal from './CourseraAuthModal';
import CourseraMegaMenu from './CourseraMegaMenu';
import NotificationDropdown from './NotificationDropdown';
import AiCopilotModal from './AiCopilotModal';
import UserMenuDropdown from './UserMenuDropdown';
import PwaInstallPrompt, { usePwaInstall } from './PwaInstallPrompt';
import MobileBottomNav from './MobileBottomNav';

// Supported UI Languages (Chỉ giữ ngôn ngữ bao quát 100% toàn hệ thống)
const SUPPORTED_LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt', flag: '🇻🇳', native: 'Tiếng Việt' },
];

// Menu item definitions grouped by category
const navGroups = [
  {
    title: 'HỌC TẬP (LMS)',
    titleKey: 'learningLms',
    items: [
      { path: '/dashboard', label: 'Trang Chủ Học Viên (Tổng quan)', labelKey: 'studentDashboard', icon: LayoutDashboard },
      { path: '/my-courses', label: 'Khóa Học Của Tôi (Đã đăng ký)', labelKey: 'myCourses', icon: Award },
      { path: '/catalog', label: 'Khám Phá Khóa Học (Catalog)', labelKey: 'explore', icon: BookOpen },
      { path: '/degrees', label: 'Bằng Cấp Đại Học (Degrees)', labelKey: 'degrees', icon: GraduationCap },
      { path: '/partners', label: 'Cổng Đối Tác Trường Học & DN', icon: Building2, badge: 'PARTNER' },
      { path: '/forums', label: 'Diễn Đàn Thảo Luận', labelKey: 'forums', icon: MessageSquare },
    ],
  },
  {
    title: 'KHÔNG GIAN AI NEXALEARN',
    titleKey: 'nexaSpace',
    items: [
      { path: '/mock-interview', label: 'Phỏng Vấn AI Voice', labelKey: 'mockInterview', icon: Mic },
      { path: '/thesis-generator', label: 'Trợ Lý Khóa Luận AI', labelKey: 'thesisGenerator', icon: FileText },
      { path: '/marketplace', label: 'Xưởng Khóa Học AI', labelKey: 'marketplace', icon: Store },
      { path: '/sandbox', label: 'Trình Thực Thi Sandbox', labelKey: 'sandbox', icon: Terminal },
    ],
  },
  {
    title: 'QUẢN TRỊ HỆ THỐNG',
    titleKey: 'systemAdmin',
    adminOnly: true,
    items: [
      {
        path: '/admin',
        label: 'Admin FinOps Dashboard',
        labelKey: 'finops',
        icon: BarChart3,
        badge: 'ADMIN',
      },
    ],
  },
];

export default function Layout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    theme,
    toggleTheme,
    user,
    token,
    isAuthenticated,
    logout,
    toasts,
    removeToast,
    addToast,
    sidebarCollapsed,
    toggleSidebar,
    loginModalOpen,
    setLoginModalOpen,
    openAuthModal,
    openAiCopilot,
    setAuth,
    initAuth,
    fetchNotifications,
    fetchActivityStreak,
    fetchWalletTransactions,
    searchQuery,
    setSearchQuery,
    currentLanguage,
    setLanguage,
    cart = [],
  } = useAppStore();

  // State quản lý Language Dropdown (Quả địa cầu Header)
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target)) {
        setIsLangMenuOpen(false);
      }
    };
    if (isLangMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isLangMenuOpen]);

  const handleSelectLanguage = (langCode) => {
    if (setLanguage) setLanguage(langCode);
    setIsLangMenuOpen(false);
    const target = SUPPORTED_LANGUAGES.find((l) => l.code === langCode);
    addToast({
      type: 'info',
      title: 'Đổi ngôn ngữ giao diện',
      message: `Đã chuyển sang: ${target?.native || langCode.toUpperCase()}`,
      duration: 2200,
    });
  };

  useEffect(() => {
    useAgentStore.getState().initTelemetry();
    initAuth();
  }, []);

  // Manage Unified Realtime Event Hub lifecycle on auth state change
  useEffect(() => {
    const activeToken = token || localStorage.getItem('access_token');
    if (isAuthenticated && activeToken) {
      useAgentStore.getState().initTelemetry();
      realtimeClient.connect(activeToken);
      fetchNotifications?.();
      fetchActivityStreak?.();
      fetchWalletTransactions?.();
    } else {
      realtimeClient.disconnect();
    }
  }, [isAuthenticated, token]);

  // State quản lý Sidebar Drawer ẩn (3 gạch) - Mặc định ẩn trên mọi thiết bị
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const { isInstalled, canNativeInstall, triggerNativeInstall } = usePwaInstall();
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const handleOpenAppInstall = async () => {
    setIsSidebarOpen(false);
    if (canNativeInstall) {
      const res = await triggerNativeInstall();
      if (res.outcome === 'accepted') {
        addToast({
          type: 'success',
          title: 'Đang cài đặt NexaLearn',
          message: 'Ứng dụng NexaLearn đang được thêm vào màn hình chính của bạn.',
        });
        return;
      }
    }
    setIsInstallModalOpen(true);
  };

  // Cho phép các trang con (như banner tải app ở Trang chủ) mở hộp thoại cài App Android/iOS
  useEffect(() => {
    const onRequestInstallModal = () => {
      handleOpenAppInstall();
    };
    window.addEventListener('nexa-open-pwa-install', onRequestInstallModal);
    return () => window.removeEventListener('nexa-open-pwa-install', onRequestInstallModal);
  }, [canNativeInstall]);

  // Tự động đóng Sidebar & Mobile Search khi chuyển trang
  useEffect(() => {
    setIsSidebarOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  // Đóng Sidebar khi nhấn phím ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsSidebarOpen(false);
    };
    if (isSidebarOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync global search with local input
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setLocalSearch(val);
    setSearchQuery(val);
    // Khi bắt đầu tìm kiếm trên thanh Header, đưa thẳng tới Course Catalog (/catalog)
    const isCatalogRoute = location.pathname === '/catalog' || location.pathname === '/courses' || location.pathname === '/explore';
    if (val.trim() && !isCatalogRoute) {
      navigate('/catalog');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setSearchQuery(localSearch);
    const isCatalogRoute = location.pathname === '/catalog' || location.pathname === '/courses' || location.pathname === '/explore';
    if (!isCatalogRoute) {
      navigate('/catalog');
    }
  };

  const handleManualLogin = async (e) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập email và mật khẩu.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await smartLogin(loginEmail, loginPassword);
      if (result.success) {
        setAuth(
          result.data.user || {
            id: result.data.user_id || 1,
            email: result.data.email || loginEmail,
            full_name: result.data.full_name || loginEmail.split('@')[0],
            role: result.data.role || (loginEmail.includes('admin') ? 'ADMIN' : 'STUDENT'),
          },
          result.data.access_token,
          result.data.refresh_token
        );

        addToast({
          type: 'success',
          title: 'Đăng nhập thành công',
          message: 'Xác thực JWT từ máy chủ thành công.',
        });
      }
    } catch {
      addToast({
        type: 'error',
        title: 'Đăng nhập thất bại',
        message: 'Tài khoản hoặc mật khẩu không chính xác.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isAdmin = user?.role === 'ADMIN';

  return (
    <div
      className={`min-h-screen flex flex-col overflow-x-clip font-sans transition-colors duration-200 ${theme === 'dark' ? 'bg-[#080D1C] text-[#F8FAFC]' : 'bg-[#F8FAFC] text-slate-800'
        }`}
    >
      {/* ==================== 1. TOAST NOTIFICATION CONTAINER ==================== */}
      <div className="fixed bottom-[76px] sm:bottom-6 left-3 right-3 sm:left-auto sm:right-6 z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-2xl border backdrop-blur-xl animate-in slide-in-from-bottom-5 fade-in duration-200 transition-all ${toast.type === 'success'
              ? 'bg-emerald-500/95 border-emerald-400 text-white shadow-emerald-500/20'
              : toast.type === 'error'
                ? 'bg-rose-600/95 border-rose-500 text-white shadow-rose-600/20'
                : toast.type === 'warning'
                  ? 'bg-amber-500/95 border-amber-400 text-slate-950 shadow-amber-500/20 font-medium'
                  : 'bg-blue-600/95 border-blue-500 text-white shadow-blue-600/20'
              }`}
          >
            <div className="mt-0.5 shrink-0">
              {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-white" />}
              {toast.type === 'error' && <AlertTriangle className="w-5 h-5 text-white" />}
              {toast.type === 'warning' && <AlertTriangle className="w-5 h-5 text-slate-950" />}
              {toast.type === 'info' && <Info className="w-5 h-5 text-white" />}
            </div>
            <div className="flex-1 text-xs">
              {toast.title && <div className="font-bold text-sm mb-0.5">{toast.title}</div>}
              <div className="opacity-95 leading-relaxed">{toast.message}</div>
            </div>
            <button
              onClick={removeToast}
              className="shrink-0 p-1 rounded-md opacity-75 hover:opacity-100 hover:bg-black/10 transition"
              title="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* ==================== 2. GLOBAL TOP NAVBAR ==================== */}
      <header
        className={`sticky top-0 z-40 border-b transition-colors duration-200 pwa-safe-top ${theme === 'dark'
          ? 'bg-[#080D1C]/95 border-[#27334B] backdrop-blur-xl'
          : 'bg-white/95 border-slate-200 backdrop-blur-xl'
          }`}
      >
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* Left: Sidebar Toggle & Brand */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className={`p-1.5 sm:p-2 rounded-xl transition cursor-pointer shrink-0 select-none flex items-center justify-center ${isSidebarOpen
                ? 'bg-[#FF6A00] text-white shadow-md shadow-orange-500/25 ring-2 ring-orange-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF6A00]'
                }`}
              title={isSidebarOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng (Sidebar 3 gạch)'}
              aria-label="Toggle Navigation Sidebar"
            >
              {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {/* Official NexaLearn Logo */}
            <NexaLogo variant="horizontal" size="md" showSlogan={false} />

            {/* NexaLearn 4-Column Mega Menu (Desktop/Tablet) */}
            <div className="hidden md:block shrink-0">
              <CourseraMegaMenu />
            </div>

            {/* Direct Link to Online Degrees */}
            <NavLink
              to="/degrees"
              className={({ isActive }) =>
                `hidden xl:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer select-none border ${isActive
                  ? 'bg-orange-500/10 text-[#FF6A00] border-[#FF6A00]/40 shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-[#FF6A00] border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
              title="Khám phá các chương trình cấp bằng cử nhân và thạc sĩ trực tuyến"
            >
              <GraduationCap className="w-4 h-4 text-[#FF6A00]" />
              <span>{t('level')}</span>
            </NavLink>

            {/* Direct Link to Registered Courses (My Courses) */}
            {isAuthenticated && (
              <NavLink
                to="/my-courses"
                className={({ isActive }) =>
                  `hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer select-none border ${isActive
                    ? 'bg-orange-500/10 text-[#FF6A00] border-[#FF6A00]/40 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-[#FF6A00] border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`
                }
                title="Danh sách các khóa học tôi đã đăng ký sở hữu và đang theo học"
              >
                <BookOpen className="w-4 h-4 text-[#FF6A00]" />
                <span>{t('myCourses')}</span>
              </NavLink>
            )}
          </div>

          {/* Center: Global Synchronized Search Input */}
          <div className="flex-1 max-w-2xl hidden md:block">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                placeholder={t('searchPlaceholder')}
                value={localSearch}
                onChange={handleSearchChange}
                className={`w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-full border transition-all focus:outline-none focus:ring-2 focus:ring-[#FF6A00] ${theme === 'dark'
                  ? 'bg-[#10182B] border-[#27334B] text-[#F8FAFC] placeholder-slate-400 focus:bg-[#16213A]'
                  : 'bg-slate-100/80 border-slate-200 text-slate-800 placeholder-slate-400 focus:bg-white'
                  }`}
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch('');
                    setSearchQuery('');
                  }}
                  className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>

          {/* Right: Language Selector, Theme Toggle, Role Switcher, Notifications, Auth */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Mobile Search Toggle (< md) */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              className={`md:hidden p-1.5 sm:p-2 rounded-full transition flex items-center justify-center cursor-pointer ${mobileSearchOpen
                ? 'bg-orange-500/15 text-[#FF6A00]'
                : 'text-slate-500 dark:text-slate-400 hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              title="Tìm kiếm khóa học"
              aria-label="Tìm kiếm khóa học"
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>

            {/* Language Selector Dropdown (Globe Icon - sm+) */}
            <div className="relative hidden sm:block" ref={langDropdownRef}>
              <button
                type="button"
                onClick={() => setIsLangMenuOpen((prev) => !prev)}
                className={`p-2 rounded-full transition flex items-center justify-center cursor-pointer ${isLangMenuOpen
                  ? 'bg-orange-500/15 text-[#FF6A00] ring-2 ring-[#FF6A00]/40'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#FF6A00] dark:hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                title={`Chọn ngôn ngữ giao diện (Hiện tại: ${SUPPORTED_LANGUAGES.find((l) => l.code === currentLanguage)?.native || 'Tiếng Việt'
                  })`}
                aria-label="Chọn ngôn ngữ"
                aria-expanded={isLangMenuOpen}
                aria-haspopup="true"
              >
                <Globe className="w-4 h-4" />
              </button>

              {isLangMenuOpen && (
                <div className="absolute top-full right-0 mt-2 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 py-2 animate-fadeIn divide-y divide-slate-100 dark:divide-slate-800">
                  <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Ngôn ngữ / Language
                  </div>
                  <div className="py-1">
                    {SUPPORTED_LANGUAGES.map((lang) => {
                      const activeCode = currentLanguage === 'ja' ? 'jp' : (currentLanguage || 'vi');
                      const isSelected = activeCode === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => handleSelectLanguage(lang.code)}
                          className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center justify-between transition cursor-pointer ${isSelected
                            ? 'bg-orange-500/10 text-[#FF6A00] font-bold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-[#FF6A00]'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm leading-none">{lang.flag}</span>
                            <span>{lang.native}</span>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#FF6A00]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle (sm+ in header; also available in Mobile Sidebar) */}
            <button
              onClick={toggleTheme}
              className="hidden sm:inline-flex p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title={`Chuyển sang giao diện ${theme === 'dark' ? 'Sáng' : 'Tối'}`}
              aria-label="Đổi giao diện Sáng/Tối"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Install Mobile App Trigger (md+ in header; mobile has banner + sidebar) */}
            {!isInstalled && (
              <button
                type="button"
                onClick={handleOpenAppInstall}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold transition border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#FF6A00]/50 hover:text-[#FF6A00] text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                title="Cài đặt ứng dụng NexaLearn về điện thoại Android & iOS"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#FF6A00]" />
                <span className="hidden lg:inline">Cài App</span>
              </button>
            )}

            {/* Nexa AI Copilot Trigger (✨) - Hidden on mobile (< sm) because Mobile Bottom Nav and Shortcuts already feature AI prominently */}
            <button
              onClick={openAiCopilot}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition shadow-xs border bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-orange-500/15 hover:from-orange-500/20 hover:to-orange-500/25 text-[#FF6A00] border-[#FF6A00]/30 cursor-pointer active:scale-98 whitespace-nowrap"
              title="Mở Trợ lý AI Khám phá (Nexa Copilot)"
              aria-label="Mở Trợ lý AI Copilot"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] animate-pulse shrink-0" />
              <span>{t('copilot')}</span>
            </button>

            {/* Shopping Cart Button (sm+ in header; also in Mobile Sidebar) */}
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="hidden sm:inline-flex relative p-2 rounded-full text-slate-500 dark:text-slate-400 hover:text-[#FF6A00] dark:hover:text-[#FF6A00] hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title={`Mục mua hàng (${cart?.length || 0} khóa học)`}
              aria-label="Mục mua hàng"
            >
              <ShoppingCart className="w-4 h-4" />
              {cart && cart.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF6A00] text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm animate-pulse">
                  {cart.length}
                </span>
              )}
            </button>

            {/* Notification Dropdown (shown on mobile when authenticated, always sm+) */}
            <div className={isAuthenticated ? 'block' : 'hidden sm:block'}>
              <NotificationDropdown />
            </div>

            {/* User Avatar Dropdown Menu */}
            {isAuthenticated ? (
              <div className="flex items-center pl-0.5 sm:pl-2 sm:border-l border-slate-200 dark:border-slate-800 shrink-0">
                <UserMenuDropdown />
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-3 py-1.5 rounded-xl bg-[#FF6A00] sm:bg-transparent hover:bg-[#EA580C] sm:hover:bg-transparent text-white sm:text-slate-700 sm:dark:text-slate-200 sm:hover:text-[#FF6A00] sm:dark:hover:text-[#FF6A00] text-xs font-bold transition whitespace-nowrap shadow-sm shadow-orange-500/20 sm:shadow-none cursor-pointer"
                >
                  {t('login')}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="hidden sm:flex items-center gap-1.5 px-3.5 lg:px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-orange-500/25 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('joinFree')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Expandable Mobile Search Bar (< md) */}
        {mobileSearchOpen && (
          <div className="md:hidden px-3 pb-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 animate-in fade-in slide-in-from-top-1 duration-150">
            <form
              onSubmit={(e) => {
                handleSearchSubmit(e);
                setMobileSearchOpen(false);
              }}
              className="relative"
            >
              <input
                type="text"
                autoFocus
                placeholder={t('searchPlaceholder')}
                value={localSearch}
                onChange={handleSearchChange}
                className={`w-full pl-9 pr-9 py-2 text-xs rounded-xl border transition-all focus:outline-none focus:ring-2 focus:ring-[#FF6A00] ${theme === 'dark'
                  ? 'bg-[#10182B] border-[#27334B] text-[#F8FAFC] placeholder-slate-400'
                  : 'bg-slate-100 border-slate-200 text-slate-800 placeholder-slate-400'
                  }`}
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch('');
                    setSearchQuery('');
                  }}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>
        )}
      </header>

      {/* ==================== SIDEBAR DRAWER OVERLAY (HAMBURGER 3 GẠCH) ==================== */}
      {/* Backdrop mờ phủ toàn màn hình khi mở Sidebar */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-over Drawer Sidebar trượt từ bên trái sang */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl p-4 overflow-y-auto transition-transform duration-300 ease-in-out ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        aria-label="Slide-over Navigation Sidebar"
      >
        {/* Header của Drawer: Logo + Nút Đóng */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800 mb-3">
          <NexaLogo variant="horizontal" size="sm" showSlogan={false} />
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            title="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tiện ích nhanh & Tìm kiếm trên điện thoại */}
        <div className="md:hidden space-y-2.5 pb-3.5 mb-3.5 border-b border-slate-100 dark:border-slate-800">
          <form
            onSubmit={(e) => {
              handleSearchSubmit(e);
              setIsSidebarOpen(false);
            }}
            className="relative"
          >
            <input
              type="text"
              placeholder="Tìm khóa học, kỹ năng..."
              value={localSearch}
              onChange={handleSearchChange}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          </form>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
              <span>{theme === 'dark' ? 'Giao diện Sáng' : 'Giao diện Tối'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSidebarOpen(false);
                navigate('/checkout');
              }}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>Giỏ hàng ({cart?.length || 0})</span>
            </button>
          </div>

          {!isAuthenticated && (
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsSidebarOpen(false);
                  openAuthModal('login');
                }}
                className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#FF6A00] hover:text-[#FF6A00] transition cursor-pointer"
              >
                {t('login')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSidebarOpen(false);
                  openAuthModal('signup');
                }}
                className="py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold shadow-sm shadow-orange-500/25 transition cursor-pointer"
              >
                {t('joinFree')}
              </button>
            </div>
          )}
        </div>

        {/* Danh sách các nhóm điều hướng */}
        <nav className="space-y-4">
          {navGroups.map((group) => {
            if (group.adminOnly && !isAdmin) return null;
            return (
              <div key={group.titleKey ? t(group.titleKey, group.title) : group.title} className="space-y-1">
                <div className="px-3 py-1 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                  {group.titleKey ? t(group.titleKey, group.title) : group.title}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const firstSegment = item.path === '/' ? '' : item.path.split('/')[1];
                    const isActive =
                      item.path === '/'
                        ? location.pathname === '/' || location.pathname === '/catalog'
                        : location.pathname.startsWith('/' + firstSegment);

                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => setIsSidebarOpen(false)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${isActive
                          ? 'bg-[#FF6A00] text-white shadow-md shadow-orange-500/25 font-bold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#FF6A00] dark:hover:text-white'
                          }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                        <span className="min-w-0 flex-1 truncate text-xs">{item.labelKey ? t(item.labelKey, item.label) : item.label}</span>
                        {item.badge && (
                          <span
                            className={`shrink-0 text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider ${isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                              }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Nút cài đặt ứng dụng về điện thoại Android / iOS trong Sidebar */}
        {!isInstalled && (
          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleOpenAppInstall}
              className="w-full p-3 rounded-2xl bg-gradient-to-r from-[#FF6A00]/10 via-amber-500/10 to-orange-500/5 border border-[#FF6A00]/30 hover:border-[#FF6A00] text-left flex items-center gap-3 transition cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#FF6A00] text-white flex items-center justify-center shrink-0 shadow-sm shadow-orange-500/30">
                <Download className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  Cài App NexaLearn
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Hỗ trợ Android &amp; iOS
                </p>
              </div>
            </button>
          </div>
        )}
      </aside>

      {/* ==================== 3. BODY WITH FULL-WIDTH LAYOUT (NHƯỜNG TOÀN BỘ KHÔNG GIAN CHO NỘI DUNG) ==================== */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto px-3 sm:px-4 md:px-6 lg:px-8 pt-3 sm:pt-6 pb-8 sm:pb-6 overflow-x-hidden">
        {/* Main Content Area - Chiếm 100% chiều ngang màn hình */}
        <main className="flex-1 min-w-0 w-full overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* ==================== 4. NEXALEARN POPUP AUTH MODAL OVERLAY ==================== */}
      <CourseraAuthModal />

      {/* ==================== 5. NEXALEARN AI COPILOT DRAWER ==================== */}
      <AiCopilotModal />

      {/* ==================== 5B. PWA INSTALL MODAL & MOBILE BANNER (ANDROID & iOS) ==================== */}
      <PwaInstallPrompt
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        onOpen={() => setIsInstallModalOpen(true)}
      />

      {/* ==================== 6. FOOTER ==================== */}
      <Footer />

      {/* ==================== 7. NATIVE MOBILE BOTTOM TAB BAR (< md) ==================== */}
      <MobileBottomNav />
    </div>
  );
}
