import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  BookOpen,
  Sparkles,
  User,
  Mic,
  Terminal,
  FileText,
  GraduationCap,
  Building2,
  MessageSquare,
  Award,
  X,
  Bot,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export default function MobileBottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, openAuthModal, openAiCopilot } = useAppStore();
  const [hubOpen, setHubOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.avatar_url]);

  // Tự động đóng bảng công cụ khi đổi trang
  useEffect(() => {
    setHubOpen(false);
  }, [location.pathname]);

  const path = location.pathname;
  const isHome = path === '/' || path === '/dashboard';
  const isExplore = path === '/catalog' || path === '/courses' || path === '/explore';
  const isMyCourses = path.startsWith('/my-courses') || path.startsWith('/learn');
  const isProfile = path.startsWith('/profile') || path.startsWith('/settings') || path.startsWith('/purchases');
  const isAiActive =
    hubOpen ||
    path.startsWith('/mock-interview') ||
    path.startsWith('/sandbox') ||
    path.startsWith('/thesis-generator') ||
    path.startsWith('/degrees') ||
    path.startsWith('/partners');

  const initialLetter = ((user?.full_name || user?.email || 'U').trim().charAt(0) || 'U').toUpperCase();

  const handleGoMyCourses = () => {
    setHubOpen(false);
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    navigate('/my-courses');
  };

  const handleGoAccount = () => {
    setHubOpen(false);
    if (!isAuthenticated) {
      openAuthModal('login');
      return;
    }
    navigate('/profile');
  };

  const aiHubItems = [
    {
      label: 'Nexa AI Copilot',
      desc: 'Hỏi đáp & tìm khóa học',
      icon: Bot,
      color: 'bg-gradient-to-br from-purple-600 to-indigo-600 text-white',
      onClick: () => {
        setHubOpen(false);
        openAiCopilot();
      },
    },
    {
      label: 'Phỏng vấn AI',
      desc: '4 vòng chuẩn DN',
      icon: Mic,
      color: 'bg-gradient-to-br from-[#FF6A00] to-amber-500 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/mock-interview');
      },
    },
    {
      label: 'Code Sandbox',
      desc: 'C++, Python, Java',
      icon: Terminal,
      color: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/sandbox');
      },
    },
    {
      label: 'Trợ lý Khóa luận',
      desc: 'Viết đề cương AI',
      icon: FileText,
      color: 'bg-gradient-to-br from-blue-600 to-cyan-500 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/thesis-generator');
      },
    },
    {
      label: 'Bằng cấp Đại học',
      desc: 'Cử nhân & Thạc sĩ',
      icon: GraduationCap,
      color: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/degrees');
      },
    },
    {
      label: 'Cổng Đối tác',
      desc: 'Trường học & DN',
      icon: Building2,
      color: 'bg-gradient-to-br from-rose-500 to-orange-500 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/partners');
      },
    },
    {
      label: 'Thi & Chứng chỉ',
      desc: 'Chứng chỉ NexaLearn',
      icon: Award,
      color: 'bg-gradient-to-br from-amber-500 to-yellow-500 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/my-courses');
      },
    },
    {
      label: 'Diễn đàn Học tập',
      desc: 'Hỏi đáp cộng đồng',
      icon: MessageSquare,
      color: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white',
      onClick: () => {
        setHubOpen(false);
        navigate('/forums');
      },
    },
  ];

  return (
    <>
      {/* Bottom Sheet: Không gian AI & Công cụ Học tập trên Mobile */}
      {hubOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end animate-in fade-in duration-150"
          onClick={() => setHubOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-[#0F172A] rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl px-4 pt-3 pb-6 pwa-safe-bottom max-h-[82dvh] overflow-y-auto animate-in slide-in-from-bottom-6 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Native Drag Handle */}
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />

            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#FF6A00]/15 text-[#FF6A00] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                    Không gian AI &amp; Công cụ
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Truy cập nhanh mọi tính năng NexaLearn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHubOpen(false)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {aiHubItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 hover:border-[#FF6A00]/50 active:scale-[0.98] transition text-left cursor-pointer"
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Native Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Điều hướng điện thoại"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0B1224]/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-slate-800/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.45)] pwa-safe-bottom"
      >
        <div className="grid grid-cols-5 items-center h-[60px] px-1 max-w-lg mx-auto">
          {/* Tab 1: Trang chủ */}
          <button
            type="button"
            onClick={() => {
              setHubOpen(false);
              navigate(isAuthenticated ? '/dashboard' : '/');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${isHome && !hubOpen
                ? 'text-[#FF6A00]'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            <Home className={`w-5 h-5 ${isHome && !hubOpen ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[10px] font-bold leading-none">Trang chủ</span>
          </button>

          {/* Tab 2: Khám phá */}
          <button
            type="button"
            onClick={() => {
              setHubOpen(false);
              navigate('/catalog');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${isExplore && !hubOpen
                ? 'text-[#FF6A00]'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            <Compass className={`w-5 h-5 ${isExplore && !hubOpen ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[10px] font-bold leading-none">Khám phá</span>
          </button>

          {/* Tab 3 (Center): AI & Lab Hub */}
          <button
            type="button"
            onClick={() => setHubOpen((v) => !v)}
            className="flex flex-col items-center justify-center -mt-3 cursor-pointer active:scale-95 transition"
            aria-label="Mở Không gian AI và Công cụ"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg transition-all ${isAiActive
                  ? 'bg-gradient-to-br from-[#FF6A00] to-amber-500 text-white shadow-orange-500/40 ring-4 ring-orange-500/20'
                  : 'bg-gradient-to-br from-[#FF6A00] to-orange-600 text-white shadow-orange-500/30'
                }`}
            >
              <Sparkles className="w-5 h-5" />
            </span>
            <span className={`text-[10px] font-extrabold mt-0.5 leading-none ${isAiActive ? 'text-[#FF6A00]' : 'text-slate-600 dark:text-slate-300'}`}>
              AI Lab
            </span>
          </button>

          {/* Tab 4: Khóa học */}
          <button
            type="button"
            onClick={handleGoMyCourses}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${isMyCourses && !hubOpen
                ? 'text-[#FF6A00]'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            <BookOpen className={`w-5 h-5 ${isMyCourses && !hubOpen ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[10px] font-bold leading-none">Học tập</span>
          </button>

          {/* Tab 5: Tài khoản */}
          <button
            type="button"
            onClick={handleGoAccount}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${isProfile && !hubOpen
                ? 'text-[#FF6A00]'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            {isAuthenticated ? (
              user?.avatar_url && !avatarImgError ? (
                <img
                  src={user.avatar_url}
                  alt={user?.full_name || 'User'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgError(true)}
                  className={`w-5 h-5 rounded-full object-cover ${isProfile && !hubOpen ? 'ring-2 ring-[#FF6A00]' : ''}`}
                />
              ) : (
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center select-none ${isProfile && !hubOpen
                      ? 'bg-[#FF6A00] text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                >
                  {initialLetter}
                </span>
              )
            ) : (
              <User className="w-5 h-5" />
            )}
            <span className="text-[10px] font-bold leading-none">
              {isAuthenticated ? 'Hồ sơ' : 'Đăng nhập'}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
