import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import {
  PlayCircle,
  Clock,
  BookOpen,
  Award,
  Sparkles,
  ChevronRight,
  Star,
  Bookmark,
  AlertTriangle,
  GraduationCap,
  Globe,
  Target,
  Play,
  Lock,
  Smartphone,
  X,
  ArrowRight,
  Check,
  ShoppingCart,
  CreditCard,
  Tag,
  CheckCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { coursesApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useTranslation } from '../i18n/I18nContext';
import { calculateStreakAndWeeklyMetrics } from '../utils/streakManager';
import AnimatedFlame from '../components/AnimatedFlame';
import TargetCompletionModal from '../components/TargetCompletionModal';
import ExtensionRequestModal from '../components/ExtensionRequestModal';
import MobileQuickShortcuts from '../components/MobileQuickShortcuts';
import MembershipPlansSection from '../components/MembershipPlansSection';
import {
  Crown,
} from 'lucide-react';

// =========================================================================
// 1. DATA REPOSITORIES: ONLINE DEGREES & PARTNER METADATA
// =========================================================================

// Section 4: Nhận bằng của bạn (Online Degrees)
const DEGREE_PROGRAMS_SHOWCASE = [
  {
    id: 'uiuc-mcs-ds',
    title: 'Master of Computer Science in Data Science (MCS-DS)',
    university: 'University of Illinois Urbana-Champaign',
    universityShort: 'UIUC',
    partnerLogo: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=80&auto=format&fit=crop&q=80',
    thumbnail: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&auto=format&fit=crop&q=80',
    level: "Master's Degree (Thạc sĩ)",
    format: '100% Trực tuyến • Công nhận toàn cầu',
    duration: '12 - 36 Tháng linh hoạt',
    tuition: '$21,440 USD',
    deadline: '15 Tháng 11, 2026',
    route: '/degrees',
    badge: 'Top 5 CS Hoa Kỳ',
  },
  {
    id: 'uc-berkeley-mids',
    title: 'Master of Information and Data Science (MIDS)',
    university: 'UC Berkeley School of Information',
    universityShort: 'UC Berkeley',
    partnerLogo: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=80&auto=format&fit=crop&q=80',
    thumbnail: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&auto=format&fit=crop&q=80',
    level: "Master's Degree (Thạc sĩ)",
    format: 'Trực tuyến kết hợp hội thảo trực tiếp',
    duration: '20 Tháng (Bán thời gian)',
    tuition: '$75,000 USD (Hỗ trợ tài chính)',
    deadline: '01 Tháng 12, 2026',
    route: '/degrees',
    badge: '#1 Data Science',
  },
  {
    id: 'uol-bsc-cs',
    title: 'Bachelor of Science in Computer Science',
    university: 'University of London',
    universityShort: 'UoL',
    partnerLogo: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=80&auto=format&fit=crop&q=80',
    thumbnail: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=600&auto=format&fit=crop&q=80',
    level: "Bachelor's Degree (Cử nhân)",
    format: 'Học tập từ xa linh hoạt',
    duration: '3 - 6 Năm',
    tuition: '£12,500 GBP (~390 triệu VNĐ)',
    deadline: 'Tuyển sinh đợt mới Mùa Thu 2026',
    route: '/degrees',
    badge: 'Chỉ đạo bởi Goldsmiths',
  },
  {
    id: 'uiuc-imsm',
    title: 'Master of Science in Management (iMSM)',
    university: 'University of Illinois Urbana-Champaign',
    universityShort: 'UIUC Gies',
    partnerLogo: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=80&auto=format&fit=crop&q=80',
    thumbnail: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=600&auto=format&fit=crop&q=80',
    level: "Master's Degree (Thạc sĩ)",
    format: '100% Trực tuyến',
    duration: '12 - 24 Tháng',
    tuition: '$11,500 USD (~285 triệu VNĐ)',
    deadline: 'Tuyển sinh mở quanh năm',
    route: '/degrees',
    badge: 'Học phí kinh tế nhất',
  },
];

// Top Global Partner Institutions
const PARTNER_INSTITUTIONS = [
  { name: 'Google', role: 'Đối tác Công nghệ & Chứng chỉ Nghề nghiệp' },
  { name: 'Meta', role: 'Đối tác Đào tạo Kỹ sư Web & Di động' },
  { name: 'IBM', role: 'Đối tác AI & Điện toán Đám mây' },
  { name: 'Stanford University', role: 'Đại học Hàng đầu Thế giới' },
  { name: 'UC Berkeley', role: 'Đại học Nghiên cứu Khoa học Dữ liệu' },
  { name: 'University of Illinois (UIUC)', role: 'Đối tác Cấp bằng Thạc sĩ MCS-DS & iMBA' },
  { name: 'Columbia University', role: 'Đối tác Tài chính & Kỹ thuật Định lượng' },
  { name: 'Johns Hopkins University', role: 'Đại học Y tế & Khoa học Hàng đầu' },
  { name: 'Microsoft', role: 'Đối tác Chứng chỉ Azure & Cloud AI' },
  { name: 'DeepLearning.AI', role: 'Đối tác Đột phá Trí tuệ Nhân tạo' },
  { name: 'University of London', role: 'Đối tác Cấp bằng Cử nhân Quốc tế' },
  { name: 'Amazon Web Services (AWS)', role: 'Đối tác Hạ tầng Đám mây Toàn cầu' },
];

// Supported Global Languages (Chỉ giữ ngôn ngữ bao quát 100% toàn hệ thống)
const SUPPORTED_LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt', region: 'Việt Nam' },
];

