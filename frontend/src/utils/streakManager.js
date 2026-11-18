/**
 * =========================================================================
 * REAL-TIME LEARNING STREAK & ACTIVITY TRACKER (NexaLearn V9)
 * - 100% Dynamic Date Math (Local ISO Week: Monday -> Sunday)
 * - Synced with Backend `/api/v1/auth/activity-streak` when authenticated
 * - Real Streak Counting (Consecutive Days)
 * - Multi-lingual Labels (vi, en, jp/ja)
 * =========================================================================
 */

const STORAGE_KEY = 'nexalearn_learning_activity_log_v2';
let backendStreakSnapshot = null;

/**
 * Format local Date object to YYYY-MM-DD (matches user's local timezone)
 */
export function formatLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return formatLocalDate(new Date());
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retrieve all learning activities from localStorage (starts empty until user logs real activity)
 */
export function getActivityLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Save activity logs to localStorage and dispatch custom update event
 */
export function saveActivityLogs(logs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexalearn_study_activity_updated', { detail: logs }));
    }
  } catch (err) {
    console.error('Failed to save activity logs:', err);
  }
}

/**
 * Merge and synchronize streak & activity events from Backend `/auth/activity-streak`
 */
export function syncStreakFromBackend(backendData) {
  if (!backendData || typeof backendData !== 'object') {
    return calculateStreakAndWeeklyMetrics();
  }

  backendStreakSnapshot = {
    current_streak:
      backendData.current_streak !== undefined && backendData.current_streak !== null
        ? Number(backendData.current_streak)
        : null,
    total_active_days:
      backendData.total_active_days !== undefined && backendData.total_active_days !== null
        ? Number(backendData.total_active_days)
        : null,
    active_dates: Array.isArray(backendData.active_dates) ? backendData.active_dates : [],
    events: Array.isArray(backendData.events)
      ? backendData.events
      : Array.isArray(backendData.items)
        ? backendData.items
        : [],
  };

  const existingLogs = getActivityLogs();
  const existingIds = new Set(existingLogs.map((l) => String(l.id)));
  const merged = [...existingLogs];

  backendStreakSnapshot.events.forEach((ev) => {
    const extId = `backend-${ev.id || `${ev.event_type || 'act'}-${ev.created_at || ''}`}`;
    if (existingIds.has(extId)) return;
    existingIds.add(extId);

    const createdAt = ev.created_at || ev.timestamp || new Date().toISOString();
    merged.push({
      id: extId,
      date: ev.date || formatLocalDate(new Date(createdAt)),
      timestamp: createdAt,
      type: String(ev.event_type || ev.type || 'learning').toLowerCase(),
      title: ev.title || ev.metadata_json?.title || ev.event_type || 'Hoạt động học tập',
      courseId: ev.course_id ?? ev.courseId ?? null,
      lessonId: ev.lesson_id ?? ev.lessonId ?? null,
      minutes: Math.max(5, Number(ev.minutes || ev.metadata_json?.minutes || 15)),
      completed: true,
      synced: true,
    });
  });

  // Also ensure any active_dates strings without explicit events are represented
  const coveredDates = new Set(merged.map((l) => l.date));
  backendStreakSnapshot.active_dates.forEach((dateStr) => {
    if (dateStr && !coveredDates.has(dateStr)) {
      coveredDates.add(dateStr);
      merged.push({
        id: `backend-date-${dateStr}`,
        date: dateStr,
        timestamp: `${dateStr}T12:00:00.000Z`,
        type: 'learning',
        title: 'Hoạt động học tập được xác thực',
        courseId: null,
        lessonId: null,
        minutes: 15,
        completed: true,
        synced: true,
      });
    }
  });

  saveActivityLogs(merged);
  return calculateStreakAndWeeklyMetrics();
}

export function clearSyncedStreak() {
  backendStreakSnapshot = null;
}

/**
 * Record a real study action (video watch, quiz pass, code run, check-in)
 */
