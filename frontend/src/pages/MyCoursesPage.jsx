import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { realtimeClient } from '../api/streamClient';
import { useTranslation } from '../i18n/I18nContext';
import {
  BookOpen,
  CheckCircle2,
  Play,
  Award,
  Clock,
  Sparkles,
  ArrowRight,
  Search,
  RotateCcw,
  ExternalLink,
  Layers,
  GraduationCap,
  Calendar,
  Filter,
  X,
  FileCheck2,
} from 'lucide-react';

/**
 * MyCoursesPage (Khóa Học Của Tôi - NexaLearn V9)
 * Phân hệ dành riêng cho các khóa học mà học viên đã đăng ký sở hữu hoặc đang theo học.
 * Tách biệt hoàn toàn với trang Khám phá Catalog công khai.
 */
export default function MyCoursesPage() {
  const { t, currentLanguage, normalizeCourses } = useTranslation();
  const navigate = useNavigate();
  const { user, enrolledCourses, enrollmentStatus, fetchEnrolledCourses } = useAppStore();
  useEffect(() => {
    const refresh = () => fetchEnrolledCourses();
    refresh();

    const unsubEnroll = realtimeClient.on('ENROLLMENT_UPDATED', refresh);
    const unsubOrder = realtimeClient.on('ORDER_PAID', refresh);
    const unsubCert = realtimeClient.on('CERTIFICATE_ISSUED', refresh);
    const unsubLessonDone = realtimeClient.on('LESSON_COMPLETED', refresh);
    const unsubLessonProg = realtimeClient.on('LESSON_PROGRESS_UPDATED', refresh);

    return () => {
      unsubEnroll();
      unsubOrder();
      unsubCert();
      unsubLessonDone();
      unsubLessonProg();
    };
  }, [fetchEnrolledCourses]);

  // Normalize courses to active language strings so all filters, titles, and categories work seamlessly
  const normalizedEnrolledCourses = useMemo(
    () => normalizeCourses(enrolledCourses, currentLanguage),
    [enrolledCourses, currentLanguage, normalizeCourses]
  );

  // 1. Tab State: 'in_progress' | 'completed'
  const [activeTab, setActiveTab] = useState('in_progress');
  // 2. Local Search in My Courses
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Thống kê nhanh
  const inProgressList = useMemo(() => {
    return normalizedEnrolledCourses.filter(
      (c) => c.status === 'in_progress' || (c.progress >= 0 && c.progress < 100)
    );
  }, [normalizedEnrolledCourses]);

  const completedList = useMemo(() => {
    return normalizedEnrolledCourses.filter(
      (c) => c.status === 'completed' || c.progress === 100
    );
  }, [normalizedEnrolledCourses]);

  // Danh sách danh mục có trong các khóa học đã đăng ký
  const availableCategories = useMemo(() => {
    const cats = new Set(normalizedEnrolledCourses.map((c) => c.category).filter(Boolean));
    return ['ALL', ...Array.from(cats)];
  }, [normalizedEnrolledCourses]);

  // Lọc theo Tab, Tìm kiếm và Danh mục
  const displayedCourses = useMemo(() => {
    const source = activeTab === 'in_progress' ? inProgressList : completedList;
    const q = localSearch.trim().toLowerCase();

    return source.filter((c) => {
      // Category match
      const matchCat =
        selectedCategory === 'ALL' ||
        (c.category || '').toLowerCase() === selectedCategory.toLowerCase();

      // Search match
      const matchSearch =
        !q ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.instructor_name || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q) ||
        (c.provider || '').toLowerCase().includes(q);

      return matchCat && matchSearch;
    });
  }, [activeTab, inProgressList, completedList, localSearch, selectedCategory]);

  if (!enrolledCourses.length && enrollmentStatus !== 'loaded') {
    return enrollmentStatus === 'error' ? (
      <div role="alert">Không thể tải danh sách khóa học. <button onClick={fetchEnrolledCourses}>Thử lại</button></div>
    ) : <div role="status">Đang tải khóa học đã ghi danh…</div>;
  }

  return (
    <div className="space-y-8 pb-16">
      {/* ==================== 1. HEADER BANNER ==================== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#10182B] via-[#0B1120] to-[#16213A] border border-[#27334B] text-white p-6 sm:p-10 shadow-2xl">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-[#FF6A00]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#16213A] text-xs font-bold text-[#FF9D1E] border border-[#27334B]">
              <GraduationCap className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>Không Gian Học Tập Cá Nhân • {user?.full_name || 'Học Viên NexaLearn'}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              {t('myCourses')} <span className="text-[#FF6A00]">(My Courses)</span>
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {t('myCoursesSub')}
            </p>
          </div>

          {/* Quick Metrics Badges */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full md:w-auto">
            <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-[#16213A]/90 border border-[#27334B] text-center min-w-[120px]">
              <div className="text-xl sm:text-2xl font-black text-[#FF6A00]">{inProgressList.length}</div>
              <div className="text-[11px] font-semibold text-slate-400 mt-0.5">{t('inProgress')}</div>
            </div>

            <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-[#16213A]/90 border border-[#27334B] text-center min-w-[120px]">
              <div className="text-xl sm:text-2xl font-black text-emerald-400">{completedList.length}</div>
              <div className="text-[11px] font-semibold text-slate-400 mt-0.5">{t('completed')}</div>
            </div>

            <div className="flex-1 sm:flex-none p-3.5 rounded-2xl bg-[#16213A]/90 border border-[#27334B] text-center min-w-[120px]">
              <div className="text-xl sm:text-2xl font-black text-blue-400">
                {enrolledCourses.reduce((acc, c) => acc + (c.completedLessons || 0), 0)}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-0.5">{t('completedLessons')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 2. TAB CONTROLS & FILTER BAR ==================== */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          {/* Segmented Tab Buttons */}
          <div className="flex items-center gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('in_progress')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${activeTab === 'in_progress'
                  ? 'bg-white dark:bg-slate-800 text-[#FF6A00] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>{t('inProgress')}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${activeTab === 'in_progress'
                    ? 'bg-orange-100 dark:bg-orange-950/80 text-[#FF6A00]'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
              >
                {inProgressList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${activeTab === 'completed'
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('completed')}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${activeTab === 'completed'
                    ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
              >
                {completedList.length}
              </span>
            </button>
          </div>

          {/* Local Search Input for Registered Courses */}
          <div className="relative min-w-[260px] sm:max-w-xs w-full">
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Tìm trong khóa học của tôi..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Pills (if multiple categories available) */}
        {availableCategories.length > 2 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 shrink-0 mr-1">
              <Filter className="w-3 h-3" />
              <span>Chuyên mục:</span>
            </span>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${selectedCategory === cat
                    ? 'bg-[#FF6A00] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
              >
                {cat === 'ALL' ? t('allCategories', 'Tất cả') : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ==================== 3. REGISTERED COURSES LIST ==================== */}
      {displayedCourses.length === 0 ? (
        /* Empty State */
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 max-w-xl mx-auto my-6">
          <div className="w-16 h-16 rounded-3xl bg-orange-50 dark:bg-orange-950/40 text-[#FF6A00] flex items-center justify-center mx-auto border border-orange-200 dark:border-orange-900/60 shadow-inner">
            {activeTab === 'in_progress' ? (
              <BookOpen className="w-8 h-8" />
            ) : (
              <Award className="w-8 h-8" />
            )}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">
              {activeTab === 'in_progress'
                ? localSearch
                  ? `Không tìm thấy khóa học nào khớp với "${localSearch}"`
                  : 'Bạn hiện chưa có khóa học nào đang tiến hành'
                : localSearch
                  ? `Không tìm thấy khóa học hoàn thành nào khớp với "${localSearch}"`
                  : 'Bạn chưa hoàn thành khóa học nào'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {activeTab === 'in_progress'
                ? 'Hãy duyệt qua hàng trăm khóa học chuẩn quốc tế từ các chuyên gia hàng đầu để bắt đầu lộ trình công nghệ của bạn ngay hôm nay.'
                : 'Hãy duy trì việc học đều đặn mỗi ngày để sớm nhận chứng chỉ hoàn thành khóa học.'}
            </p>
          </div>

          <div className="pt-2 flex justify-center gap-3">
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Xóa bộ lọc tìm kiếm
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/catalog')}
              className="px-6 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold shadow-md shadow-orange-500/25 transition flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <span>Khám phá khóa học mới</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Courses Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
          {displayedCourses.map((course) => {
            const isCompleted = activeTab === 'completed' || course.status === 'completed' || course.progress === 100;

            return (
              <div
                key={course.id}
                className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-orange-500/40 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                {/* Course Header Banner with Thumbnail */}
                <div className="relative h-44 sm:h-48 overflow-hidden bg-slate-950">
                  <img
                    src={course.thumbnail_url}
                    alt={course.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-90 group-hover:opacity-100"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />

                  {/* Provider & Category Badges */}
                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                    <span className="text-[10px] px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-white font-extrabold border border-white/10 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#FF6A00]" />
                      <span>{course.provider || 'NexaLearn'}</span>
                    </span>

                    {isCompleted ? (
                      <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/90 text-white font-black tracking-wide flex items-center gap-1 shadow-sm">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>HOÀN THÀNH 100%</span>
                      </span>
                    ) : (
                      <span className="text-[10px] px-2.5 py-1 rounded-full bg-orange-500/90 text-white font-black tracking-wide flex items-center gap-1 shadow-sm">
                        <Clock className="w-3 h-3" />
                        <span>{course.progress || 0}% TIẾN ĐỘ</span>
                      </span>
                    )}
                  </div>

                  {/* Bottom title overlay */}
                  <div className="absolute bottom-3 left-3.5 right-3.5">
                    <span className="text-[10px] font-bold text-orange-400 tracking-wider uppercase mb-1 block">
                      {course.category}
                    </span>
                    <h3 className="text-base sm:text-lg font-black text-white line-clamp-2 leading-snug drop-shadow-sm group-hover:text-orange-300 transition-colors">
                      {course.title}
                    </h3>
                  </div>
                </div>

                {/* Course Body Content */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Giảng viên: <strong className="text-slate-700 dark:text-slate-200 font-semibold">{course.instructor_name}</strong></span>
                      {course.targetCompletionDate && (
                        <span className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                          <Calendar className="w-3 h-3" />
                          <span>Hạn: {course.targetCompletionDate}</span>
                        </span>
                      )}
                    </div>

                    {/* Progress Bar Component */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#FF6A00]" />
                          <span>Tiến độ học tập</span>
                        </span>
                        <span className="font-extrabold text-[#FF6A00]">
                          {(() => {
                            const total = Number(course.total_lessons || course.totalLessons || (course.modules?.flatMap((m) => m.lessons)?.length) || 1);
                            const completed = Number(course.completed_lessons ?? course.completedLessons ?? 0);
                            return `${completed} / ${total} bài (${course.progress || 0}%)`;
                          })()}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${isCompleted ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 to-[#FF6A00]'
                            }`}
                          style={{ width: `${Math.min(100, course.progress || 0)}%` }}
                        />
                      </div>
                    </div>

                    {/* Next Lesson Callout (For In-Progress) */}
                    {!isCompleted && course.nextLesson && (
                      <div className="p-3 rounded-2xl bg-orange-50/60 dark:bg-orange-950/20 border border-orange-200/80 dark:border-orange-900/40 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF6A00] flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          <span>Bài học tiếp theo</span>
                        </div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {course.nextLesson.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 pt-0.5">
                          <span className="capitalize">{course.nextLesson.type}</span>
                          <span>•</span>
                          <span>{course.nextLesson.duration}</span>
                        </div>
                      </div>
                    )}

                    {/* Certificate Badge Callout (For Completed) */}
                    {isCompleted && course.certificate_code && (
                      <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                          <FileCheck2 className="w-3 h-3" />
                          <span>Chứng chỉ đã cấp</span>
                        </div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Mã: <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">{course.certificate_code}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                    {isCompleted ? (
                      <>
                        <button
                          type="button"
                          onClick={() => navigate('/degrees')}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <Award className="w-4 h-4" />
                          <span>Xem chứng chỉ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              course.learn_url || course.nextLesson?.route ||
                              (course.first_lesson_id
                                ? `/learn/${course.first_lesson_id}`
                                : `/courses/${course.id}`)
                            )
                          }
                          className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                          title="Ôn tập lại bài giảng"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Ôn tập</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              course.learn_url || course.nextLesson?.route ||
                              (course.first_lesson_id
                                ? `/learn/${course.first_lesson_id}`
                                : `/courses/${course.id}`)
                            )
                          }
                          className="flex-1 py-2.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-bold text-xs shadow-md shadow-orange-500/25 transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>Vào học ngay</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/courses/${course.id}`)}
                          className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition flex items-center justify-center gap-1 cursor-pointer"
                          title="Xem chi tiết giáo trình"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Chi tiết</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

