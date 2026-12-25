/**
 * =========================================================================
 * NEXALEARN V9 - MULTI-AGENT AUTONOMOUS AI ORCHESTRATOR
 * Zero-Hardcode & 100% Real-Time Agentic Learning Architecture
 * =========================================================================
 * Coordinates core autonomous agents:
 * 1. AutonomousCurriculumAgent: Real-time DB-backed course catalog & enrollments
 * 2. DynamicAssessmentAgent: Real-time code sandbox grading via Backend API
 * 3. LiveTelemetryAgent: Cross-tab & multi-user BroadcastChannel + Realtime sync
 * 4. NeuralTranslationAgent: Real-time dynamic multilingual translator (vi/en/jp)
 * 5. SmartCache: Kept as no-op compatibility shim (shadow localStorage cache disabled)
 */

import axiosClient from '../api/axiosClient';
import { deepFixUtf8 } from '../utils/utf8Fixer';
import { translations } from '../i18n/translations';

// Global Real-time Broadcast Channel for Cross-Tab & Multi-Agent Telemetry
const TELEMETRY_CHANNEL_NAME = 'nexalearn_realtime_bus';
let broadcastBus = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    broadcastBus = new BroadcastChannel(TELEMETRY_CHANNEL_NAME);
  }
} catch (e) {
  console.warn('[TelemetryBus] BroadcastChannel not supported, using fallback:', e);
}

// =========================================================================
// 1. SMART CACHE COMPATIBILITY SHIM (Disabled localStorage shadow cache)
// =========================================================================
export const SmartCache = {
  get() {
    return null;
  },
  set() {},
  remove(key) {
    try {
      localStorage.removeItem(`nexalearn_cache_${key}`);
    } catch {}
  },
};

// =========================================================================
// 2. AUTONOMOUS CURRICULUM AGENT
// =========================================================================
export const AutonomousCurriculumAgent = {
  /**
   * Truy vấn danh mục khóa học thời gian thực trực tiếp từ Backend MySQL.
   */
  async fetchDynamicCatalog({ search = '', category = 'Tất Cả', language = 'vi', page = 1 } = {}) {
    const normLang = language === 'ja' ? 'jp' : language;

    try {
      const params = new URLSearchParams();
      if (search && search.trim()) params.append('search', search.trim());
      if (category && category !== 'Tất Cả' && category !== 'All') params.append('category', category);
      if (normLang) params.append('lang', normLang);
      if (page && page > 1) params.append('page', String(page));

      const res = await axiosClient.get(`/courses/?${params.toString()}`, { timeout: 10000 });
      const rawCourses = Array.isArray(res.data)
        ? res.data
        : res.data?.data || res.data?.items || res.data?.courses || [];

      return rawCourses.map((c) => deepFixUtf8(this.normalizeCourseItem(c, normLang)));
    } catch (err) {
      console.warn('[CurriculumAgent] Backend query failed:', err);
      throw err;
    }
  },

  /**
   * Chuẩn hóa khóa học với dữ liệu thực tế từ Backend
   */
  normalizeCourseItem(c, lang = 'vi') {
    const videoUrl = c.video_url || c.videoUrl || '';

    return {
      ...c,
      id: c.id,
      slug: c.slug || (c.id ? `course-${c.id}` : ''),
      title: c.title_i18n ? (c.title_i18n[lang] || c.title) : c.title,
      description: c.description_i18n ? (c.description_i18n[lang] || c.description) : c.description,
      category: c.category_i18n ? (c.category_i18n[lang] || c.category) : (c.category || ''),
      level: c.level || '',
      thumbnail_url: c.thumbnail_url || '',
      instructor_name: c.instructor_name || c.instructor?.name || '',
      instructor: c.instructor || {
        name: c.instructor_name || '',
        email: '',
      },
      rating: c.rating ?? null,
      total_reviews: c.total_reviews ?? 0,
      enrollment_count: c.enrollment_count ?? 0,
      duration_hours: c.duration_hours ?? null,
      total_modules: c.total_modules ?? 0,
      partner: c.partner || '',
      videoUrl,
      is_enrolled: Boolean(c.is_enrolled),
      progress: c.progress ?? 0,
      skills: Array.isArray(c.skills) ? c.skills : [],
      lastUpdated: c.updated_at || c.created_at || null,
    };
  },

  /**
   * Lấy danh sách khóa học thực tế học viên đã đăng ký từ Backend Database
   */
  async fetchEnrolledCourses(userId = null, language = 'vi') {
    const normLang = language === 'ja' ? 'jp' : language;
    if (!localStorage.getItem('access_token')) {
      return [];
    }

    try {
      const res = await axiosClient.get('/courses/', { params: { limit: 100 } });
      const list = Array.isArray(res.data)
        ? res.data
        : res.data?.data || res.data?.items || res.data?.courses || [];
      return list
        .filter((c) => Boolean(c?.is_enrolled))
        .map((item) => deepFixUtf8(this.normalizeCourseItem(item, normLang)));
    } catch (e) {
      console.warn('[CurriculumAgent] Error fetching enrollments:', e);
      return [];
    }
  },

  /**
   * Đồng bộ tiến độ học tập thực tế từ Backend Database
   */
  async updateEnrollmentProgress(userId = null, courseId = null) {
    LiveTelemetryAgent.broadcast('ENROLLMENT_PROGRESS_UPDATED', { userId, courseId });
    return await this.fetchEnrolledCourses(userId);
  },
};

