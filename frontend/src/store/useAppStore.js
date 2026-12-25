import { create } from 'zustand';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import {
  authApi,
  coursesApi,
  notificationsApi,
  walletApi,
} from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';
import {
  calculateStreakAndWeeklyMetrics,
  syncStreakFromBackend,
  clearSyncedStreak,
} from '../utils/streakManager';

// Single-Toast Timer Ref
let activeToastTimer = null;
let authInitialization = null;
let authGeneration = 0;
let enrollmentRequest = 0;

function normalizeNotificationItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const isRead = Boolean(raw.is_read ?? raw.read ?? false);
  const link = raw.link ?? raw.route ?? null;
  const createdAt = raw.created_at ?? raw.timestamp ?? new Date().toISOString();
  return {
    ...raw,
    is_read: isRead,
    read: isRead,
    link,
    route: link,
    created_at: createdAt,
    timestamp: raw.timestamp ?? createdAt,
  };
}

export const useAppStore = create((set, get) => ({
  // 1. THEME STATE (Dark/Light mode)
  theme: localStorage.getItem('theme') || 'dark',
  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ theme: nextTheme });
  },
  setTheme: (theme) => {
    localStorage.setItem('theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ theme });
  },

  // 1B. GLOBAL LANGUAGE STATE (Chỉ giữ Tiếng Việt - bao quát 100% toàn hệ thống)
  currentLanguage: 'vi',
  setLanguage: () => {
    const code = 'vi';
    localStorage.setItem('currentLanguage', code);
    localStorage.setItem('app_language', code);
    set({ currentLanguage: code });
    try {
      if (typeof window !== 'undefined' && window.__agentStore) {
        window.__agentStore.getState().setLanguage(code);
      }
    } catch {}
  },

  // 2. SEARCH, CATEGORY, TAB & SORT STATE (Centralized Single Source of Truth)
  activeTab: 'courses',
  setActiveTab: (activeTab) => set({ activeTab }),
  searchQuery: '',
  setSearchQuery: (searchQuery) => set({ searchQuery: searchQuery || '' }),
  selectedCategory: 'Tất Cả',
  setSelectedCategory: (selectedCategory) => {
    const cat = selectedCategory || 'Tất Cả';
    set({ selectedCategory: cat, activeCategory: cat });
  },
  activeCategory: 'Tất Cả',
  setActiveCategory: (activeCategory) => {
    const cat = activeCategory || 'Tất Cả';
    set({ selectedCategory: cat, activeCategory: cat });
  },
  resetFilters: () => set({ searchQuery: '', selectedCategory: 'Tất Cả', activeCategory: 'Tất Cả' }),
  setFilters: ({ searchQuery, category, selectedCategory }) => {
    const targetCat = category || selectedCategory || 'Tất Cả';
    set({
      searchQuery: searchQuery !== undefined ? searchQuery : '',
      selectedCategory: targetCat,
      activeCategory: targetCat,
    });
  },
  sortBy: 'popular',
  setSortBy: (sortBy) => set({ sortBy }),

  // 3. AUTHENTICATION & JWT STATE
  user: null,
  token: localStorage.getItem('access_token') || null,
  isAuthenticated: false,
  isAuthModalOpen: false,
  authModalMode: 'login',
  loginModalOpen: false,
  openAuthModal: (mode = 'login') =>
    set({ isAuthModalOpen: true, authModalMode: mode, loginModalOpen: true }),
  closeAuthModal: () => set({ isAuthModalOpen: false, loginModalOpen: false }),
  setLoginModalOpen: (open) => set({ isAuthModalOpen: open, loginModalOpen: open }),

  // Nexa AI Copilot State
  isAiCopilotOpen: false,
  openAiCopilot: () => set({ isAiCopilotOpen: true }),
  closeAiCopilot: () => set({ isAiCopilotOpen: false }),
  toggleAiCopilot: () => set((state) => ({ isAiCopilotOpen: !state.isAiCopilotOpen })),

  setAuth: (user, token, refreshToken) => {
    authGeneration += 1;
    if (token) {
      localStorage.setItem('access_token', token);
      axiosClient.defaults.headers.common.Authorization = `Bearer ${token}`;
    }
    if (refreshToken) {
      localStorage.setItem('refresh_token', refreshToken);
    }
    const nextState = {
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isAuthInitialized: Boolean(user),
      authInitializationError: false,
      isAuthModalOpen: false,
      loginModalOpen: false,
    };
    if (user?.wallet_balance !== undefined && user?.wallet_balance !== null) {
      nextState.walletBalance = Number(user.wallet_balance);
    }
    if (user?.ai_tokens !== undefined && user?.ai_tokens !== null) {
      nextState.aiTokens = Number(user.ai_tokens);
    }
    set(nextState);
    if (token) {
      get().fetchEnrolledCourses?.();
      get().fetchNotifications?.();
      get().fetchWalletTransactions?.();
      get().fetchActivityStreak?.();
      try {
        window.__agentStore?.getState?.().fetchEnrolledCourses?.();
      } catch {}
    }
  },

  updateUser: (partialData) => {
    set((state) => {
      const updatedUser = state.user ? { ...state.user, ...partialData } : partialData;
      const patch = { user: updatedUser };
      if (partialData?.wallet_balance !== undefined && partialData?.wallet_balance !== null) {
        patch.walletBalance = Number(partialData.wallet_balance);
      }
      if (partialData?.ai_tokens !== undefined && partialData?.ai_tokens !== null) {
        patch.aiTokens = Number(partialData.ai_tokens);
      }
      return patch;
    });
  },

  updatePreferences: async (prefs) => {
    const res = await authApi.updatePreferences(prefs);
    const updatedProfile = res?.user || res;
    if (updatedProfile && typeof updatedProfile === 'object') {
      get().updateUser(updatedProfile);
    }
    return res;
  },

  // Khởi tạo phiên làm việc thực tế từ Token
  isAuthInitialized: false,
  authInitializationError: false,
  initAuth: () => {
    if (authInitialization) return authInitialization;
    if (!localStorage.getItem('access_token') && !localStorage.getItem('refresh_token')) {
      set({ user: null, token: null, isAuthenticated: false, isAuthInitialized: true, authInitializationError: false });
      return Promise.resolve(null);
    }

    const generation = authGeneration;
    if (!get().user) set({ isAuthInitialized: false, authInitializationError: false });
    authInitialization = axiosClient.get('/auth/me').then(({ data }) => {
      if (generation !== authGeneration) return null;
      set({
        user: data,
        token: localStorage.getItem('access_token'),
        isAuthenticated: Boolean(data),
        isAuthInitialized: true,
        authInitializationError: false,
        walletBalance: Number(data?.wallet_balance ?? 0),
        aiTokens: Number(data?.ai_tokens ?? 0),
        learningStreakDays: Number(data?.learning_streak ?? 0),
      });
      if (data) {
        get().fetchEnrolledCourses?.();
        get().fetchNotifications?.();
        get().fetchWalletTransactions?.();
        get().fetchActivityStreak?.();
      }
      return data;
    }).catch((error) => {
      if (generation !== authGeneration) return null;
      if ([401, 403].includes(error.response?.status)) {
        get().logout(false);
      } else {
        set({ isAuthInitialized: true, authInitializationError: true });
      }
      return null;
    }).finally(() => {
      authInitialization = null;
    });
    return authInitialization;
  },

  logout: (showToast = true) => {
    authGeneration += 1;
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('nexalearn_learning_activity_log_v2');
    delete axiosClient.defaults.headers.common.Authorization;
    clearSyncedStreak();
    realtimeClient.disconnect();
    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isAuthInitialized: true,
      authInitializationError: false,
      enrolledCourses: [],
      enrollmentStatus: 'idle',
      notifications: [],
      unreadCount: 0,
      walletTransactions: [],
      realtimeConnected: false,
      realtimeTransport: 'disconnected',
      activityStreak: 0,
      activityStreakData: { current_streak: 0, total_active_days: 0, events: [] },
      learningStreakDays: 0,
      daysStudiedThisWeek: 0,
      weekStudyHours: 0,
      weekLessonsCount: 0,
      walletBalance: 0,
      aiTokens: 0,
      activeCourseId: null,
      activeLessonId: null,
      dailyTasks: [],
    });
    try {
      window.__agentStore?.setState?.({ enrolledCourses: [] });
    } catch {}
    if (showToast) get().addToast({
      type: 'info',
      title: 'Đã đăng xuất',
      message: 'Bạn đã đăng xuất khỏi phiên làm việc an toàn.',
      duration: 2500,
    });
  },

  // 3B. REALTIME CONNECTION & NOTIFICATIONS STATE
  realtimeConnected: false,
  realtimeTransport: 'disconnected',
  setRealtimeConnected: (connected, transport = 'disconnected') =>
    set({
      realtimeConnected: Boolean(connected),
      realtimeTransport: transport || (connected ? 'ws' : 'disconnected'),
    }),

  notifications: [],
  unreadCount: 0,

  fetchNotifications: async (params = {}) => {
    if (!localStorage.getItem('access_token')) {
      set({ notifications: [], unreadCount: 0 });
      return [];
    }
    try {
      const res = await notificationsApi.list(params);
      const rawItems = Array.isArray(res) ? res : res?.items || res?.data || [];
      const items = rawItems.map(normalizeNotificationItem).filter(Boolean);
      const unreadCount =
        res?.unread_count !== undefined
          ? Number(res.unread_count)
          : items.filter((n) => !n.is_read).length;
      set({ notifications: items, unreadCount });
      return items;
    } catch {
      return get().notifications;
    }
  },

  markNotificationRead: async (id) => {
    if (id === undefined || id === null) return null;
    const prev = get().notifications || [];
    const target = prev.find((n) => String(n.id) === String(id));
    if (target && !target.is_read) {
      const updated = prev.map((n) =>
        String(n.id) === String(id) ? { ...n, is_read: true, read: true } : n
      );
      set({
        notifications: updated,
        unreadCount: Math.max(0, (get().unreadCount || 0) - 1),
      });
    }
    try {
      const res = await notificationsApi.markRead(id);
      if (res?.unread_count !== undefined) {
        set({ unreadCount: Number(res.unread_count) });
      }
      return res;
    } catch {
      return null;
    }
  },

  markAllNotificationsRead: async () => {
    const prev = get().notifications || [];
    set({
      notifications: prev.map((n) => ({ ...n, is_read: true, read: true })),
      unreadCount: 0,
    });
    try {
      return await notificationsApi.markAllRead();
    } catch {
      return null;
    }
  },

  clearNotifications: async () => {
    set({ notifications: [], unreadCount: 0 });
    try {
      return await notificationsApi.clearAll();
    } catch {
      return null;
    }
  },

  deleteNotification: async (id) => {
    const prev = get().notifications || [];
    const updated = prev.filter((n) => String(n.id) !== String(id));
    set({
      notifications: updated,
      unreadCount: updated.filter((n) => !n.is_read).length,
    });
    try {
      const res = await notificationsApi.deleteOne(id);
      if (res?.unread_count !== undefined) {
        set({ unreadCount: Number(res.unread_count) });
      }
      return res;
    } catch {
      return null;
    }
  },

  pushRealtimeNotification: (notif) => {
    const normalized = normalizeNotificationItem(notif);
    if (!normalized) return;
    set((state) => {
      const current = state.notifications || [];
      const deduped = current.filter((n) => String(n.id) !== String(normalized.id));
      const nextList = [normalized, ...deduped].slice(0, 100);
      const nextUnread = nextList.filter((n) => !n.is_read).length;
      return {
        notifications: nextList,
        unreadCount: nextUnread,
      };
    });
    if (normalized.title || normalized.message) {
      const isSecurityOrWarning =
        normalized.type === 'WARNING' ||
        normalized.type === 'SECURITY' ||
        normalized.type === 'ALERT';
      get().addToast({
        type: isSecurityOrWarning ? 'warning' : 'info',
        title: normalized.title || 'Thông báo mới',
        message: normalized.message || '',
        duration: 3500,
      });
    }
  },

  // 4. SIDEBAR NAVIGATION STATE
  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),

  // 5. ACTIVE LEARNING WORKSPACE & REAL-TIME DAILY GOALS TRACKER
  activeCourseId: null,
  activeCourseTitle: {
    vi: 'Không gian học tập NexaLearn',
    en: 'NexaLearn Learning Workspace',
    jp: 'NexaLearn 学習ワークスペース',
  },
  activeLessonId: null,
  setActiveCourse: (courseId, courseTitle) =>
    set({
      activeCourseId: courseId,
      ...(courseTitle ? { activeCourseTitle: courseTitle } : {}),
    }),
  setActiveLesson: (lessonId) => set({ activeLessonId: lessonId }),
  dailyTasks: [],

  // 6. ENROLLED COURSES REPOSITORY (Đồng bộ trực tiếp từ Backend Database)
  enrolledCourses: [],
  enrollmentStatus: 'idle',
  fetchEnrolledCourses: async () => {
    if (!localStorage.getItem('access_token')) {
      set({ enrolledCourses: [], dailyTasks: [], activeCourseId: null, activeLessonId: null });
      return [];
    }
    const generation = authGeneration;
    const request = ++enrollmentRequest;
    set({ enrollmentStatus: 'loading' });
    try {
      const list = [];
      let page;
      do {
        const res = await coursesApi.getCourses({ enrolled_only: true, skip: list.length, limit: 100 });
        if (generation !== authGeneration || request !== enrollmentRequest) return [];
        page = Array.isArray(res) ? res : res?.data;
        if (!Array.isArray(page)) throw new Error('Phản hồi ghi danh không hợp lệ');
        list.push(...page);
      } while (page.length === 100);
      const enrolled = list.filter((c) => Boolean(c?.is_enrolled));
      const mapped = enrolled.map((c) => {
        const firstLessonId = c.next_lesson_id ?? null;
        const total = Number(c.total_lessons ?? c.totalLessons ?? c.modules?.flatMap((m) => m?.lessons || []).length ?? 0);
        const prog = Number(c.progress || 0);
        const completed = Number(c.completed_lessons ?? 0);
        return {
          ...c,
          isRegistered: true,
          is_enrolled: true,
          total_lessons: total,
          totalLessons: total,
          completed_lessons: completed,
          completedLessons: completed,
          status: prog >= 100 ? 'completed' : 'in_progress',
          progress: prog,
          nextLesson: firstLessonId ? {
            id: firstLessonId,
            title: c.next_lesson_title || 'Bài học tiếp theo',
            route: c.learn_url,
          } : null,
        };
      });

      const primary = mapped.find((course) => course.nextLesson) || null;
      const firstLessonId = primary?.nextLesson?.id || null;
      const derivedTasks = primary
        ? [
            {
              id: `task-video-${primary.id}`,
              type: 'video',
              title: `Tiếp tục học: ${primary.title}`,
              courseTitle: primary.title,
              courseId: primary.id,
              lessonId: firstLessonId,
              route: primary.nextLesson.route,
              completed: false,
              completedAt: null,
            },
          ]
        : [];

      set({
        enrolledCourses: mapped,
        enrollmentStatus: 'loaded',
        activeCourseId: primary?.id || null,
        activeLessonId: firstLessonId || null,
        dailyTasks: derivedTasks,
      });
      return mapped;
    } catch {
      if (generation !== authGeneration || request !== enrollmentRequest) return [];
      set({ enrollmentStatus: 'error' });
      const fallbackList = get().enrolledCourses || [];
      if (fallbackList.length === 0) {
        set({ dailyTasks: [], activeCourseId: null, activeLessonId: null });
      }
      return fallbackList;
    }
  },

  // 6B. AI-DISCOVERED & SYNTHESIZED COURSES REPOSITORY
  discoveredCourses: (() => {
    try {
      const saved = localStorage.getItem('nexalearn_discovered_courses');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  })(),

  addDiscoveredCourse: (newCourse) => {
    if (!newCourse) return;
    const current = get().discoveredCourses || [];
    const filtered = current.filter((c) => c.id !== newCourse.id);
    const updated = [newCourse, ...filtered];
    try {
      localStorage.setItem('nexalearn_discovered_courses', JSON.stringify(updated));
    } catch (e) {
      console.warn('LocalStorage limit for discovered courses:', e);
    }
    set({ discoveredCourses: updated });
  },

  // Action: Đăng ký tham gia khóa học mới (xác thực trực tiếp từ CSDL Backend)
  enrollCourse: async (course) => {
    const courseObj = course && typeof course === 'object' ? course : { id: course, title: `Khóa học #${course}` };
    const courseId = courseObj?.id;
    const list = get().enrolledCourses;
    const exists = list.some((c) => String(c.id) === String(courseId));

    if (exists) {
      get().addToast({
        type: 'info',
        title: 'Đã sở hữu',
        message: 'Bạn đã đăng ký khóa học này trước đó rồi.',
        duration: 2500,
      });
      return list;
    }

    if (!localStorage.getItem('access_token')) {
      get().openAuthModal?.('login');
      get().addToast({
        type: 'warning',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập để đăng ký và lưu khóa học vào tài khoản.',
        duration: 3500,
      });
      return null;
    }

    if (courseId) {
      try {
        await coursesApi.enroll(courseId);
        const [syncedApp] = await Promise.all([
          get().fetchEnrolledCourses(),
          window.__agentStore?.getState?.().fetchEnrolledCourses?.() || Promise.resolve([]),
        ]);
        get().addToast({
          type: 'success',
          title: '🎉 Đăng ký thành công!',
          message: `Đã ghi danh "${courseObj.title || `Khóa học #${courseId}`}" vào Khóa học của tôi.`,
          duration: 3500,
        });
        return syncedApp;
      } catch (err) {
        await Promise.allSettled([
          get().fetchEnrolledCourses(),
          window.__agentStore?.getState?.().fetchEnrolledCourses?.(),
        ]);
        if (err?.response?.status === 409) {
          get().addToast({
            type: 'info',
            title: 'Đã sở hữu',
            message: 'Bạn đã đăng ký khóa học này trước đó.',
            duration: 2500,
          });
          return get().enrolledCourses;
        }
        const errMsg = parseFastAPIError(err) || 'Không thể đăng ký khóa học. Vui lòng thử lại sau.';
        get().addToast({
          type: 'error',
          title: 'Đăng ký không thành công',
          message: errMsg,
          duration: 4000,
        });
        return null;
      }
    }

    return get().enrolledCourses;
  },

  // Academic Weekly Goals & Learning Statistics (Synchronized with Backend & StreakManager)
  targetDaysPerWeek: 4,
  targetHoursPerWeek: 5,
  activityStreak: 0,
  activityStreakData: { current_streak: 0, total_active_days: 0, events: [] },
  daysStudiedThisWeek: (() => {
    try {
      return calculateStreakAndWeeklyMetrics().daysStudiedThisWeek ?? 0;
    } catch {
      return 0;
    }
  })(),
  learningStreakDays: (() => {
    try {
      return calculateStreakAndWeeklyMetrics().streakDays ?? 0;
    } catch {
      return 0;
    }
  })(),
  weekStudyHours: (() => {
    try {
      return calculateStreakAndWeeklyMetrics().weekStudyHours ?? '0.0';
    } catch {
      return '0.0';
    }
  })(),
  weekLessonsCount: (() => {
    try {
      return calculateStreakAndWeeklyMetrics().weekLessonsCount ?? 0;
    } catch {
      return 0;
    }
  })(),

  fetchActivityStreak: async () => {
    if (!localStorage.getItem('access_token')) {
      return get().activityStreak;
    }
    try {
      const data = await authApi.getActivityStreak();
      const metrics = syncStreakFromBackend(data);
      const streakNum =
        data?.current_streak !== undefined && data?.current_streak !== null
          ? Number(data.current_streak)
          : Number(metrics?.streakDays || 0);
      set({
        activityStreak: streakNum,
        activityStreakData: data || { current_streak: streakNum, total_active_days: metrics.totalActiveDays, events: [] },
        daysStudiedThisWeek: metrics.daysStudiedThisWeek,
        learningStreakDays: streakNum,
        weekStudyHours: metrics.weekStudyHours,
        weekLessonsCount: metrics.weekLessonsCount,
      });
      return data;
    } catch {
      return get().activityStreak;
    }
  },

  // Action: Tự động ghi nhận hoàn thành khi học viên học thật trong Player / Quiz
  completeDailyTask: () => Promise.all([get().fetchEnrolledCourses(), get().fetchActivityStreak()]),
  recordStudyActivity: () => get().fetchActivityStreak(),

  attemptManualToggleGoal: () => {
    get().addToast({
      type: 'warning',
      title: 'Tiến độ được bảo vệ (Chỉ Đọc) 🔒',
      message:
        'Theo quy chế đào tạo, bạn không thể tự click để tick ảo mục tiêu. Hãy nhấp vào bài học để học thật và hệ thống sẽ tự động cập nhật!',
      duration: 3500,
    });
  },

  // 6C. SINGLE-TOAST NOTIFICATION QUEUE
  toasts: [],
  addToast: ({ type = 'info', title = '', message = '', duration = 2500 }) => {
    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }

    const id = Date.now().toString(36);
    const newToast = { id, type, title, message };
    set({ toasts: [newToast] });

    activeToastTimer = setTimeout(() => {
      set({ toasts: [] });
      activeToastTimer = null;
    }, duration);
  },

  removeToast: () => {
    if (activeToastTimer) {
      clearTimeout(activeToastTimer);
      activeToastTimer = null;
    }
    set({ toasts: [] });
  },

  // 7. HÌNH THỨC THANH TOÁN ĐÃ LIÊN KẾT TRONG HỒ SƠ HỌC VIÊN
  savedPaymentMethods: (() => {
    try {
      const raw = localStorage.getItem('nexalearn_saved_payment_methods');
      if (raw) return JSON.parse(raw);
      return [];
    } catch {
      return [];
    }
  })(),

  addPaymentMethod: (method) => {
    const current = get().savedPaymentMethods;
    const newMethod = {
      id: `pm-${Date.now()}`,
      isDefault: current.length === 0,
      createdAt: new Date().toISOString(),
      ...method,
    };
    const updated = [...current, newMethod];
    try {
      localStorage.setItem('nexalearn_saved_payment_methods', JSON.stringify(updated));
    } catch {}
    set({ savedPaymentMethods: updated });
    get().addToast({
      type: 'success',
      title: 'Đã thêm phương thức thanh toán',
      message: `Phương thức ${newMethod.title || newMethod.bank || 'thanh toán'} đã được liên kết thành công vào hồ sơ!`,
      duration: 3000,
    });
    return newMethod;
  },

  removePaymentMethod: (id) => {
    const current = get().savedPaymentMethods;
    const updated = current.filter((m) => m.id !== id);
    if (updated.length > 0 && !updated.some((m) => m.isDefault)) {
      updated[0].isDefault = true;
    }
    try {
      localStorage.setItem('nexalearn_saved_payment_methods', JSON.stringify(updated));
    } catch {}
    set({ savedPaymentMethods: updated });
    get().addToast({
      type: 'info',
      title: 'Đã gỡ phương thức thanh toán',
      message: 'Phương thức thanh toán đã được xóa khỏi hồ sơ cá nhân.',
      duration: 2500,
    });
  },

  setDefaultPaymentMethod: (id) => {
    const current = get().savedPaymentMethods;
    const updated = current.map((m) => ({
      ...m,
      isDefault: m.id === id,
    }));
    try {
      localStorage.setItem('nexalearn_saved_payment_methods', JSON.stringify(updated));
    } catch {}
    set({ savedPaymentMethods: updated });
    get().addToast({
      type: 'success',
      title: 'Đã đặt làm mặc định',
      message: 'Phương thức thanh toán mặc định đã được cập nhật.',
      duration: 2000,
    });
  },

  // 8. VÍ HỌC VIÊN: SỐ DƯ TÀI KHOẢN, AI TOKENS & LỊCH SỬ GIAO DỊCH
  walletBalance: 0,
  walletTransactions: [],
  aiTokens: 0,

  depositMoney: () => {
    get().initAuth?.();
    return true;
  },

  fetchWalletTransactions: async () => {
    if (!localStorage.getItem('access_token')) {
      set({ walletTransactions: [] });
      return [];
    }
    try {
      const res = await walletApi.getTransactions();
      const items = Array.isArray(res) ? res : res?.items || res?.data || [];
      set({ walletTransactions: items });
      return items;
    } catch {
      return get().walletTransactions;
    }
  },

  payWithWallet: async (courseIds) => {
    try {
      const res = await walletApi.payWithWallet(courseIds);
      const nextBalance =
        res?.wallet_balance !== undefined
          ? Number(res.wallet_balance)
          : res?.balance_after !== undefined
            ? Number(res.balance_after)
            : undefined;
      const nextTokens =
        res?.ai_tokens !== undefined ? Number(res.ai_tokens) : undefined;

      if (nextBalance !== undefined || nextTokens !== undefined || res?.is_vip !== undefined) {
        get().updateUser({
          ...(nextBalance !== undefined ? { wallet_balance: nextBalance } : {}),
          ...(nextTokens !== undefined ? { ai_tokens: nextTokens } : {}),
          ...(res?.is_vip !== undefined ? { is_vip: Boolean(res.is_vip) } : {}),
          ...(res?.vip_plan !== undefined ? { vip_plan: res.vip_plan } : {}),
          ...(res?.vip_expires_at !== undefined ? { vip_expires_at: res.vip_expires_at } : {}),
        });
      }

      const paidIds = new Set(
        (Array.isArray(courseIds) ? courseIds : [courseIds]).map((id) => String(id))
      );
      const remainingCart = (get().cart || []).filter((c) => !paidIds.has(String(c.id)));
      if (remainingCart.length !== (get().cart || []).length) {
        try {
          localStorage.setItem('nexalearn_cart', JSON.stringify(remainingCart));
        } catch {}
        set({ cart: remainingCart });
      }

      await Promise.allSettled([
        get().fetchWalletTransactions(),
        get().fetchEnrolledCourses(),
        window.__agentStore?.getState?.().fetchEnrolledCourses?.(),
        get().fetchNotifications(),
      ]);

      get().addToast({
        type: 'success',
        title: 'Thanh toán bằng ví thành công!',
        message: res?.message || 'Khóa học đã được kích hoạt trong tài khoản của bạn.',
        duration: 3500,
      });
      return res;
    } catch (err) {
      get().addToast({
        type: 'error',
        title: 'Thanh toán bằng ví thất bại',
        message: parseFastAPIError(err),
        duration: 4000,
      });
      throw err;
    }
  },

  buyTokensWithWallet: async (tokens) => {
    try {
      const res = await walletApi.buyTokens(tokens);
      const nextBalance =
        res?.wallet_balance !== undefined
          ? Number(res.wallet_balance)
          : res?.balance_after !== undefined
            ? Number(res.balance_after)
            : undefined;
      const nextTokens =
        res?.ai_tokens !== undefined
          ? Number(res.ai_tokens)
          : res?.tokens_after !== undefined
            ? Number(res.tokens_after)
            : undefined;

      if (nextBalance !== undefined || nextTokens !== undefined || res?.is_vip !== undefined) {
        get().updateUser({
          ...(nextBalance !== undefined ? { wallet_balance: nextBalance } : {}),
          ...(nextTokens !== undefined ? { ai_tokens: nextTokens } : {}),
          ...(res?.is_vip !== undefined ? { is_vip: Boolean(res.is_vip) } : {}),
          ...(res?.vip_plan !== undefined ? { vip_plan: res.vip_plan } : {}),
          ...(res?.vip_expires_at !== undefined ? { vip_expires_at: res.vip_expires_at } : {}),
        });
      }

      await Promise.allSettled([
        get().fetchWalletTransactions(),
        get().fetchNotifications(),
      ]);

      get().addToast({
        type: 'success',
        title: 'Quy đổi AI Tokens thành công!',
        message: res?.message || `Đã nạp thêm ${tokens} AI Tokens vào tài khoản.`,
        duration: 3500,
      });
      return res;
    } catch (err) {
      get().addToast({
        type: 'error',
        title: 'Quy đổi AI Tokens thất bại',
        message: parseFastAPIError(err),
        duration: 4000,
      });
      throw err;
    }
  },

  withdrawMoney: async (payload) => {
    try {
      const res = await walletApi.withdraw(payload);
      const nextBalance =
        res?.wallet_balance !== undefined
          ? Number(res.wallet_balance)
          : res?.balance_after !== undefined
            ? Number(res.balance_after)
            : undefined;

      if (nextBalance !== undefined) {
        get().updateUser({ wallet_balance: nextBalance });
      }

      await Promise.allSettled([
        get().fetchWalletTransactions(),
        get().fetchNotifications(),
      ]);

      get().addToast({
        type: 'success',
        title: 'Yêu cầu rút tiền thành công!',
        message: res?.message || 'Giao dịch rút tiền đã được ghi nhận và xử lý.',
        duration: 3500,
      });
      return res;
    } catch (err) {
      get().addToast({
        type: 'error',
        title: 'Rút tiền thất bại',
        message: parseFastAPIError(err),
        duration: 4000,
      });
      throw err;
    }
  },

  // 10. MỤC MUA HÀNG (GIỎ HÀNG KHÓA HỌC / CART)
  cart: (() => {
    try {
      const raw = localStorage.getItem('nexalearn_cart');
      if (raw) return JSON.parse(raw);
      return [];
    } catch {
      return [];
    }
  })(),

  addToCart: (course) => {
    if (!course) return false;
    const currentCart = get().cart || [];
    const enrolled = get().enrolledCourses || [];

    if (enrolled.some((c) => String(c.id) === String(course.id))) {
      get().addToast({
        type: 'info',
        title: 'Đã sở hữu khóa học',
        message: `Bạn đã đăng ký khóa học "${course.title}" rồi, không cần mua lại!`,
        duration: 3000,
      });
      return false;
    }

    if (currentCart.some((c) => String(c.id) === String(course.id))) {
      get().addToast({
        type: 'warning',
        title: 'Đã có trong mục mua hàng',
        message: `Khóa học "${course.title}" đã nằm trong mục mua hàng của bạn.`,
        duration: 2500,
      });
      return false;
    }

    const newItem = {
      id: course.id,
      title: course.title,
      partner: course.partner || course.provider || '',
      price: Number(course.price ?? course.amount ?? course.amountVnd ?? 0),
      original_price: Number(course.original_price ?? 0),
      is_ai_course: Boolean(course.is_ai_course),
      token_cost: course.token_cost_per_query ?? course.token_cost ?? 0,
      thumbnail_url: course.thumbnail_url || course.image,
      addedAt: new Date().toISOString(),
    };

    const updatedCart = [...currentCart, newItem];
    try {
      localStorage.setItem('nexalearn_cart', JSON.stringify(updatedCart));
    } catch {}
    set({ cart: updatedCart });

    get().addToast({
      type: 'success',
      title: '🛒 Đã thêm vào mục mua hàng!',
      message: `Đã thêm "${course.title}" vào mục mua hàng (${updatedCart.length} khóa học). Bạn có thể tiếp tục chọn khóa học khác hoặc vào Thanh toán!`,
      duration: 3500,
    });
    return true;
  },

  removeFromCart: (courseId) => {
    const currentCart = get().cart || [];
    const updatedCart = currentCart.filter((c) => String(c.id) !== String(courseId));
    try {
      localStorage.setItem('nexalearn_cart', JSON.stringify(updatedCart));
    } catch {}
    set({ cart: updatedCart });
    get().addToast({
      type: 'info',
      title: 'Đã xóa khỏi mục mua hàng',
      message: 'Khóa học đã được gỡ khỏi danh sách thanh toán.',
      duration: 2000,
    });
  },

  clearCart: () => {
    try {
      localStorage.removeItem('nexalearn_cart');
    } catch {}
    set({ cart: [] });
  },
}));

if (typeof window !== 'undefined') {
  window.__appStore = useAppStore;
}

window.addEventListener('nexalearn-session-expired', () => useAppStore.getState().logout(false));

window.addEventListener('nexalearn-session-refreshed', ({ detail }) => {
  if (useAppStore.getState().isAuthenticated) useAppStore.setState({ token: detail });
});
