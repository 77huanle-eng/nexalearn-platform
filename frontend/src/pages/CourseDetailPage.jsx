import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { coursesApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { realtimeClient } from '../api/streamClient';
import NexaVideoPlayer from '../components/NexaVideoPlayer';
import {
  Star,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Award,
  ShieldCheck,
  Users,
  ArrowRight,
  Sparkles,
  ShoppingCart,
  Check,
  Lock,
  Crown,
  Tv,
  Wallet,
} from 'lucide-react';

export default function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast, isAuthenticated, openAuthModal, cart = [], addToCart } = useAppStore();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedModules, setExpandedModules] = useState({});
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);

  useEffect(() => {
    fetchCourseDetail();
  }, [id, isAuthenticated]);

  useEffect(() => {
    const handleRefresh = (payload) => {
      const changedId = payload?.course_id ?? payload?.id;
      if (!changedId || String(changedId) === String(id)) {
        fetchCourseDetail();
      }
    };
    const unsubEnroll = realtimeClient.on('ENROLLMENT_UPDATED', handleRefresh);
    const unsubPaid = realtimeClient.on('ORDER_PAID', handleRefresh);
    const unsubCatalog = realtimeClient.on('CATALOG_UPDATED', handleRefresh);

    return () => {
      unsubEnroll();
      unsubPaid();
      unsubCatalog();
    };
  }, [id]);

  const fetchCourseDetail = async () => {
    setLoading(true);
    setIsEnrolled(false);
    let loadedCourse = null;
    try {
      const data = await coursesApi.getCourseDetail(id);
      if (data && data.title) {
        loadedCourse = data;
      }
    } catch {
      // Backend not found / 404
    }

    if (!loadedCourse) {
      const { discoveredCourses } = useAppStore.getState();
      const numId = Number(id);
      loadedCourse = (discoveredCourses || []).find(
        (c) => c.id === numId || String(c.id) === String(id) || c.slug === id
      );
    }

    if (loadedCourse) {
      setCourse(loadedCourse);
      setActivePreviewIndex(0);
      if (loadedCourse?.modules?.[0]?.id) {
        setExpandedModules({ [loadedCourse.modules[0].id]: true });
      }
      if (loadedCourse.is_enrolled) {
        setIsEnrolled(true);
      } else if (isAuthenticated && loadedCourse.id) {
        try {
          const progressRes = await coursesApi.getProgress(loadedCourse.id);
          if (progressRes?.is_enrolled) {
            setIsEnrolled(true);
          }
        } catch {
          // User not enrolled or progress unavailable — keep isEnrolled false
        }
      }
    } else {
      setCourse(null);
      addToast({
        type: 'error',
        title: 'Lỗi nạp khóa học',
        message: 'Không tìm thấy khóa học này trên hệ thống.',
      });
    }
    setLoading(false);
  };

  const toggleModule = (modId) => {
    setExpandedModules((prev) => ({ ...prev, [modId]: !prev[modId] }));
  };

  const handleEnroll = async () => {
    if (!isAuthenticated) {
      openAuthModal('signup');
      addToast({
        type: 'info',
        title: 'Đăng ký tài khoản để học',
        message: 'Vui lòng đăng nhập hoặc tạo tài khoản để tham gia khóa học.',
        duration: 3500,
      });
      return;
    }
    try {
      await coursesApi.enroll(course?.id || id);
      setIsEnrolled(true);
      await Promise.all([
        useAppStore.getState().fetchEnrolledCourses?.(),
        useAgentStore.getState().fetchEnrolledCourses?.(),
      ]);
      addToast({
        type: 'success',
        title: 'Đăng Ký Thành Công',
        message: 'Bạn đã ghi danh khóa học thành công! Hãy bắt đầu bài học đầu tiên.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể ghi danh khóa học',
        message: parseFastAPIError(err),
      });
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center space-y-4">
        <div className="w-10 h-10 border-4 border-[#FF6A00] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-slate-500">Đang tải giáo trình và cấu trúc môn học...</p>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="py-20 text-center space-y-4">
        <p className="text-base font-bold text-slate-700 dark:text-slate-200">
          Không tìm thấy thông tin khóa học.
        </p>
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="px-5 py-2.5 rounded-xl bg-[#FF6A00] text-white text-xs font-bold cursor-pointer"
        >
          Quay lại Danh mục Khóa học
        </button>
      </div>
    );
  }

  const allLessons = (course?.modules || []).flatMap((m) => m?.lessons || []);
  const previewLessons = Array.isArray(course?.preview_lessons) ? course.preview_lessons : [];
  const activePreviewLesson = previewLessons[activePreviewIndex] || previewLessons[0] || null;
  const isVipUnlocked = Boolean(course?.vip_unlocked);
  const firstLesson = allLessons?.[0] || null;
  const nextLesson = allLessons.find((lesson) => !lesson.is_completed) || firstLesson;
  const learnRoute = nextLesson?.lesson_type === 'QUIZ'
    ? `/quiz/lesson/${nextLesson.id}`
    : (nextLesson?.id ? `/learn/${nextLesson.id}` : null);
  const firstQuizLesson =
    allLessons.find((l) => (l?.lesson_type || l?.type || '').toLowerCase() === 'quiz') || null;
  const derivedSkills =
    Array.isArray(course?.skills) && course.skills.length > 0
      ? course.skills
      : [
        course?.category,
        course?.level ? `Trình độ ${course.level}` : null,
        course?.partner,
        ...(course?.modules || []).slice(0, 4).map((m) => m?.title),
      ].filter(Boolean);

  return (
    <div className="space-y-8 pb-16">
      {/* ==================== 1. DEEP NAVY HEADER BANNER ==================== */}
      <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#002661] via-[#003882] to-[#FF6A00] text-white p-4 sm:p-8 lg:p-10 shadow-xl">
        <div className="max-w-4xl space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-white/15 text-[10px] sm:text-xs font-bold tracking-wider uppercase border border-white/20">
              {course.partner || course.instructor_name || 'NexaLearn'}
            </span>
            {course.rating > 0 ? (
              <span className="flex items-center gap-1 text-[11px] sm:text-xs text-amber-300 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-300" />
                {course.rating} ({(course.reviews_count || course.total_reviews || 0).toLocaleString()} đánh giá)
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] sm:text-xs text-blue-200 font-semibold">
                <Star className="w-3.5 h-3.5 text-blue-300" />
                Mới • Chưa có đánh giá
              </span>
            )}
            <span className="flex items-center gap-1 text-[11px] sm:text-xs text-blue-200">
              <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              {(course.enrolled_count ?? course.enrollment_count ?? 0).toLocaleString()} học viên đã ghi danh
            </span>
          </div>

          <h1 className="text-xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-snug">
            {course.title}
          </h1>

          <p className="text-xs sm:text-sm text-blue-100 font-normal leading-relaxed max-w-3xl line-clamp-3 sm:line-clamp-none">
            {(course.description || '').replace(/\s*\(?(?:Nguồn|Source|Link|Video)?[:\-]?\s*https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\S*\)?/gi, '').trim()}
          </p>

          <div className="flex flex-wrap items-center gap-3 sm:gap-6 pt-1 sm:pt-2 text-xs text-blue-100">
            <div>
              <span className="text-blue-300 block text-[10px] sm:text-[11px]">Giảng viên phụ trách:</span>
              <strong className="text-white text-xs sm:text-sm">
                {typeof course.instructor === 'object' ? course.instructor?.name : (course.instructor || course.instructor_name || 'Ban Quản Trị Hệ Thống')}
              </strong>
            </div>
            <div>
              <span className="text-blue-300 block text-[10px] sm:text-[11px]">Thời lượng dự kiến:</span>
              <strong className="text-white text-xs sm:text-sm">
                {course.duration || (course.duration_hours ? `${course.duration_hours} giờ học` : '0 giờ học')}
              </strong>
            </div>
            <div>
              <span className="text-blue-300 block text-[10px] sm:text-[11px]">Xác thực chứng chỉ:</span>
              <strong className="text-emerald-300 text-xs sm:text-sm flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Chứng chỉ NexaLearn
              </strong>
            </div>
          </div>

          {/* Pricing & AI Policy Indicator */}
          <div className="pt-1 sm:pt-2 flex flex-wrap items-center gap-2 sm:gap-3">
            {course.is_free ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold text-xs sm:text-sm">
                <span>Miễn Phí 100%</span>
                {course.original_price && course.original_price > 0 ? (
                  <span className="text-[10px] sm:text-xs opacity-75 line-through">{course.original_price.toLocaleString('vi-VN')} ₫</span>
                ) : null}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-white/10 border border-white/20 text-white font-bold text-xs sm:text-sm">
                <span>Học phí:</span>
                <span className="text-sm sm:text-lg font-black text-amber-400">{(course.price ?? 0).toLocaleString('vi-VN')} ₫</span>
                {course.original_price && course.original_price > (course.price ?? 0) ? (
                  <span className="text-[10px] sm:text-xs text-slate-300 line-through">{course.original_price.toLocaleString('vi-VN')} ₫</span>
                ) : null}
              </div>
            )}

            {course.is_ai_course && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-purple-500/30 border border-purple-400/50 text-purple-200 text-[11px] sm:text-xs font-bold">
                <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-purple-300" />
                <span>Khóa học AI: Tiêu thụ {course.token_cost_per_query ?? 0} Token / lần hỏi (Trừ tự động từ ví)</span>
              </div>
            )}
          </div>

          {/* Desktop/Tablet Static Action Buttons (Hidden on mobile to eliminate bloat & duplicate sticky bar) */}
          <div className="hidden sm:flex pt-4 flex-wrap items-center gap-4">
            {isEnrolled ? (
              <button
                onClick={() => {
                  if (firstLesson?.id) {
                    navigate(`/learn/${firstLesson.id}`);
                  } else {
                    addToast({
                      type: 'info',
                      title: 'Chưa có bài học',
                      message: 'Khóa học này hiện chưa có bài học khả dụng.',
                    });
                  }
                }}
                className="px-8 py-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <span>Vào Học Tiếp</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : isVipUnlocked ? (
              <button
                onClick={handleEnroll}
                className="px-8 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm transition shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Mở Khóa Bằng VIP (0 ₫)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : course.is_free ? (
              <button
                onClick={handleEnroll}
                className="px-8 py-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <span>Đăng Ký Học Miễn Phí</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => addToCart(course)}
                  className={`px-6 py-3.5 rounded-xl border-2 transition-all flex items-center gap-2 cursor-pointer font-bold text-sm ${cart?.some((c) => String(c.id) === String(course.id))
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'border-white/40 bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm'
                    }`}
                >
                  {cart?.some((c) => String(c.id) === String(course.id)) ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
                      <span>Đã Có Trong Mục Mua Hàng</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4" />
                      <span>Thêm Vào Mục Mua Hàng</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addToCart(course);
                    navigate('/checkout', {
                      state: {
                        course: {
                          id: course.id,
                          partner: course.partner || course.instructor_name || 'NexaLearn',
                          title: course.title,
                          amount: course.price ?? 0,
                          original_price: course.original_price ?? 0,
                          is_ai_course: course.is_ai_course,
                          token_cost: course.token_cost_per_query ?? 0,
                          enrollmentCount: (course.enrolled_count ?? 0).toLocaleString(),
                        },
                      },
                    });
                  }}
                  className="px-8 py-3.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-extrabold text-sm transition shadow-lg flex items-center gap-2 cursor-pointer shadow-orange-500/30"
                >
                  <span>Mua Khóa Học Ngay ({course.price ? `${course.price.toLocaleString('vi-VN')} ₫` : 'Miễn Phí'})</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      openAuthModal('signup');
                      addToast({
                        type: 'info',
                        title: 'Đăng nhập để đăng ký VIP',
                        message: 'Đăng nhập để mở khóa toàn bộ khóa học với Gói Hội viên VIP từ 199.000 ₫/tháng.',
                      });
                      return;
                    }
                    const vipPlan = {
                      id: 'PLAN:VIP_MONTHLY',
                      title: 'Hội viên VIP Tháng (All-in-One)',
                      partner: 'NexaLearn All-Access',
                      price: 199000,
                      amount: 199000,
                      original_price: 490000,
                      is_plan: true,
                    };
                    addToCart(vipPlan);
                    navigate('/checkout', { state: { course: vipPlan } });
                  }}
                  className="px-5 py-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/60 text-amber-200 font-bold text-sm transition flex items-center gap-2 cursor-pointer"
                >
                  <Crown className="w-4 h-4 text-amber-300" />
                  <span>Hoặc Mở Toàn Bộ bằng VIP (199k/tháng)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ==================== 1B. HỌC THỬ CÔNG KHAI (FREE PREVIEW VIDEO CHO KHÁCH) ==================== */}
      {!isEnrolled && !isVipUnlocked && previewLessons.length > 0 && (
        <section
          id="free-preview-player"
          className="scroll-mt-24 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 lg:p-7 shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 mb-1.5">
                <Tv className="w-3.5 h-3.5" />
                <span>Học thử công khai miễn phí • Không cần đăng nhập</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                Xem thử {previewLessons.length} video đầu tiên trước khi quyết định mua khóa
              </h2>
            </div>

            {/* Preview Lesson Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {previewLessons.map((pl, idx) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setActivePreviewIndex(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    idx === activePreviewIndex
                      ? 'bg-[#FF6A00] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Video học thử {idx + 1}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Video Player (NexaLearn Studio Internal Player — zero exposed YouTube UI) */}
            <div className="lg:col-span-8">
              {activePreviewLesson?.video_url ? (
                <NexaVideoPlayer
                  key={activePreviewLesson.id}
                  videoUrl={activePreviewLesson.video_url}
                  isYouTube={Boolean(activePreviewLesson.is_youtube)}
                  title={activePreviewLesson.title || course.title}
                  posterUrl={course.thumbnail_url}
                  durationHint={activePreviewLesson.duration_seconds || 0}
                  fileSizeBytes={activePreviewLesson.file_size_bytes || 0}
                  badgeLabel="Học thử"
                />
              ) : (
                <div className="w-full aspect-video rounded-2xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-slate-300 p-6 text-center space-y-2">
                  <PlayCircle className="w-10 h-10 text-[#FF6A00]" />
                  <p className="text-sm font-bold">{activePreviewLesson?.title}</p>
                  <p className="text-xs text-slate-400">
                    Bài học dạng tài liệu đọc thử — xem nội dung đầy đủ sau khi đăng ký.
                  </p>
                </div>
              )}
            </div>

            {/* Conversion Panel next to Preview Video */}
            <div className="lg:col-span-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#FF6A00]">
                  Đang phát học thử #{activePreviewIndex + 1}
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                  {activePreviewLesson?.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Bạn đang xem trước bài giảng thật trích từ giáo trình khóa học. Nâng cấp để mở khóa toàn bộ{' '}
                  <strong>{course.total_lessons || allLessons.length} bài học</strong>, bài thi kiểm tra và chứng chỉ hoàn thành.
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                {isEnrolled ? (
                  <button
                    type="button"
                    onClick={() => learnRoute && navigate(learnRoute)}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>Vào học tiếp</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : course.is_free ? (
                  <button
                    type="button"
                    onClick={handleEnroll}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <span>{isAuthenticated ? 'Đăng Ký Học Miễn Phí' : 'Đăng nhập để ghi danh miễn phí'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const singleItem = {
                          id: course.id,
                          partner: course.partner || course.instructor_name || 'NexaLearn',
                          title: course.title,
                          price: course.price ?? 0,
                          amount: course.price ?? 0,
                          original_price: course.original_price ?? 0,
                          is_ai_course: course.is_ai_course,
                          token_cost: course.token_cost_per_query ?? 0,
                        };
                        addToCart(singleItem);
                        navigate('/checkout', { state: { course: singleItem } });
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-extrabold transition shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>Mua khóa học này ({(course.price ?? 0).toLocaleString('vi-VN')} ₫)</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!isAuthenticated) {
                          openAuthModal('signup');
                          return;
                        }
                        navigate('/profile?tab=wallet');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{isAuthenticated ? 'Nạp tiền vào Ví Học Viên' : 'Đăng nhập / Nạp Ví để mua'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ==================== 2. SYLLABUS & CURRICULUM ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Syllabus Accordion */}
        <div className="lg:col-span-2 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#FF6A00] dark:text-blue-400" />
              <span>Chương Trình Học Theo Tuần (Syllabus)</span>
            </h2>
            <span className="text-xs text-slate-500 font-medium">
              {course.modules?.length ?? 0} Tuần học chi tiết
            </span>
          </div>

          <div className="space-y-3.5">
            {course.modules?.map((mod, index) => {
              const isExpanded = !!expandedModules[mod.id];
              return (
                <div
                  key={mod.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs transition-colors"
                >
                  {/* Module Accordion Header */}
                  <button
                    onClick={() => toggleModule(mod.id)}
                    className="w-full px-3.5 sm:px-5 py-3 sm:py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <div className="space-y-0.5 sm:space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] sm:text-xs font-bold text-[#FF6A00] dark:text-blue-400 uppercase tracking-wider">
                          Tuần {index + 1}
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-400">• {mod.duration}</span>
                        {mod.progress === 100 && (
                          <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400 px-2 py-0.5 rounded">
                            <CheckCircle2 className="w-3 h-3" /> Đã hoàn thành
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100">
                        {mod.title}
                      </h3>
                    </div>

                    <div className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                      {isExpanded ? <ChevronUp className="w-4 h-4 sm:w-5 sm:h-5" /> : <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </div>
                  </button>

                  {/* Lessons List in Module */}
                  {isExpanded && (
                    <div className="px-3 sm:px-5 pb-3 sm:pb-4 pt-1 border-t border-slate-100 dark:border-slate-800/80 divide-y divide-slate-100 dark:divide-slate-800">
                      {mod.lessons?.map((lesson) => {
                        const isPreviewLesson = Boolean(lesson.is_preview) || Boolean(lesson.is_free);
                        const isUnlocked = isEnrolled || isVipUnlocked || Boolean(course.is_free) || isPreviewLesson;
                        return (
                          <div
                            key={lesson.id}
                            onClick={() => {
                              if (!isUnlocked) {
                                addToast({
                                  type: 'warning',
                                  title: 'Bài học có khóa 🔒',
                                  message: 'Vui lòng đăng ký, mua khóa học hoặc kích hoạt Gói VIP để mở khóa toàn bộ bài học.',
                                  duration: 3500,
                                });
                                return;
                              }
                              // Nếu khách chưa đăng nhập / chưa mua bấm vào bài học thử: phát ngay tại trình phát Học thử trên trang chi tiết!
                              if (isPreviewLesson && !isEnrolled && !isVipUnlocked && !course.is_free) {
                                const pIdx = previewLessons.findIndex((p) => Number(p.id) === Number(lesson.id));
                                if (pIdx >= 0) {
                                  setActivePreviewIndex(pIdx);
                                  document.getElementById('free-preview-player')?.scrollIntoView({ behavior: 'smooth' });
                                  return;
                                }
                              }
                              if (!isAuthenticated) {
                                openAuthModal('login');
                                return;
                              }
                              navigate(
                                (lesson.lesson_type?.toLowerCase() === 'quiz' || lesson.type === 'quiz')
                                  ? `/quiz/lesson/${lesson.id}`
                                  : `/learn/${lesson.id}`
                              );
                            }}
                            className={`py-2 sm:py-3 flex items-center justify-between group cursor-pointer px-1.5 sm:px-2 rounded-lg transition ${isUnlocked
                                ? 'hover:bg-blue-50/50 dark:hover:bg-slate-800/40'
                                : 'opacity-75 hover:bg-slate-100/50 dark:hover:bg-slate-800/20'
                              }`}
                          >
                            <div className="flex items-center gap-2.5 sm:gap-3">
                              {lesson.is_completed || lesson.completed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
                              ) : !isUnlocked ? (
                                <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
                              ) : (lesson.lesson_type?.toLowerCase() === 'quiz' || lesson.type === 'quiz') ? (
                                <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
                              ) : (
                                <PlayCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF6A00] dark:text-blue-400 shrink-0" />
                              )}
                              <div>
                                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors">
                                  {lesson.title}
                                </div>
                                <div className="text-[11px] text-slate-400 capitalize flex items-center gap-2">
                                  <span>
                                    {(lesson.lesson_type || lesson.type || 'video').toLowerCase()} •{' '}
                                    {lesson.duration || (lesson.duration_seconds ? `${Math.round(lesson.duration_seconds / 60)} phút` : '15 phút')}
                                  </span>
                                  {!isUnlocked && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1">
                                      <Lock className="w-2.5 h-2.5" /> Có Khóa
                                    </span>
                                  )}
                                  {(lesson.is_preview || lesson.is_free) && !isEnrolled && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 font-semibold">
                                      Học thử Miễn Phí
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {lesson.score !== undefined && (
                                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                                  {lesson.score}%
                                </span>
                              )}
                              <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#FF6A00] group-hover:translate-x-0.5 transition-all" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Col: Course Overview Card & Quantum Certificate Info */}
        <div className="space-y-4 sm:space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-xs">
            <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
              Kỹ Năng Đạt Được Sau Khóa Học
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {derivedSkills.map((skill) => (
                <span
                  key={skill}
                  className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md text-[11px] sm:text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs sm:text-sm">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
              <span>Chứng chỉ hoàn thành NexaLearn</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Hoàn thành các bài học và đạt yêu cầu của từng bài kiểm tra để nhận chứng chỉ PDF. Mã QR trên chứng chỉ dẫn tới trang xác thực NexaLearn.
            </p>
            {firstQuizLesson?.id ? (
              <button
                onClick={() => navigate(`/quiz/lesson/${firstQuizLesson.id}`)}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Xem Đề Thi Trắc Nghiệm Cuối Khóa</span>
              </button>
            ) : firstLesson?.id ? (
              <button
                onClick={() => learnRoute && navigate(learnRoute)}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Bắt Đầu Học Để Mở Đề Thi</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Native Mobile Sticky Enroll / Buy Action Bar (< md, floats right above Bottom Nav) */}
      <div className="md:hidden fixed bottom-[60px] inset-x-0 z-30 bg-white/95 dark:bg-[#0B1224]/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-[0_-6px_20px_rgba(0,0,0,0.08)]">
        <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {isEnrolled ? 'Đã sở hữu' : 'Học phí khóa học'}
            </div>
            <div className="text-sm font-black text-slate-900 dark:text-white truncate">
              {isEnrolled
                ? 'Sẵn sàng học ngay'
                : course.is_free || !course.price
                  ? 'Miễn phí 100%'
                  : `${course.price.toLocaleString('vi-VN')} ₫`}
            </div>
          </div>

          {isEnrolled ? (
            <button
              type="button"
              onClick={() => {
                if (learnRoute) navigate(learnRoute);
                else addToast({ type: 'info', title: 'Chưa có bài học', message: 'Khóa học này hiện chưa có bài học khả dụng.' });
              }}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
            >
              <span>Vào Học Tiếp</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : isVipUnlocked ? (
            <button
              type="button"
              onClick={handleEnroll}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Mở bằng VIP</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : course.is_free ? (
            <button
              type="button"
              onClick={handleEnroll}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
            >
              <span>Đăng Ký Miễn Phí</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                addToCart(course);
                navigate('/checkout', {
                  state: {
                    course: {
                      id: course.id,
                      partner: course.partner || course.instructor_name || 'NexaLearn',
                      title: course.title,
                      amount: course.price ?? 0,
                      original_price: course.original_price ?? 0,
                      is_ai_course: course.is_ai_course,
                      token_cost: course.token_cost_per_query ?? 0,
                      enrollmentCount: (course.enrolled_count ?? 0).toLocaleString(),
                    },
                  },
                });
              }}
              className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-extrabold text-xs shadow-md shadow-orange-500/30 flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
            >
              <span>Mua Ngay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
