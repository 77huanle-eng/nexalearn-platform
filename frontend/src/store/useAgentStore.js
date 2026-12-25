/**
 * =========================================================================
 * USE AGENT STORE (NexaLearn V9)
 * Central Zustand Store for 100% Real-Time Multi-Agent & Event Hub Operations
 * =========================================================================
 */

import { create } from 'zustand';
import { parseFastAPIError } from '../api/axiosClient';
import { coursesApi, quantumRoomsApi, sandboxApi } from '../api/endpoints';
import { createRoomWebSocket, realtimeClient } from '../api/streamClient';
import {
  AutonomousCurriculumAgent,
  DynamicAssessmentAgent,
  LiveTelemetryAgent,
  NeuralTranslationAgent,
} from '../services/agentOrchestrator';
import { useAppStore } from './useAppStore';

let telemetryInitialized = false;
let activeRoomSocket = null;
let realtimeMirrorChannel = null;
let latestFetchCoursesSeq = 0;

try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    realtimeMirrorChannel = new BroadcastChannel('nexalearn_realtime_mirror');
  }
} catch { }

function dispatchRealtimeDomEvent(envelope) {
  if (typeof window === 'undefined' || !envelope) return;
  try {
    window.dispatchEvent(new CustomEvent('nexalearn:realtime', { detail: envelope }));
  } catch { }
}