export function recordStudySession({
  type = 'video',
  title = 'Bài học trực tuyến',
  minutes = 15,
  courseId = 1,
  lessonId = 1,
} = {}) {
  const logs = getActivityLogs();
  const todayStr = formatLocalDate(new Date());

  const newEntry = {
    id: `activity-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    date: todayStr,
    timestamp: new Date().toISOString(),
    type,
    title,
    courseId,
    lessonId,
    minutes: Math.max(5, Number(minutes) || 15),
    completed: true,
  };

  const updatedLogs = [...logs, newEntry];
  saveActivityLogs(updatedLogs);
  return newEntry;
}

/**
 * Calculate the 7 days of the current week (Monday to Sunday)
 */
export function getWeekDaysList(locale = 'vi') {
  const now = new Date();
  const todayStr = formatLocalDate(now);

  // JavaScript: 0 is Sunday, 1 is Monday ... 6 is Saturday
  const currentDayOfWeek = now.getDay();
  // In ISO 8601, week starts on Monday (distance to Monday)
  const distanceToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;

  const monday = new Date(now);
  monday.setDate(now.getDate() + distanceToMonday);
  monday.setHours(0, 0, 0, 0);

  const labels = {
    vi: {
      short: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
      full: ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'],
      today: 'Hôm nay',
    },
    en: {
      short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      full: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      today: 'Today',
    },
    jp: {
      short: ['月', '火', '水', '木', '金', '土', '日'],
      full: ['月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日', '日曜日'],
      today: '今日',
    },
  };

  const normLocale = locale === 'ja' ? 'jp' : labels[locale] ? locale : 'vi';
  const langConfig = labels[normLocale];

  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = formatLocalDate(d);

    const isToday = dateStr === todayStr;
    const isPast = d < new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const isFuture = d > new Date(now.getFullYear(), now.getMonth(), now.getDate());

    days.push({
      index: i,
      dayKey: labels.vi.short[i], // Stable internal key: T2..CN
      shortLabel: langConfig.short[i],
      fullLabel: isToday ? langConfig.today : langConfig.full[i],
      dateStr,
      date: d,
      isToday,
      isPast,
      isFuture,
    });
  }

  return days;
}

/**
 * Calculate dynamic real streak count & weekly metrics
 */
export function calculateStreakAndWeeklyMetrics(locale = 'vi') {
  const logs = getActivityLogs();
  const weekDays = getWeekDaysList(locale);
  const todayStr = formatLocalDate(new Date());

  // Group activities by date
  const activityByDate = {};
  logs.forEach((log) => {
    if (!log.date) return;
    if (!activityByDate[log.date]) {
      activityByDate[log.date] = {
        totalMinutes: 0,
        count: 0,
        items: [],
      };
    }
    activityByDate[log.date].totalMinutes += Number(log.minutes) || 15;
    activityByDate[log.date].count += 1;
    activityByDate[log.date].items.push(log);
  });

  // Attach completion status to each of the 7 calendar days
  const calendarDays = weekDays.map((day) => {
    const dayData = activityByDate[day.dateStr];
    const isCompleted = Boolean(dayData && dayData.count > 0);
    return {
      ...day,
      completed: isCompleted,
      minutes: dayData ? dayData.totalMinutes : 0,
      lessonsCount: dayData ? dayData.count : 0,
    };
  });

  // Calculate Streak: consecutive active days leading up to today (or yesterday if today pending)
  let streak = 0;
  const now = new Date();
  const isStudiedToday = Boolean(activityByDate[todayStr] && activityByDate[todayStr].count > 0);

  // Start checking from today if studied, otherwise check starting from yesterday
  const checkPointer = new Date(now);
  if (!isStudiedToday) {
    checkPointer.setDate(checkPointer.getDate() - 1);
  }

  while (true) {
    const checkStr = formatLocalDate(checkPointer);
    const dayData = activityByDate[checkStr];
    if (dayData && dayData.count > 0) {
      streak += 1;
      checkPointer.setDate(checkPointer.getDate() - 1);
    } else {
      break;
    }
  }

  if (
    backendStreakSnapshot &&
    backendStreakSnapshot.current_streak !== null &&
    !Number.isNaN(backendStreakSnapshot.current_streak)
  ) {
    streak = Math.max(streak, backendStreakSnapshot.current_streak);
  }

  // Calculate weekly metrics
  let daysStudiedThisWeek = 0;
  let totalMinutesThisWeek = 0;
  let weekLessonsCount = 0;

  calendarDays.forEach((d) => {
    if (d.completed) {
      daysStudiedThisWeek += 1;
      totalMinutesThisWeek += d.minutes;
      weekLessonsCount += d.lessonsCount;
    }
  });

  const weekStudyHours = (totalMinutesThisWeek / 60).toFixed(1);

  return {
    calendarDays,
    streakDays: streak,
    isStudiedToday,
    daysStudiedThisWeek,
    weekStudyHours: Number(weekStudyHours) > 0 ? weekStudyHours : '0.0',
    weekLessonsCount,
    totalMinutesThisWeek,
    totalActiveDays:
      backendStreakSnapshot?.total_active_days ?? Object.keys(activityByDate).length,
  };
}