export default function UserDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    addToast,
    dailyTasks = [],
    attemptManualToggleGoal,
    targetDaysPerWeek: storeTargetDays = 4,
    daysStudiedThisWeek: storeDaysStudied = 0,
    activityStreak: storeActivityStreak = 0,
    learningStreakDays: storeLearningStreakDays = 0,
    weekStudyHours: storeWeekStudyHours = 0,
    weekLessonsCount: storeWeekLessonsCount = 0,
    recordStudyActivity,
    currentLanguage = 'vi',
    activeCourseTitle,
    cart = [],
    addToCart,
  } = useAppStore();

  const [enrollingId, setEnrollingId] = useState(null);

  // Dynamic real-time streak and week calendar state
  const [streakMetrics, setStreakMetrics] = useState(() =>
    calculateStreakAndWeeklyMetrics(currentLanguage)
  );

  // Recalculate whenever language, dailyTasks, store metrics, or realtime events fire
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const updateMetrics = () => {
      const base = calculateStreakAndWeeklyMetrics(currentLanguage);
      const appState = useAppStore.getState();
      const rawStreak =
        typeof appState.activityStreak === 'object'
          ? appState.activityStreak?.current_streak
          : appState.activityStreak;
      const backendStreak = Number(rawStreak || appState.learningStreakDays || 0) || 0;
      const backendDays = appState.daysStudiedThisWeek || 0;
      const backendHours = appState.weekStudyHours || 0;
      const backendLessons = appState.weekLessonsCount || 0;
      setStreakMetrics({
        ...base,
        streakDays: Math.max(base.streakDays || 0, backendStreak),
        daysStudiedThisWeek: Math.max(base.daysStudiedThisWeek || 0, backendDays),
        weekStudyHours: Math.max(base.weekStudyHours || 0, backendHours),
        weekLessonsCount: Math.max(base.weekLessonsCount || 0, backendLessons),
      });
    };
    updateMetrics();

    const handleRealtime = (e) => {
      const evt = String(e?.detail?.event || e?.detail?.type || '').toUpperCase();
      if (
        [
          'ENROLLMENT_UPDATED',
          'ORDER_PAID',
          'VIP_UPDATED',
          'CERTIFICATE_ISSUED',
          'CATALOG_UPDATED',
          'LESSON_COMPLETED',
          'LESSON_PROGRESS_UPDATED',
          'QUIZ_SUBMITTED',
        ].includes(evt)
      ) {
        useAgentStore.getState().fetchEnrolledCourses();
        useAppStore.getState().fetchEnrolledCourses?.();
        coursesApi
          .getCourses({ limit: 100 })
          .then((res) => {
            const list = Array.isArray(res) ? res : res?.data || [];
            setLiveCatalogCourses(list);
          })
          .catch(() => { });
        if (evt === 'CATALOG_UPDATED') {
          useAgentStore.getState().fetchCourses();
        }
      }
      if (
        ['STREAK_UPDATED', 'ENROLLMENT_UPDATED', 'CERTIFICATE_ISSUED', 'LESSON_COMPLETED', 'QUIZ_SUBMITTED'].includes(
          evt
        )
      ) {
        useAppStore.getState().fetchActivityStreak?.();
        updateMetrics();
      }
      if (['NOTIFICATION', 'CERTIFICATE_ISSUED', 'PROFILE_UPDATED'].includes(evt)) {
        useAppStore.getState().fetchNotifications?.();
      }
    };

    window.addEventListener('nexalearn_study_activity_updated', updateMetrics);
    window.addEventListener('nexalearn:realtime', handleRealtime);
    return () => {
      window.removeEventListener('nexalearn_study_activity_updated', updateMetrics);
      window.removeEventListener('nexalearn:realtime', handleRealtime);
    };
  }, [
    isAuthenticated,
    user,
    currentLanguage,
    dailyTasks,
    storeActivityStreak,
    storeLearningStreakDays,
    storeDaysStudied,
    storeWeekStudyHours,
    storeWeekLessonsCount,
  ]);

  const dynamicAgentCourses = useAgentStore((state) => state.courses) || [];
  const dynamicEnrolledCourses = useAgentStore((state) => state.enrolledCourses) || [];
  const storeEnrolledCourses = useAppStore((state) => state.enrolledCourses) || [];
  const [liveCatalogCourses, setLiveCatalogCourses] = useState([]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    useAgentStore.getState().fetchCourses();
    useAgentStore.getState().fetchEnrolledCourses();
    useAppStore.getState().fetchEnrolledCourses?.();
    useAppStore.getState().fetchActivityStreak?.();
    useAppStore.getState().fetchNotifications?.();
    coursesApi
      .getCourses({ limit: 100 })
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        setLiveCatalogCourses(list);
      })
      .catch(() => { });
  }, [isAuthenticated, user?.id]);

  const liveCourseCards = useMemo(() => {
    const source = liveCatalogCourses.length > 0 ? liveCatalogCourses : dynamicAgentCourses;
    return source.map((c) => {
      const thumb =
        c.thumbnail_url ||
        c.thumbnail ||
        'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&auto=format&fit=crop&q=80';
      const priceValue = Number(c.price ?? 0) || 0;
      const originalPriceValue = Number(c.original_price ?? 0) || 0;
      const isFreeCourse = Boolean(c.is_free) || priceValue <= 0;

      return {
        id: c.id,
        title: c.title,
        partner: c.partner || c.instructor_name || 'NexaLearn Academy',
        instructor_name: c.instructor_name || c.partner || 'NexaLearn Academy',
        thumbnail: thumb,
        thumbnail_url: thumb,
        type: c.category || 'Khóa học',
        rating: c.rating ?? null,
        reviews: c.enrolled_count ? `${c.enrolled_count} học viên` : null,
        enrolled_count: Number(c.enrolled_count ?? c.enrollment_count ?? 0) || 0,
        enrollment_count: Number(c.enrollment_count ?? c.enrolled_count ?? 0) || 0,
        level: c.level || 'Tất cả cấp độ',
        duration: c.duration || (c.duration_hours ? `${c.duration_hours} giờ học` : null),
        duration_hours: c.duration_hours || 0,
        category: c.category || '',
        route: `/courses/${c.id}`,
        first_lesson_id: c.first_lesson_id,
        is_enrolled: Boolean(c.is_enrolled),
        progress: c.progress || 0,
        description: c.description || '',
        price: priceValue,
        original_price: originalPriceValue,
        is_free: isFreeCourse,
        vip_unlocked: Boolean(c.vip_unlocked),
        is_ai_course: Boolean(c.is_ai_course),
        token_cost_per_query: Number(c.token_cost_per_query ?? 0) || 0,
      };
    });
  }, [liveCatalogCourses, dynamicAgentCourses]);

  // Danh sách các khóa học trả phí đang mở bán trên hệ thống
  const paidCourses = useMemo(() => {
    return liveCourseCards
      .filter((c) => !c.is_free && Number(c.price || 0) > 0)
      .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
  }, [liveCourseCards]);

  const CATEGORY_ACCENT_STYLES = [
    'text-[#FF6A00] dark:text-orange-400',
    'text-emerald-600 dark:text-emerald-400',
    'text-sky-600 dark:text-sky-400',
    'text-violet-600 dark:text-violet-400',
    'text-amber-600 dark:text-amber-400',
    'text-rose-600 dark:text-rose-400',
    'text-teal-600 dark:text-teal-400',
  ];

  // Gom nhóm khóa học CHÍNH XÁC theo ngành (category) thực tế trong MySQL.
  // Khi tạo khóa học có ngành mới, tự động sinh thêm tab & mục ngành mới — không bao giờ nhét sai ngành.
  const groupedCategorySections = useMemo(() => {
    const map = new Map();
    for (const course of liveCourseCards) {
      const rawCat = String(course.category || '').trim() || 'Chưa phân loại';
      const key = rawCat.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: `cat:${key}`,
          name: rawCat,
          courses: [],
          latestId: 0,
        });
      }
      const bucket = map.get(key);
      bucket.courses.push(course);
      const numericId = Number(course.id) || 0;
      if (numericId > bucket.latestId) {
        bucket.latestId = numericId;
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.courses.length - a.courses.length || b.latestId - a.latestId)
      .map((group, idx) => ({
        ...group,
        accentClass: CATEGORY_ACCENT_STYLES[idx % CATEGORY_ACCENT_STYLES.length],
      }));
  }, [liveCourseCards]);

  const newestCourses = useMemo(() => {
    return [...liveCourseCards]
      .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))
      .slice(0, 8);
  }, [liveCourseCards]);

  const navigateToCategory = (categoryName) => {
    const store = useAppStore.getState();
    store.setSelectedCategory?.(categoryName || 'Tất Cả');
    store.setSearchQuery?.('');
    navigate('/catalog');
  };

  const activeEnrolledList = useMemo(() => {
    const list =
      dynamicEnrolledCourses.length > 0
        ? dynamicEnrolledCourses
        : storeEnrolledCourses.length > 0
          ? storeEnrolledCourses
          : liveCourseCards.filter((c) => Boolean(c.is_enrolled));
    return (list || []).filter((c) => Boolean(c?.is_enrolled || c?.isRegistered));
  }, [dynamicEnrolledCourses, storeEnrolledCourses, liveCourseCards]);

  const resumeCourse = activeEnrolledList?.[0] || null;
  const resumeRoute = resumeCourse
    ? resumeCourse.first_lesson_id
      ? `/learn/${resumeCourse.first_lesson_id}`
      : resumeCourse.nextLesson?.route || `/courses/${resumeCourse.id}`
    : '/catalog';

  // Chỉ khi học viên có khóa học đang học thật sự thì mới tính streak/lịch sử học tập
  const hasEnrolledCourses = Boolean(activeEnrolledList && activeEnrolledList.length > 0);
  const effectiveStreakDays = hasEnrolledCourses ? (streakMetrics?.streakDays || 0) : 0;
  const effectiveDaysStudied = hasEnrolledCourses ? (streakMetrics?.daysStudiedThisWeek || 0) : 0;
  const effectiveHours = hasEnrolledCourses ? (streakMetrics?.weekStudyHours || 0) : 0;
  const effectiveLessons = hasEnrolledCourses ? (streakMetrics?.weekLessonsCount || 0) : 0;
  const effectiveCalendarDays = useMemo(() => {
    if (!streakMetrics?.calendarDays) return [];
    if (!hasEnrolledCourses) {
      return streakMetrics.calendarDays.map((d) => ({ ...d, completed: false }));
    }
    return streakMetrics.calendarDays;
  }, [hasEnrolledCourses, streakMetrics?.calendarDays]);

  // Personalized Learner Name
  const learnerName = user?.full_name || user?.username || 'Học viên';

  // Real-Time Derived Completed Count from Store
  const completedCount = useMemo(() => {
    return (dailyTasks || []).filter((i) => i.completed).length;
  }, [dailyTasks]);

  // Goal Edit Modal State (Target Completion Date Modal)
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [priorityProgram, setPriorityProgram] = useState('');
  const [targetHoursPerWeek, setTargetHoursPerWeek] = useState(5);
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(4);
  const [goalDeadline, setGoalDeadline] = useState('');
  const [studyDays, setStudyDays] = useState(['mon', 'wed', 'fri', 'sun']);

  // Format date helper for banner & current status
  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return 'Chưa đặt hạn chót';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('vi-VN', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  // Language Modal State
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState('vi');

  // Bookmarked Course IDs
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());

  // Hydrate learning goals & bookmarks from user.student_profile (reset cleanly on account switch)
  useEffect(() => {
    const goalsJson =
      user?.student_profile?.learning_goals_json || user?.learning_goals_json || null;
    if (goalsJson && typeof goalsJson === 'object' && !Array.isArray(goalsJson)) {
      setGoalDeadline(goalsJson.goalDeadline ?? goalsJson.targetDate ?? '');
      setTargetHoursPerWeek(Number(goalsJson.targetHoursPerWeek) || 5);
      setTargetDaysPerWeek(Number(goalsJson.targetDaysPerWeek) || 4);
      setStudyDays(
        Array.isArray(goalsJson.studyDays) && goalsJson.studyDays.length > 0
          ? goalsJson.studyDays
          : ['mon', 'wed', 'fri', 'sun']
      );
      setPriorityProgram(goalsJson.priorityProgram || '');
    } else {
      setGoalDeadline('');
      setPriorityProgram('');
      setTargetDaysPerWeek(4);
      setStudyDays(['mon', 'wed', 'fri', 'sun']);
    }

    const bookmarksJson = user?.student_profile?.bookmarks_json || user?.bookmarks_json || null;
    if (Array.isArray(bookmarksJson)) {
      setBookmarkedIds(new Set(bookmarksJson));
    } else {
      setBookmarkedIds(new Set());
    }
  }, [user]);

  // Overdue status derived honestly from user-set goalDeadline
  const isOverdueActive = Boolean(goalDeadline && new Date(goalDeadline) < new Date());

  // Quick navigation filter tab
  const [activeTab, setActiveTab] = useState('all');

  // Sửa/Xem mục tiêu học tập chính thức
  const handleOpenGoalPlan = () => {
    setIsGoalModalOpen(true);
  };

  // User role & permission verification (case-insensitive)
  const isInstructorOrAdmin = ['ADMIN', 'INSTRUCTOR'].includes(
    String(user?.role || '').toUpperCase()
  );
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
  const [extensionStatus, setExtensionStatus] = useState(null); // null | 'pending' | 'approved'

  // Submit Extension Request Handler (For Students)
  const handleSendExtensionRequest = (data) => {
    setExtensionStatus('pending');
    setIsExtensionModalOpen(false);
    addToast({
      type: 'success',
      title: 'Đã gửi đơn xin gia hạn thành công! 📝',
      message: `Đơn xin gia hạn thêm ${data.extensionDays} ngày cho khóa "${priorityProgram}" đã được gửi tới Giảng viên phụ trách xem xét và phê duyệt.`,
      duration: 5000,
    });
  };

  // Save Goal Changes from TargetCompletionModal & persist to backend preferences
  const handleSaveGoal = async ({ priorityProgram: newProgram, targetDate: newDate, selectedDays: newDays }) => {
    const nextProgram = newProgram !== undefined ? newProgram : priorityProgram;
    const nextDeadline = newDate !== undefined ? newDate : goalDeadline;
    const nextStudyDays = Array.isArray(newDays) && newDays.length > 0 ? newDays : studyDays;
    const nextTargetDays = nextStudyDays.length || targetDaysPerWeek;

    if (newProgram !== undefined) setPriorityProgram(nextProgram);
    if (newDate !== undefined) setGoalDeadline(nextDeadline);
    if (newDays) {
      setStudyDays(nextStudyDays);
      setTargetDaysPerWeek(nextTargetDays);
    }
    setIsGoalModalOpen(false);

    try {
      await useAppStore.getState().updatePreferences({
        learning_goals_json: {
          priorityProgram: nextProgram,
          goalDeadline: nextDeadline,
          targetHoursPerWeek,
          targetDaysPerWeek: nextTargetDays,
          studyDays: nextStudyDays,
        },
      });
    } catch {
      // Local state remains updated; toast below notifies save
    }

    addToast({
      type: 'success',
      title: 'Mục tiêu học tập đã cập nhật',
      message: `Đã thiết lập ưu tiên: "${nextProgram}". Hạn chót mới: ${formatDisplayDate(nextDeadline)} (${nextStudyDays.length} ngày học/tuần).`,
      duration: 3500,
    });
  };

  // Toggle Bookmark & persist to backend preferences
  const toggleBookmark = async (courseId, title) => {
    const next = new Set(bookmarkedIds);
    const removed = next.has(courseId);
    if (removed) {
      next.delete(courseId);
      addToast({
        type: 'info',
        title: 'Đã bỏ lưu khóa học',
        message: `Đã xóa "${title}" khỏi danh sách lưu trữ.`,
        duration: 2000,
      });
    } else {
      next.add(courseId);
      addToast({
        type: 'success',
        title: 'Đã lưu khóa học',
        message: `Đã thêm "${title}" vào danh sách yêu thích của bạn.`,
        duration: 2000,
      });
    }
    setBookmarkedIds(next);

    try {
      await useAppStore.getState().updatePreferences({
        bookmarks_json: Array.from(next),
      });
    } catch {
      // Keep UI responsive even if offline
    }
  };

  // Thêm khóa học vào giỏ hàng
  const handleAddToCart = (e, course) => {
    e.stopPropagation();
    addToCart?.(course);
  };

  // Vào học tiếp nếu đã sở hữu khóa học
  const handleContinueLearning = (e, course) => {
    e.stopPropagation();
    const targetLesson = course.first_lesson_id;
    navigate(targetLesson ? `/learn/${targetLesson}` : `/courses/${course.id}`);
  };

  // Đăng ký miễn phí hoặc chuyển sang Checkout thanh toán VietQR / Ví
  const handleEnrollOrCheckout = async (e, course) => {
    e.stopPropagation();

    if (!course.is_free && !course.vip_unlocked && Number(course.price || 0) > 0) {
      addToCart?.(course);
      navigate('/checkout', {
        state: {
          course: {
            id: course.id,
            title: course.title,
            partner: course.partner || course.instructor_name || 'NexaLearn Academy',
            thumbnail_url: course.thumbnail_url || course.thumbnail,
            price: course.price,
            amount: course.price,
            original_price: course.original_price ?? 0,
            is_ai_course: Boolean(course.is_ai_course),
            token_cost: course.token_cost_per_query ?? 0,
            enrollmentCount: (course.enrollment_count ?? 0).toLocaleString('vi-VN'),
          },
        },
      });
      return;
    }

    setEnrollingId(course.id);
    try {
      await coursesApi.enroll(course.id);
      addToast({
        type: 'success',
        title: 'Đăng Ký Miễn Phí Thành Công',
        message: `Đã ghi danh thành công vào khóa học "${course.title}".`,
      });
      const res = await coursesApi.getCourses({ limit: 100 });
      const list = Array.isArray(res) ? res : res?.data || [];
      setLiveCatalogCourses(list);
      useAgentStore.getState().fetchCourses();
      useAgentStore.getState().fetchEnrolledCourses();
      useAppStore.getState().fetchEnrolledCourses?.();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể ghi danh khóa học',
        message: parseFastAPIError(err),
      });
    } finally {
      setEnrollingId(null);
    }
  };

  // Khách (chưa đăng nhập) tuyệt đối không hiển thị UserDashboardPage, chuyển hướng về /catalog
  if (!isAuthenticated || !user) {
    return <Navigate to="/catalog" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">

      {/* =========================================================================
          TOP BANNER: WELCOME, OVERDUE NOTICE & RESUME LEARNING (SECTION A)
          ========================================================================= */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-4 sm:space-y-0">

          {/* Mobile App Quick-Shortcuts Strip (< md) */}
          <MobileQuickShortcuts />

          {/* 1. Dynamic Greeting & Goal Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 mb-5 sm:mb-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-400 border border-blue-200 dark:border-blue-900 mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Không gian Học tập Cá nhân hóa • Chuẩn NexaLearn V9</span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {t('welcomeBack')},{' '}
                <span className="text-[#FF6A00] dark:text-blue-400">{learnerName}</span>
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Lộ trình:{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {resumeCourse
                    ? (priorityProgram || resumeCourse?.title || 'Chưa chọn lộ trình ưu tiên')
                    : 'Khám phá các khóa học để bắt đầu lộ trình của bạn'}
                </span>
              </p>
            </div>

            {/* Quick Action Buttons with Live Animated Streak Flame */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-extrabold text-orange-600 dark:text-orange-400 bg-orange-50/90 dark:bg-orange-950/80 border border-orange-300 dark:border-orange-800/80 rounded-xl shadow-xs select-none whitespace-nowrap">
                <AnimatedFlame size="xs" showSparks={true} />
                <span className="whitespace-nowrap">
                  {effectiveStreakDays > 0
                    ? `${effectiveStreakDays} ${t('streakDaysSuffix', 'ngày liên tiếp')}`
                    : t('startStreakToday', 'Bắt đầu chuỗi hôm nay')}
                </span>
              </div>

              <button
                type="button"
                onClick={handleOpenGoalPlan}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition shadow-xs cursor-pointer select-none whitespace-nowrap"
                title="Xem chi tiết lộ trình mục tiêu học tập và quy chế đào tạo"
              >
                <Target className="w-4 h-4 text-[#FF6A00] dark:text-blue-400 shrink-0" />
                <span className="whitespace-nowrap">Kế hoạch học tập</span>
              </button>
            </div>
          </div>

          {/* 2. Overdue Warning & Encouragement Notification Pill */}
          {isOverdueActive && resumeCourse && (
            <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                      Chậm tiến độ tính đến {formatDisplayDate(goalDeadline)}
                    </h4>
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/80 text-orange-800 dark:text-orange-300 font-bold border border-orange-300 dark:border-orange-700 flex items-center gap-1">
                      <span>💪 Nhắc nhở khích lệ</span>
                    </span>
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                    Đừng nản lòng bạn nhé! Chậm tiến độ là điều rất bình thường trong quá trình học tập. Hãy dành ra 15 – 30 phút hôm nay để hoàn thành bài giảng tiếp theo. Từng bước tiến nhỏ mỗi ngày sẽ giúp bạn nhanh chóng bắt kịp tiến độ và đạt được chứng chỉ mong muốn!
                  </p>
                </div>
              </div>

              {/* Action Buttons: Chỉ giữ nút Vào học bù / Tiếp tục học để khích lệ */}
              <div className="flex flex-wrap items-center gap-2 self-end md:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => navigate(resumeRoute)}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-[#F97316] hover:from-orange-600 hover:to-[#EA580C] rounded-xl transition flex items-center gap-1.5 shadow-md shadow-orange-500/25 cursor-pointer active:scale-95"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Vào học để bắt kịp tiến độ ngay</span>
                </button>
              </div>
            </div>
          )}

          {/* 3. Main Resume Learning Card + Right Sidebar (Goals & Streak) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* Left: Active Course Resume Card or Empty-State Hero Banner (8 cols) */}
            <div className="lg:col-span-8 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white rounded-2xl p-4 sm:p-7 shadow-xl relative overflow-hidden flex flex-col justify-between">
              {/* Subtle background glow */}
              <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-10 -left-10 w-60 h-60 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

              {!resumeCourse ? (
                <div className="relative z-10 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center gap-2.5 mb-3 sm:mb-4">
                      <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-wider rounded-md bg-white/10 text-blue-200 border border-white/10 flex items-center gap-1.5">
                        <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-[#FF6A00]" />
                        <span>HÀNH TRÌNH HỌC TẬP • BẮT ĐẦU NGAY</span>
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white mb-2 sm:mb-3">
                      Chào mừng bạn đến với NexaLearn!
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl mb-3 sm:mb-6">
                      Bạn hiện chưa đăng ký khóa học nào. Hãy khám phá thư viện khóa học công nghệ chuẩn quốc tế và đăng ký môn học yêu thích để hệ thống lập lộ trình học tập, theo dõi tiến độ và tự động cấp chứng chỉ khi hoàn thành.
                    </p>

                    {/* Quick Stats */}
                    <div className="inline-flex flex-wrap items-center gap-2.5 sm:gap-3 p-2.5 sm:px-4 sm:py-2.5 rounded-xl bg-white/5 border border-white/10 mb-3 sm:mb-6 text-xs sm:text-sm text-slate-300 font-semibold">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400" />
                        <span>0 Khóa học đã đăng ký</span>
                      </div>
                      <span className="text-slate-500">•</span>
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                        <span>0 Giờ tích lũy</span>
                      </div>
                      <span className="text-slate-500">•</span>
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                        <span>0 Chứng chỉ</span>
                      </div>
                    </div>
                  </div>

                  {/* Empty State CTAs */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1 sm:pt-2">
                    <button
                      type="button"
                      onClick={() => navigate('/catalog')}
                      className="px-5 sm:px-6 py-2.5 sm:py-3.5 text-xs sm:text-sm font-extrabold text-white bg-[#FF6A00] hover:bg-[#EA580C] active:scale-98 rounded-xl transition flex items-center justify-center gap-2 shadow-lg shadow-orange-950/40 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 fill-white text-[#FF6A00]" />
                      <span>Khám phá danh mục khóa học ngay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/degrees')}
                      className="px-4 sm:px-5 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                      title="Xem các chương trình văn bằng Đại học quốc tế"
                    >
                      <GraduationCap className="w-4 h-4 text-blue-300" />
                      <span>Xem văn bằng Đại học</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative z-10 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-3 sm:mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-wider rounded-md bg-white/10 text-blue-200 border border-white/10">
                          {resumeCourse?.category || resumeCourse?.partner || 'NEXALEARN CURRICULUM'}
                        </span>
                        <span className="text-xs text-slate-300 font-medium hidden sm:inline">
                          {activeEnrolledList.length} khóa học đang theo học
                        </span>
                      </div>
                      <span className="text-[11px] sm:text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                        Đang theo học
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white mb-1.5 sm:mb-2">
                      {resumeCourse?.title || 'Khám phá lộ trình học tập công nghệ tại NexaLearn'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 line-clamp-2 max-w-2xl mb-3 sm:mb-6">
                      {resumeCourse?.description ||
                        'Chọn khóa học từ danh mục thực tế để bắt đầu theo dõi tiến độ bài giảng, thực hành phòng lab và tích lũy chứng chỉ.'}
                    </p>

                    {/* Course Progress Bar */}
                    <div className="mb-3 sm:mb-6 bg-white/10 backdrop-blur-xs p-3 sm:p-4 rounded-xl border border-white/10">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="text-slate-300 font-medium">Tiến độ khóa học</span>
                        <span className="font-extrabold text-blue-300">
                          {Math.round(Number(resumeCourse?.progress || 0))}% hoàn thành
                        </span>
                      </div>
                      <div className="w-full h-2.5 sm:h-3 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 rounded-full transition-all duration-700 shadow-xs"
                          style={{ width: `${Math.min(100, Math.round(Number(resumeCourse?.progress || 0)))}%` }}
                        />
                      </div>
                      <div className="mt-2 text-[10px] sm:text-[11px] text-slate-400 flex items-center justify-between">
                        <span>Giảng viên: {resumeCourse?.instructor_name || resumeCourse?.partner || 'NexaLearn Faculty'}</span>
                        <span>{resumeCourse?.level || 'All Levels'}</span>
                      </div>
                    </div>

                    {/* Next Lesson Preview Box */}
                    <div className="bg-white/5 border border-white/10 rounded-xl p-3 sm:p-4 mb-3 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                      <div className="flex items-start gap-2.5 sm:gap-3">
                        <div className="p-2 sm:p-2.5 rounded-lg bg-blue-600/30 text-blue-300 shrink-0 mt-0.5">
                          <PlayCircle className="w-4 h-4 sm:w-5 sm:h-5 text-blue-300" />
                        </div>
                        <div>
                          <div className="text-[10px] sm:text-[11px] font-semibold text-blue-300 uppercase tracking-wider">
                            Bước học tiếp theo
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                            {resumeCourse?.nextLesson?.title || resumeCourse?.title || 'Xem danh mục khóa học'}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Video & Bài tập thực hành</span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {resumeCourse?.estimated_time || '15 phút'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1 sm:pt-2">
                    <button
                      onClick={() => navigate(resumeRoute)}
                      className="px-5 sm:px-6 py-2.5 sm:py-3.5 text-xs sm:text-sm font-extrabold text-white bg-[#FF6A00] hover:bg-[#EA580C] active:scale-98 rounded-xl transition flex items-center justify-center gap-2 shadow-lg shadow-blue-900/50 cursor-pointer"
                    >
                      <PlayCircle className="w-4 h-4 sm:w-5 sm:h-5 fill-white text-[#FF6A00]" />
                      <span>{activeEnrolledList.length > 0 ? 'Tiếp tục học tập' : 'Xem khóa học ngay'}</span>
                    </button>
                    <button
                      onClick={() => navigate('/my-courses')}
                      className="px-4 sm:px-5 py-2.5 sm:py-3.5 text-xs sm:text-sm font-bold text-slate-200 hover:text-white bg-white/10 hover:bg-white/15 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                      title="Xem tất cả các khóa học bạn đã đăng ký sở hữu"
                    >
                      <BookOpen className="w-4 h-4 text-[#FF6A00]" />
                      <span>Khóa học của tôi</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Goals & Learning Streak Sidebar (4 cols) */}
            <div className="lg:col-span-4 flex flex-col gap-4 sm:gap-6">

              {/* Card 1: {t('learningGoal')} - Real-Time Dynamic & Read-Only Checkboxes */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('learningGoal')}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border transition-colors ${completedCount === dailyTasks.length && dailyTasks.length > 0
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                      : 'text-[#FF6A00] dark:text-blue-400 bg-orange-50 dark:bg-orange-950/60 border-orange-200 dark:border-orange-900'
                      }`}
                  >
                    {completedCount}/{dailyTasks.length} hoàn thành
                  </span>
                </div>

                {dailyTasks.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 text-center my-2">
                    <Target className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-2 opacity-60" />
                    <p className="text-xs text-slate-600 dark:text-slate-300 mb-3 leading-relaxed">
                      Chưa có mục tiêu học tập hôm nay. Đăng ký khóa học để hệ thống tự động lập lịch và giao bài học mỗi ngày.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/catalog')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#FF6A00] hover:bg-[#EA580C] rounded-lg transition shadow-xs cursor-pointer active:scale-95"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Chọn khóa học</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
                      {completedCount === dailyTasks.length && dailyTasks.length > 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> Xuất sắc! Bạn đã hoàn thành 100% mục tiêu hôm nay.
                        </span>
                      ) : (
                        <>
                          Hoàn thành các bài học tiếp theo trong lộ trình <strong>{activeCourseTitle ? (typeof activeCourseTitle === 'object' ? t(activeCourseTitle) : activeCourseTitle.split(':')[0]) : (resumeCourse?.title || 'khóa học hiện tại')}</strong> để hệ thống tự động ghi nhận ({completedCount}/{dailyTasks.length}).
                        </>
                      )}
                    </p>

                    {/* Dynamic Task List (Click-to-Learn & Read-Only Protected Checkboxes) */}
                    <div className="space-y-2">
                      {dailyTasks.map((item) => {
                        const isVideo = item.type === 'video';
                        const isReading = item.type === 'reading';

                        return (
                          <div
                            key={item.id}
                            onClick={() => navigate(item.route || resumeRoute)}
                            className={`group p-2.5 sm:p-3 rounded-xl border text-xs cursor-pointer select-none transition-all duration-200 flex items-start gap-2.5 relative ${item.completed
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200'
                              : 'bg-slate-50/90 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 hover:border-orange-400 dark:hover:border-blue-500 hover:shadow-md hover:-translate-y-0.5'
                              }`}
                            title={
                              item.completed
                                ? 'Đã hoàn thành bài học thực tế'
                                : 'Bấm để vào không gian học và hệ thống sẽ tự động cập nhật tiến độ'
                            }
                          >
                            {/* Status Indicator (Read-only Circle with Lock/Checkmark) */}
                            <div
                              className="mt-0.5 shrink-0"
                              onClick={(e) => {
                                if (!item.completed) {
                                  e.stopPropagation();
                                  attemptManualToggleGoal();
                                }
                              }}
                            >
                              {item.completed ? (
                                <div className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </div>
                              ) : (
                                <div
                                  className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 flex items-center justify-center group-hover:border-orange-400 dark:group-hover:border-blue-400 transition"
                                  title="Tiến độ tự động ghi nhận khi bạn học thật"
                                >
                                  <Lock className="w-2 h-2 text-slate-400 dark:text-slate-500" />
                                </div>
                              )}
                            </div>

                            {/* Task Content */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <span
                                  className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded ${isVideo
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                                    : isReading
                                      ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    }`}
                                >
                                  {isVideo ? 'Video' : isReading ? 'Tài liệu' : 'Bài thi'}
                                </span>
                                <span className="text-[10px] text-slate-400 font-medium">
                                  {item.durationText}
                                </span>
                              </div>

                              <span
                                className={`leading-snug block font-medium ${item.completed ? 'line-through opacity-75' : ''
                                  }`}
                              >
                                {item.title}
                              </span>
                            </div>

                            {/* Action Badge */}
                            <div className="shrink-0 self-center">
                              {item.completed ? (
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                                  Đã học ✓
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-[#FF6A00] dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                                  Vào học →
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Footer Weekly Progress & Mini Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {t('weeklyGoal', 'Mục tiêu tuần:')} <strong>{storeTargetDays || 4} {t('daysUnit', 'ngày')}</strong>
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {t('studiedDaysCount', 'Đã học')} {effectiveDaysStudied} {t('daysUnit', 'ngày')} ({Math.min(100, Math.round((effectiveDaysStudied / (storeTargetDays || 4)) * 100))}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-500 dark:from-blue-600 dark:to-cyan-500 rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((effectiveDaysStudied / (storeTargetDays || 4)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Chuỗi học tập (Streak & Weekly Progress) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-xs relative overflow-hidden">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <AnimatedFlame size="sm" showSparks={true} />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t('learningStreak', 'Chuỗi học tập (Streak)')}
                    </h3>
                  </div>
                  <span className="text-xs font-extrabold text-orange-600 dark:text-orange-400 bg-orange-50/90 dark:bg-orange-950/80 px-2.5 py-1 rounded-full border border-orange-300 dark:border-orange-800/80 shadow-xs flex items-center gap-1.5 backdrop-blur-xs">
                    <AnimatedFlame size="xs" showSparks={false} />
                    <span>
                      {effectiveStreakDays > 0
                        ? `${effectiveStreakDays} ${t('streakDaysSuffix', 'ngày liên tiếp')}`
                        : t('startStreakToday', 'Bắt đầu chuỗi hôm nay')}
                    </span>
                  </span>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  {t('streakDesc', 'Học mỗi ngày tối thiểu 15 phút để duy trì phong độ và nhận huy hiệu kỷ lục!')}
                </p>

                {/* 7-Day Visual Calendar Chart (100% Dynamic Date Math with Animated Flames) */}
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {effectiveCalendarDays.map((item, idx) => {
                    const isCompleted = item.completed;
                    const isToday = item.isToday;

                    return (
                      <div key={item.dateStr || idx} className="flex flex-col items-center">
                        <span
                          className={`text-[10px] font-semibold mb-1 ${isToday
                            ? 'text-orange-500 dark:text-orange-400 font-black'
                            : 'text-slate-400'
                            }`}
                        >
                          {item.shortLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isCompleted && recordStudyActivity) {
                              recordStudyActivity({
                                type: 'task',
                                title: `Hoàn thành mục tiêu học tập ${item.fullLabel}`,
                                minutes: 15,
                              });
                            }
                          }}
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all relative overflow-visible ${isCompleted
                            ? 'bg-gradient-to-br from-amber-500/20 via-orange-500/20 to-red-500/20 border-2 border-orange-500/80 shadow-md shadow-orange-500/25 scale-105'
                            : isToday
                              ? 'border-2 border-orange-500 text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/60 ring-4 ring-orange-500/20 animate-pulse cursor-pointer hover:scale-110'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700'
                            }`}
                          title={`${item.fullLabel} (${item.dateStr})${isCompleted
                            ? ' - Đã học đạt mục tiêu 🔥'
                            : isToday
                              ? ' - Hôm nay (Bấm để thắp sáng ngọn lửa 🔥)'
                              : ''
                            }`}
                        >
                          {isCompleted ? (
                            <AnimatedFlame size="xs" showSparks={true} />
                          ) : isToday ? (
                            <div className="relative flex items-center justify-center">
                              <AnimatedFlame size="xs" showSparks={true} className="opacity-90 scale-95" />
                              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                              </span>
                            </div>
                          ) : (
                            ''
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>{t('totalTimeThisWeek', 'Tổng thời gian tuần này:')}</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {effectiveHours} {t('hoursUnit', 'giờ')} • {effectiveLessons} {t('lessonsUnit', 'bài')}
                  </span>
                </div>

                {/* Nút học nhanh / Điểm danh học tập hôm nay để thắp sáng lửa động */}
                {!streakMetrics.isStudiedToday ? (
                  <button
                    type="button"
                    onClick={() =>
                      recordStudyActivity &&
                      recordStudyActivity({
                        type: 'task',
                        title: 'Hoàn thành bài tập ngày',
                        minutes: 15,
                      })
                    }
                    className="mt-3.5 w-full py-2 px-3.5 rounded-xl bg-gradient-to-r from-orange-500/10 via-amber-500/15 to-orange-500/10 hover:from-orange-500/20 hover:to-amber-500/25 text-[#FF6A00] dark:text-orange-400 text-xs font-bold border border-orange-400/40 flex items-center justify-center gap-2 transition cursor-pointer active:scale-98 shadow-xs"
                  >
                    <AnimatedFlame size="xs" showSparks={true} />
                    <span>{t('checkinStudyAction', 'Học 15 phút hôm nay')}</span>
                  </button>
                ) : (
                  <div className="mt-3.5 w-full py-2 px-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 shadow-xs">
                    <AnimatedFlame size="xs" showSparks={true} />
                    <span>{t('todayStudiedBadge', 'Đã duy trì ngọn lửa hôm nay 🔥')}</span>
                  </div>
                )}
              </div>

            </div>

          </div>

        </div>
      </section>

      {/* =========================================================================
          NAVIGATION TABS & CATEGORY QUICK FILTERS (ĐỘNG 100% THEO NGÀNH TRONG CSDL)
          ========================================================================= */}
      <section className="border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md sticky top-14 sm:top-16 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto py-2.5 sm:py-3 no-scrollbar text-xs font-bold">
            {[
              { id: 'all', label: 'Tất cả ngành học' },
              { id: 'plans', label: 'Gói VIP & Combo' },
              ...(paidCourses.length > 0
                ? [{ id: 'paid', label: `Khóa học đang bán (${paidCourses.length})` }]
                : []),
              ...groupedCategorySections.map((group) => ({
                id: group.id,
                label: `${group.name} (${group.courses.length})`,
              })),
              { id: 'degrees', label: 'Bằng cấp Đại học' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 sm:px-4 py-2 rounded-xl whitespace-nowrap shrink-0 transition cursor-pointer ${activeTab === tab.id
                  ? 'bg-[#FF6A00] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          DYNAMIC CONTENT SECTIONS BY REAL COURSE CATEGORIES (SECTION B)
          ========================================================================= */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-10 sm:space-y-16">

        {/* -------------------------------------------------------------------
            GÓI HỘI VIÊN VIP (THÁNG/NĂM) & COMBO TIẾT KIỆM
            ------------------------------------------------------------------- */}
        {(activeTab === 'all' || activeTab === 'plans') && (
          <MembershipPlansSection />
        )}

        {/* -------------------------------------------------------------------
            ROW 0: KHÓA HỌC ĐANG MỞ BÁN (TRẢ PHÍ PRO / THANH TOÁN VIETQR & VÍ)
            ------------------------------------------------------------------- */}
        {(activeTab === 'all' || activeTab === 'paid') && paidCourses.length > 0 && (
          <section id="paid-courses-showcase" className="space-y-3.5 sm:space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold text-[#FF6A00] dark:text-orange-400 uppercase tracking-wider mb-1">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Cửa hàng khóa học • {paidCourses.length} khóa học đang mở bán</span>
                </div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                  Khóa học Pro đang mở bán
                </h2>
                <p className="hidden sm:block text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Sở hữu trọn đời các khóa học chuyên sâu, cấp chứng chỉ và kích hoạt tự động qua Ví học viên hoặc VietQR SePay.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/checkout')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 border border-orange-300 dark:border-orange-800 text-xs font-extrabold text-[#FF6A00] hover:bg-orange-100 transition cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Thanh toán ({cart.length})</span>
                  </button>
                )}
                {activeTab === 'all' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('paid')}
                    className="text-xs font-bold text-[#FF6A00] dark:text-orange-400 hover:underline flex items-center gap-0.5 whitespace-nowrap cursor-pointer"
                  >
                    <span>Xem tất cả ({paidCourses.length})</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none gap-3 sm:gap-6 no-scrollbar pb-2 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4">
              {paidCourses.map((course) => (
                <div key={`paid-${course.id}`} className="w-[245px] shrink-0 snap-start sm:w-auto sm:shrink flex">
                  <div className="w-full flex flex-col">
                    <CourseCard
                      course={course}
                      isBookmarked={bookmarkedIds.has(course.id)}
                      isInCart={cart?.some((item) => String(item.id) === String(course.id))}
                      isEnrolling={enrollingId === course.id}
                      onToggleBookmark={() => toggleBookmark(course.id, course.title)}
                      onSelect={() => navigate(course.route)}
                      onAddToCart={(e) => handleAddToCart(e, course)}
                      onEnrollOrCheckout={(e) => handleEnrollOrCheckout(e, course)}
                      onContinueLearning={(e) => handleContinueLearning(e, course)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* -------------------------------------------------------------------
            ROW 1: KHÓA HỌC MỚI NHẤT & NỔI BẬT (TẤT CẢ NGÀNH)
            ------------------------------------------------------------------- */}
        {activeTab === 'all' && newestCourses.length > 0 && (
          <section className="space-y-3.5 sm:space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-bold text-[#FF6A00] dark:text-orange-400 uppercase tracking-wider mb-0.5 sm:mb-1">
                  {hasEnrolledCourses ? 'Dựa trên lộ trình học tập của bạn' : 'Khóa học nổi bật'}
                </div>
                <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                  {hasEnrolledCourses ? 'Khóa học mới nhất & Đề xuất' : 'Khóa học phổ biến đề xuất'}
                </h2>
                <p className="hidden sm:block text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Khám phá các khóa học mới nhất vừa được cập nhật trên hệ thống NexaLearn.
                </p>
              </div>
              <button
                onClick={() => navigateToCategory('Tất Cả')}
                className="text-xs font-bold text-[#FF6A00] dark:text-orange-400 hover:underline flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Mobile: Horizontal Swipe Carousel | Tablet/Desktop: 2-4 Col Grid */}
            <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none gap-3 sm:gap-6 no-scrollbar pb-2 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4">
              {newestCourses.map((course) => (
                <div key={course.id} className="w-[245px] shrink-0 snap-start sm:w-auto sm:shrink flex">
                  <div className="w-full flex flex-col">
                    <CourseCard
                      course={course}
                      isBookmarked={bookmarkedIds.has(course.id)}
                      isInCart={cart?.some((item) => String(item.id) === String(course.id))}
                      isEnrolling={enrollingId === course.id}
                      onToggleBookmark={() => toggleBookmark(course.id, course.title)}
                      onSelect={() => navigate(course.route)}
                      onAddToCart={(e) => handleAddToCart(e, course)}
                      onEnrollOrCheckout={(e) => handleEnrollOrCheckout(e, course)}
                      onContinueLearning={(e) => handleContinueLearning(e, course)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* -------------------------------------------------------------------
            CÁC HÀNG KHÓA HỌC ĐỘNG THEO ĐÚNG TỪNG NGÀNH (CATEGORY) TRONG MYSQL
            Tự động tạo ngành mới ngay khi có khóa học thuộc ngành mới!
            ------------------------------------------------------------------- */}
        {groupedCategorySections
          .filter((group) => activeTab === 'all' || activeTab === group.id)
          .map((group) => (
            <section key={group.id} className="space-y-3.5 sm:space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className={`text-[11px] sm:text-xs font-bold uppercase tracking-wider mb-0.5 sm:mb-1 ${group.accentClass}`}>
                    Chuyên ngành • {group.courses.length} khóa học
                  </div>
                  <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {group.name}
                  </h2>
                  <p className="hidden sm:block text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Các khóa học thuộc ngành {group.name} hiện có trên hệ thống NexaLearn.
                  </p>
                </div>
                <button
                  onClick={() => navigateToCategory(group.name)}
                  className="text-xs font-bold text-[#FF6A00] dark:text-orange-400 hover:underline flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <span>Xem tất cả</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Mobile: Horizontal Swipe Carousel | Tablet/Desktop: 2-4 Col Grid */}
              <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none gap-3 sm:gap-6 no-scrollbar pb-2 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4">
                {(activeTab === group.id ? group.courses : group.courses.slice(0, 4)).map((course) => (
                  <div key={course.id} className="w-[245px] shrink-0 snap-start sm:w-auto sm:shrink flex">
                    <div className="w-full flex flex-col">
                      <CourseCard
                        course={course}
                        isBookmarked={bookmarkedIds.has(course.id)}
                        isInCart={cart?.some((item) => String(item.id) === String(course.id))}
                        isEnrolling={enrollingId === course.id}
                        onToggleBookmark={() => toggleBookmark(course.id, course.title)}
                        onSelect={() => navigate(course.route)}
                        onAddToCart={(e) => handleAddToCart(e, course)}
                        onEnrollOrCheckout={(e) => handleEnrollOrCheckout(e, course)}
                        onContinueLearning={(e) => handleContinueLearning(e, course)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}

        {/* -------------------------------------------------------------------
            ONLINE DEGREES SECTION
            ------------------------------------------------------------------- */}
        {(activeTab === 'all' || activeTab === 'degrees') && (
          <section className="space-y-4 bg-gradient-to-br from-blue-50/50 via-indigo-50/30 to-purple-50/50 dark:from-slate-900 dark:via-blue-950/20 dark:to-slate-900 p-6 sm:p-8 rounded-3xl border border-blue-100 dark:border-blue-950">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800 mb-2">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Bằng Đại học & Thạc sĩ Được Kiểm Định Quốc Tế</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                  Nhận bằng của bạn (Online Degrees)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                  Chương trình cấp bằng trực tuyến 100% từ các trường đại học hàng đầu thế giới (UIUC, UC Berkeley, University of London). Nhận văn bằng danh giá với chi phí tối ưu.
                </p>
              </div>
              <button
                onClick={() => navigate('/degrees')}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#00254D] hover:bg-[#001730] rounded-xl transition flex items-center gap-2 shadow-sm self-start sm:self-auto shrink-0"
              >
                <span>Xem tất cả bằng cấp</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
              {DEGREE_PROGRAMS_SHOWCASE.map((degree) => (
                <div
                  key={degree.id}
                  onClick={() => navigate(degree.route)}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-xl hover:border-blue-300 dark:hover:border-blue-700 transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer group"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={degree.thumbnail}
                      alt={degree.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                    {/* University Short Badge */}
                    <div className="absolute top-3 left-3 bg-white/95 dark:bg-slate-900/90 backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] font-black text-slate-900 dark:text-white shadow-xs">
                      {degree.universityShort}
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <div className="text-[11px] font-bold text-blue-300">
                        {degree.level}
                      </div>
                      <div className="text-xs font-semibold truncate opacity-90">
                        {degree.university}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors line-clamp-2 leading-snug">
                        {degree.title}
                      </h3>
                      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span className="truncate">{degree.format}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          <span>{degree.duration}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#FF6A00] dark:text-blue-400">
                        {degree.tuition}
                      </span>
                      <span className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold flex items-center gap-0.5">
                        Chi tiết <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

      </div>

      {/* =========================================================================
          PARTNER INSTITUTIONS SHOWCASE & MOBILE APP DOWNLOAD (SECTION C)
          ========================================================================= */}
      <section className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

          {/* 1. Global Partners Banner */}
          <div>
            <div className="text-center max-w-3xl mx-auto mb-8">
              <span className="text-xs font-black uppercase tracking-wider text-[#FF6A00] dark:text-blue-400">
                Mạng lưới Đối tác Toàn cầu
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                Chúng tôi hợp tác với hơn 350+ trường đại học và tổ chức hàng đầu
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-2">
                Nội dung học tập được kiểm định và chứng nhận chất lượng bởi các tập đoàn công nghệ Fortune 500 và các học viện danh giá nhất.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {PARTNER_INSTITUTIONS.map((partner, index) => (
                <div
                  key={index}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition flex flex-col items-center justify-center text-center gap-1.5 shadow-2xs group"
                >
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors">
                    {partner.name}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                    {partner.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Mobile App Download CTA Banner */}
          <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-8 sm:p-10 shadow-xl flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-blue-200">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Trải nghiệm di động vượt trội</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Học tập mọi lúc, mọi nơi với ứng dụng NexaLearn
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Tải bài học về thiết bị để xem ngoại tuyến (offline), làm bài kiểm tra nhanh trên tàu xe và nhận thông báo nhắc nhở giữ chuỗi học tập đều đặn.
              </p>

              {/* Download Buttons (Mở hộp thoại cài đặt App cho iOS & Android) */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('nexa-open-pwa-install'))}
                  className="px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 transition font-bold text-xs sm:text-sm flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <span> Cài cho iOS (iPhone / iPad)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('nexa-open-pwa-install'))}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 transition font-bold text-xs sm:text-sm flex items-center gap-2 text-white shadow-xs cursor-pointer"
                >
                  <span>▶ Cài cho Android</span>
                </button>
              </div>
            </div>

            {/* Visual Icon Illustration */}
            <div className="hidden lg:flex items-center justify-center p-6 bg-white/5 rounded-2xl border border-white/10">
              <div className="text-center space-y-2">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
                  <Smartphone className="w-8 h-8 text-blue-300" />
                </div>
                <div className="text-xs font-bold text-slate-200">Đã đồng bộ thời gian thực</div>
                <div className="text-[11px] text-slate-400">iOS • iPadOS • Android</div>
              </div>
            </div>
          </div>

          {/* 3. Global Language Switcher Trigger Strip */}
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
              <span>Ngôn ngữ hiển thị hiện tại:</span>
              <button
                onClick={() => setIsLangModalOpen(true)}
                className="font-bold text-slate-900 dark:text-white underline hover:text-[#FF6A00] dark:hover:text-blue-400 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.find((l) => l.code === currentLang)?.label} ({SUPPORTED_LANGUAGES.find((l) => l.code === currentLang)?.region})
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-5 gap-y-2">
              <span className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap">
                Chính sách bảo mật
              </span>
              <span className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap">
                Điều khoản dịch vụ
              </span>
              <span className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap">
                Trợ giúp & Hỗ trợ học viên
              </span>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
          MODAL: CHỈNH SỬA NGÀY DỰ KIẾN HOÀN THÀNH & CHƯƠNG TRÌNH ƯU TIÊN
          (NEXALEARN TARGET COMPLETION DATE MODAL V9)
          ========================================================================= */}
      <TargetCompletionModal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        currentPriority={{
          title: priorityProgram || resumeCourse?.title || '',
          targetDate: goalDeadline,
          status: !goalDeadline ? 'none' : isOverdueActive ? 'overdue' : 'on_track',
        }}
        enrolledPrograms={activeEnrolledList.map((c) => c.title).filter(Boolean)}
        initialStudyDays={studyDays}
        onExploreCourses={() => {
          setIsGoalModalOpen(false);
          navigate('/catalog');
        }}
        isStudent={!isInstructorOrAdmin}
        onSaveGoal={handleSaveGoal}
      />

      {/* =========================================================================
          MODAL: ĐƠN XIN GIA HẠN HẠN CHÓT DÀNH CHO HỌC VIÊN
          ========================================================================= */}
      <ExtensionRequestModal
        isOpen={isExtensionModalOpen}
        onClose={() => setIsExtensionModalOpen(false)}
        programTitle={priorityProgram || resumeCourse?.title || ''}
        currentDeadline={formatDisplayDate(goalDeadline)}
        instructorName={resumeCourse?.instructor_name || 'Giảng viên phụ trách'}
        onSubmit={handleSendExtensionRequest}
      />

      {/* =========================================================================
          MODAL: BỘ CHỌN NGÔN NGỮ TOÀN CẦU (LANGUAGE SELECTOR MODAL)
          ========================================================================= */}
      {isLangModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#FF6A00]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Chọn ngôn ngữ hiển thị
                </h3>
              </div>
              <button
                onClick={() => setIsLangModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <div
                  key={lang.code}
                  onClick={() => {
                    setCurrentLang(lang.code);
                    setIsLangModalOpen(false);
                    addToast({
                      type: 'success',
                      title: 'Đã đổi ngôn ngữ',
                      message: `Giao diện đã chuyển sang ${lang.label} (${lang.region})`,
                      duration: 2000,
                    });
                  }}
                  className={`p-3 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition ${currentLang === lang.code
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-[#FF6A00] dark:text-blue-300 font-bold'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                >
                  <div>
                    <div>{lang.label}</div>
                    <div className="text-[11px] opacity-75 font-normal">{lang.region}</div>
                  </div>
                  {currentLang === lang.code && <Check className="w-4 h-4 text-[#FF6A00]" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// =========================================================================
// REUSABLE PRODUCTION COURSE CARD COMPONENT (NEXALEARN SPEC)
// =========================================================================

function CourseCard({
  course,
  isBookmarked,
  isInCart = false,
  isEnrolling = false,
  onToggleBookmark,
  onSelect,
  onAddToCart,
  onEnrollOrCheckout,
  onContinueLearning,
}) {
  const { localize } = useTranslation();
  const displayTitle = localize(course.title);
  const displayPartner = localize(course.partner);
  const displayLevel = localize(course.level);
  const priceValue = Number(course.price ?? 0) || 0;
  const originalPriceValue = Number(course.original_price ?? 0) || 0;
  const isFreeCourse = Boolean(course.is_free) || priceValue <= 0;
  const discountPercent =
    !isFreeCourse && originalPriceValue > priceValue
      ? Math.round(((originalPriceValue - priceValue) / originalPriceValue) * 100)
      : 0;

  return (
    <div
      onClick={onSelect}
      className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-xl hover:border-blue-300 dark:hover:border-blue-700 transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer group"
    >
      {/* Thumbnail Banner with Category & Bookmark */}
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img
          src={course.thumbnail}
          alt={displayTitle}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-60" />

        {/* Top Type Pill */}
        <div className="absolute top-3 left-3 max-w-[65%] truncate bg-white/95 dark:bg-slate-900/90 backdrop-blur-xs px-2.5 py-1 rounded-md text-[10px] font-extrabold uppercase tracking-wider text-slate-900 dark:text-white shadow-xs">
          {course.type}
        </div>

        {/* Bookmark Heart Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark();
          }}
          className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition ${isBookmarked
            ? 'bg-rose-500 text-white shadow-xs'
            : 'bg-black/30 hover:bg-black/50 text-white'
            }`}
          title={isBookmarked ? 'Bỏ lưu khóa học' : 'Lưu khóa học'}
        >
          <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-white' : ''}`} />
        </button>

        {/* Bottom Left Price/Status Badge */}
        <div className="absolute bottom-2 left-3 flex items-center gap-1.5">
          {course.is_enrolled ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600/90 text-white backdrop-blur-xs shadow-xs">
              <CheckCircle className="w-3 h-3" />
              <span>Đã sở hữu</span>
            </span>
          ) : course.vip_unlocked ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded bg-amber-500 text-white shadow-xs">
              <Crown className="w-3 h-3" />
              <span>Mở bằng VIP</span>
            </span>
          ) : isFreeCourse ? (
            <span className="inline-block text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600/90 text-white backdrop-blur-xs shadow-xs">
              Miễn Phí
            </span>
          ) : (
            <span className="inline-block text-[10px] font-black px-2 py-0.5 rounded bg-[#FF6A00] text-white shadow-xs">
              {discountPercent > 0 ? `Giảm ${discountPercent}%` : 'Khóa Pro'}
            </span>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Partner Info */}
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 truncate">
              {displayPartner}
            </span>
          </div>

          {/* Title */}
          <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors line-clamp-2 leading-snug">
            {displayTitle}
          </h3>
        </div>

        {/* Pricing, Level & Action Footer */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          {/* Rating & Level */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              {course.rating != null && course.rating > 0 ? (
                <span className="flex items-center gap-0.5 text-amber-500 font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>{course.rating}</span>
                </span>
              ) : null}
              <span>{displayLevel}</span>
            </div>
            {course.duration && <span className="truncate">{course.duration}</span>}
          </div>

          {/* Price Bar */}
          <div className="flex items-baseline justify-between gap-2">
            {isFreeCourse ? (
              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                0 ₫ <span className="text-[11px] font-bold opacity-80">• Miễn Phí</span>
              </span>
            ) : (
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="text-sm sm:text-base font-black text-[#FF6A00]">
                  {priceValue.toLocaleString('vi-VN')} ₫
                </span>
                {originalPriceValue > priceValue && (
                  <span className="text-[11px] text-slate-400 line-through">
                    {originalPriceValue.toLocaleString('vi-VN')} ₫
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Commercial / Learning CTA */}
          {course.is_enrolled ? (
            <button
              type="button"
              onClick={onContinueLearning}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Vào học tiếp</span>
            </button>
          ) : course.vip_unlocked ? (
            <button
              type="button"
              onClick={onEnrollOrCheckout}
              disabled={isEnrolling}
              className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{isEnrolling ? 'Đang mở khóa...' : 'Mở Khóa Bằng VIP (0 ₫)'}</span>
            </button>
          ) : isFreeCourse ? (
            <button
              type="button"
              onClick={onEnrollOrCheckout}
              disabled={isEnrolling}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{isEnrolling ? 'Đang ghi danh...' : 'Đăng Ký Miễn Phí'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onAddToCart}
                className={`p-2 rounded-xl border transition flex items-center justify-center shrink-0 cursor-pointer ${isInCart
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 text-emerald-600 dark:text-emerald-400'
                  : 'border-orange-200 dark:border-orange-800/80 bg-orange-50/80 dark:bg-orange-950/40 hover:bg-orange-100 text-[#FF6A00]'
                  }`}
                title={isInCart ? 'Đã có trong giỏ hàng' : 'Thêm vào giỏ hàng'}
              >
                {isInCart ? <Check className="w-4 h-4 stroke-[2.5]" /> : <ShoppingCart className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onEnrollOrCheckout}
                className="flex-1 py-2 px-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-[#FF6A00] hover:from-orange-600 hover:to-[#EA580C] text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5 shadow-sm shadow-orange-500/20 cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span>Mua Ngay</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