function normalizeWatchPartyMessage(m) {
  if (!m || typeof m !== 'object') return null;
  const sender = m.sender_name || m.user || 'Học viên';
  const text = m.message ?? m.text ?? '';
  const createdAt = m.created_at || null;
  const timeStr =
    m.time ||
    (createdAt
      ? new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  return {
    ...m,
    id: m.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    user: sender,
    sender_name: sender,
    sender_type: m.sender_type || (sender.includes('AI') ? 'AI' : 'USER'),
    text,
    message: text,
    time: timeStr,
    created_at: createdAt,
  };
}

function normalizeLeaderboardRow(item, idx) {
  const score = Number(item.total_score ?? item.score ?? 0);
  const solvedCount = Number(item.solved_count ?? item.problems_solved ?? 0);
  const runtimeMs = item.avg_runtime_ms !== undefined && item.avg_runtime_ms !== null
    ? `${Math.round(Number(item.avg_runtime_ms))}ms`
    : item.time || '0ms';
  return {
    ...item,
    rank: Number(item.rank ?? idx + 1),
    user_id: item.user_id ?? item.id,
    name: item.name || item.full_name || item.email || `Học viên #${item.user_id || idx + 1}`,
    university: item.university || 'NexaLearn Academy',
    score,
    total_score: score,
    solved_count: solvedCount,
    avg_runtime_ms: item.avg_runtime_ms ?? 0,
    time: runtimeMs,
    status: item.status || 'ACTIVE',
    badge: item.badge || (solvedCount > 0 ? `${solvedCount} AC` : 'Active'),
  };
}

export const useAgentStore = create((set, get) => ({
  // 1. DYNAMIC CATALOG & COURSES STREAM
  courses: [],
  coursesError: null,
  enrolledCourses: [],
  isLoadingCourses: false,
  agentStatusText: '',

  // 2. SEARCH & FILTER STATE
  searchQuery: '',
  activeCategory: 'Tất Cả',

  // 3. LIVE CONTEST LEADERBOARD
  liveLeaderboard: [],

  // 4. WATCH PARTY & QUANTUM ROOMS TELEMETRY
  watchPartyRooms: [],
  watchParty: {
    roomId: null,
    roomCode: null,
    title: '',
    hostName: '',
    xrSceneType: 'NEURAL_LAB_3D',
    videoUrl: '',
    currentTime: 0,
    isPlaying: false,
    playbackState: 'paused',
    currentLessonId: null,
    viewerCount: 0,
    participants: [],
    messages: [],
    connected: false,
  },

  // 5. GLOBAL NEURAL LANGUAGE STATE
  currentLanguage: NeuralTranslationAgent.getLanguage(),

  // =========================================================================
  // REALTIME EVENT DISPATCHER (Unified WS + SSE + BroadcastChannel + DOM)
  // =========================================================================
  _handleRealtimeEvent: (envelope, { fromMirror = false } = {}) => {
    if (!envelope || typeof envelope !== 'object') return;
    const evtType = String(envelope.type || envelope.event || '').trim().toUpperCase();
    const data = envelope.data ?? envelope.payload ?? envelope;
    const appStore = useAppStore.getState();

    // Emit DOM event for decoupled pages (CheckoutPage, ForumPage, AdminDashboard, CodeSandboxPage, etc.)
    dispatchRealtimeDomEvent(envelope);

    // Mirror server-originated events to other open browser tabs
    if (!fromMirror && realtimeMirrorChannel && evtType !== 'CONNECTION_CHANGE') {
      try {
        realtimeMirrorChannel.postMessage(envelope);
      } catch { }
    }

    switch (evtType) {
      case 'CONNECTION_CHANGE':
        appStore.setRealtimeConnected?.(Boolean(data?.connected), data?.transport || 'disconnected');
        break;

      case 'CONNECTED':
        appStore.setRealtimeConnected?.(true, realtimeClient.getTransport());
        break;

      case 'NOTIFICATION':
        appStore.pushRealtimeNotification?.(data);
        break;

      case 'NOTIFICATION_READ': {
        const targetId = data?.id;
        if (targetId !== undefined) {
          useAppStore.setState((state) => ({
            notifications: (state.notifications || []).map((n) =>
              String(n.id) === String(targetId) ? { ...n, is_read: true, read: true } : n
            ),
            unreadCount:
              data?.unread_count !== undefined
                ? Number(data.unread_count)
                : Math.max(0, (state.unreadCount || 0) - 1),
          }));
        }
        break;
      }

      case 'NOTIFICATIONS_READ_ALL':
        useAppStore.setState((state) => ({
          notifications: (state.notifications || []).map((n) => ({
            ...n,
            is_read: true,
            read: true,
          })),
          unreadCount: 0,
        }));
        break;

      case 'NOTIFICATIONS_CLEARED':
        if (data?.notif_id !== undefined && data?.notif_id !== null) {
          useAppStore.setState((state) => {
            const next = (state.notifications || []).filter(
              (n) => String(n.id) !== String(data.notif_id)
            );
            return {
              notifications: next,
              unreadCount:
                data?.unread_count !== undefined
                  ? Number(data.unread_count)
                  : next.filter((n) => !n.is_read).length,
            };
          });
        } else {
          useAppStore.setState({ notifications: [], unreadCount: 0 });
        }
        break;

      case 'WALLET_UPDATED': {
        const walletPatch = {};
        if (data?.wallet_balance !== undefined && data?.wallet_balance !== null) {
          walletPatch.wallet_balance = Number(data.wallet_balance);
        } else if (data?.balance_after !== undefined && data?.balance_after !== null) {
          walletPatch.wallet_balance = Number(data.balance_after);
        }
        if (data?.ai_tokens !== undefined && data?.ai_tokens !== null) {
          walletPatch.ai_tokens = Number(data.ai_tokens);
        } else if (data?.tokens_after !== undefined && data?.tokens_after !== null) {
          walletPatch.ai_tokens = Number(data.tokens_after);
        }
        if (Object.keys(walletPatch).length > 0) {
          appStore.updateUser?.(walletPatch);
        }
        appStore.fetchWalletTransactions?.();
        break;
      }

      case 'ORDER_PAID':
      case 'ENROLLMENT_UPDATED':
      case 'CERTIFICATE_ISSUED':
        get().fetchEnrolledCourses();
        appStore.fetchEnrolledCourses?.();
        appStore.initAuth?.();
        appStore.fetchWalletTransactions?.();
        break;

      case 'LESSON_COMPLETED':
      case 'LESSON_PROGRESS_UPDATED':
      case 'QUIZ_SUBMITTED':
        get().fetchEnrolledCourses();
        appStore.fetchEnrolledCourses?.();
        appStore.fetchActivityStreak?.();
        break;

      case 'QUOTA_UPDATED':
      case 'ACCOUNT_STATUS_CHANGED':
        appStore.initAuth?.();
        break;

      case 'CATALOG_UPDATED':
        get().fetchCourses({
          search: appStore.searchQuery,
          category: appStore.selectedCategory,
          language: appStore.currentLanguage,
        });
        break;

      case 'LEADERBOARD_UPDATED':
        get().fetchLeaderboard();
        break;

      case 'PROFILE_UPDATED':
      case 'STREAK_UPDATED': {
        const nextAvatar = data?.avatar_url || envelope?.avatar_url;
        const nextFullName = data?.full_name || envelope?.full_name;
        const patch = {};
        if (nextAvatar !== undefined) patch.avatar_url = nextAvatar;
        if (nextFullName !== undefined) patch.full_name = nextFullName;
        if (data?.learning_streak !== undefined) patch.learning_streak = Number(data.learning_streak);
        if (data?.skill_score !== undefined) patch.skill_score = Number(data.skill_score);
        if (Object.keys(patch).length > 0) {
          appStore.updateUser?.(patch);
        }
        appStore.initAuth?.();
        appStore.fetchActivityStreak?.();
        break;
      }

      default:
        break;
    }
  },

  /**
   * Khởi tạo lắng nghe luồng sự kiện từ RealtimeClient + LiveTelemetry Bus + Cross-Tab Mirror
   */
  initTelemetry: () => {
    if (telemetryInitialized) return;
    telemetryInitialized = true;

    // 1. Unified Realtime Hub (WS + SSE fallback)
    realtimeClient.on('*', (envelope) => {
      get()._handleRealtimeEvent(envelope, { fromMirror: false });
    });

    // 2. Cross-Tab Realtime Mirror
    if (realtimeMirrorChannel) {
      realtimeMirrorChannel.onmessage = (evt) => {
        if (evt?.data) {
          get()._handleRealtimeEvent(evt.data, { fromMirror: true });
        }
      };
    }

    // 3. Legacy BroadcastChannel bus compatibility
    LiveTelemetryAgent.subscribe(({ type, payload }) => {
      if (type === 'LEADERBOARD_UPDATE' && payload) {
        const currentList = get().liveLeaderboard;
        const existsIndex = currentList.findIndex((item) => item.name === payload.user);
        let updatedList;
        if (existsIndex >= 0) {
          updatedList = currentList.map((item, idx) =>
            idx === existsIndex
              ? { ...item, score: payload.score, time: payload.timestamp, status: payload.status }
              : item
          );
        } else {
          updatedList = [
            ...currentList,
            {
              rank: currentList.length + 1,
              name: payload.user || 'Thí Sinh Mới',
              university: 'NexaLearn Academy',
              score: payload.score || 100,
              time: payload.timestamp || 'Mới nộp',
              status: payload.status || 'ACTIVE',
              badge: payload.allPassed ? 'Accepted' : 'Tested',
            },
          ];
        }
        updatedList.sort((a, b) => b.score - a.score);
        set({ liveLeaderboard: updatedList });
      } else if (type === 'LANGUAGE_CHANGED') {
        if (payload?.language) {
          set({ currentLanguage: payload.language });
        }
      }
    });
  },

  /**
   * Truy vấn bảng xếp hạng Sandbox thực tế từ Backend
   */
  fetchLeaderboard: async () => {
    try {
      const res = await sandboxApi.getLeaderboard();
      const rawList = Array.isArray(res) ? res : res?.items || res?.leaderboard || res?.data || [];
      const normalized = rawList.map(normalizeLeaderboardRow);
      set({ liveLeaderboard: normalized });
      return normalized;
    } catch {
      return get().liveLeaderboard;
    }
  },

  /**
   * Truy vấn danh mục khóa học động từ AutonomousCurriculumAgent
   */
  fetchCourses: async (params = {}) => {
    const thisSeq = ++latestFetchCoursesSeq;
    const { searchQuery, activeCategory, currentLanguage } = get();
    const query = params.search !== undefined ? params.search : searchQuery;
    const cat = params.category !== undefined ? params.category : activeCategory;
    const lang = params.language || currentLanguage;

    set({ isLoadingCourses: true, coursesError: null, agentStatusText: 'AutonomousCurriculumAgent đang đồng bộ dữ liệu...' });
    try {
      const result = await AutonomousCurriculumAgent.fetchDynamicCatalog({
        search: query,
        category: cat,
        language: lang,
      });
      if (thisSeq !== latestFetchCoursesSeq) {
        return result;
      }
      set({ courses: result, coursesError: null, isLoadingCourses: false, agentStatusText: '' });
      return result;
    } catch (err) {
      if (thisSeq === latestFetchCoursesSeq) {
        console.error('[AgentStore] fetchCourses error:', err);
        set({
          courses: [],
          coursesError: parseFastAPIError(err),
          isLoadingCourses: false,
          agentStatusText: '',
        });
      }
      return [];
    }
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    get().fetchCourses({ search: query });
  },

  setActiveCategory: (category) => {
    set({ activeCategory: category });
    get().fetchCourses({ category });
  },

  /**
   * Nạp danh sách khóa học thực tế của học viên từ Database Backend
   */
  fetchEnrolledCourses: async () => {
    if (!localStorage.getItem('access_token')) {
      set({ enrolledCourses: [] });
      return [];
    }
    try {
      const res = await coursesApi.getCourses({ limit: 100 });
      const list = Array.isArray(res) ? res : res?.data || [];
      const enrollments = list.filter((c) => Boolean(c?.is_enrolled)).map((c) => {
        const total = Number(c.total_lessons || c.totalLessons || c.modules?.flatMap((m) => m?.lessons || [])?.length || 1);
        const prog = Number(c.progress || 0);
        const completed = Number(c.completed_lessons || c.completedLessons || Math.round((prog / 100) * total));
        return {
          ...c,
          total_lessons: total,
          totalLessons: total,
          completed_lessons: completed,
          completedLessons: completed,
        };
      });
      set({ enrolledCourses: enrollments });
      return enrollments;
    } catch (e) {
      console.error('[AgentStore] fetchEnrolledCourses error:', e);
      set({ enrolledCourses: [] });
      return [];
    }
  },

  /**
   * Đăng ký khóa học mới trực tiếp trên Backend
   */
  enrollCourse: async (course) => {
    const courseId = course?.id ?? course;
    if (!courseId) return [];
    await coursesApi.enroll(courseId);
    const [updated] = await Promise.all([
      get().fetchEnrolledCourses(),
      useAppStore.getState().fetchEnrolledCourses?.() || Promise.resolve([]),
    ]);
    LiveTelemetryAgent.broadcast('ENROLLMENT_PROGRESS_UPDATED', { courseId });
    return updated;
  },

  updateCourseProgress: async () => {
    const [agentEnrolled] = await Promise.all([
      get().fetchEnrolledCourses(),
      useAppStore.getState().fetchEnrolledCourses?.() || Promise.resolve([]),
    ]);
    return agentEnrolled;
  },

  setLanguage: (lang) => {
    NeuralTranslationAgent.setLanguage(lang);
    set({ currentLanguage: lang === 'ja' ? 'jp' : lang });
    get().fetchCourses({ language: lang });
    get().fetchEnrolledCourses();
  },

  judgeCode: async ({ code, language, problem }) => {
    return await DynamicAssessmentAgent.judgeSubmission({ code, language, problem });
  },

  // =========================================================================
  // WATCH PARTY & QUANTUM ROOMS (DB + WebSocket `/ws/v1/rooms/{room_id}`)
  // =========================================================================
  fetchWatchPartyRooms: async () => {
    if (!localStorage.getItem('access_token')) return [];
    try {
      const res = await quantumRoomsApi.list();
      const rooms = Array.isArray(res) ? res : res?.items || res?.rooms || res?.data || [];
      set({ watchPartyRooms: rooms });
      return rooms;
    } catch {
      return get().watchPartyRooms;
    }
  },

  createWatchPartyRoom: async (payload) => {
    const body =
      payload && typeof payload === 'object'
        ? payload
        : { title: String(payload || 'Phòng học NexaLearn'), xr_scene: 'NEURAL_LAB_3D' };
    const created = await quantumRoomsApi.create(body);
    const roomObj = created?.room || created;
    const roomCode = roomObj?.room_code || roomObj?.id || created?.room_code || created?.id;
    await get().fetchWatchPartyRooms();
    if (roomCode) {
      await get().joinWatchPartyRoom(roomCode);
    }
    return created;
  },

  joinWatchPartyRoom: async (roomCode) => {
    if (!roomCode) return null;
    const cleanCode = String(roomCode).trim();

    if (activeRoomSocket) {
      activeRoomSocket.close();
      activeRoomSocket = null;
    }

    let joinData = null;
    try {
      joinData = await quantumRoomsApi.join(cleanCode);
    } catch (err) {
      console.warn('[WatchParty] REST join fallback to WS:', err);
    }

    const room = joinData?.room || joinData || {};
    const resolvedCode = room.room_code || cleanCode;
    const initialParticipants = Array.isArray(joinData?.participants)
      ? joinData.participants
      : [];
    const initialMessages = Array.isArray(joinData?.messages)
      ? joinData.messages.map(normalizeWatchPartyMessage).filter(Boolean)
      : [];

    set((state) => ({
      watchParty: {
        ...state.watchParty,
        roomId: room.id ?? state.watchParty.roomId,
        roomCode: resolvedCode,
        title: room.title || state.watchParty.title || `Study Room ${resolvedCode}`,
        hostName: room.host_name || state.watchParty.hostName,
        xrSceneType: room.xr_scene_type || state.watchParty.xrSceneType,
        currentLessonId: room.current_lesson_id ?? state.watchParty.currentLessonId,
        playbackState: room.playback_state || 'paused',
        isPlaying: room.playback_state === 'playing',
        currentTime: Number(room.playback_time ?? 0),
        participants: initialParticipants,
        viewerCount: initialParticipants.length || Number(room.participant_count ?? 1),
        messages: initialMessages.length > 0 ? initialMessages : state.watchParty.messages,
        connected: true,
      },
    }));

    activeRoomSocket = createRoomWebSocket(resolvedCode, {
      onOpen: () => {
        set((state) => ({
          watchParty: { ...state.watchParty, connected: true },
        }));
      },
      onClose: () => {
        set((state) => ({
          watchParty: { ...state.watchParty, connected: false },
        }));
      },
      onMessage: (envelope) => {
        if (!envelope || typeof envelope !== 'object') return;
        const evt = String(envelope.type || envelope.event || '').toUpperCase();
        const data = envelope.data ?? envelope;

        dispatchRealtimeDomEvent(envelope);

        if (evt === 'ROOM_STATE') {
          const r = data?.room || {};
          const parts = Array.isArray(data?.participants) ? data.participants : [];
          const msgs = Array.isArray(data?.messages)
            ? data.messages.map(normalizeWatchPartyMessage).filter(Boolean)
            : [];
          set((state) => ({
            watchParty: {
              ...state.watchParty,
              roomId: r.id ?? state.watchParty.roomId,
              roomCode: r.room_code || resolvedCode,
              title: r.title || state.watchParty.title,
              hostName: r.host_name || state.watchParty.hostName,
              xrSceneType: r.xr_scene_type || state.watchParty.xrSceneType,
              currentLessonId: r.current_lesson_id ?? state.watchParty.currentLessonId,
              playbackState: r.playback_state || state.watchParty.playbackState,
              isPlaying: r.playback_state === 'playing',
              currentTime: Number(r.playback_time ?? state.watchParty.currentTime ?? 0),
              participants: parts,
              viewerCount: parts.length,
              messages: msgs,
              connected: true,
            },
          }));
        } else if (evt === 'ROOM_PRESENCE') {
          const parts = Array.isArray(data?.participants) ? data.participants : [];
          set((state) => ({
            watchParty: {
              ...state.watchParty,
              participants: parts,
              viewerCount: parts.length,
            },
          }));
        } else if (evt === 'ROOM_CHAT') {
          const normalized = normalizeWatchPartyMessage(data);
          if (!normalized) return;
          set((state) => {
            const exists = state.watchParty.messages.some(
              (m) => String(m.id) === String(normalized.id)
            );
            if (exists) return state;
            return {
              watchParty: {
                ...state.watchParty,
                messages: [...state.watchParty.messages, normalized],
              },
            };
          });
        } else if (evt === 'ROOM_PLAYBACK') {
          set((state) => ({
            watchParty: {
              ...state.watchParty,
              playbackState: data?.playback_state || state.watchParty.playbackState,
              isPlaying:
                data?.playback_state !== undefined
                  ? data.playback_state === 'playing'
                  : data?.action === 'play'
                    ? true
                    : data?.action === 'pause'
                      ? false
                      : state.watchParty.isPlaying,
              currentTime:
                data?.playback_time !== undefined
                  ? Number(data.playback_time)
                  : data?.time !== undefined
                    ? Number(data.time)
                    : state.watchParty.currentTime,
              currentLessonId:
                data?.current_lesson_id ?? data?.lesson_id ?? state.watchParty.currentLessonId,
            },
          }));
        }
      },
    });

    return joinData || { room_code: resolvedCode };
  },

  leaveWatchPartyRoom: async (roomCode = null) => {
    const targetCode = roomCode || get().watchParty?.roomCode;
    if (activeRoomSocket) {
      activeRoomSocket.close();
      activeRoomSocket = null;
    }
    set((state) => ({
      watchParty: { ...state.watchParty, connected: false },
    }));
    if (targetCode) {
      try {
        await quantumRoomsApi.leave(targetCode);
      } catch { }
    }
  },

  syncWatchParty: (patch = {}) => {
    set((state) => ({
      watchParty: { ...state.watchParty, ...patch },
    }));

    if (activeRoomSocket) {
      const action =
        patch.action ||
        (patch.isPlaying === true
          ? 'play'
          : patch.isPlaying === false
            ? 'pause'
            : patch.currentLessonId !== undefined
              ? 'lesson'
              : patch.currentTime !== undefined
                ? 'seek'
                : null);

      if (action) {
        activeRoomSocket.sendJson({
          type: 'PLAYBACK',
          action,
          ...(patch.currentTime !== undefined ? { time: Number(patch.currentTime) } : {}),
          ...(patch.currentLessonId !== undefined ? { lesson_id: patch.currentLessonId } : {}),
        });
      }
    }

    LiveTelemetryAgent.broadcast('WATCH_PARTY_SYNC', patch);
  },

  sendWatchPartyMessage: async (roomIdOrText, msgOrUser = null, askAi = false) => {
    const stateRoomCode = get().watchParty?.roomCode || get().watchParty?.roomId;

    // Support both new signature (roomId, msg, askAi) and legacy (text, user)
    let targetRoomId = stateRoomCode;
    let text = '';
    let legacyUser = null;

    if (askAi !== false || arguments.length >= 3) {
      targetRoomId = roomIdOrText || stateRoomCode;
      text = String(msgOrUser || '').trim();
    } else if (
      stateRoomCode &&
      msgOrUser &&
      (String(roomIdOrText) === String(stateRoomCode) ||
        String(roomIdOrText) === String(get().watchParty?.roomId))
    ) {
      targetRoomId = roomIdOrText;
      text = String(msgOrUser || '').trim();
    } else if (msgOrUser && !stateRoomCode) {
      text = String(roomIdOrText || '').trim();
      legacyUser = msgOrUser;
    } else if (stateRoomCode && !msgOrUser) {
      targetRoomId = stateRoomCode;
      text = String(roomIdOrText || '').trim();
    } else {
      text = String(roomIdOrText || '').trim();
      legacyUser = msgOrUser;
    }

    if (!text) return null;

    const shouldAskAi = Boolean(askAi) || text.toLowerCase().includes('@ai');

    if (targetRoomId && localStorage.getItem('access_token')) {
      if (!shouldAskAi && activeRoomSocket && activeRoomSocket.getReadyState() === 1) {
        activeRoomSocket.sendJson({ type: 'CHAT', message: text });
        return { ok: true, transport: 'ws' };
      }

      const res = await quantumRoomsApi.chat(targetRoomId, {
        message: text,
        ask_ai: shouldAskAi,
      });

      const appended = [];
      if (res?.user_message) appended.push(normalizeWatchPartyMessage(res.user_message));
      if (res?.ai_reply) appended.push(normalizeWatchPartyMessage(res.ai_reply));

      if (appended.length > 0) {
        set((state) => {
          const existingIds = new Set(state.watchParty.messages.map((m) => String(m.id)));
          const fresh = appended.filter((m) => m && !existingIds.has(String(m.id)));
          return {
            watchParty: {
              ...state.watchParty,
              messages: [...state.watchParty.messages, ...fresh],
            },
          };
        });
      }
      return res;
    }

    // Fallback for unauthenticated/local preview
    const newMsg = {
      id: Date.now(),
      user: legacyUser || 'Học Viên Hiện Tại',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    set((state) => ({
      watchParty: {
        ...state.watchParty,
        messages: [...state.watchParty.messages, newMsg],
      },
    }));
    LiveTelemetryAgent.broadcast('WATCH_PARTY_MSG', newMsg);
    return newMsg;
  },
}));

// Khởi tạo telemetry & dữ liệu nền
useAgentStore.getState().initTelemetry();
useAgentStore.getState().fetchCourses();
useAgentStore.getState().fetchEnrolledCourses();

export default useAgentStore;

if (typeof window !== 'undefined') {
  window.__agentStore = useAgentStore;
}
