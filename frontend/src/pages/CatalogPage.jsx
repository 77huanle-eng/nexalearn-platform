import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { coursesApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { getFilteredCourses } from '../utils/courseFilter';
import { synthesizeCourseAgent } from '../services/courseDiscoveryAgent';
import { useAgentStore } from '../store/useAgentStore';
import { realtimeClient } from '../api/streamClient';
import { useTranslation } from '../i18n/I18nContext';
import AgentCurriculumModal from '../components/AgentCurriculumModal';
import MobileQuickShortcuts from '../components/MobileQuickShortcuts';
import { SkeletonLoader } from '../components/CommonUI';
import {
  Star,
  Clock,
  Sparkles,
  ArrowRight,
  Users,
  Bookmark,
  CheckCircle,
  SlidersHorizontal,
  Search,
  CreditCard,
  ShoppingCart,
  Check,
  Loader2,
  LayoutGrid,
  MoveHorizontal,
} from 'lucide-react';

const DEFAULT_CATEGORY_LABEL = 'Tất Cả';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Phổ biến nhất (Học viên đông)' },
  { value: 'rating', label: 'Đánh giá cao nhất (★)' },
  { value: 'duration', label: 'Thời lượng học (Giờ học)' },
  { value: 'newest', label: 'Mới cập nhật gần đây' },
];

const QUICK_PROMPT_SUGGESTIONS = [
  'Tiếng Anh giao tiếp công sở',
  'Quản trị kinh doanh & Khởi nghiệp',
  'Kỹ năng thuyết trình & Đàm phán',
  'Marketing kỹ thuật số & Xây dựng thương hiệu',
  'Thiết kế đồ họa & Trải nghiệm người dùng (UI/UX)',
  'Quản lý tài chính cá nhân & Đầu tư',
];