// =========================================================================
// 3. DYNAMIC ASSESSMENT AGENT
// (Proxies real Code Sandbox grading to the Backend API)
// =========================================================================
export const DynamicAssessmentAgent = {
  /**
   * Thực thi và chấm điểm code trực tiếp trên Backend Sandbox
   */
  async judgeSubmission({ code, language = 'python', problem = null, customTestCases = null }) {
    const startTime = performance.now();
    const testCases = customTestCases || (problem ? problem.hiddenTestCases : []) || [];
    if (testCases.length === 0) {
      throw new Error('Không có test case để chấm bài.');
    }

    const res = await axiosClient.post(
      '/sandbox/execute',
      {
        code,
        language,
        test_cases: testCases.map((tc) => ({
          input: tc.input ?? '',
          expected_output: tc.expected ?? tc.expected_output ?? '',
        })),
      },
      { timeout: 15000 }
    );

    const data = res.data || {};
    const testResults = Array.isArray(data.test_results)
      ? data.test_results.map((r, i) => ({
          testCaseIndex: i + 1,
          input: r.input ?? testCases[i]?.input ?? '',
          expected: r.expected_output ?? r.expected ?? testCases[i]?.expected ?? '',
          actual: r.actual_output ?? r.actual ?? '',
          passed: Boolean(r.passed),
          executionTimeMs: r.execution_time_ms ?? 0,
          error: r.error || null,
        }))
      : [];

    const passedCount = testResults.filter((r) => r.passed).length;
    const totalCount = testResults.length || testCases.length;
    const score = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;
    const allPassed = totalCount > 0 && passedCount === totalCount && Boolean(data.success);

    return {
      status: data.status || (allPassed ? 'Accepted' : 'Wrong Answer'),
      score,
      passedCount,
      totalCount,
      executionTimeMs: data.execution_time_ms ?? Math.round(performance.now() - startTime),
      testResults,
      error: data.error || data.stderr || null,
    };
  },
};

// =========================================================================
// 4. LIVE TELEMETRY & WATCHPARTY SYNC AGENT
// (BroadcastChannel & Real-Time Event Bus across tabs & browser windows)
// =========================================================================
export const LiveTelemetryAgent = {
  listeners: new Set(),

  init() {
    if (broadcastBus && !broadcastBus.onmessage) {
      broadcastBus.onmessage = (event) => {
        const { type, payload } = event.data || {};
        this.notify(type, payload, { fromBroadcast: true });
      };
    }
  },

  broadcast(type, payload) {
    if (broadcastBus) {
      try {
        broadcastBus.postMessage({ type, payload, timestamp: Date.now() });
      } catch (e) {
        console.warn('[TelemetryBus] postMessage error:', e);
      }
    }
    this.notify(type, payload, { fromBroadcast: false });
  },

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  },

  notify(type, payload, meta = {}) {
    this.listeners.forEach((cb) => {
      try {
        cb({ type, payload, meta });
      } catch (e) {
        console.error('[TelemetryBus] Listener error:', e);
      }
    });
  },
};

LiveTelemetryAgent.init();

// =========================================================================
// 5. NEURAL TRANSLATION AGENT
// (Real-Time UI & Database Dynamic Multilingual Synchronization)
// =========================================================================
export const NeuralTranslationAgent = {
  currentLanguage: 'vi',

  setLanguage(lang) {
    this.currentLanguage = lang === 'ja' ? 'jp' : lang;
    localStorage.setItem('currentLanguage', this.currentLanguage);
    localStorage.setItem('app_language', this.currentLanguage);
    LiveTelemetryAgent.broadcast('LANGUAGE_CHANGED', { language: this.currentLanguage });
  },

  getLanguage() {
    return localStorage.getItem('currentLanguage') || this.currentLanguage || 'vi';
  },

  t(key, fallback = '') {
    const lang = this.getLanguage();
    const dict = translations[lang] || translations.vi;
    return dict[key] || fallback || key;
  },

  localizeObject(obj, field = 'title') {
    if (!obj) return '';
    const lang = this.getLanguage();
    if (obj[`${field}_i18n`]) {
      return obj[`${field}_i18n`][lang] || obj[`${field}_i18n`].vi || obj[field];
    }
    if (typeof obj[field] === 'object') {
      return obj[field][lang] || obj[field].vi || '';
    }
    return obj[field] || '';
  },
};

export default {
  AutonomousCurriculumAgent,
  DynamicAssessmentAgent,
  LiveTelemetryAgent,
  NeuralTranslationAgent,
  SmartCache,
};
