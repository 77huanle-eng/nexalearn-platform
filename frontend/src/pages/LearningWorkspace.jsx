import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { videoApi, toolsApi, coursesApi, authApi, quantumRoomsApi } from '../api/endpoints';
import { createRoomWebSocket, realtimeClient } from '../api/streamClient';
import axiosClient, { normalizeData, streamAgentChat, parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import GenerativeUI from '../components/GenerativeUI';
import { SkeletonLoader, EmptyState } from '../components/CommonUI';
import {
  Play,
  Code2,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Sparkles,
  Send,
  Headphones,
  Layers,
  Swords,
  BookMarked,
  CheckCircle2,
  ListOrdered,
  Award,
  ChevronRight,
  ChevronLeft,
  GraduationCap,
  RotateCcw,
  RotateCw,
  Settings,
  Check,
  Tv,
  Users,
  Radio,
  LogOut,
  Plus,
  Copy,
  Bot,
  X,
} from 'lucide-react';

export default function LearningWorkspace() {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const {
    addToast,
    user,
    updateUser,
    activeCourseId,
    walletBalance = 0,
    aiTokens = 500,
  } = useAppStore();

  const playerContainerRef = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const topMaskTimerRef = useRef(null);
  const youtubeIframeRef = useRef(null);
  const transcriptContainerRef = useRef(null);
  const transcriptItemRefs = useRef({});
  const chatBottomRef = useRef(null);
  const chatContainerRef = useRef(null);

  // Cuộn mượt DUY NHẤT trong khung chat, tuyệt đối không giật scroll của trang web (window)
  const scrollToChatBottom = (behavior = 'smooth') => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior,
      });
    }
  };

  // Video State
  const [videoData, setVideoData] = useState(null);
  const [lessonError, setLessonError] = useState(null);
  const [resolvedQuizId, setResolvedQuizId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [showTopMask, setShowTopMask] = useState(false);
  const [isPlayerHovered, setIsPlayerHovered] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [prevVolume, setPrevVolume] = useState(0.85);
  const [progressLogged, setProgressLogged] = useState(false);
  const [selectedTranscriptIndex, setSelectedTranscriptIndex] = useState(0);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCategory, setCourseCategory] = useState('');
  const [nextLesson, setNextLesson] = useState(null);
  const [prevLesson, setPrevLesson] = useState(null);
  const [courseProgress, setCourseProgress] = useState(0);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const ytPlayerRef = useRef(null);
  const [totalLessonsInCourse, setTotalLessonsInCourse] = useState(1);
  const [completedCountInCourse, setCompletedCountInCourse] = useState(0);
  const [completingLesson, setCompletingLesson] = useState(false);

  // Quality & Playback Speed Controls
  const [quality, setQuality] = useState('1080p');
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [settingsTab, setSettingsTab] = useState('quality'); // 'quality' | 'speed'
  const [isSwitchingQuality, setIsSwitchingQuality] = useState(false);
  const pendingResumeRef = useRef(null);
  const nextLessonRef = useRef(nextLesson);
  useEffect(() => {
    nextLessonRef.current = nextLesson;
  }, [nextLesson]);

  const durationRef = useRef(duration);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  const progressLoggedRef = useRef(progressLogged);
  useEffect(() => { progressLoggedRef.current = progressLogged; }, [progressLogged]);

  const lessonIdRef = useRef(lessonId);
  useEffect(() => {
    lessonIdRef.current = lessonId;
    setProgressLogged(false);
    progressLoggedRef.current = false;
  }, [lessonId]);

  const lastSavedTimeRef = useRef(0);

  // ==================== LIVE WATCH PARTY / STUDY ROOM STATE ====================
  const [isWatchPartyOpen, setIsWatchPartyOpen] = useState(false);
  const [watchRooms, setWatchRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [roomMessages, setRoomMessages] = useState([]);
  const [roomChatInput, setRoomChatInput] = useState('');
  const [askAiMentor, setAskAiMentor] = useState(false);
  const [roomConnected, setRoomConnected] = useState(false);
  const [roomJoining, setRoomJoining] = useState(false);
  const [roomSending, setRoomSending] = useState(false);
  const [lastPlaybackNote, setLastPlaybackNote] = useState(null);

  const roomWsRef = useRef(null);
  const activeRoomCodeRef = useRef(null);
  const isApplyingRemotePlaybackRef = useRef(false);
  const roomChatContainerRef = useRef(null);

  const syncLessonCompletionRewards = async () => {
    try {
      await Promise.allSettled([
        useAgentStore.getState().fetchEnrolledCourses(),
        useAppStore.getState().fetchEnrolledCourses?.(),
        useAppStore.getState().initAuth(),
        useAppStore.getState().fetchNotifications(),
        useAppStore.getState().fetchActivityStreak(),
      ]);
    } catch {
      // ignore background refresh error
    }
  };

  // Dynamic Video Stream URL mapped to active quality (never hardcode /videos/1/stream)
  const videoSourceUrl = useMemo(() => {
    const rawUrl = videoData?.video_url || videoData?.videoUrl || '';
    if (!rawUrl) return '';
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return rawUrl;
    }
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}quality=${quality.toLowerCase()}`;
  }, [videoData?.video_url, videoData?.videoUrl, quality]);

  const isYouTubeVideo = useMemo(() => {
    const raw = videoData?.video_url || videoData?.videoUrl || videoSourceUrl || '';
    return Boolean(videoData?.is_youtube || raw.includes('youtube.com') || raw.includes('youtu.be'));
  }, [videoData, videoSourceUrl]);

  const youtubeEmbedSrc = useMemo(() => {
    const raw = videoData?.video_url || videoData?.videoUrl || videoSourceUrl || '';
    let base = 'https://www.youtube.com/embed/P5cGeDKOIP0';
    if (raw.includes('/embed/')) {
      base = raw.split('?')[0];
    } else {
      const m = raw.match(/(?:v=|\/|youtu\.be\/)([0-9A-Za-z_-]{11})/);
      if (m) base = `https://www.youtube.com/embed/${m[1]}`;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return (
      `${base}?enablejsapi=1&controls=0&modestbranding=1&rel=0&iv_load_policy=3` +
      `&disablekb=1&fs=0&playsinline=1&cc_load_policy=0&origin=${encodeURIComponent(origin)}`
    );
  }, [videoData, videoSourceUrl]);

  // Kiểm tra khóa học có phải dành cho lập trình viên / công nghệ thông tin hay không
  const isProgrammingCourse = useMemo(() => {
    const rawCategory = (courseCategory || videoData?.course_category || videoData?.category || '').toLowerCase();
    const rawTitle = (courseTitle || videoData?.course_title || videoData?.title || '').toLowerCase();
    const rawCombined = `${rawCategory} ${rawTitle}`;

    // Các ngành nghề phi công nghệ (Nail, Spa, làm đẹp, ẩm thực, tiếng Anh giao tiếp thông thường...)
    const nonItKeywords = [
      'nail', 'móng', 'spa', 'làm đẹp', 'nấu ăn', 'ẩm thực',
      'tiếng anh giao tiếp', 'giao tiếp công sở', 'ngôn ngữ & giao tiếp',
      'bán hàng', 'sales', 'marketing', 'kế toán', 'nhân sự', 'quản trị kinh doanh', 'văn phòng'
    ];
    const isExplicitlyNonIt = nonItKeywords.some((kw) => rawCombined.includes(kw));

    // Các từ khóa kỹ thuật lập trình / phát triển phần mềm
    const itKeywords = [
      'lập trình', 'code', 'coding', 'developer', 'software', 'programming',
      'web development', 'frontend', 'front-end', 'backend', 'back-end',
      'fullstack', 'full-stack', 'golang', 'python', 'javascript', 'typescript',
      'react', 'vue', 'angular', 'node', 'java', 'c++', 'c#', 'rust', 'php',
      'fastapi', 'django', 'spring', 'microservices', 'devops', 'docker', 'kubernetes',
      'data science', 'machine learning', 'ai & machine learning', 'cybersecurity',
      'api', 'kafka', 'wasm', 'database', 'sql', 'concurrency', 'goroutine'
    ];
    const hasItKeywords = itKeywords.some((kw) => rawCombined.includes(kw));

    if (isExplicitlyNonIt && !hasItKeywords) {
      return false;
    }
    return hasItKeywords;
  }, [courseCategory, videoData, courseTitle]);

  // Kiểm tra học viên có ngành nghề / chuyên môn là lập trình viên hay không
  const isProgrammerUser = useMemo(() => {
    if (!user) return false;
    const headline = (user.headline || user.student_profile?.headline || '').toLowerCase();
    const track = (user.learning_track || user.student_profile?.learning_track || '').toLowerCase();
    const org = (user.organization || user.student_profile?.organization || '').toLowerCase();
    const bio = (user.bio || '').toLowerCase();
    const userText = `${headline} ${track} ${org} ${bio}`;

    const devKeywords = [
      'lập trình', 'developer', 'dev', 'programmer', 'coder',
      'kỹ sư phần mềm', 'software engineer', 'it', 'cntt',
      'full stack', 'fullstack', 'backend', 'frontend', 'web dev',
      'software', 'computer science', 'khoa học máy tính',
      'ai & multi-agent systems', 'full-stack software engineering',
      'post-quantum cybersecurity', 'data science & mlops'
    ];

    return devKeywords.some((kw) => userText.includes(kw));
  }, [user]);

  // Chỉ hiển thị nút Bài Tập Sandbox khi khóa học là lập trình HOẶC học viên là lập trình viên
  const canAccessSandbox = isProgrammingCourse || isProgrammerUser;

  // Active Tool Tab
  const [activeToolTab, setActiveToolTab] = useState('podcast'); // 'podcast' | 'flashcards' | 'debate' | 'journal'

  // AI Chat State (đồng bộ theo bài học hiện tại)
  const buildWelcomeMessage = (lessonTitleText, courseTitleText) => {
    const lessonPart = lessonTitleText
      ? ` bài "${lessonTitleText}"${courseTitleText ? ` (${courseTitleText})` : ''}`
      : ' bài học hiện tại';
    return {
      id: `welcome-${lessonId || 'init'}`,
      sender: 'ai',
      isWelcome: true,
      text: `Chào bạn! Mình là NexaLearn AI Coach — Trợ giảng AI phụ trách${lessonPart}. Bạn có thể hỏi mình bất kỳ điều gì về nội dung bài giảng, yêu cầu tóm tắt ý chính hoặc lấy ví dụ thực tế!`,
    };
  };

  const buildDebateWelcomeMessage = (lessonTitleText) => ({
    sender: 'ai',
    isWelcome: true,
    text: lessonTitleText
      ? `Chào bạn! Mình là NexaLearn AI Mentor. Hãy chia sẻ một quan điểm hoặc nhận định của bạn về bài "${lessonTitleText}" để chúng ta cùng tranh biện và đào sâu kiến thức nhé!`
      : 'Chào bạn! Mình là NexaLearn AI Mentor. Hãy đưa ra quan điểm hoặc nhận định của bạn về bài học này để cùng tranh biện theo phương pháp Socratic!',
  });

  const [chatMessages, setChatMessages] = useState(() => [buildWelcomeMessage('', '')]);
  const [inputMessage, setInputMessage] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);

  // Podcast & Transcript Language State
  const [transcriptLang, setTranscriptLang] = useState('bilingual'); // 'vi' | 'bilingual' | 'en'
  const [podcastLang, setPodcastLang] = useState('vi'); // 'vi' | 'en'
  const [podcastData, setPodcastData] = useState(null);
  const [podcastPlaying, setPodcastPlaying] = useState(false);
  const [podcastCurrentTime, setPodcastCurrentTime] = useState(0);
  const [podcastDuration, setPodcastDuration] = useState(180);
  const [podcastSpeed, setPodcastSpeed] = useState(1);
  const [podcastError, setPodcastError] = useState(null);

  // Flashcards State
  const [flashcards, setFlashcards] = useState([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // Socratic Debate State
  const [debateArgument, setDebateArgument] = useState('');
  const [debateHistory, setDebateHistory] = useState(() => [buildDebateWelcomeMessage('')]);
  const [isDebating, setIsDebating] = useState(false);

  // Learning Journal State
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState('');

  // 1. Load Video and Learning Tools Data from FastAPI
  useEffect(() => {
    setChatMessages([buildWelcomeMessage('', '')]);
    setDebateHistory([buildDebateWelcomeMessage('')]);
    fetchLessonData();
  }, [lessonId]);

  // Đồng bộ lời chào AI Coach & Socratic Debate theo đúng bài học đang mở
  useEffect(() => {
    const activeLessonTitle = videoData?.title || '';
    if (!activeLessonTitle && !courseTitle) return;

    setChatMessages((prev) => {
      const nextWelcome = buildWelcomeMessage(activeLessonTitle, courseTitle);
      if (prev.length === 0) return [nextWelcome];
      if (prev[0]?.isWelcome) {
        return [nextWelcome, ...prev.slice(1)];
      }
      return prev;
    });

    setDebateHistory((prev) => {
      const nextDebateIntro = buildDebateWelcomeMessage(activeLessonTitle);
      if (prev.length === 0) return [nextDebateIntro];
      if (prev[0]?.isWelcome) {
        return [nextDebateIntro, ...prev.slice(1)];
      }
      return prev;
    });
  }, [lessonId, videoData?.title, courseTitle]);

  const loadPodcast = async (lang = podcastLang) => {
    try {
      const res = await axiosClient.get(`/learning-tools/podcast/${lessonId}`, {
        params: { lang },
      });
      const pData = normalizeData(res);
      if (pData) setPodcastData(pData);
      return pData;
    } catch {
      try {
        const pData = await toolsApi.getPodcast(lessonId);
        if (pData) setPodcastData(pData);
        return pData;
      } catch {
        return null;
      }
    }
  };

  const fetchLessonData = async () => {
    setLoading(true);
    setLessonError(null);
    setProgressLogged(false);
    setPodcastPlaying(false);
    setPodcastError(null);
    setPodcastCurrentTime(0);
    setResolvedQuizId(null);

    if (!lessonId) {
      setLessonError('Thiếu mã bài học hợp lệ.');
      setLoading(false);
      return;
    }

    let loadedData = null;
    try {
      const data = await videoApi.getVideoDetail(lessonId);
      if (data && (data.video_url || data.title || data.id)) {
        loadedData = data;
      } else {
        throw new Error('Không tìm thấy dữ liệu bài học.');
      }
    } catch (err) {
      // Nếu đường dẫn mặc định (/learn/1) không tồn tại trong DB, tự động chuyển sang bài học miễn phí / đã đăng ký đầu tiên
      if (String(lessonId) === '1' || err?.response?.status === 404) {
        try {
          const coursesRes = await coursesApi.getCourses({ limit: 30 });
          const rawList = Array.isArray(coursesRes) ? coursesRes : coursesRes?.data || [];
          // Ưu tiên khóa đã đăng ký hoặc khóa miễn phí (price === 0) để học viên mở là xem được ngay
          const prioritized = [
            ...rawList.filter((c) => c?.is_enrolled || Number(c?.price || 0) === 0),
            ...rawList.filter((c) => !c?.is_enrolled && Number(c?.price || 0) > 0),
          ];
          for (const c of prioritized.slice(0, 8)) {
            const detail = await coursesApi.getCourseDetail(c.id);
            const firstL = (detail?.syllabus || detail?.modules || []).flatMap((m) => m?.lessons || [])[0];
            if (firstL?.id && String(firstL.id) !== String(lessonId)) {
              navigate(`/learn/${firstL.id}`, { replace: true });
              return;
            }
          }
        } catch {
          // fall through to normal error state
        }
      }
      setLessonError(parseFastAPIError(err));
      setLoading(false);
      return;
    }

    setVideoData(loadedData);
    if (loadedData?.course_category) {
      setCourseCategory(loadedData.course_category);
    }
    if (loadedData?.course_title) {
      setCourseTitle(loadedData.course_title);
    }
    if (Array.isArray(loadedData?.notes)) {
      setNotes(loadedData.notes);
    }
    if (loadedData?.is_completed || loadedData?.isCompleted) {
      setProgressLogged(true);
    }

    // Resolve real quizId and course syllabus (prev/next lesson & progress)
    const directQuizId = loadedData?.quiz_id || loadedData?.quizId;
    if (directQuizId) {
      setResolvedQuizId(directQuizId);
    }

    const courseLookupId = loadedData?.course_id || activeCourseId;
    if (courseLookupId) {
      try {
        const courseDetail = await coursesApi.getCourseDetail(courseLookupId);
        const modules = courseDetail?.syllabus || courseDetail?.modules || [];
        setCourseTitle(courseDetail?.title || '');
        if (courseDetail?.category) {
          setCourseCategory(courseDetail.category);
        }
        const allLessons = modules.flatMap((m) => m?.lessons || []);
        const curIdx = allLessons.findIndex((l) => String(l.id) === String(lessonId));
        const prev = curIdx > 0 ? allLessons[curIdx - 1] : null;
        const next = curIdx >= 0 && curIdx < allLessons.length - 1 ? allLessons[curIdx + 1] : null;
        setPrevLesson(prev);
        setNextLesson(next);
        nextLessonRef.current = next;

        const completedCount = allLessons.filter(
          (l) => l.is_completed || l.completed || String(l.id) === String(lessonId && (loadedData?.is_completed || loadedData?.isCompleted) ? lessonId : -1)
        ).length;
        const totalCount = allLessons.length || 1;
        setTotalLessonsInCourse(totalCount);
        setCompletedCountInCourse(completedCount);
        const pct = Math.round((completedCount / totalCount) * 100);
        const resolvedProg = (courseDetail?.progress !== undefined && Number(courseDetail.progress) > 0)
          ? Number(courseDetail.progress)
          : pct;
        setCourseProgress(resolvedProg);

        if (!directQuizId) {
          let foundQuiz = null;
          for (const mod of modules) {
            for (const l of mod?.lessons || []) {
              if (l.quiz_id || l.quizId) {
                foundQuiz = l.quiz_id || l.quizId;
                break;
              }
            }
            if (foundQuiz) break;
          }
          if (!foundQuiz && Array.isArray(courseDetail?.quizzes) && courseDetail.quizzes[0]?.id) {
            foundQuiz = courseDetail.quizzes[0].id;
          }
          if (foundQuiz) setResolvedQuizId(foundQuiz);
        }
      } catch {
        // Course lookup optional
      }
    }

    setLoading(false);

    // Load Podcast & Flashcards asynchronously
    await loadPodcast(podcastLang);

    try {
      const fData = await toolsApi.getFlashcards(lessonId);
      const cards = Array.isArray(fData) ? fData : (fData?.cards || []);
      setFlashcards(cards);
    } catch {
      // Gracefully handled
    }
  };

  const parseTimeToSeconds = (val) => {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const parts = val.split(':').map(Number);
      if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        return parts[0] * 60 + parts[1];
      }
      if (parts.length === 3 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1]) && !Number.isNaN(parts[2])) {
        return parts[0] * 3600 + parts[1] * 60 + parts[2];
      }
    }
    return 0;
  };

  // 2. Video Time Update & Synchronized Interactive Transcript
  const syncTranscriptToTime = (currentSec) => {
    if (videoData?.transcripts && videoData.transcripts.length > 0) {
      for (let i = videoData.transcripts.length - 1; i >= 0; i--) {
        const seg = videoData.transcripts[i];
        const segSec = seg.seconds !== undefined ? seg.seconds : parseTimeToSeconds(seg.time);
        if (currentSec >= segSec) {
          setSelectedTranscriptIndex((prev) => (prev !== i ? i : prev));
          break;
        }
      }
    }
  };

  const seekYouTube = (seconds, autoplay = true) => {
    if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
      try {
        ytPlayerRef.current.seekTo(seconds, true);
        if (autoplay && typeof ytPlayerRef.current.playVideo === 'function') {
          ytPlayerRef.current.playVideo();
        }
        return;
      } catch {}
    }
    if (!youtubeIframeRef.current?.contentWindow) return;
    try {
      youtubeIframeRef.current.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'seekTo',
          args: [seconds, true],
        }),
        '*'
      );
      if (autoplay) {
        youtubeIframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'playVideo',
            args: [],
          }),
          '*'
        );
      }
    } catch (e) {
      console.warn('YouTube postMessage seek failed:', e);
    }
  };

  const applyRemotePlayback = (payload) => {
    if (!payload) return;
    if (payload.updated_by?.user_id && user?.id && Number(payload.updated_by.user_id) === Number(user.id)) {
      return;
    }

    const action = String(payload.action || '').toLowerCase();
    const targetLessonId = payload.lesson_id ?? payload.current_lesson_id;
    const targetTime =
      typeof payload.time === 'number'
        ? payload.time
        : typeof payload.playback_time === 'number'
          ? payload.playback_time
          : null;
    const targetState = String(payload.playback_state || '').toLowerCase();
    const who = payload.updated_by?.full_name || 'Thành viên phòng';

    if (action === 'lesson' && targetLessonId && String(targetLessonId) !== String(lessonId)) {
      setLastPlaybackNote(`${who} đã chuyển sang bài học #${targetLessonId}`);
      addToast({
        type: 'info',
        title: 'Watch Party chuyển bài học',
        message: `${who} đã chuyển phòng học sang bài #${targetLessonId}.`,
        duration: 3000,
      });
      navigate(`/learn/${targetLessonId}`);
      return;
    }

    isApplyingRemotePlaybackRef.current = true;
    try {
      const shouldPlay = action === 'play' || (action !== 'pause' && targetState === 'playing');
      const shouldPause = action === 'pause' || (action !== 'play' && targetState === 'paused');

      if (typeof targetTime === 'number' && !Number.isNaN(targetTime)) {
        setCurrentTime(targetTime);
        syncTranscriptToTime(targetTime);
        if (isYouTubeVideo) {
          seekYouTube(targetTime, shouldPlay);
        } else if (videoRef.current) {
          if (Math.abs((videoRef.current.currentTime || 0) - targetTime) > 0.8) {
            videoRef.current.currentTime = targetTime;
          }
        }
      }

      if (shouldPlay) {
        if (isYouTubeVideo) {
          youtubeIframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
            '*'
          );
        } else if (videoRef.current) {
          videoRef.current.play().catch(() => { });
        }
        setIsPlaying(true);
      } else if (shouldPause) {
        if (isYouTubeVideo) {
          youtubeIframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
            '*'
          );
        } else if (videoRef.current) {
          videoRef.current.pause();
        }
        setIsPlaying(false);
      }

      const actionLabel =
        action === 'play'
          ? 'đã phát video'
          : action === 'pause'
            ? 'đã tạm dừng video'
            : `đã tua tới ${formatSeconds(targetTime || 0)}`;
      setLastPlaybackNote(`${who} ${actionLabel}`);
    } finally {
      setTimeout(() => {
        isApplyingRemotePlaybackRef.current = false;
      }, 450);
    }
  };

  const sendWatchPartyPlayback = (action, timeValue, targetLessonId) => {
    if (!roomWsRef.current || !activeRoomCodeRef.current || isApplyingRemotePlaybackRef.current) return;
    const payload = {
      type: 'PLAYBACK',
      action,
      time: typeof timeValue === 'number' ? Math.round(timeValue * 10) / 10 : Math.round(currentTime * 10) / 10,
    };
    const resolvedLesson = targetLessonId ?? (Number(lessonId) || undefined);
    if (resolvedLesson) payload.lesson_id = resolvedLesson;
    roomWsRef.current.sendJson(payload);
  };

  const fetchWatchRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await quantumRoomsApi.list();
      setWatchRooms(Array.isArray(list) ? list : []);
    } catch {
      setWatchRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (isWatchPartyOpen) {
      fetchWatchRooms();
    }
  }, [isWatchPartyOpen]);

  useEffect(() => {
    const unsubRoom = realtimeClient.on('ROOM_CREATED', () => {
      fetchWatchRooms();
    });
    const unsubNote = realtimeClient.on('NOTE_CREATED', (payload) => {
      const note = payload?.data ?? payload;
      if (!note || String(note.lesson_id) !== String(lessonId)) return;
      setNotes((prev) => {
        if (note.id && prev.some((n) => String(n.id) === String(note.id))) return prev;
        return [
          {
            id: note.id || Date.now(),
            timestamp: note.timestamp || '00:00',
            content: note.content || '',
          },
          ...prev,
        ];
      });
    });
    const handleProgressPayload = (payload) => {
      const data = payload?.data ?? payload;
      if (data?.course_progress !== undefined && data.course_progress !== null) {
        setCourseProgress(Number(data.course_progress));
      }
    };
    const unsubCompleted = realtimeClient.on('LESSON_COMPLETED', handleProgressPayload);
    const unsubProgressUpdated = realtimeClient.on('LESSON_PROGRESS_UPDATED', handleProgressPayload);
    return () => {
      unsubRoom();
      unsubNote();
      unsubCompleted();
      unsubProgressUpdated();
    };
  }, [lessonId]);

  const connectRoomWebSocket = (roomCode) => {
    if (roomWsRef.current) {
      try {
        roomWsRef.current.close();
      } catch { }
      roomWsRef.current = null;
    }

    activeRoomCodeRef.current = roomCode;
    const ws = createRoomWebSocket(roomCode, {
      onOpen: () => setRoomConnected(true),
      onClose: () => setRoomConnected(false),
      onError: () => setRoomConnected(false),
      onMessage: (envelope) => {
        const evt = String(envelope?.event || envelope?.type || '').toUpperCase();
        const payload = envelope?.data ?? envelope;
        if (!payload) return;

        if (evt === 'ROOM_STATE') {
          setActiveRoom((prev) => ({ ...(prev || {}), ...payload }));
          if (Array.isArray(payload.participants)) setRoomParticipants(payload.participants);
          if (Array.isArray(payload.messages)) setRoomMessages(payload.messages);
          if (
            payload.current_lesson_id &&
            String(payload.current_lesson_id) === String(lessonId) &&
            (typeof payload.playback_time === 'number' || payload.playback_state)
          ) {
            applyRemotePlayback({
              action: payload.playback_state === 'playing' ? 'play' : 'pause',
              time: payload.playback_time || 0,
              playback_state: payload.playback_state,
              lesson_id: payload.current_lesson_id,
            });
          }
        } else if (evt === 'ROOM_PRESENCE') {
          if (Array.isArray(payload.participants)) {
            setRoomParticipants(payload.participants);
            setActiveRoom((prev) =>
              prev ? { ...prev, online_count: payload.participants.length } : prev
            );
          }
        } else if (evt === 'ROOM_CHAT') {
          setRoomMessages((prev) => {
            if (payload.id && prev.some((m) => m.id === payload.id)) return prev;
            return [...prev, payload];
          });
        } else if (evt === 'ROOM_PLAYBACK') {
          setActiveRoom((prev) =>
            prev
              ? {
                ...prev,
                playback_state: payload.playback_state || prev.playback_state,
                playback_time: payload.playback_time ?? payload.time ?? prev.playback_time,
                current_lesson_id: payload.current_lesson_id ?? payload.lesson_id ?? prev.current_lesson_id,
              }
              : prev
          );
          applyRemotePlayback(payload);
        }
      },
    });

    roomWsRef.current = ws;
  };

  const handleJoinWatchRoom = async (codeOrId) => {
    const target = String(codeOrId || roomCodeInput || '').trim();
    if (!target) return;
    setRoomJoining(true);
    try {
      const prevCode = activeRoomCodeRef.current;
      if (prevCode && prevCode !== target) {
        if (roomWsRef.current) {
          roomWsRef.current.close();
          roomWsRef.current = null;
        }
        await quantumRoomsApi.leave(prevCode).catch(() => { });
      }

      const joined = await quantumRoomsApi.join(target);
      const roomCode = joined?.room_code || joined?.room_id || target;
      setActiveRoom(joined);
      setRoomParticipants(Array.isArray(joined?.participants) ? joined.participants : []);
      setRoomMessages(Array.isArray(joined?.messages) ? joined.messages : []);
      setRoomCodeInput('');
      setLastPlaybackNote(null);
      connectRoomWebSocket(roomCode);
      addToast({
        type: 'success',
        title: 'Đã tham gia Watch Party',
        message: `Phòng ${roomCode} đã kết nối đồng bộ video & chat trực tiếp.`,
      });
      fetchWatchRooms();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể vào phòng học',
        message: parseFastAPIError(err) || 'Mã phòng không tồn tại hoặc đã đóng.',
      });
    } finally {
      setRoomJoining(false);
    }
  };

  const handleCreateWatchRoom = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setRoomJoining(true);
    try {
      const title =
        newRoomTitle.trim() || `Watch Party: ${videoData?.title || `Bài học #${lessonId}`}`;
      const created = await quantumRoomsApi.create({
        title,
        xr_scene: 'watch_party_studio',
        course_id: activeCourseId || videoData?.course_id || undefined,
        current_lesson_id: Number(lessonId) || undefined,
      });
      const roomCode = created?.room_code || created?.room_id;
      setNewRoomTitle('');
      setActiveRoom(created);
      setRoomParticipants(Array.isArray(created?.participants) ? created.participants : []);
      setRoomMessages(Array.isArray(created?.messages) ? created.messages : []);
      setLastPlaybackNote(null);
      if (roomCode) connectRoomWebSocket(roomCode);
      addToast({
        type: 'success',
        title: 'Đã tạo Watch Party mới',
        message: `Mã phòng: ${roomCode}. Chia sẻ mã này để bạn bè vào xem cùng!`,
      });
      fetchWatchRooms();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi tạo Watch Party',
        message: parseFastAPIError(err) || 'Không thể tạo phòng học lúc này.',
      });
    } finally {
      setRoomJoining(false);
    }
  };

  const handleLeaveWatchRoom = async () => {
    const code = activeRoomCodeRef.current || activeRoom?.room_code;
    activeRoomCodeRef.current = null;
    if (roomWsRef.current) {
      try {
        roomWsRef.current.close();
      } catch { }
      roomWsRef.current = null;
    }
    setRoomConnected(false);
    setActiveRoom(null);
    setRoomParticipants([]);
    setRoomMessages([]);
    setLastPlaybackNote(null);
    if (code) {
      await quantumRoomsApi.leave(code).catch(() => { });
    }
    fetchWatchRooms();
  };

  const handleSendRoomChat = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const code = activeRoomCodeRef.current || activeRoom?.room_code;
    const text = roomChatInput.trim();
    if (!code || !text || roomSending) return;
    setRoomSending(true);
    setRoomChatInput('');
    try {
      await quantumRoomsApi.chat(code, {
        message: text,
        ask_ai: askAiMentor,
      });
    } catch (err) {
      setRoomChatInput(text);
      addToast({
        type: 'error',
        title: 'Không thể gửi tin nhắn phòng',
        message: parseFastAPIError(err),
      });
    } finally {
      setRoomSending(false);
    }
  };

  useEffect(() => {
    if (isWatchPartyOpen) {
      fetchWatchRooms();
    }
  }, [isWatchPartyOpen]);

  useEffect(() => {
    if (roomChatContainerRef.current) {
      roomChatContainerRef.current.scrollTop = roomChatContainerRef.current.scrollHeight;
    }
  }, [roomMessages]);

  useEffect(() => {
    return () => {
      const code = activeRoomCodeRef.current;
      activeRoomCodeRef.current = null;
      if (roomWsRef.current) {
        try {
          roomWsRef.current.close();
        } catch { }
        roomWsRef.current = null;
      }
      if (code) {
        quantumRoomsApi.leave(code).catch(() => { });
      }
    };
  }, []);

  const handleSeekFromTranscript = (segment, idx) => {
    const targetSec = segment.seconds !== undefined ? segment.seconds : parseTimeToSeconds(segment.time);
    setSelectedTranscriptIndex(idx);
    setCurrentTime(targetSec);

    if (isYouTubeVideo) {
      seekYouTube(targetSec, true);
      setIsPlaying(true);
    } else if (videoRef.current) {
      videoRef.current.currentTime = targetSec;
      videoRef.current.play().catch(() => { });
      setIsPlaying(true);
    }
    sendWatchPartyPlayback('seek', targetSec);
  };

  // ==================== UNIFIED PROGRESS & REAL-TIME COMPLETION ENGINE ====================
  const handleLessonCompleted = async (finalSeconds = null, showToast = true) => {
    if (progressLoggedRef.current) return;
    progressLoggedRef.current = true;
    setProgressLogged(true);

    const targetSec = Math.round(finalSeconds || currentTime || durationRef.current || duration || 600);
    try {
      const res = await videoApi.updateProgress(lessonId, targetSec, 100);

      // Realtime update course progress percentage immediately
      const rawProg = res?.course_progress;
      const parsedProg = (typeof rawProg === 'object' && rawProg !== null)
        ? Number(rawProg.progress_percent ?? 0)
        : (rawProg !== undefined && rawProg !== null && !isNaN(Number(rawProg)))
          ? Number(rawProg)
          : null;

      if (parsedProg !== null) {
        setCourseProgress(parsedProg);
      } else {
        setCourseProgress((prev) => {
          const total = Math.max(1, totalLessonsInCourse || 1);
          const done = Math.min(total, (completedCountInCourse || 0) + 1);
          return Math.max(prev, Math.round((done / total) * 100));
        });
      }

      await syncLessonCompletionRewards();
      useAppStore.getState().completeDailyTask('video');

      if (showToast) {
        const nextProg = parsedProg !== null ? parsedProg : courseProgress;
        addToast({
          type: 'success',
          title: '🎉 Hoàn Thành Bài Học (100%)',
          message: `Bạn đã hoàn thành bài học "${videoData?.title || ''}"! Tiến độ khóa học cập nhật lên ${nextProg}%.`,
          duration: 4000,
        });
      }

      const targetNext = nextLessonRef.current || nextLesson;
      if (targetNext?.id) {
        setTimeout(() => {
          addToast({
            type: 'info',
            title: 'Sẵn sàng bài tiếp theo',
            message: `Bấm "Bài tiếp theo" để chuyển sang: "${targetNext.title || ''}"`,
            duration: 3500,
          });
        }, 1000);
      } else {
        setShowCompletionModal(true);
      }
      return res;
    } catch (err) {
      console.warn('handleLessonCompleted error:', err);
    }
  };

  const handleManualCompleteLesson = async () => {
    setCompletingLesson(true);
    progressLoggedRef.current = true;
    setProgressLogged(true);
    try {
      const targetSec = Math.round(durationRef.current || duration || currentTime || 600);
      const res = await videoApi.updateProgress(lessonId, targetSec, 100);

      const rawProg = res?.course_progress;
      const parsedProg = (typeof rawProg === 'object' && rawProg !== null)
        ? Number(rawProg.progress_percent ?? 0)
        : (rawProg !== undefined && rawProg !== null && !isNaN(Number(rawProg)))
          ? Number(rawProg)
          : null;

      const nextProg = parsedProg !== null
        ? parsedProg
        : Math.max(courseProgress, Math.round((((completedCountInCourse || 0) + 1) / Math.max(1, totalLessonsInCourse || 1)) * 100));

      setCourseProgress(nextProg);
      await syncLessonCompletionRewards();
      useAppStore.getState().completeDailyTask('video');

      addToast({
        type: 'success',
        title: '🎉 Đã Hoàn Thành Bài Học!',
        message: `Tiến độ khóa học của bạn đã được cập nhật lên ${nextProg}% thành công!`,
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi cập nhật tiến độ',
        message: 'Không thể cập nhật tiến độ lúc này. Vui lòng kiểm tra kết nối mạng và thử lại!',
      });
    } finally {
      setCompletingLesson(false);
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const current = videoRef.current.currentTime;
    const dur = videoRef.current.duration || durationRef.current || 600;
    setCurrentTime(current);
    if (dur > 0 && dur !== duration) {
      durationRef.current = dur;
      setDuration(dur);
    }
    syncTranscriptToTime(current);

    // Auto mark completion at >= 90% duration
    if (dur > 0 && current / dur >= 0.9 && !progressLoggedRef.current) {
      handleLessonCompleted(current, true);
    }

    // Periodic progress persistence every 10s
    if (Math.abs(current - lastSavedTimeRef.current) >= 10 && lessonIdRef.current) {
      lastSavedTimeRef.current = current;
      const pct = dur > 0 ? Math.min(100, Math.round((current / dur) * 100)) : 0;
      videoApi.updateProgress(lessonIdRef.current, Math.round(current), pct).catch(() => {});
    }
  };

  // YouTube IFrame API Script Loader
  useEffect(() => {
    if (!isYouTubeVideo) return;
    if (!window.YT) {
      const existing = document.getElementById('youtube-iframe-api');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'youtube-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScript = document.getElementsByTagName('script')[0];
        firstScript?.parentNode?.insertBefore(tag, firstScript);
      }
    }
  }, [isYouTubeVideo]);

  // YouTube Player Poller & Listener (1s Realtime Sync)
  useEffect(() => {
    if (!isYouTubeVideo) return;

    let pollInterval = null;

    const setupPlayer = () => {
      if (window.YT && window.YT.Player && youtubeIframeRef.current) {
        try {
          if (!ytPlayerRef.current) {
            ytPlayerRef.current = new window.YT.Player(youtubeIframeRef.current, {
              events: {
                onReady: (ev) => {
                  try {
                    const d = ev.target.getDuration();
                    if (d > 0) {
                      durationRef.current = d;
                      setDuration(d);
                    }
                  } catch {}
                },
                onStateChange: (ev) => {
                  // 1: PLAYING, 2: PAUSED, 0: ENDED
                  if (ev.data === 1) {
                    setIsPlaying(true);
                    setHasStartedPlayback(true);
                    setShowTopMask(true);
                    if (topMaskTimerRef.current) clearTimeout(topMaskTimerRef.current);
                    topMaskTimerRef.current = setTimeout(() => setShowTopMask(false), 3800);
                  } else if (ev.data === 2) {
                    setIsPlaying(false);
                  } else if (ev.data === 0) {
                    setIsPlaying(false);
                    setHasStartedPlayback(false);
                    handleLessonCompleted(durationRef.current || 600, true);
                  }
                },
              },
            });
          }
        } catch {}
      }
    };

    if (window.YT && window.YT.Player) {
      setupPlayer();
    } else {
      window.onYouTubeIframeAPIReady = setupPlayer;
    }

    // 1-second interval ensures currentTime, transcript highlighting, and >= 90% completion sync reliably
    pollInterval = setInterval(() => {
      // Priority A: Try YT Player instance
      if (ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
        try {
          const cur = ytPlayerRef.current.getCurrentTime();
          const dur = ytPlayerRef.current.getDuration() || durationRef.current;
          if (typeof cur === 'number' && cur >= 0) {
            setCurrentTime(cur);
            syncTranscriptToTime(cur);
            if (dur > 0 && cur / dur >= 0.9 && !progressLoggedRef.current) {
              handleLessonCompleted(cur, true);
            }
            // Periodic progress persistence every 10s
            if (Math.abs(cur - lastSavedTimeRef.current) >= 10 && lessonIdRef.current) {
              lastSavedTimeRef.current = cur;
              const pct = dur > 0 ? Math.min(100, Math.round((cur / dur) * 100)) : 0;
              videoApi.updateProgress(lessonIdRef.current, Math.round(cur), pct).catch(() => {});
            }
          }
          if (typeof dur === 'number' && dur > 0 && dur !== durationRef.current) {
            durationRef.current = dur;
            setDuration(dur);
          }
        } catch {}
      } else if (youtubeIframeRef.current?.contentWindow) {
        // Priority B: postMessage fallback pings
        try {
          const cw = youtubeIframeRef.current.contentWindow;
          cw.postMessage(JSON.stringify({ event: 'listening' }), '*');
          cw.postMessage(JSON.stringify({ event: 'command', func: 'getCurrentTime' }), '*');
          cw.postMessage(JSON.stringify({ event: 'command', func: 'getDuration' }), '*');
        } catch {}
      }
    }, 1000);

    // postMessage receiver for responses
    const handleYTMessage = (e) => {
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (data?.event === 'infoDelivery' && data.info) {
          if (typeof data.info.currentTime === 'number') {
            const cur = data.info.currentTime;
            setCurrentTime(cur);
            syncTranscriptToTime(cur);

            const dur = data.info.duration || durationRef.current || 600;
            if (dur > 0 && cur / dur >= 0.9 && !progressLoggedRef.current) {
              handleLessonCompleted(cur, true);
            }
            // Periodic progress persistence every 10s
            if (Math.abs(cur - lastSavedTimeRef.current) >= 10 && lessonIdRef.current) {
              lastSavedTimeRef.current = cur;
              const pct = dur > 0 ? Math.min(100, Math.round((cur / dur) * 100)) : 0;
              videoApi.updateProgress(lessonIdRef.current, Math.round(cur), pct).catch(() => {});
            }
          }

          if (typeof data.info.duration === 'number' && data.info.duration > 0) {
            durationRef.current = data.info.duration;
            setDuration(data.info.duration);
          }

          if (typeof data.info.playerState === 'number') {
            if (data.info.playerState === 1) setIsPlaying(true);
            else if (data.info.playerState === 2) setIsPlaying(false);
            else if (data.info.playerState === 0) {
              setIsPlaying(false);
              handleLessonCompleted(durationRef.current || 600, true);
            }
          }
        } else if (data?.event === 'onStateChange') {
          if (data.info === 0 || data.data === 0) {
            setIsPlaying(false);
            handleLessonCompleted(durationRef.current || 600, true);
          }
        }
      } catch {}
    };

    window.addEventListener('message', handleYTMessage);

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      window.removeEventListener('message', handleYTMessage);
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
        try { ytPlayerRef.current.destroy(); } catch {}
        ytPlayerRef.current = null;
      }
    };
  }, [isYouTubeVideo, youtubeEmbedSrc, lessonId]);

  // Auto-scroll active transcript segment smoothly into view
  useEffect(() => {
    const el = transcriptItemRefs.current[selectedTranscriptIndex];
    const container = transcriptContainerRef.current;
    if (el && container) {
      const elTop = el.offsetTop;
      const elHeight = el.offsetHeight;
      const containerScrollTop = container.scrollTop;
      const containerHeight = container.clientHeight;

      if (elTop < containerScrollTop) {
        container.scrollTo({ top: elTop, behavior: 'smooth' });
      } else if (elTop + elHeight > containerScrollTop + containerHeight) {
        container.scrollTo({ top: elTop + elHeight - containerHeight, behavior: 'smooth' });
      }
    }
  }, [selectedTranscriptIndex]);

  const togglePlay = () => {
    const nextPlayState = !isPlaying;
    const pos = videoRef.current ? videoRef.current.currentTime : currentTime;
    if (isYouTubeVideo) {
      if (isPlaying) {
        if (ytPlayerRef.current?.pauseVideo) {
          ytPlayerRef.current.pauseVideo();
        } else {
          youtubeIframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
            '*'
          );
        }
        setIsPlaying(false);
      } else {
        setHasStartedPlayback(true);
        setShowTopMask(true);
        if (topMaskTimerRef.current) clearTimeout(topMaskTimerRef.current);
        topMaskTimerRef.current = setTimeout(() => setShowTopMask(false), 3800);
        if (ytPlayerRef.current?.playVideo) {
          ytPlayerRef.current.playVideo();
        } else {
          youtubeIframeRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
            '*'
          );
        }
        setIsPlaying(true);
      }
      sendWatchPartyPlayback(nextPlayState ? 'play' : 'pause', pos);
      return;
    }
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      setHasStartedPlayback(true);
      videoRef.current.play();
      setIsPlaying(true);
    }
    sendWatchPartyPlayback(nextPlayState ? 'play' : 'pause', pos);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (playerContainerRef.current?.requestFullscreen) {
        await playerContainerRef.current.requestFullscreen();
      } else {
        await videoRef.current?.requestFullscreen?.();
      }
    } catch {}
  };

  const handleVolumeChange = (newVol) => {
    const clamped = Math.max(0, Math.min(1, newVol));
    setVolume(clamped);
    if (isYouTubeVideo) {
      const pctVol = Math.round(clamped * 100);
      if (ytPlayerRef.current?.setVolume) {
        ytPlayerRef.current.setVolume(pctVol);
        if (clamped === 0) ytPlayerRef.current.mute?.();
        else ytPlayerRef.current.unMute?.();
      } else {
        youtubeIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'setVolume', args: [pctVol] }),
          '*'
        );
      }
    } else if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = clamped === 0;
    }
    setIsMuted(clamped === 0);
    if (clamped > 0) setPrevVolume(clamped);
  };

  const toggleMute = () => {
    if (isMuted || volume === 0) {
      const restored = prevVolume > 0 ? prevVolume : 0.85;
      handleVolumeChange(restored);
    } else {
      setPrevVolume(volume);
      handleVolumeChange(0);
    }
  };

  const handleSkip = (seconds) => {
    const dur = duration || videoRef.current?.duration || 600;
    const nextTime = Math.max(0, Math.min(dur, currentTime + seconds));
    setCurrentTime(nextTime);
    if (isYouTubeVideo) {
      seekYouTube(nextTime, isPlaying);
    } else if (videoRef.current) {
      videoRef.current.currentTime = nextTime;
    }
    sendWatchPartyPlayback('seek', nextTime);
  };

  const handleQualitySelect = (qual) => {
    if (qual === quality) {
      setShowSettingsMenu(false);
      return;
    }

    const currentPos = videoRef.current ? videoRef.current.currentTime : currentTime;
    const wasPlaying = videoRef.current ? !videoRef.current.paused : isPlaying;

    pendingResumeRef.current = { time: currentPos, play: wasPlaying };
    setIsSwitchingQuality(true);
    setQuality(qual);
    setShowSettingsMenu(false);

    if (isYouTubeVideo) {
      const ytQualMap = {
        '1080p': 'hd1080',
        '720p': 'hd720',
        '480p': 'large',
        '360p': 'medium',
        Auto: 'default',
      };
      try {
        ytPlayerRef.current?.setPlaybackQuality?.(ytQualMap[qual] || 'default');
      } catch {}
      setTimeout(() => setIsSwitchingQuality(false), 350);
    }

    const metaLabel =
      qual === '1080p'
        ? '1920x1080 FHD • 4.8 Mbps'
        : qual === '720p'
          ? '1280x720 HD • 2.5 Mbps'
          : qual === '480p'
            ? '854x480 SD • 1.5 Mbps'
            : qual === '360p'
              ? '640x360 Data Saver • 1.0 Mbps'
              : 'Auto Adaptive';

    addToast({
      type: 'info',
      title: `Chuyển độ phân giải sang ${qual}`,
      message: `Đang kết nối luồng video ${metaLabel} tại mốc [${formatSeconds(currentPos)}]...`,
      duration: 2500,
    });
  };

  const handleSpeedSelect = (speed) => {
    setPlaybackSpeed(speed);
    if (isYouTubeVideo) {
      if (ytPlayerRef.current?.setPlaybackRate) {
        ytPlayerRef.current.setPlaybackRate(speed);
      } else {
        youtubeIframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [speed] }),
          '*'
        );
      }
    } else if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    setShowSettingsMenu(false);
    addToast({
      type: 'info',
      title: 'Tốc độ phát',
      message: `Đã đặt tốc độ phát ${speed}x`,
      duration: 2000,
    });
  };

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP not supported or failed:', e);
    }
  };

  // Keyboard Shortcuts (Space, M, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, F)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSkip(-5);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSkip(5);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        handleVolumeChange(volume + 0.05);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleVolumeChange(volume - 0.05);
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isMuted, volume, duration]);

  const activePodcastAudioUrl = useMemo(() => {
    if (podcastLang === 'en') {
      if (podcastData?.audio_url_en) return podcastData.audio_url_en;
      if (podcastData?.lang === 'en' && podcastData?.audio_url) return podcastData.audio_url;
      return `/static/audios/podcast_lesson_${lessonId}_en.mp3`;
    }
    if (podcastData?.audio_url_vi) return podcastData.audio_url_vi;
    if (podcastData?.lang !== 'en' && podcastData?.audio_url) return podcastData.audio_url;
    return `/static/audios/podcast_lesson_${lessonId}_vi.mp3`;
  }, [podcastData, podcastLang, lessonId]);

  const activePodcastTranscript = useMemo(() => {
    const lessonTitle = videoData?.title || `Bài học số ${lessonId}`;
    const lessonDesc = videoData?.description || '';

    if (podcastLang === 'en') {
      if (podcastData?.transcript_en) return podcastData.transcript_en;
      if (podcastData?.lang === 'en' && podcastData?.transcript) return podcastData.transcript;
      if (Array.isArray(videoData?.transcripts) && videoData.transcripts.length > 0) {
        return videoData.transcripts
          .map((t) => t.text_en || t.text)
          .filter(Boolean)
          .join(' ');
      }
      return `Welcome to the audio summary for ${lessonTitle}.${lessonDesc ? ` ${lessonDesc}` : ''}`;
    }

    if (podcastData?.transcript_vi) return podcastData.transcript_vi;
    if (podcastData?.lang !== 'en' && podcastData?.transcript) return podcastData.transcript;
    if (Array.isArray(videoData?.transcripts) && videoData.transcripts.some((t) => t.text_vi)) {
      return videoData.transcripts
        .map((t) => t.text_vi)
        .filter(Boolean)
        .join(' ');
    }
    return `Chào mừng các bạn đến với bản tóm tắt âm thanh bài học ${lessonTitle}.${lessonDesc ? ` ${lessonDesc}` : ''}`;
  }, [podcastData, podcastLang, videoData, lessonId]);

  useEffect(() => {
    if (audioRef.current && activePodcastAudioUrl) {
      audioRef.current.src = activePodcastAudioUrl;
      audioRef.current.load();
      audioRef.current.playbackRate = podcastSpeed;
    }
  }, [activePodcastAudioUrl]);

  const stopAllPodcastPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPodcastPlaying(false);
  };

  const handlePodcastLangChange = async (newLang) => {
    if (newLang === podcastLang) return;
    stopAllPodcastPlayback();
    setPodcastError(null);
    setPodcastCurrentTime(0);
    setPodcastLang(newLang);
    await loadPodcast(newLang);
  };

  const togglePodcastPlay = () => {
    if (podcastPlaying) {
      stopAllPodcastPlayback();
      return;
    }
    setPodcastError(null);
    if (!audioRef.current || !activePodcastAudioUrl) {
      const msg = 'Không tìm thấy nguồn âm thanh Podcast MP3 từ máy chủ.';
      setPodcastError(msg);
      addToast({ type: 'error', title: 'Lỗi phát Podcast', message: msg });
      return;
    }

    if (!audioRef.current.src || !audioRef.current.src.includes(activePodcastAudioUrl)) {
      audioRef.current.src = activePodcastAudioUrl;
      audioRef.current.load();
    }
    audioRef.current.playbackRate = podcastSpeed;
    audioRef.current
      .play()
      .then(() => {
        setPodcastPlaying(true);
        setPodcastError(null);
      })
      .catch(() => {
        const msg = 'Không thể tải hoặc phát tệp âm thanh Podcast MP3 từ máy chủ.';
        setPodcastPlaying(false);
        setPodcastError(msg);
        addToast({ type: 'error', title: 'Lỗi phát Podcast', message: msg });
      });
  };

  const handleRetryPodcast = async () => {
    setPodcastError(null);
    await loadPodcast(podcastLang);
    if (audioRef.current && activePodcastAudioUrl) {
      audioRef.current.src = activePodcastAudioUrl;
      audioRef.current.load();
      audioRef.current.playbackRate = podcastSpeed;
      audioRef.current
        .play()
        .then(() => {
          setPodcastPlaying(true);
          setPodcastError(null);
        })
        .catch(() => {
          setPodcastPlaying(false);
          setPodcastError('Không thể tải tệp âm thanh Podcast MP3 từ máy chủ. Vui lòng thử lại sau.');
        });
    }
  };

  const handlePodcastScrub = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const dur = podcastDuration || 180;
    const nextSec = ratio * dur;
    setPodcastCurrentTime(nextSec);
    if (audioRef.current) {
      audioRef.current.currentTime = nextSec;
    }
  };

  const handlePodcastSpeedChange = (spd) => {
    setPodcastSpeed(spd);
    if (audioRef.current) {
      audioRef.current.playbackRate = spd;
    }
  };

  // 3. AI Coach Streaming Chat with Generative UI (Backend manages token/wallet deduction)
  const handleSendMessage = async (textToSend) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || isStreaming) return;

    setInputMessage('');
    const userMsg = { id: Date.now(), sender: 'user', text: query };
    const aiPlaceholder = { id: Date.now() + 1, sender: 'ai', text: '', isStreaming: true };

    setChatMessages((prev) => [...prev, userMsg, aiPlaceholder]);
    setIsStreaming(true);

    setTimeout(() => scrollToChatBottom('smooth'), 50);

    const recentHistory = chatMessages
      .filter((m) => !m.isWelcome && !m.isError && !m.isStreaming && m.text)
      .slice(-6)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));

    let streamAcc = '';
    await streamAgentChat({
      payload: {
        message: query,
        lesson_id: parseInt(lessonId, 10) || undefined,
        lesson_title: videoData?.title || undefined,
        course_title: courseTitle || undefined,
        chat_history: recentHistory.length > 0 ? recentHistory : undefined,
      },
      onTextChunk: (chunk) => {
        streamAcc += chunk;
        setChatMessages((prev) =>
          prev.map((msg) => (msg.id === aiPlaceholder.id ? { ...msg, text: streamAcc } : msg))
        );
        if (chatContainerRef.current) {
          chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
      },
      onGenUI: (genData) => {
        setChatMessages((prev) =>
          prev.map((msg) => (msg.id === aiPlaceholder.id ? { ...msg, genUI: genData } : msg))
        );
        setTimeout(() => scrollToChatBottom('smooth'), 50);
      },
      onDone: () => {
        setChatMessages((prev) =>
          prev.map((msg) => {
            if (msg.id === aiPlaceholder.id) {
              const updated = { ...msg, isStreaming: false };
              if (!updated.text && !updated.genUI) {
                updated.text = 'AI Coach không trả về nội dung cho truy vấn này. Vui lòng thử lại.';
                updated.isError = true;
                updated.retryQuery = query;
              }
              return updated;
            }
            return msg;
          })
        );
        setIsStreaming(false);
        // Sync updated ai_tokens / wallet_balance from backend
        authApi
          .getCurrentUser()
          .then((u) => {
            if (u) updateUser(u);
          })
          .catch(() => { });
        setTimeout(() => scrollToChatBottom('smooth'), 50);
      },
      onError: (err) => {
        const errMsg = err?.message || 'Không thể kết nối máy chủ AI Coach. Vui lòng thử lại.';
        setChatMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiPlaceholder.id
              ? {
                ...msg,
                text: errMsg,
                isError: true,
                retryQuery: query,
                isStreaming: false,
              }
              : msg
          )
        );
        setIsStreaming(false);
        addToast({
          type: 'error',
          title: 'Lỗi kết nối AI Coach',
          message: errMsg,
        });
      },
    });
  };

  // 4. Socratic Debate Submission
  const handleDebateSubmit = async (e) => {
    e.preventDefault();
    if (!debateArgument.trim() || isDebating) return;
    const userArg = debateArgument.trim();
    setDebateArgument('');
    setDebateHistory((prev) => [...prev, { sender: 'user', text: userArg }]);
    setIsDebating(true);

    try {
      const res = await toolsApi.socraticDebate(userArg, lessonId);
      setDebateHistory((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: res.ai_counter_argument || res.counter_point || 'Lập luận sắc bén! Bạn hãy đưa ra thêm các dẫn chứng thực tế để củng cố quan điểm này.',
          score: res.score || 90,
          strengths: res.strengths,
          weaknesses: res.weaknesses,
        },
      ]);
    } catch {
      addToast({
        type: 'error',
        title: 'Lỗi tranh biện',
        message: 'Không thể kết nối dịch vụ phản biện AI. Vui lòng thử lại.',
      });
    } finally {
      setIsDebating(false);
    }
  };

  // 5. Add Real Journal Note to FastAPI
  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    const currentSec = Math.floor(currentTime);
    const minutes = Math.floor(currentSec / 60);
    const seconds = Math.floor(currentSec % 60);
    const timestampStr = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const textContent = newNote.trim();
    setNewNote('');

    try {
      const saved = await toolsApi.saveJournal(lessonId, textContent, currentSec);
      const entry = {
        id: saved.id || Date.now(),
        timestamp: saved.timestamp || timestampStr,
        content: saved.content || textContent,
      };
      setNotes((prev) => [entry, ...prev]);
      addToast({
        type: 'success',
        title: 'Đã lưu ghi chú',
        message: `Ghi chú tại mốc [${timestampStr}] đã được ghi nhận vào cơ sở dữ liệu.`,
      });
    } catch (err) {
      setNewNote(textContent);
      addToast({
        type: 'error',
        title: 'Lỗi lưu ghi chú',
        message: parseFastAPIError(err),
      });
    }
  };

  const formatSeconds = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="py-20 text-center space-y-4 max-w-4xl mx-auto">
        <SkeletonLoader count={3} type="card" />
        <p className="text-xs text-slate-500">Hệ thống đang nạp không gian học tập và bài giảng...</p>
      </div>
    );
  }

  if (lessonError || !videoData) {
    return (
      <div className="py-20 max-w-xl mx-auto px-4">
        <EmptyState
          title="Không thể tải bài học"
          description={lessonError || 'Bài giảng không tồn tại hoặc bạn chưa có quyền truy cập.'}
          actionText="Thử Tải Lại"
          onAction={fetchLessonData}
        />
      </div>
    );
  }

  const displayTokens = user?.ai_tokens ?? aiTokens;
  const displayWallet = user?.wallet_balance ?? walletBalance;

  return (
    <div className="space-y-6 pb-16">
      {/* ==================== 1. LESSON TITLE HEADER ==================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold mb-1">
            <span className="text-[#FF6A00] dark:text-blue-400">NexaLearn AI-Powered Specialization</span>
            <span>/</span>
            <span>Bài học #{lessonId}</span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <span>{videoData?.title || `Bài học số ${lessonId}`}</span>
            {progressLogged && (
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Hoàn Thành (100%)
              </span>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-start sm:justify-end">
          <button
            type="button"
            onClick={() => setIsWatchPartyOpen((v) => !v)}
            className={`px-3.5 py-2 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer ${activeRoom
                ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            title="Học nhóm đồng bộ video & chat trực tiếp (Watch Party)"
          >
            <Users className="w-4 h-4 text-emerald-500" />
            <span>{activeRoom ? `Watch Party (${roomParticipants.length || activeRoom.online_count || 1})` : 'Watch Party'}</span>
            {activeRoom && (
              <span className={`w-2 h-2 rounded-full ${roomConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            )}
          </button>

          {canAccessSandbox && (
            <button
              type="button"
              onClick={() => navigate('/sandbox')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Thực hành bài tập lập trình tương ứng trên Code Sandbox IDE"
            >
              <Code2 className="w-4 h-4 text-[#FF6A00]" />
              <span>Bài Tập Sandbox Thực Chiến</span>
            </button>
          )}

          <button
            onClick={() => {
              if (resolvedQuizId) {
                navigate(`/quiz/${resolvedQuizId}`);
              } else {
                addToast({
                  type: 'info',
                  title: 'Chưa có bài kiểm tra',
                  message: 'Bài học hoặc khóa học này hiện chưa có bài kiểm tra trắc nghiệm trên hệ thống.',
                  duration: 3500,
                });
              }
            }}
            className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition flex items-center gap-2 shadow-xs shrink-0 cursor-pointer"
          >
            <Award className="w-4 h-4" />
            <span>Làm Bài Kiểm Tra Đánh Giá</span>
          </button>
        </div>
      </div>

      {/* ==================== 2. MAIN WORKSPACE (LEFT 2 COLS: VIDEO + TOOLS, RIGHT 1 COL: AI COACH) ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* A. NEXALEARN INTERNAL VIDEO PLAYER (HTTP 206 MP4 & MASKED CHROMELESS STREAM) */}
          <div
            ref={playerContainerRef}
            onMouseEnter={() => setIsPlayerHovered(true)}
            onMouseLeave={() => setIsPlayerHovered(false)}
            onContextMenu={(e) => e.preventDefault()}
            className="relative rounded-2xl overflow-hidden bg-black shadow-2xl border border-slate-900 select-none group"
          >
            {/* Top Branded Title & Live Quality Bar (solidly masks brief third-party top bar on start/hover) */}
            <div
              className={`absolute top-0 inset-x-0 z-20 px-4 pt-3 pb-6 bg-gradient-to-b from-black via-black/90 to-transparent flex items-center justify-between gap-3 pointer-events-none transition-opacity duration-300 ${
                !isPlaying || showTopMask || isPlayerHovered ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FF6A00] text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                  <Sparkles className="w-3 h-3" />
                  <span>NexaLearn</span>
                </span>
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  {videoData?.title || `Bài học #${lessonId}`}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 text-[10px] font-mono text-white shadow-md shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-blue-300 uppercase">{quality}</span>
                <span className="opacity-40">|</span>
                <span className="opacity-80">
                  {quality === '1080p'
                    ? '1080p FHD • 4.8 Mbps'
                    : quality === '720p'
                      ? '720p HD • 2.5 Mbps'
                      : quality === '480p'
                        ? '480p SD • 1.5 Mbps'
                        : quality === '360p'
                          ? '360p • 1.0 Mbps'
                          : 'Auto Adaptive'}
                </span>
              </div>
            </div>

            {/* Switching Quality Loading Overlay */}
            {isSwitchingQuality && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-xs pointer-events-none animate-in fade-in">
                <div className="px-4 py-2.5 rounded-xl bg-slate-900/95 border border-slate-700 text-white text-xs font-bold flex items-center gap-2.5 shadow-2xl">
                  <div className="w-4 h-4 border-2 border-[#FF6A00] border-t-transparent rounded-full animate-spin" />
                  <span>Đang áp dụng chất lượng {quality}...</span>
                </div>
              </div>
            )}

            {isYouTubeVideo ? (
              <div className="w-full aspect-video bg-black flex items-center justify-center relative">
                <iframe
                  id="youtube-player-iframe"
                  ref={youtubeIframeRef}
                  onLoad={() => {
                    if (youtubeIframeRef.current?.contentWindow) {
                      youtubeIframeRef.current.contentWindow.postMessage(
                        JSON.stringify({ event: 'listening' }),
                        '*'
                      );
                    }
                  }}
                  src={youtubeEmbedSrc}
                  title={videoData?.title || 'Video Bài Giảng NexaLearn'}
                  className="w-full h-full aspect-video border-0 pointer-events-none"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                />
              </div>
            ) : videoSourceUrl ? (
              <video
                ref={videoRef}
                src={videoSourceUrl}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={() => {
                  const dur = videoRef.current?.duration || videoData?.duration_seconds || 600;
                  setDuration(dur);
                  if (pendingResumeRef.current) {
                    const { time, play } = pendingResumeRef.current;
                    if (typeof time === 'number' && videoRef.current) {
                      videoRef.current.currentTime = time;
                      setCurrentTime(time);
                      if (play) {
                        videoRef.current.play().catch(() => { });
                        setIsPlaying(true);
                      }
                    }
                    pendingResumeRef.current = null;
                  }
                  setTimeout(() => setIsSwitchingQuality(false), 250);
                }}
                onCanPlay={() => {
                  if (pendingResumeRef.current) {
                    const { time, play } = pendingResumeRef.current;
                    if (typeof time === 'number' && videoRef.current) {
                      videoRef.current.currentTime = time;
                      setCurrentTime(time);
                      if (play) {
                        videoRef.current.play().catch(() => { });
                        setIsPlaying(true);
                      }
                    }
                    pendingResumeRef.current = null;
                  }
                  setIsSwitchingQuality(false);
                }}
                className="w-full aspect-video object-contain transition-all duration-300"
                playsInline
                onEnded={() => {
                  setIsPlaying(false);
                  if (!progressLogged) {
                    setProgressLogged(true);
                    videoApi
                      .updateProgress(lessonId, Math.round(duration || 600), 100)
                      .then(() => syncLessonCompletionRewards())
                      .catch(() => { });
                    useAppStore.getState().completeDailyTask('video');
                  }
                  const targetNext = nextLessonRef.current || nextLesson;
                  if (targetNext?.id) {
                    addToast({
                      type: 'success',
                      title: '🎉 Hoàn thành video bài học!',
                      message: `Đang tự động chuyển sang bài tiếp theo: "${targetNext.title || ''}"...`,
                      duration: 3500,
                    });
                    setTimeout(() => {
                      navigate(
                        (targetNext.lesson_type?.toLowerCase() === 'quiz' || targetNext.type === 'quiz')
                          ? `/quiz/${targetNext.id}`
                          : `/learn/${targetNext.id}`
                      );
                    }, 2500);
                  } else {
                    setShowCompletionModal(true);
                  }
                }}
              />
            ) : (
              <div className="w-full aspect-video bg-slate-950 flex flex-col items-center justify-center text-slate-400 text-xs p-6 text-center">
                <Play className="w-10 h-10 text-slate-600 mb-2" />
                <p className="font-semibold text-slate-300">Bài học này chưa có luồng video đính kèm.</p>
              </div>
            )}

            {/* Transparent Click / Double-Click Shield over Player */}
            {(isYouTubeVideo || videoSourceUrl) && (
              <div
                onClick={togglePlay}
                onDoubleClick={toggleFullscreen}
                className="absolute inset-0 z-10 cursor-pointer"
              />
            )}

            {/* Branded Pause / Initial Poster Curtain (100% covers third-party pause overlays & "More videos") */}
            {(isYouTubeVideo || videoSourceUrl) && !isPlaying && (
              <div
                onClick={togglePlay}
                className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090F1E] cursor-pointer transition-opacity"
              >
                <div className="flex flex-col items-center text-center px-6 space-y-3 max-w-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlay();
                    }}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center shadow-2xl shadow-orange-500/40 cursor-pointer"
                    aria-label="Phát bài giảng"
                  >
                    <Play className="w-7 h-7 sm:w-9 sm:h-9 text-white fill-white ml-1" />
                  </button>
                  <div className="space-y-1">
                    <div className="text-[11px] font-black uppercase tracking-wider text-orange-400">
                      {hasStartedPlayback ? 'Đang tạm dừng' : 'Trình phát bài giảng nội bộ NexaLearn'}
                    </div>
                    <div className="text-sm sm:text-base font-extrabold text-white line-clamp-2">
                      {videoData?.title || `Bài học #${lessonId}`}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Custom Bottom Video Controls Bar (Unified for HTTP 206 MP4 & Masked Chromeless Stream) */}
            {(isYouTubeVideo || videoSourceUrl) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute bottom-0 inset-x-0 z-30 pt-7 pb-3 px-3.5 bg-gradient-to-t from-black via-black/95 to-transparent flex flex-col gap-2 text-white text-xs select-none transition-opacity duration-200 ${
                  !isPlaying || isPlayerHovered || showSettingsMenu ? 'opacity-100' : 'opacity-90'
                }`}
              >
                {/* Progress Slider (Scrubber) */}
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const dur = duration || videoRef.current?.duration || 600;
                    const nextTime = ratio * dur;
                    setCurrentTime(nextTime);
                    if (isYouTubeVideo) {
                      seekYouTube(nextTime, isPlaying);
                    } else if (videoRef.current) {
                      videoRef.current.currentTime = nextTime;
                    }
                    sendWatchPartyPlayback('seek', nextTime);
                  }}
                  className="group/scrubber w-full h-1.5 hover:h-2.5 rounded-full bg-white/20 transition-all cursor-pointer relative overflow-hidden"
                >
                  <div
                    className="h-full bg-[#FF6A00] rounded-full relative transition-all"
                    style={{ width: `${Math.min(100, ((currentTime / (duration || 600)) * 100)).toFixed(1)}%` }}
                  >
                    <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white opacity-0 group-hover/scrubber:opacity-100 shadow-md transition-opacity" />
                  </div>
                </div>

                {/* Controls Row */}
                <div className="flex items-center justify-between">
                  {/* Left Controls: Play, Skip 10s, Volume, Time */}
                  <div className="flex items-center gap-1.5 sm:gap-2.5">
                    <button
                      onClick={togglePlay}
                      className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
                      title={isPlaying ? 'Tạm dừng (Space)' : 'Phát video (Space)'}
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                    </button>

                    <button
                      onClick={() => handleSkip(-10)}
                      className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer text-slate-300 hover:text-white"
                      title="Tua lùi 10 giây (←)"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleSkip(10)}
                      className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer text-slate-300 hover:text-white"
                      title="Tua tới 10 giây (→)"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>

                    {/* Volume Control with Interactive Slider */}
                    <div className="flex items-center gap-1.5 group/volume relative pl-1">
                      <button
                        onClick={toggleMute}
                        className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
                        title={isMuted || volume === 0 ? 'Bật âm thanh (M)' : 'Tắt tiếng (M)'}
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="w-4 h-4 text-rose-400" />
                        ) : volume < 0.5 ? (
                          <Volume1 className="w-4 h-4 text-slate-200" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-emerald-400" />
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.02"
                          value={isMuted ? 0 : volume}
                          onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                          className="w-16 sm:w-20 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer accent-[#FF6A00]"
                          title={`Âm lượng: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                        />
                        <span className="text-[10px] text-slate-300 font-mono w-7 text-right hidden sm:inline">
                          {Math.round((isMuted ? 0 : volume) * 100)}%
                        </span>
                      </div>
                    </div>

                    {/* Current / Duration Time */}
                    <div className="text-[11px] font-mono text-slate-300 pl-1">
                      <span>{formatSeconds(currentTime)}</span>
                      <span className="opacity-40 mx-1">/</span>
                      <span className="opacity-80">{formatSeconds(duration || 600)}</span>
                    </div>
                  </div>

                  {/* Right Controls: Quality & Settings, PiP, Fullscreen */}
                  <div className="flex items-center gap-1.5 sm:gap-2 relative">
                    {/* Settings Dropdown Button (Integrated Gear + Quality Pill, No Separate 1x) */}
                    <div className="relative">
                      <button
                        onClick={() => setShowSettingsMenu(!showSettingsMenu)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full transition cursor-pointer border ${showSettingsMenu
                            ? 'bg-white/25 border-blue-400 text-blue-300'
                            : 'bg-white/10 hover:bg-white/20 border-white/10 text-white'
                          }`}
                        title="Cài đặt chất lượng & tốc độ phát"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#FF6A00] text-white leading-none">
                          {quality}
                        </span>
                      </button>

                      {/* Quality & Speed Popup Menu (Zero Arrows, Direct Tabbed Selection) */}
                      {showSettingsMenu && (
                        <>
                          <div
                            className="fixed inset-0 z-40 cursor-default"
                            onClick={() => setShowSettingsMenu(false)}
                          />
                          <div className="absolute right-0 bottom-9 w-64 rounded-2xl bg-slate-900/98 border border-slate-700 shadow-2xl backdrop-blur-xl p-3 z-50 text-xs animate-in slide-in-from-bottom-2 fade-in">
                            {/* Tab Switcher: Chất Lượng vs Tốc Độ */}
                            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-800/90 rounded-xl mb-2.5">
                              <button
                                onClick={() => setSettingsTab('quality')}
                                className={`py-1.5 text-center rounded-lg font-bold transition cursor-pointer text-xs ${settingsTab === 'quality'
                                    ? 'bg-[#FF6A00] text-white shadow-xs'
                                    : 'text-slate-400 hover:text-white'
                                  }`}
                              >
                                Chất Lượng ({quality})
                              </button>
                              <button
                                onClick={() => setSettingsTab('speed')}
                                className={`py-1.5 text-center rounded-lg font-bold transition cursor-pointer text-xs ${settingsTab === 'speed'
                                    ? 'bg-[#FF6A00] text-white shadow-xs'
                                    : 'text-slate-400 hover:text-white'
                                  }`}
                              >
                                Tốc Độ ({playbackSpeed}x)
                              </button>
                            </div>

                            {/* Tab 1: Chất Lượng Video */}
                            {settingsTab === 'quality' && (
                              <div className="space-y-1">
                                {[
                                  { label: '1080p (FHD - Siêu Nét)', val: '1080p' },
                                  { label: '720p (HD - Đề Xuất)', val: '720p' },
                                  { label: '480p (SD - Tiết Kiệm)', val: '480p' },
                                  { label: '360p (Mạng Chậm)', val: '360p' },
                                  { label: 'Tự Động (Auto Adaptive)', val: 'Auto' },
                                ].map((q) => (
                                  <button
                                    key={q.val}
                                    onClick={() => handleQualitySelect(q.val)}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition cursor-pointer ${quality === q.val
                                        ? 'bg-blue-600/30 text-blue-300 font-bold border border-blue-500/40'
                                        : 'hover:bg-white/10 text-slate-300'
                                      }`}
                                  >
                                    <span>{q.label}</span>
                                    {quality === q.val && <Check className="w-4 h-4 text-blue-400" />}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Tab 2: Tốc Độ Phát */}
                            {settingsTab === 'speed' && (
                              <div className="space-y-1">
                                {[
                                  { label: '0.5x (Chậm)', val: 0.5 },
                                  { label: '0.75x', val: 0.75 },
                                  { label: '1.0x (Bình Thường)', val: 1 },
                                  { label: '1.25x', val: 1.25 },
                                  { label: '1.5x (Nhanh)', val: 1.5 },
                                  { label: '2.0x (Tối Đa)', val: 2 },
                                ].map((s) => (
                                  <button
                                    key={s.val}
                                    onClick={() => handleSpeedSelect(s.val)}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition cursor-pointer ${playbackSpeed === s.val
                                        ? 'bg-blue-600/30 text-blue-300 font-bold border border-blue-500/40'
                                        : 'hover:bg-white/10 text-slate-300'
                                      }`}
                                  >
                                    <span>{s.label}</span>
                                    {playbackSpeed === s.val && <Check className="w-4 h-4 text-blue-400" />}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Picture in Picture (Native MP4 Stream) */}
                    {!isYouTubeVideo && (
                      <button
                        onClick={togglePiP}
                        className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer text-slate-300 hover:text-white"
                        title="Chế độ hình trong hình (Picture-in-Picture)"
                      >
                        <Tv className="w-4 h-4" />
                      </button>
                    )}

                    {/* Fullscreen */}
                    <button
                      onClick={toggleFullscreen}
                      className="p-1.5 rounded-full hover:bg-white/20 transition cursor-pointer"
                      title="Toàn màn hình (F)"
                    >
                      <Maximize className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* B. LESSON NAVIGATION & COURSE PROGRESS BAR */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={!prevLesson}
                onClick={() => {
                  if (prevLesson?.id) {
                    navigate(
                      (prevLesson.lesson_type?.toLowerCase() === 'quiz' || prevLesson.type === 'quiz')
                        ? `/quiz/${prevLesson.id}`
                        : `/learn/${prevLesson.id}`
                    );
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                title={prevLesson ? `Bài trước: ${prevLesson.title}` : 'Đây là bài đầu tiên'}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Bài trước</span>
              </button>

              <button
                type="button"
                disabled={!nextLesson}
                onClick={() => {
                  if (nextLesson?.id) {
                    navigate(
                      (nextLesson.lesson_type?.toLowerCase() === 'quiz' || nextLesson.type === 'quiz')
                        ? `/quiz/${nextLesson.id}`
                        : `/learn/${nextLesson.id}`
                    );
                  }
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FF6A00] hover:bg-[#e05d00] text-white disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs cursor-pointer"
                title={nextLesson ? `Bài tiếp theo: ${nextLesson.title}` : 'Đã đến bài học cuối'}
              >
                <span>Bài tiếp theo</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Course Progress Indicator & Manual Completion Button */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full sm:w-auto justify-end">
              {progressLogged ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span>Đã hoàn thành</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={completingLesson}
                  onClick={handleManualCompleteLesson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
                  title="Đánh dấu đã xem xong bài học này để cập nhật tiến độ ngay lập tức"
                >
                  {completingLesson ? (
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Hoàn thành bài học</span>
                </button>
              )}

              <div className="w-44 sm:w-52 text-right">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  <span className="truncate max-w-[120px] text-slate-500 text-[11px]" title={courseTitle || 'Tiến độ khóa học'}>
                    {courseTitle || 'Tiến độ khóa học'}
                  </span>
                  <div className="flex items-center gap-1 font-bold">
                    {duration > 0 && (
                      <span className="text-[10px] text-slate-400 font-medium" title="Tiến độ bài giảng hiện tại">
                        {Math.min(100, Math.round((currentTime / duration) * 100))}% video •
                      </span>
                    )}
                    <span className="text-[#FF6A00] dark:text-orange-400" title="Tiến độ toàn khóa học">
                      {courseProgress}%
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-[#FF6A00] rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, courseProgress))}%` }}
                  />
                </div>
              </div>

              {courseProgress >= 100 && (
                <button
                  type="button"
                  onClick={() => setShowCompletionModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-xs transition cursor-pointer"
                  title="Xem chứng chỉ hoàn thành khóa học"
                >
                  <Award className="w-4 h-4" />
                  <span className="hidden sm:inline">Chứng chỉ</span>
                </button>
              )}
            </div>
          </div>

          {/* C. INTERACTIVE TRANSCRIPT ACCORDION */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <ListOrdered className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                  <span>Phụ Đề Tương Tác Đồng Bộ Giây (Interactive Transcript)</span>
                </h3>
                <span className="text-[11px] text-slate-400">
                  Bấm vào đoạn bất kỳ để video tự động nhảy đến đúng mốc thời gian
                </span>
              </div>

              {/* Language Toggle Pills: Tiếng Việt | Song ngữ | English */}
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                {[
                  { id: 'vi', label: 'Tiếng Việt' },
                  { id: 'bilingual', label: 'Song ngữ' },
                  { id: 'en', label: 'English' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTranscriptLang(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${transcriptLang === opt.id
                        ? 'bg-[#FF6A00] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              ref={transcriptContainerRef}
              className="max-h-56 overflow-y-auto space-y-1.5 pr-2 scrollbar-thin text-xs"
            >
              {videoData?.transcripts && videoData.transcripts.length > 0 ? (
                videoData.transcripts.map((item, idx) => {
                  const isActive = selectedTranscriptIndex === idx;
                  const textEn = item.text_en || item.text || '';
                  const textVi = item.text_vi || item.text || '';
                  return (
                    <div
                      key={idx}
                      ref={(el) => {
                        if (el) transcriptItemRefs.current[idx] = el;
                      }}
                      onClick={() => handleSeekFromTranscript(item, idx)}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer transition ${isActive
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-300 font-semibold border-l-3 border-[#FF6A00]'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                    >
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 shrink-0 mt-0.5">
                        {item.time || formatSeconds(item.seconds)}
                      </span>
                      <div className="flex flex-col gap-1 leading-relaxed flex-1">
                        {transcriptLang === 'vi' && <span>{textVi}</span>}
                        {transcriptLang === 'en' && <span>{textEn}</span>}
                        {transcriptLang === 'bilingual' && (
                          <>
                            <span>{textEn}</span>
                            {item.text_vi && item.text_vi !== textEn && (
                              <span
                                className={`text-[11px] font-normal ${isActive
                                    ? 'text-slate-700 dark:text-slate-200'
                                    : 'text-emerald-700 dark:text-emerald-300/90'
                                  }`}
                              >
                                {item.text_vi}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-slate-400 py-3 text-center">
                  Đang đồng bộ phụ đề thời gian thực từ cơ sở dữ liệu...
                </p>
              )}
            </div>
          </div>

          {/* C. 4 AI LEARNING TOOLS TABS */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
            {/* Tool Nav Bar */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold overflow-x-auto no-scrollbar">
              <button
                onClick={() => setActiveToolTab('podcast')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition whitespace-nowrap ${activeToolTab === 'podcast'
                    ? 'border-[#FF6A00] text-[#FF6A00] dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>AI Audio Podcast</span>
              </button>

              <button
                onClick={() => { setActiveToolTab('flashcards'); useAppStore.getState().completeDailyTask('reading'); }}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition whitespace-nowrap ${activeToolTab === 'flashcards'
                    ? 'border-[#FF6A00] text-[#FF6A00] dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Smart Flashcards ({flashcards.length})</span>
              </button>

              <button
                onClick={() => setActiveToolTab('debate')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition whitespace-nowrap ${activeToolTab === 'debate'
                    ? 'border-[#FF6A00] text-[#FF6A00] dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <Swords className="w-3.5 h-3.5 text-rose-500" />
                <span>Socratic Debate Arena</span>
              </button>

              <button
                onClick={() => setActiveToolTab('journal')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition whitespace-nowrap ${activeToolTab === 'journal'
                    ? 'border-[#FF6A00] text-[#FF6A00] dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <BookMarked className="w-3.5 h-3.5 text-amber-500" />
                <span>AI Learning Journal ({notes.length})</span>
              </button>
            </div>

            {/* Tool Content Panels */}
            <div className="p-5">
              {/* TAB 1: AI PODCAST */}
              {activeToolTab === 'podcast' && (
                <div className="space-y-4">
                  <audio
                    ref={audioRef}
                    src={activePodcastAudioUrl}
                    preload="metadata"
                    onTimeUpdate={() => {
                      if (audioRef.current) {
                        setPodcastCurrentTime(audioRef.current.currentTime);
                      }
                    }}
                    onLoadedMetadata={() => {
                      setPodcastError(null);
                      if (audioRef.current?.duration && isFinite(audioRef.current.duration)) {
                        setPodcastDuration(audioRef.current.duration);
                      }
                    }}
                    onEnded={() => {
                      setPodcastPlaying(false);
                      setPodcastCurrentTime(0);
                    }}
                    onError={() => {
                      setPodcastPlaying(false);
                      setPodcastError('Không thể tải tệp âm thanh Podcast MP3 từ máy chủ.');
                    }}
                    className="hidden"
                  />

                  {/* Header Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100">
                          {podcastData?.title ||
                            `Deep Dive Podcast: ${videoData?.title || `Bài học số ${lessonId}`}`}
                        </h4>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          {`Audio MP3 (${podcastLang.toUpperCase()})`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {podcastData?.description ||
                          (videoData?.title
                            ? `Bản thu âm tóm lược kiến thức bài học ${videoData.title}.`
                            : 'Hội thoại tóm tắt bài giảng bởi AI Podcast Host')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Podcast Language Toggle: Tiếng Việt | English */}
                      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => handlePodcastLangChange('vi')}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${podcastLang === 'vi'
                              ? 'bg-[#FF6A00] text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                            }`}
                        >
                          🇻🇳 Tiếng Việt
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePodcastLangChange('en')}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${podcastLang === 'en'
                              ? 'bg-[#FF6A00] text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                            }`}
                        >
                          🇺🇸 English
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={togglePodcastPlay}
                        className="px-4 py-2 rounded-full bg-[#FF6A00] text-white text-xs font-bold hover:bg-[#EA580C] transition flex items-center gap-2 shadow-xs cursor-pointer"
                        title={podcastPlaying ? 'Tạm dừng podcast' : 'Phát Podcast MP3 chuẩn từ máy chủ'}
                      >
                        {podcastPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        <span>{podcastPlaying ? 'Tạm Dừng' : 'Phát Podcast MP3'}</span>
                      </button>
                    </div>
                  </div>

                  {podcastError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                      <span className="font-medium">{podcastError}</span>
                      <button
                        type="button"
                        onClick={handleRetryPodcast}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition cursor-pointer self-start sm:self-auto"
                      >
                        Thử lại
                      </button>
                    </div>
                  )}

                  {/* Animated Waveform Visualization */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-center items-center gap-2 h-24 relative overflow-hidden">
                    <div className="flex items-center justify-center gap-1 w-full h-12">
                      {Array.from({ length: 36 }).map((_, i) => {
                        const waveVal = Math.sin(i * 0.35 + podcastCurrentTime * 3.5);
                        const heightPx = podcastPlaying
                          ? Math.max(8, Math.round((waveVal + 1.25) * 18))
                          : 6;
                        return (
                          <div
                            key={i}
                            className={`w-1 rounded-full transition-all duration-150 ${podcastPlaying
                                ? 'bg-gradient-to-t from-[#FF6A00] to-amber-400 dark:from-blue-500 dark:to-cyan-400'
                                : 'bg-slate-300 dark:bg-slate-700 opacity-40'
                              }`}
                            style={{
                              height: `${heightPx}px`,
                            }}
                          />
                        );
                      })}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${podcastPlaying ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'
                          }`}
                      />
                      <span>
                        {podcastError
                          ? 'Không thể tải Audio MP3'
                          : podcastPlaying
                            ? `Đang phát Audio MP3 (${podcastLang === 'en' ? 'English' : 'Tiếng Việt'})...`
                            : 'Sẵn sàng phát'}
                      </span>
                    </div>
                  </div>

                  {/* Interactive Scrubber Bar & Speed Controls */}
                  <div className="space-y-2 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    {/* Scrubber Progress Bar */}
                    <div
                      onClick={handlePodcastScrub}
                      className="group/podcastScrub w-full h-2 hover:h-3 rounded-full bg-slate-200 dark:bg-slate-700 transition-all cursor-pointer relative overflow-hidden"
                      title="Bấm để tua podcast"
                    >
                      <div
                        className="h-full bg-[#FF6A00] dark:bg-blue-500 rounded-full relative transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(0, (podcastCurrentTime / (podcastDuration || 180)) * 100)
                          ).toFixed(1)}%`,
                        }}
                      >
                        <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white opacity-0 group-hover/podcastScrub:opacity-100 shadow-md transition-opacity" />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                      <span>{formatSeconds(podcastCurrentTime)}</span>

                      {/* Playback Speed Selector: 1x, 1.25x, 1.5x */}
                      <div className="flex items-center gap-1 font-sans">
                        <span className="text-[10px] text-slate-400 font-semibold mr-1">Tốc độ:</span>
                        {[1, 1.25, 1.5].map((spd) => (
                          <button
                            key={spd}
                            onClick={() => handlePodcastSpeedChange(spd)}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${podcastSpeed === spd
                                ? 'bg-[#FF6A00] text-white shadow-xs'
                                : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-600'
                              }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>

                      <span>{formatSeconds(podcastDuration || 180)}</span>
                    </div>
                  </div>

                  {/* Full Lesson Summary / Transcript text display */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] shrink-0" />
                        <span>Kịch Bản Podcast & Tóm Tắt Bài Giảng</span>
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal whitespace-nowrap shrink-0">
                        {podcastLang === 'en' ? 'English Script' : 'Bản ghi Tiếng Việt'}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 text-xs text-slate-700 dark:text-slate-200 leading-relaxed max-h-56 overflow-y-auto scrollbar-thin">
                      <p className="whitespace-pre-line">{activePodcastTranscript}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: SMART FLASHCARDS */}
              {activeToolTab === 'flashcards' && (
                <div className="space-y-4">
                  {flashcards.length === 0 ? (
                    <EmptyState
                      title="Chưa có thẻ ghi nhớ"
                      description="Hệ thống đang chuẩn bị danh sách thuật ngữ từ bài học hiện tại."
                      actionText="Nạp Lại Flashcards"
                      onAction={() => fetchLessonData()}
                    />
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                        <span>Thẻ ghi nhớ khái niệm</span>
                        <span>
                          {currentCardIndex + 1} / {flashcards.length}
                        </span>
                      </div>

                      {/* 3D Flip Card */}
                      <div
                        onClick={() => setCardFlipped(!cardFlipped)}
                        className="relative w-full h-44 rounded-2xl border-2 border-dashed border-[#FF6A00]/40 bg-gradient-to-br from-blue-50/70 to-indigo-50/70 dark:from-slate-900 dark:to-slate-800 p-6 flex flex-col items-center justify-center text-center cursor-pointer select-none transition-transform hover:scale-[1.01]"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          {cardFlipped ? 'Mặt Sau: Giải Thích Chi Tiết' : 'Mặt Trước: Thuật Ngữ - Bấm để lật'}
                        </span>
                        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 max-w-md leading-relaxed">
                          {cardFlipped
                            ? flashcards[currentCardIndex]?.back || 'Đang cập nhật nội dung giải nghĩa...'
                            : flashcards[currentCardIndex]?.front || 'Thuật ngữ học phần'}
                        </div>
                      </div>

                      <div className="flex justify-between">
                        <button
                          onClick={() => {
                            setCardFlipped(false);
                            setCurrentCardIndex((prev) => Math.max(0, prev - 1));
                          }}
                          disabled={currentCardIndex === 0}
                          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                        >
                          Thẻ Trước
                        </button>
                        <button
                          onClick={() => {
                            setCardFlipped(false);
                            setCurrentCardIndex((prev) => Math.min(flashcards.length - 1, prev + 1));
                          }}
                          disabled={currentCardIndex >= flashcards.length - 1}
                          className="px-4 py-2 rounded-lg bg-[#FF6A00] text-white text-xs font-semibold disabled:opacity-40 hover:bg-[#EA580C] transition shadow-xs"
                        >
                          Thẻ Tiếp Theo
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: SOCRATIC DEBATE */}
              {activeToolTab === 'debate' && (
                <div className="space-y-4">
                  <div className="space-y-3 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
                    {debateHistory.map((msg, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-xl text-xs space-y-1.5 ${msg.sender === 'user'
                            ? 'bg-blue-50 dark:bg-blue-950/60 ml-8 text-blue-950 dark:text-blue-100 border border-blue-200 dark:border-blue-800'
                            : 'bg-slate-50 dark:bg-slate-800/80 mr-8 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                          }`}
                      >
                        <div className="font-bold flex items-center justify-between text-[11px]">
                          <span>{msg.sender === 'user' ? 'Bạn' : 'Socratic AI Critic'}</span>
                          {msg.score && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                              Điểm lập luận: {msg.score}/100
                            </span>
                          )}
                        </div>
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleDebateSubmit} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Nhập luận điểm phản biện của bạn..."
                      value={debateArgument}
                      onChange={(e) => setDebateArgument(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    />
                    <button
                      type="submit"
                      disabled={isDebating || !debateArgument.trim()}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      {isDebating ? 'Đang chấm điểm...' : 'Gửi Tranh Biện'}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 4: LEARNING JOURNAL */}
              {activeToolTab === 'journal' && (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder={`Ghi chú tại thời điểm hiện tại (${formatSeconds(currentTime)})...`}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddNote();
                        }
                      }}
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    />
                    <button
                      onClick={handleAddNote}
                      className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shrink-0"
                    >
                      Lưu Ghi Chú
                    </button>
                  </div>

                  {notes.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      Bạn chưa có ghi chú nào cho bài học này. Hãy nhập ghi chú phía trên!
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                      {notes.map((n) => (
                        <div
                          key={n.id}
                          className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-xs flex items-start gap-2.5"
                        >
                          <span
                            onClick={() => {
                              const targetSec = parseTimeToSeconds(n.timestamp);
                              if (targetSec !== undefined && !Number.isNaN(targetSec)) {
                                setCurrentTime(targetSec);
                                if (isYouTubeVideo) {
                                  seekYouTube(targetSec, true);
                                } else if (videoRef.current) {
                                  videoRef.current.currentTime = targetSec;
                                  videoRef.current.play().catch(() => { });
                                }
                                setIsPlaying(true);
                              }
                            }}
                            className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 shrink-0 cursor-pointer hover:bg-blue-200 dark:hover:bg-blue-900 transition"
                            title="Bấm để nhảy tới mốc thời gian này trong video"
                          >
                            {n.timestamp || '00:00'}
                          </span>
                          <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                            {n.content}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 1 Column: NexaLearn AI Coach Workspace */}
        <div className="flex flex-col h-[560px] sm:h-[680px] lg:h-[740px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          {/* AI Header */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <span>NexaLearn AI Coach</span>
                <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium">(5 Token/lượt)</span>
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-purple-500" />
                <span>{displayTokens} Tokens</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                Ví: {Number(displayWallet || 0).toLocaleString('vi-VN')} ₫
              </span>
            </div>
          </div>

          {/* Quick Prompts Chips (bám sát bài học hiện tại) */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              'Tóm tắt bài học này',
              'Giải thích trọng tâm bài này',
              'Cho ví dụ thực tế',
              'Tạo 3 câu hỏi ôn tập',
            ].map((chip) => (
              <button
                key={chip}
                onClick={() => handleSendMessage(chip)}
                className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-[#EBF3FF] hover:text-[#FF6A00] whitespace-nowrap transition"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages Stream Area */}
          <div ref={chatContainerRef} className="flex-1 p-4 overflow-y-auto space-y-3 text-xs scrollbar-thin">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`p-3 rounded-2xl max-w-[92%] leading-relaxed ${msg.sender === 'user'
                      ? 'bg-[#FF6A00] text-white rounded-br-xs shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-xs border border-slate-200 dark:border-slate-700'
                    }`}
                >
                  <p className={`whitespace-pre-wrap ${msg.isError ? 'text-rose-600 dark:text-rose-400 font-medium' : ''}`}>{msg.text}</p>

                  {msg.isError && msg.retryQuery && (
                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() => handleSendMessage(msg.retryQuery)}
                      className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Thử lại</span>
                    </button>
                  )}

                  {/* Render Generative UI if present */}
                  {msg.genUI && (
                    <div className="mt-2 text-slate-800">
                      <GenerativeUI type={msg.genUI.type} data={msg.genUI.data || msg.genUI} />
                    </div>
                  )}

                  {msg.isStreaming && (
                    <span className="inline-block w-1.5 h-3 ml-1 bg-current animate-pulse" />
                  )}
                </div>
              </div>
            ))}
            <div ref={chatBottomRef} />
          </div>

          {/* Input Chat Box */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="Hỏi AI Coach về bài học..."
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                disabled={isStreaming}
                className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
              <button
                type="submit"
                disabled={isStreaming || !inputMessage.trim()}
                className="p-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white disabled:opacity-40 transition shadow-xs"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ==================== 3. LIVE WATCH PARTY / STUDY ROOM DRAWER ==================== */}
      {isWatchPartyOpen && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Live Watch Party &amp; Study Room
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Xem video đồng bộ thời gian thực &amp; thảo luận nhóm
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsWatchPartyOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
              aria-label="Đóng Watch Party"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!activeRoom ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Create new room */}
              <form
                onSubmit={handleCreateWatchRoom}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#FF6A00]" />
                  <span>Tạo phòng học mới cho bài này</span>
                </div>
                <input
                  type="text"
                  value={newRoomTitle}
                  onChange={(e) => setNewRoomTitle(e.target.value)}
                  placeholder={`VD: Ôn tập ${videoData?.title || 'bài học'}`}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <button
                  type="submit"
                  disabled={roomJoining}
                  className="w-full py-2 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                >
                  {roomJoining ? 'Đang khởi tạo...' : 'Tạo & Bắt Đầu Watch Party'}
                </button>
              </form>

              {/* Join by code */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleJoinWatchRoom(roomCodeInput);
                }}
                className="space-y-2"
              >
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Tham gia bằng mã phòng
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="VD: ROOM-A1B2C3"
                    className="flex-1 px-3 py-2 text-xs font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={roomJoining || !roomCodeInput.trim()}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    Vào phòng
                  </button>
                </div>
              </form>

              {/* Active rooms list */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Phòng đang hoạt động ({watchRooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={fetchWatchRooms}
                    className="text-[11px] font-semibold text-[#FF6A00] hover:underline cursor-pointer"
                  >
                    Làm mới
                  </button>
                </div>
                {loadingRooms ? (
                  <div className="text-xs text-slate-400 py-4 text-center">Đang tải danh sách phòng...</div>
                ) : watchRooms.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    Chưa có phòng nào đang mở. Hãy tạo phòng đầu tiên!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {watchRooms.map((r) => (
                      <div
                        key={r.room_code || r.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {r.title}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                              {r.room_code}
                            </span>
                            <span>•</span>
                            <span>{r.online_count ?? (r.participants?.length || 0)} online</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={roomJoining}
                          onClick={() => handleJoinWatchRoom(r.room_code)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-[#FF6A00] text-white text-[11px] font-bold transition shrink-0 cursor-pointer"
                        >
                          Tham gia
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Active room header info */}
              <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {activeRoom.title}
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activeRoom.room_code || '');
                          addToast({
                            type: 'success',
                            title: 'Đã sao chép mã phòng',
                            message: `Mã ${activeRoom.room_code} đã được copy vào clipboard.`,
                            duration: 2000,
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Sao chép mã phòng"
                      >
                        <span>{activeRoom.room_code}</span>
                        <Copy className="w-3 h-3 text-slate-400" />
                      </button>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <span
                          className={`w-2 h-2 rounded-full ${roomConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                            }`}
                        />
                        <span>{roomParticipants.length || activeRoom.online_count || 1} đang học</span>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLeaveWatchRoom}
                    className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 text-[11px] font-bold flex items-center gap-1 hover:bg-red-100 transition shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Rời phòng</span>
                  </button>
                </div>

                {/* Participants & Sync Lesson button */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {roomParticipants.slice(0, 6).map((p, idx) => (
                      <span
                        key={p.user_id || idx}
                        className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {p.full_name || p.name || `User #${p.user_id}`}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sendWatchPartyPlayback('lesson', currentTime, Number(lessonId));
                      addToast({
                        type: 'info',
                        title: 'Đã đồng bộ bài học',
                        message: 'Đã gửi tín hiệu đồng bộ bài học & mốc thời gian tới cả phòng.',
                        duration: 2000,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#FF6A00]/10 text-[#FF6A00] hover:bg-[#FF6A00] hover:text-white text-[11px] font-bold transition cursor-pointer"
                  >
                    Đồng bộ bài này cho phòng
                  </button>
                </div>

                {lastPlaybackNote && (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-white/80 dark:bg-slate-900/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-900/50">
                    ⚡ {lastPlaybackNote}
                  </div>
                )}
              </div>

              {/* Room Chat Feed */}
              <div
                ref={roomChatContainerRef}
                className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs bg-slate-50/40 dark:bg-slate-950/20"
              >
                {roomMessages.length === 0 ? (
                  <div className="text-center text-slate-400 py-8 text-xs">
                    Chưa có tin nhắn nào. Hãy gửi lời chào hoặc bật AI Mentor để cùng giải đáp!
                  </div>
                ) : (
                  roomMessages.map((msg, idx) => {
                    const isAi = String(msg.sender_type || '').toUpperCase() === 'AI_MENTOR';
                    const isMine = user?.id && Number(msg.user_id) === Number(user.id) && !isAi;
                    return (
                      <div
                        key={msg.id || idx}
                        className={`p-2.5 rounded-xl border ${isAi
                            ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-slate-800 dark:text-slate-100'
                            : isMine
                              ? 'bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-900/50 ml-6'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 mr-6'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-200">
                            {isAi && <Bot className="w-3.5 h-3.5 text-purple-500" />}
                            <span>{msg.sender_name || (isAi ? 'AI Mentor' : 'Thành viên')}</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {msg.created_at
                              ? new Date(msg.created_at).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                              : ''}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {msg.message}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Room Chat Input */}
              <form
                onSubmit={handleSendRoomChat}
                className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={askAiMentor}
                    onChange={(e) => setAskAiMentor(e.target.checked)}
                    className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                  />
                  <Bot className="w-3.5 h-3.5" />
                  <span>Gọi AI Mentor trả lời cùng phòng</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={roomChatInput}
                    onChange={(e) => setRoomChatInput(e.target.value)}
                    placeholder={
                      askAiMentor
                        ? 'Đặt câu hỏi cho cả phòng & AI Mentor...'
                        : 'Nhắn tin cùng phòng học...'
                    }
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={roomSending || !roomChatInput.trim()}
                    className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 transition cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* ==================== 4. COURSE COMPLETION & CERTIFICATE MODAL ==================== */}
      {showCompletionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
            <button
              onClick={() => setShowCompletionModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-400 to-[#FF6A00] flex items-center justify-center mx-auto shadow-lg shadow-orange-500/30 text-white animate-bounce">
              <GraduationCap className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" /> Hoàn Thành 100% Khóa Học
              </span>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                Chúc Mừng Bạn Đã Tốt Nghiệp!
              </h2>
              <p className="text-sm font-semibold text-[#FF6A00] dark:text-orange-400">
                {courseTitle || 'Chương Trình Chuyên Sâu NexaLearn AI'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Bạn đã hoàn thành xuất sắc toàn bộ bài giảng video và tiến độ đạt 100%. Chứng chỉ số kháng lượng tử NIST PQC của bạn đã sẵn sàng để kiểm tra và tải về.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 space-y-2 text-left text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Tiến độ chương trình:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">100% Hoàn Tất</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Bảo mật chứng chỉ:</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">Chữ Ký Dilithium NIST Level 5</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowCompletionModal(false);
                  navigate('/profile', { state: { tab: 'certificates' } });
                }}
                className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-[#FF6A00] hover:from-amber-600 hover:to-[#e05d00] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Xem & Tải Chứng Chỉ</span>
              </button>

              {resolvedQuizId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompletionModal(false);
                    navigate(`/quiz/${resolvedQuizId}`);
                  }}
                  className="w-full sm:flex-1 py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>Làm Đề Thi Đánh Giá</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