export default function CatalogPage() {
  const navigate = useNavigate();
  const { t, currentLanguage, normalizeCourses } = useTranslation();
  const {
    addToast,
    searchQuery,
    selectedCategory,
    setSelectedCategory,
    sortBy,
    setSortBy,
    isAuthenticated,
    openAuthModal,
    cart = [],
    addToCart,
    user,
  } = useAppStore();

  const {
    courses,
    isLoadingCourses: loading,
    fetchCourses: fetchAgentCourses,
    fetchEnrolledCourses: fetchAgentEnrolled,
  } = useAgentStore();

  const isAdmin = Boolean(
    user && (
      user.role === 'ADMIN' ||
      user.role === 'INSTRUCTOR' ||
      user.is_admin ||
      (typeof user.role === 'string' && user.role.toUpperCase() === 'ADMIN') ||
      user.email?.toLowerCase().includes('admin')
    )
  );

  const [enrollingId, setEnrollingId] = useState(null);

  // Agent Course Synthesis & Progress Modal States
  const [agentInput, setAgentInput] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesizeStep, setSynthesizeStep] = useState(1);
  const [synthesizeProgress, setSynthesizeProgress] = useState(25);
  const [synthesizeMessage, setSynthesizeMessage] = useState('');
  const [activePrompt, setActivePrompt] = useState('');
  const [completedCourse, setCompletedCourse] = useState(null);
  const [isProgressModalOpen, setIsProgressModalOpen] = useState(false);
  const [isModalMinimized, setIsModalMinimized] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState('horizontal'); // 'horizontal' | 'grid'

  // Danh sách ngành/danh mục động hoàn toàn từ MySQL (có ngành mới tự động thêm vào)
  const [catalogCategories, setCatalogCategories] = useState([DEFAULT_CATEGORY_LABEL]);

  const refreshAllCategories = async () => {
    try {
      const allCourses = await coursesApi.getCourses({ limit: 200 });
      const list = Array.isArray(allCourses) ? allCourses : allCourses?.data || [];
      const countMap = new Map();
      for (const c of list) {
        const raw = String(c?.category || '').trim();
        if (!raw) continue;
        const key = raw.toLowerCase();
        const prev = countMap.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          countMap.set(key, { name: raw, count: 1 });
        }
      }
      const sorted = Array.from(countMap.values())
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
        .map((item) => item.name);
      setCatalogCategories([DEFAULT_CATEGORY_LABEL, ...sorted]);
    } catch {
      // Fallback to categories derived from loaded courses below
    }
  };

  useEffect(() => {
    refreshAllCategories();
  }, []);

  // Merge thêm bất kỳ ngành mới nào vừa xuất hiện trong store courses
  const availableCategories = useMemo(() => {
    const seen = new Map();
    seen.set(DEFAULT_CATEGORY_LABEL.toLowerCase(), DEFAULT_CATEGORY_LABEL);
    for (const cat of catalogCategories) {
      const cleaned = String(cat || '').trim();
      if (cleaned && !seen.has(cleaned.toLowerCase())) {
        seen.set(cleaned.toLowerCase(), cleaned);
      }
    }
    for (const c of Array.isArray(courses) ? courses : []) {
      const cleaned = String(c?.category || '').trim();
      if (cleaned && !seen.has(cleaned.toLowerCase())) {
        seen.set(cleaned.toLowerCase(), cleaned);
      }
    }
    const sel = String(selectedCategory || '').trim();
    if (sel && !seen.has(sel.toLowerCase())) {
      seen.set(sel.toLowerCase(), sel);
    }
    return Array.from(seen.values());
  }, [catalogCategories, courses, selectedCategory]);

  const fetchCourses = async () => {
    try {
      await fetchAgentCourses({
        search: searchQuery,
        category: selectedCategory,
        language: currentLanguage,
      });
    } catch {
      // Handled inside useAgentStore
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCourses();
    }, searchQuery ? 250 : 0);

    return () => clearTimeout(timer);
  }, [searchQuery, selectedCategory, currentLanguage]);

  useEffect(() => {
    const refresh = () => {
      refreshAllCategories();
      fetchAgentCourses({
        search: searchQuery,
        category: selectedCategory,
        language: currentLanguage,
      });
    };
    const offCatalog = realtimeClient.on('CATALOG_UPDATED', refresh);
    const offEnroll = realtimeClient.on('ENROLLMENT_UPDATED', refresh);
    const offPaid = realtimeClient.on('ORDER_PAID', refresh);
    return () => {
      offCatalog();
      offEnroll();
      offPaid();
    };
  }, [searchQuery, selectedCategory, currentLanguage]);

  // Agent Pipeline Execution
  const handleStartSynthesis = async (topicToSynthesize) => {
    const targetTopic = (topicToSynthesize || agentInput || '').trim();
    if (!targetTopic) {
      addToast({
        type: 'warning',
        title: 'Chưa nhập chủ đề',
        message: 'Vui lòng nhập công nghệ bạn muốn AI thiết kế khóa học mới.',
        duration: 2500,
      });
      return;
    }

    if (!isAuthenticated) {
      addToast({
        type: 'info',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập để hệ thống tự động lưu khóa học vào tài khoản học tập của bạn.',
        duration: 4000,
      });
      openAuthModal('login');
      return;
    }

    setActivePrompt(targetTopic);
    setIsSynthesizing(true);
    setIsProgressModalOpen(true);
    setIsModalMinimized(false);
    setSynthesizeStep(1);
    setSynthesizeProgress(25);
    setCompletedCourse(null);

    try {
      const newCourse = await synthesizeCourseAgent(targetTopic, (status) => {
        setSynthesizeStep(status.step);
        setSynthesizeProgress(status.progress);
        setSynthesizeMessage(status.message);
      });

      setCompletedCourse(newCourse);
      await fetchCourses();
      await useAppStore.getState().fetchNotifications?.();

      // Play gentle completion chime sound
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.18); // A5
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.35);
      } catch {
        // audio context optional
      }

      // Notify learner
      addToast({
        type: 'success',
        title: '🎉 Khóa Học Đã Hoàn Thành!',
        message: `Khóa học "${newCourse.title}" đã sẵn sàng. Bạn có thể bắt đầu bài học đầu tiên!`,
        duration: 5000,
      });

      // Refresh dynamic categories so any newly created category appears immediately
      refreshAllCategories();
      // Reset filters so the new course is immediately visible at the top
      setSelectedCategory('Tất Cả');
      useAppStore.getState().setSearchQuery('');

      // Auto scroll to courses grid smoothly
      setTimeout(() => {
        const el = document.getElementById('courses-grid');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 500);
    } catch (err) {
      console.error('Synthesis error:', err);
      if (err?.response?.status === 401) {
        addToast({
          type: 'info',
          title: 'Phiên đăng nhập hết hạn',
          message: 'Vui lòng đăng nhập lại để tiếp tục.',
          duration: 4000,
        });
        openAuthModal('login');
      } else {
        const errDetail = parseFastAPIError(err);
        addToast({
          type: 'error',
          title: 'Thông báo tạo khóa học',
          message: errDetail || 'Không thể hoàn tất việc tạo khóa học. Vui lòng thử lại hoặc chọn một chủ đề khác.',
          duration: 5000,
        });
      }
      setIsProgressModalOpen(false);
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleAgentFormSubmit = (e) => {
    e.preventDefault();
    handleStudentSearch(e);
  };

  const handleStudentSearch = (e) => {
    if (e) e.preventDefault();
    const query = (agentInput || '').trim();
    useAppStore.getState().setSearchQuery(query);
    const el = document.getElementById('courses-grid');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSuggestionClick = (suggestion) => {
    setAgentInput(suggestion);
    useAppStore.getState().setSearchQuery(suggestion);
    const el = document.getElementById('courses-grid');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleViewSynthesizedCourse = (course) => {
    setIsProgressModalOpen(false);
    setIsModalMinimized(false);
    if (!course) return;
    const targetLessonId = course.first_lesson_id || course.modules?.[0]?.lessons?.[0]?.id;
    if (targetLessonId) {
      navigate(`/learn/${targetLessonId}`);
    } else if (course.id) {
      navigate(`/courses/${course.id}`);
    }
  };

  // Enroll or Navigate to Checkout based on Pricing Policy
  const handleEnrollOrCheckout = (e, course) => {
    e.stopPropagation();

    if (!isAuthenticated) {
      openAuthModal('signup');
      addToast({
        type: 'info',
        title: 'Đăng nhập để tiếp tục',
        message: `Vui lòng đăng nhập hoặc tạo tài khoản để học khóa "${course.title}".`,
        duration: 3500,
      });
      return;
    }

    // Nếu là khóa học trả phí: Điều hướng học viên sang trang thanh toán Checkout
    if (!course.is_free) {
      navigate('/checkout', {
        state: {
          course: {
            id: course.id,
            title: course.title,
            partner: course.partner || course.instructor_name || 'NexaLearn',
            amount: course.price ?? 0,
            original_price: course.original_price ?? 0,
            is_ai_course: Boolean(course.is_ai_course),
            token_cost: course.token_cost_per_query ?? 0,
            enrollmentCount: (course.enrollment_count ?? 0).toLocaleString(),
          },
        },
      });
      return;
    }

    // Nếu là khóa học Miễn Phí (Free): Đăng ký trực tiếp trên Backend
    setEnrollingId(course.id);
    coursesApi
      .enroll(course.id)
      .then(() => {
        addToast({
          type: 'success',
          title: '🎉 Đăng Ký Miễn Phí Thành Công',
          message: `Đã ghi danh thành công vào khóa học miễn phí: "${course.title}".`,
        });
        fetchCourses();
        useAppStore.getState().fetchEnrolledCourses?.();
        fetchAgentEnrolled?.();
      })
      .catch((err) => {
        addToast({
          type: 'error',
          title: 'Không thể ghi danh khóa học',
          message: parseFastAPIError(err),
        });
      })
      .finally(() => {
        setEnrollingId(null);
      });
  };

  const handleHeroScroll = () => {
    const el = document.getElementById('courses-grid');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleHeroCategory = () => {
    setSelectedCategory('AI & Machine Learning');
    handleHeroScroll();
  };

  // CENTRALIZED COURSE FILTERING ON LIVE AGENT STORE COURSES (NO LOCALSTORAGE SHADOW)
  const { displayedCourses, isFallback, fallbackReason, exactCount } = useMemo(() => {
    const apiList = Array.isArray(courses) ? courses : [];
    const seen = new Set();
    const uniquePool = apiList.filter((item) => {
      const key = item.slug || item.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const normalizedPool = normalizeCourses ? normalizeCourses(uniquePool, currentLanguage) : uniquePool;
    const res = getFilteredCourses(normalizedPool, searchQuery, selectedCategory, sortBy, currentLanguage);

    return {
      displayedCourses: res.filteredCourses,
      isFallback: res.isFallback,
      fallbackReason: res.fallbackReason,
      exactCount: res.exactCount,
    };
  }, [courses, selectedCategory, searchQuery, sortBy, currentLanguage, normalizeCourses]);

  return (
    <div className="space-y-5 sm:space-y-8 pb-8 sm:pb-16">
      {/* Mobile App Quick-Shortcuts Strip (< md) */}
      <MobileQuickShortcuts />

      {/* ==================== 1. HERO BENTO BANNER (Desktop/Tablet Only) ==================== */}
      <div className="hidden md:block relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#10182B] border border-[#27334B] text-white p-5 sm:p-10 lg:p-14 shadow-2xl">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#FF6A00]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-3 sm:space-y-4">
          <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1 sm:py-1.5 rounded-full bg-[#16213A] text-[11px] sm:text-xs font-bold tracking-wide text-[#FF9D1E] border border-[#27334B] shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] animate-pulse shrink-0" />
            <span className="truncate">NexaLearn • Nền tảng học tập công nghệ AI</span>
          </div>

          <h1 className="text-2xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-tight">
            Learn. Code. <span className="text-[#FF6A00]">Grow.</span>
          </h1>

          <p className="text-xs sm:text-base text-[#AAB5C8] font-normal leading-relaxed max-w-2xl">
            Đột phá trải nghiệm học tập lập trình và công nghệ thế hệ mới cùng AI Code Diagnostics, chấm bài tự động Online Judge, phòng lab WebXR 3D và hệ thống chứng chỉ số NIST PQC.
          </p>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-2 sm:pt-4">
            <button
              onClick={() => {
                const firstCourse = displayedCourses[0];
                if (firstCourse?.id) {
                  navigate(`/courses/${firstCourse.id}`);
                } else {
                  handleHeroScroll();
                }
              }}
              className="px-4 sm:px-6 py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-black text-xs sm:text-sm transition shadow-lg shadow-orange-500/25 flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              <span>{t('learnNow')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              onClick={handleHeroCategory}
              className="px-4 sm:px-6 py-3 rounded-xl bg-[#16213A] hover:bg-[#27334B] text-[#F8FAFC] font-bold text-xs sm:text-sm border border-[#27334B] transition cursor-pointer whitespace-nowrap active:scale-[0.98]"
            >
              Chuyên Đề AI
            </button>
          </div>
        </div>

        <div className="mt-6 sm:mt-10 pt-4 sm:pt-6 border-t border-[#27334B] flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-6 text-[11px] sm:text-xs text-[#AAB5C8]">
          <span className="font-bold text-[#F8FAFC] uppercase tracking-wider text-[10px] sm:text-[11px] w-full sm:w-auto">
            Đối tác công nghệ & học thuật:
          </span>
          <span className="font-bold tracking-wider opacity-90">Stanford Online</span>
          <span className="font-bold tracking-wider opacity-90">Google Cloud</span>
          <span className="font-bold tracking-wider opacity-90">IBM Research</span>
          <span className="font-bold tracking-wider opacity-90">DeepLearning.AI</span>
        </div>
      </div>

      {/* ==================== 1B. STUDENT SMART COURSE SEARCH & ON-DEMAND AI SYNTHESIS ==================== */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#16213A] to-[#1E293B] border border-orange-500/30 text-white p-3.5 sm:p-8 lg:p-9 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#FF6A00]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-[10px] sm:text-[11px] font-black tracking-wider uppercase text-[#FF9D1E]">
              <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-[#FF6A00] animate-spin" />
              <span>Hệ Thống Biên Soạn Khóa Học NexaLearn</span>
            </div>
            <span className="text-xs text-slate-400 font-medium hidden sm:inline-block">
              Học tập chủ động • Hệ thống tự động tổng hợp giáo trình, bài giảng & bài tập ôn luyện
            </span>
          </div>

          <div className="space-y-1 sm:space-y-1.5">
            <h2 className="text-base sm:text-2xl lg:text-3xl font-black text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-[#FF6A00] shrink-0" />
              <span>Bạn Muốn Học Gì? Hệ Thống Sẽ Biên Soạn Khóa Học Cho Bạn</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-normal leading-relaxed max-w-3xl line-clamp-2 sm:line-clamp-none">
              Nhập bất kỳ môn học, kỹ năng hay lĩnh vực nào bạn quan tâm. Bạn có thể chọn học ngay các khóa học có sẵn, hoặc <strong>yêu cầu hệ thống tự động biên soạn khóa học riêng cho bạn</strong>!
            </p>
          </div>

          {/* Form Input + 2 Action Buttons */}
          <form onSubmit={handleStudentSearch} className="pt-1 sm:pt-2 space-y-2 sm:space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl bg-[#0B1120]/80 border border-slate-700/80 shadow-inner focus-within:border-[#FF6A00] transition-colors">
              <div className="flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-1 sm:py-2 flex-1 min-w-0">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={agentInput}
                  onChange={(e) => {
                    setAgentInput(e.target.value);
                    useAppStore.getState().setSearchQuery(e.target.value);
                  }}
                  placeholder="Nhập môn học hoặc kỹ năng muốn học..."
                  className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none"
                  disabled={isSynthesizing}
                />
              </div>

              {/* Action Buttons: 2-col on mobile, flex-row on sm */}
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Action 1: Search Existing */}
                <button
                  type="submit"
                  className="px-3 sm:px-5 py-2 sm:py-3 rounded-lg sm:rounded-xl bg-[#16213A] hover:bg-[#202E50] text-slate-200 hover:text-white border border-slate-700 hover:border-slate-500 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300" />
                  <span>Tìm Khóa</span>
                </button>

                {/* Action 2: Synthesize New Course On-Demand */}
                <button
                  type="button"
                  onClick={() => handleStartSynthesis(agentInput)}
                  disabled={isSynthesizing || !agentInput.trim()}
                  className="px-2.5 sm:px-6 py-2 sm:py-3 rounded-lg sm:rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-extrabold text-[11px] sm:text-sm shadow-xl shadow-orange-500/30 transition-all flex items-center justify-center gap-1 sm:gap-2 cursor-pointer disabled:opacity-50 active:scale-98 whitespace-nowrap"
                  title="Hệ thống sẽ tự động tổng hợp và biên soạn ngay khóa học riêng cho bạn!"
                >
                  {isSynthesizing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin shrink-0" />
                      <span>Đang Soạn...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Soạn Khóa AI</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* In-Form Live Agent Status Banner */}
            {isSynthesizing && (
              <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-xs font-bold text-[#FF9D1E] shadow-xs animate-pulse">
                <Loader2 className="w-4 h-4 animate-spin text-[#FF6A00] shrink-0" />
                <span>{t('agentScanning')} ({synthesizeProgress}%)</span>
              </div>
            )}
          </form>

          {/* Quick Search Suggestions: Horizontal Swipe Row on Mobile */}
          <div className="flex items-center gap-2 pt-1 text-xs overflow-x-auto no-scrollbar py-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 whitespace-nowrap">
              Gợi ý:
            </span>
            {QUICK_PROMPT_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => handleSuggestionClick(suggestion)}
                className="px-3 py-1 rounded-full bg-[#1E293B] hover:bg-[#334155] text-slate-300 hover:text-white border border-slate-700/60 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
              >
                + {suggestion}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== 2. CATEGORY PILLS & SORT DROPDOWN ==================== */}
      <div id="courses-grid" className="scroll-mt-24 space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Category Tabs (Tự động đồng bộ ngành học thực tế từ CSDL) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {availableCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${selectedCategory?.toLowerCase() === cat?.toLowerCase()
                    ? 'bg-[#FF6A00] text-white shadow-md shadow-[#FF6A00]/25'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Controls: Sort Dropdown & Mobile View Toggle (Swipe Horizontal vs Grid) */}
          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto sm:self-end lg:self-auto">
            {/* Mobile View Mode Switcher */}
            <div className="flex sm:hidden items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setMobileViewMode('horizontal')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                  mobileViewMode === 'horizontal'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
                title="Chế độ lướt ngang (tiết kiệm không gian)"
              >
                <MoveHorizontal className="w-3.5 h-3.5" />
                <span className="text-[11px]">Lướt ngang</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                  mobileViewMode === 'grid'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
                title="Chế độ danh sách lưới"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="text-[11px]">Lưới</span>
              </button>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center justify-between sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex-1 sm:flex-initial">
              <div className="flex items-center gap-1.5 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Sắp xếp:
                </span>
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="text-xs font-bold bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer pr-2 min-w-0 truncate"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Search Query Feedback & Smart Fallback Recommendations Banner */}
        {isFallback ? (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs animate-fadeIn">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-[#FF6A00] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#FF6A00] animate-pulse" />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-amber-900 dark:text-amber-200 flex flex-wrap items-center gap-2">
                  <span>Khóa học gợi ý tương tự</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/80 text-[#FF6A00] font-extrabold border border-orange-200 dark:border-orange-800">
                    Smart Fallback
                  </span>
                </h4>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-1 leading-relaxed">
                  {fallbackReason}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Tất Cả');
                useAppStore.getState().setSearchQuery('');
              }}
              className="px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-bold text-xs shadow-xs transition active:scale-95 shrink-0 cursor-pointer"
            >
              Xem tất cả khóa học
            </button>
          </div>
        ) : (
          searchQuery.trim() && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-300 shadow-xs animate-fadeIn">
              <div className="flex items-center gap-2">
                <span>
                  Kết quả tìm kiếm cho từ khóa: <strong className="font-bold">"{searchQuery}"</strong> (Tìm thấy {displayedCourses.length} khóa học)
                </span>
                <button
                  type="button"
                  onClick={() => useAppStore.getState().setSearchQuery('')}
                  className="text-xs font-bold underline hover:text-blue-700 cursor-pointer ml-1"
                >
                  Xóa bộ lọc
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleStartSynthesis(searchQuery)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-bold text-xs shadow-sm transition active:scale-95 cursor-pointer shrink-0"
                title="Học viên không cần chờ Admin tạo - AI sẽ tự động tạo ngay khóa học chuyên sâu theo từ khóa này!"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>⚡ Yêu cầu AI tạo khóa học chuyên sâu về "{searchQuery}"</span>
              </button>
            </div>
          )
        )}
      </div>

      {/* ==================== 3. COURSE GRID ==================== */}
      {loading ? (
        <SkeletonLoader count={4} type="card" />
      ) : displayedCourses.length === 0 ? (
        <div className="p-8 sm:p-12 text-center rounded-3xl bg-[#10182B] border border-orange-500/30 text-white space-y-4 shadow-xl my-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-[#FF6A00]">
            <Sparkles className="w-8 h-8 animate-pulse" />
          </div>
          <h3 className="text-xl sm:text-2xl font-black">Chưa có khóa học này trong danh mục?</h3>
          <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
            Đừng lo lắng! Hãy yêu cầu hệ thống NexaLearn tự động tìm kiếm tài liệu chuẩn, biên tập bài giảng và tạo ngay khóa học đầy đủ nội dung theo đúng chủ đề bạn cần.
          </p>
          <button
            onClick={() => handleStartSynthesis(searchQuery || agentInput || 'Kỹ năng giao tiếp chuyên nghiệp')}
            className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-black text-xs sm:text-sm shadow-xl shadow-orange-500/30 transition flex items-center gap-2 mx-auto cursor-pointer active:scale-98"
          >
            <Sparkles className="w-4 h-4" />
            <span>⚡ Yêu Cầu Hệ Thống Soạn Khóa Học Về "{searchQuery || agentInput || 'Chủ Đề Này'}"</span>
          </button>
        </div>
      ) : (
        <div
          className={
            mobileViewMode === 'horizontal'
              ? 'flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none gap-3.5 sm:gap-6 no-scrollbar pb-3 sm:pb-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6'
          }
        >
          {displayedCourses.map((course) => {
            const isEnrolled =
              course.is_enrolled ||
              course.isEnrolled ||
              (course.progress && course.progress > 0);

            const rating = course.rating > 0 ? course.rating : null;
            const reviewCount = course.total_reviews || course.reviews_count || 0;
            const hours =
              course.duration ||
              (course.duration_hours ? `${course.duration_hours} giờ học` : (course.duration_seconds ? `${Math.round(course.duration_seconds / 3600)} giờ học` : '0 giờ học'));
            const enrolledCount =
              course.enrollment_count ?? course.enrolled_count ?? 0;
            const instructor =
              course.instructor?.name || course.instructor_name || (typeof course.instructor === 'string' ? course.instructor : 'Ban Quản Trị Hệ Thống');
            const level = course.level || 'BEGINNER';
            const isAiDiscovered =
              course.isAiDiscovered ||
              course.badge?.includes('AI Curated') ||
              course.isNewlyCreated;

            return (
              <div
                key={course.id}
                onClick={() => navigate(`/courses/${course.id}`)}
                className={`${
                  mobileViewMode === 'horizontal'
                    ? 'w-[260px] shrink-0 snap-start sm:w-auto sm:shrink'
                    : 'w-full'
                } group flex flex-col justify-between rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-2xl transition-all duration-300 hover:-translate-y-1.5 cursor-pointer relative ${
                  isAiDiscovered
                    ? 'border-orange-500/60 dark:border-orange-500/50 shadow-orange-500/10 hover:border-[#FF6A00]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-blue-500/30'
                }`}
              >
                <div>
                  {/* Thumbnail */}
                  <div className="relative aspect-video overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={
                        course.thumbnail_url ||
                        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80'
                      }
                      alt={course.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Instructor chip */}
                    <div className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-bold text-white uppercase tracking-wider z-10 max-w-[65%] truncate">
                      {instructor}
                    </div>

                    {/* Badges: AI Course / Free / Paid */}
                    {course.is_free ? (
                      <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-emerald-600/90 backdrop-blur-md text-white text-[10px] font-black uppercase tracking-wider z-10 shadow-sm flex items-center gap-1">
                        <CheckCircle className="w-3 h-3 text-white" />
                        <span>Miễn Phí</span>
                      </div>
                    ) : course.is_ai_course ? (
                      <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white text-[10px] font-black uppercase tracking-wider shadow-lg shadow-purple-500/40 flex items-center gap-1 animate-pulse z-10">
                        <Sparkles className="w-3 h-3 text-white" />
                        <span>✨ AI Token ({course.token_cost_per_query || 5} T/hỏi)</span>
                      </div>
                    ) : isAiDiscovered ? (
                      <div className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-[#FF6A00] to-orange-500 text-white text-[10px] font-black uppercase tracking-wider shadow-lg shadow-orange-500/50 flex items-center gap-1 animate-pulse z-10">
                        <Sparkles className="w-3 h-3 text-white" />
                        <span>✨ AI Ingested</span>
                      </div>
                    ) : null}

                    {level && !isAiDiscovered && !course.is_ai_course && (
                      <div className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-[10px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700">
                        {level}
                      </div>
                    )}
                  </div>

                  {/* Course Details */}
                  <div className="p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
                    {/* Rating & Reviews */}
                    {rating ? (
                      <div className="flex items-center gap-1.5 text-xs text-amber-500 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{rating}</span>
                        <span className="text-slate-400 text-[11px] font-normal">
                          ({reviewCount.toLocaleString()} đánh giá)
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                        <Star className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
                        <span>Mới • Chưa có đánh giá</span>
                      </div>
                    )}

                    {/* Title */}
                    <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors">
                      {course.title}
                    </h3>

                    {/* Description */}
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {course.description}
                    </p>

                    {/* Metadata chips */}
                    <div className="flex items-center gap-3 sm:gap-4 text-[11px] font-medium text-slate-500 dark:text-slate-400 pt-0.5 sm:pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {typeof hours === 'string' && (hours.includes('tuần') || hours.includes('giờ')) ? hours : `${hours} giờ học`}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {enrolledCount.toLocaleString()} học viên
                      </span>
                    </div>

                    {/* Pricing Tag Bar */}
                    <div className="pt-2.5 sm:pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      {course.is_free ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400">0 ₫</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            Miễn Phí
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm sm:text-base font-black text-[#FF6A00]">
                            {(course.price ?? 0).toLocaleString('vi-VN')} ₫
                          </span>
                          {course.original_price && course.original_price > (course.price ?? 0) ? (
                            <span className="text-xs text-slate-400 line-through">
                              {course.original_price.toLocaleString('vi-VN')} ₫
                            </span>
                          ) : null}
                        </div>
                      )}

                      {course.is_ai_course && (
                        <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded-md border border-purple-200 dark:border-purple-800">
                          Trừ Token theo ví
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Action Button */}
                <div className="p-3.5 sm:p-5 pt-0">
                  {isEnrolled ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        const lessonId = course.modules?.[0]?.lessons?.[0]?.id || course.id;
                        navigate(`/learn/${lessonId}`);
                      }}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>{t('continueLearning')}</span>
                    </button>
                  ) : course.is_free ? (
                    <button
                      onClick={(e) => handleEnrollOrCheckout(e, course)}
                      disabled={enrollingId === course.id}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-md shadow-emerald-600/20"
                    >
                      {enrollingId === course.id ? (
                        <span>Đang ghi danh...</span>
                      ) : (
                        <>
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>Đăng Ký Học Miễn Phí</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(course);
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center shrink-0 ${cart?.some((c) => String(c.id) === String(course.id))
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-600 dark:text-emerald-400'
                            : 'border-orange-200 dark:border-orange-800/80 bg-orange-50/80 dark:bg-orange-950/40 hover:bg-orange-100 text-[#FF6A00]'
                          }`}
                        title={
                          cart?.some((c) => String(c.id) === String(course.id))
                            ? 'Đã có trong mục mua hàng'
                            : 'Thêm vào mục mua hàng để thanh toán cùng lúc'
                        }
                      >
                        {cart?.some((c) => String(c.id) === String(course.id)) ? (
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        ) : (
                          <ShoppingCart className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          addToCart(course);
                          handleEnrollOrCheckout(e, course);
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-[#FF6A00] hover:from-orange-600 hover:to-[#EA580C] text-white text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-orange-500/25"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Mua Ngay ({course.price ? `${course.price.toLocaleString('vi-VN')} ₫` : 'Miễn Phí'})</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== 4. REAL-TIME AGENT PIPELINE PROGRESS MODAL ==================== */}
      <AgentCurriculumModal
        isOpen={isProgressModalOpen}
        onClose={() => {
          setIsProgressModalOpen(false);
          setIsModalMinimized(false);
        }}
        isMinimized={isModalMinimized}
        onMinimize={() => setIsModalMinimized(true)}
        onExpand={() => setIsModalMinimized(false)}
        step={synthesizeStep}
        progress={synthesizeProgress}
        currentMessage={synthesizeMessage}
        prompt={activePrompt}
        completedCourse={completedCourse}
        onViewCourse={handleViewSynthesizedCourse}
      />
    </div>
  );
}
