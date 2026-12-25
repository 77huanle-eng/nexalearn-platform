import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LayoutDashboard,
  CreditCard,
  Settings,
  Bell,
  HelpCircle,
  LogOut,
  ChevronDown,
  Sparkles,
  ShieldCheck,
  ExternalLink,
  Wallet,
  Coins,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useTranslation } from '../i18n/I18nContext';

export default function UserMenuDropdown() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, walletBalance, aiTokens, logout } = useAppStore();
  const liveWalletBalance = Number(user?.wallet_balance ?? walletBalance ?? 0);
  const liveAiTokens = Number(user?.ai_tokens ?? aiTokens ?? 0);
  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';
  const [isOpen, setIsOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    setImgError(false);
  }, [user?.avatar_url]);

  // Đóng khi click outside hoặc bấm ESC
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const fullName = user?.full_name || user?.username || '';
  const email = user?.email || '';
  // Lấy chữ cái đầu tiên làm Avatar chữ
  const initialLetter = (fullName || email || 'U').trim().charAt(0).toUpperCase();

  const handleNavigate = (path) => {
    setIsOpen(false);
    navigate(path);
  };

  const handleLogout = () => {
    setIsOpen(false);
    logout();
  };

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      {/* =========================================================================
          TRIGGER: AVATAR CHỮ CÁI (VD: L) TRÊN HEADER
          ========================================================================= */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1 sm:gap-1.5 p-0.5 sm:p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer select-none focus:outline-none"
        aria-expanded={isOpen}
        title={t('accountSettings', 'Menu tài khoản')}
      >
        {/* Vòng tròn Avatar chữ cái hoặc Ảnh */}
        {user?.avatar_url && !imgError ? (
          <img
            src={user.avatar_url}
            alt={fullName}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover ring-2 ring-blue-500/20"
          />
        ) : (
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FF6A00] text-white font-extrabold flex items-center justify-center text-xs sm:text-sm shadow-xs ring-2 ring-blue-500/20">
            {initialLetter}
          </div>
        )}
        <ChevronDown
          className={`hidden sm:block w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#FF6A00]' : ''
            }`}
        />
      </button>

      {/* =========================================================================
          DROPDOWN MENU: THẢ XUỐNG CHUẨN NEXALEARN
          ========================================================================= */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-20px)] z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">

          {/* 1. Header: Thông tin tài khoản */}
          <div
            onClick={() => handleNavigate('/profile')}
            className="p-4 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer flex items-center gap-3"
          >
            {user?.avatar_url && !imgError ? (
              <img
                src={user.avatar_url}
                alt={fullName}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-11 h-11 rounded-full object-cover ring-2 ring-blue-500/20"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#FF6A00] text-white font-extrabold flex items-center justify-center text-base shadow-xs">
                {initialLetter}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                {fullName || t('account', 'Tài khoản')}
              </div>
              {email && <div className="text-xs text-slate-400 truncate">{email}</div>}
              <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                {t('viewProfile')}
              </div>
            </div>
          </div>

          {/* 1B. Số dư ví & AI Tokens thời gian thực */}
          <div
            onClick={() => handleNavigate('/checkout')}
            className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition"
            title="Xem ví và nạp thêm AI Tokens"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>{liveWalletBalance.toLocaleString('vi-VN')} ₫</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{liveAiTokens.toLocaleString('vi-VN')} AI Tokens</span>
            </div>
          </div>

          {/* 2. Danh sách các mục Menu */}
          <div className="py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="space-y-0.5 py-1">
              <button
                type="button"
                onClick={() => handleNavigate('/my-courses')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <BookOpen className="w-4 h-4 text-[#FF6A00]" />
                <span>{t('myCoursesDropdown')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('/dashboard')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <LayoutDashboard className="w-4 h-4 text-blue-500" />
                <span>{t('studentDashboardDropdown')}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleNavigate('/admin')}
                  className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition cursor-pointer text-amber-700 dark:text-amber-400"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>Bảng quản trị (Admin)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleNavigate('/checkout')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>{t('myPurchases')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/profile', { state: { tab: 'payment_methods' } });
                }}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <CreditCard className="w-4 h-4 text-[#FF6A00]" />
                <span>Phương thức thanh toán</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('/account-settings')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <Settings className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                <span>{t('accountSettings', 'Cài đặt tài khoản')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('/updates')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <Bell className="w-4 h-4 text-amber-500" />
                <span>{t('updates', 'Cập nhật')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('/help')}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer text-slate-800 dark:text-slate-200"
              >
                <HelpCircle className="w-4 h-4 text-purple-600" />
                <span>{t('helpCenter', 'Trung tâm Trợ giúp')}</span>
              </button>
            </div>

            {/* Mục Đăng xuất */}
            <div className="pt-1">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-4 py-2.5 text-left flex items-center gap-3 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('logout', 'Đăng xuất')}</span>
              </button>
            </div>
          </div>

          {/* 3. Phần nổi bật NexaLearn PLUS dưới cùng */}
          <div className="p-3 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/60 dark:to-indigo-950/60 border-t border-blue-100 dark:border-blue-900/60">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 font-black text-xs text-[#FF6A00] dark:text-blue-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('getPlus')}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight">
                  {t('plusDesc')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleNavigate('/checkout')}
              className="mt-2.5 w-full py-2 px-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
            >
              <span>{t('learnMore')}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

        </div>
      )}
    </div>
  );
}

