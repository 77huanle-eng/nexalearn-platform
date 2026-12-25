import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { coursesApi } from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';
import {
  Sparkles,
  X,
  ArrowUp,
  RotateCcw,
  ChevronRight,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

// 5 Câu hỏi gợi ý bám sát dữ liệu thực tế của hệ thống NexaLearn
const DEFAULT_SUGGESTION_PILLS = [
  'Hệ thống NexaLearn hiện có những ngành và khóa học nào?',
  'Tìm giúp tôi các khóa học AI & Machine Learning trong hệ thống.',
  'Tìm khóa học thiết kế UI/UX hoặc lập trình Web trên NexaLearn.',
  'Chứng chỉ NexaLearn trên NexaLearn hoạt động như thế nào?',
  'NexaLearn có những công cụ AI nào hỗ trợ học tập và phỏng vấn?',
];

export default function AiCopilotModal() {
  const navigate = useNavigate();
  const { isAiCopilotOpen, closeAiCopilot, user, isAuthenticated } = useAppStore();

  const [inputMessage, setInputMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [isThinking, setIsThinking] = useState(false);
  const [liveCatalog, setLiveCatalog] = useState([]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!isAiCopilotOpen) return;
    const loadCatalog = () => {
      coursesApi
        .getCourses({ limit: 100 })
        .then((res) => {
          const list = Array.isArray(res) ? res : res?.data || [];
          if (list.length > 0) setLiveCatalog(list);
        })
        .catch(() => {});
    };
    loadCatalog();
    const offCatalog = realtimeClient.on('CATALOG_UPDATED', loadCatalog);
    return () => offCatalog();
  }, [isAiCopilotOpen]);

  const liveCategories = useMemo(() => {
    const seen = new Map();
    for (const c of liveCatalog) {
      const cat = String(c?.category || '').trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.set(cat.toLowerCase(), cat);
      }
    }
    return Array.from(seen.values());
  }, [liveCatalog]);

  const suggestionPills = useMemo(() => {
    if (liveCategories.length === 0) return DEFAULT_SUGGESTION_PILLS;
    const topCats = liveCategories.slice(0, 2);
    return [
      'Hệ thống NexaLearn hiện có những ngành và khóa học nào?',
      `Tìm khóa học thuộc ngành ${topCats[0]} trong hệ thống`,
      topCats[1]
        ? `Tìm khóa học thuộc ngành ${topCats[1]} trong hệ thống`
        : 'Khóa học nào đang có nhiều học viên nhất trên NexaLearn?',
      'Chứng chỉ NexaLearn trên NexaLearn hoạt động như thế nào?',
      'Hướng dẫn dùng Code Sandbox và Phòng Phỏng vấn AI trên NexaLearn',
    ];
  }, [liveCategories]);
  const inputRef = useRef(null);

  // Auto focus input khi mở modal
  useEffect(() => {
    if (isAiCopilotOpen) {
      document.body.style.overflow = 'hidden';
      setTimeout(() => inputRef.current?.focus(), 150);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isAiCopilotOpen]);

  // Cuộn xuống cuối khi có tin nhắn mới
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  // Bấm ESC để đóng Drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isAiCopilotOpen) {
        closeAiCopilot();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAiCopilotOpen]);

  // Reset hội thoại về trạng thái ban đầu
  const handleResetConversation = () => {
    setMessages([]);
    setInputMessage('');
  };

  // Gửi tin nhắn trực tiếp tới FastAPI Coach endpoint
  const handleSendMessage = async (textToSend) => {
    const query = (textToSend || inputMessage).trim();
    if (!query) return;

    const userMessage = {
      id: Date.now(),
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputMessage('');
    setIsThinking(true);

    try {
      const response = await axiosClient.post('/learning-tools/coach/chat', {
        question: query,
        chat_history: messages.slice(-6).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
        })),
      });

      const answerText = response.data?.answer || response.data?.response || response.data?.message;
      if (!answerText) {
        throw new Error('Máy chủ AI chưa trả về nội dung phản hồi.');
      }

      const rawRecommended = Array.isArray(response.data?.recommended_courses)
        ? response.data.recommended_courses
        : [];
      const recommendedCourses = rawRecommended.map((c) => ({
        id: c.id,
        title: c.title,
        partner: c.partner || 'NexaLearn',
        type: c.category || 'Khóa học',
        priceLabel: c.price_label || (c.is_free ? 'Miễn phí' : `${Number(c.price || 0).toLocaleString('vi-VN')} ₫`),
        reviews: `${c.enrolled_count ?? 0} học viên`,
        route: c.route || `/courses/${c.id}`,
        thumbnail:
          c.thumbnail ||
          c.thumbnail_url ||
          'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=400&auto=format&fit=crop&q=80',
      }));

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'ai',
          text: answerText,
          followUps: response.data?.suggested_questions || [],
          recommendedCourses,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      const errMsg = parseFastAPIError(err) || 'Không thể kết nối tới dịch vụ Nexa Copilot. Vui lòng thử lại sau.';
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'ai',
          text: `⚠️ Không thể nhận phản hồi từ máy chủ AI: ${errMsg}`,
          followUps: [],
          recommendedCourses: [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!isAiCopilotOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={closeAiCopilot}
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-300"
      />

      {/* Native Bottom Sheet trên Mobile (< sm) & Slide-over Drawer bên phải trên Desktop (sm+) */}
      <div className="fixed inset-x-0 bottom-0 sm:inset-y-0 sm:right-0 sm:left-auto max-w-full flex sm:pl-10">
        <div className="w-full sm:w-screen sm:max-w-lg h-[90dvh] sm:h-full rounded-t-3xl sm:rounded-none bg-white dark:bg-slate-900 shadow-2xl flex flex-col border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom-6 sm:slide-in-from-right duration-250 pwa-safe-bottom">
          {/* Mobile Drag Handle */}
          <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* =========================================================================
              1. DRAWER HEADER: BRAND, STATUS & CONTROLS
              ========================================================================= */}
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-sm">
                <Sparkles className="w-4 h-4 fill-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Nexa Copilot
                  </h3>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800 uppercase">
                    AI V9
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Trợ lý Khám phá Khóa học & Định hướng Nghề nghiệp
                </div>
              </div>
            </div>

            {/* Actions: Reset & Close */}
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetConversation}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  title="Bắt đầu cuộc trò chuyện mới"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closeAiCopilot}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="Đóng (ESC)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* =========================================================================
              2. CHAT STREAM / WELCOME SCREEN
              ========================================================================= */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            
            {/* TRẠNG THÁI MỞ ĐẦU (WELCOME & INITIAL SUGGESTIONS CHUẨN NEXALEARN) */}
            {messages.length === 0 ? (
              <div className="space-y-6 animate-in fade-in duration-300">
                
                {/* AI Sparkle Hero Icon */}
                <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-400">
                  <Sparkles className="w-6 h-6" />
                </div>

                {/* Tiêu đề lớn chuẩn NexaLearn (Đồng bộ theo dữ liệu thực hệ thống) */}
                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {isAuthenticated && user?.full_name
                      ? `Chào ${user.full_name}!`
                      : 'Xin chào! Mình là Nexa Copilot.'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Mình là <strong>Trợ lý AI chính thức của hệ thống NexaLearn</strong>. Mọi câu trả lời và kết quả tìm kiếm đều tra cứu trực tiếp từ{' '}
                    <strong>{liveCatalog.length > 0 ? `${liveCatalog.length} khóa học` : 'kho khóa học'}</strong>
                    {liveCategories.length > 0
                      ? ` thuộc ${liveCategories.length} chuyên ngành thực tế trên hệ thống`
                      : ' thực tế trên hệ thống'}
                    , cùng hướng dẫn sử dụng Code Sandbox, Phòng Phỏng vấn AI, Chứng chỉ NexaLearn và Cổng Đối tác Trường học.
                  </p>
                </div>

                {/* Dòng dẫn dắt gợi ý */}
                <div className="space-y-3 pt-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Bạn muốn tìm khóa học hay hỏi về tính năng nào trên NexaLearn?
                  </p>

                  {/* 5 Thẻ Gợi Ý Tròn (Đồng bộ theo ngành thực tế trong hệ thống) */}
                  <div className="flex flex-wrap gap-2">
                    {suggestionPills.map((pill, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendMessage(pill)}
                        className="text-xs font-medium px-4 py-2 rounded-full border border-slate-200 dark:border-slate-800 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition text-left cursor-pointer active:scale-98 shadow-2xs hover:border-purple-300 dark:hover:border-purple-700"
                      >
                        {pill}
                      </button>
                    ))}
                  </div>
                </div>

              </div>
            ) : (
              /* DANH SÁCH TIN NHẮN TƯƠNG TÁC (INTERACTIVE MESSAGE FEED) */
              <div className="space-y-5">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    {/* User Bubble */}
                    {msg.sender === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-xs px-4 py-3 bg-[#0056D2] text-white text-xs sm:text-sm leading-relaxed shadow-sm">
                        {msg.text}
                      </div>
                    ) : (
                      /* AI Copilot Response */
                      <div className="max-w-[95%] space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-purple-700 dark:text-purple-400">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Nexa Copilot</span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            {msg.timestamp}
                          </span>
                        </div>

                        <div className="p-4 rounded-2xl rounded-tl-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line shadow-2xs">
                          {msg.text}
                        </div>

                        {/* Các khóa học CÓ THẬT trong hệ thống khớp với câu hỏi */}
                        {Array.isArray(msg.recommendedCourses) && msg.recommendedCourses.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Khóa học phù hợp trên hệ thống NexaLearn ({msg.recommendedCourses.length})
                            </div>
                            {msg.recommendedCourses.map((rec) => (
                              <div
                                key={rec.id}
                                onClick={() => {
                                  closeAiCopilot();
                                  navigate(rec.route);
                                }}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#FF6A00] dark:hover:border-[#FF6A00] transition cursor-pointer shadow-xs flex items-center gap-3 group"
                              >
                                <img
                                  src={rec.thumbnail}
                                  alt={rec.title}
                                  className="w-14 h-14 rounded-lg object-cover shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="text-[10px] font-bold text-[#FF6A00] uppercase truncate">
                                    {rec.type} • {rec.partner}
                                  </div>
                                  <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate group-hover:text-[#FF6A00] transition-colors">
                                    {rec.title}
                                  </h4>
                                  <div className="flex items-center gap-2 text-[11px] mt-0.5">
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                      {rec.priceLabel}
                                    </span>
                                    <span className="text-slate-400">• {rec.reviews}</span>
                                  </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6A00] transition shrink-0" />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Các câu hỏi gợi ý tiếp theo (Follow-up suggestions) */}
                        {msg.followUps && msg.followUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.followUps.map((item, fIdx) => (
                              <button
                                key={fIdx}
                                type="button"
                                onClick={() => handleSendMessage(item)}
                                className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-purple-200 dark:border-purple-900/60 bg-purple-50/60 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 text-purple-800 dark:text-purple-300 transition text-left cursor-pointer active:scale-98"
                              >
                                {item}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {/* Loading indicator */}
                {isThinking && (
                  <div className="flex items-center gap-2 text-xs text-purple-600 dark:text-purple-400 p-3 rounded-xl bg-purple-50/60 dark:bg-purple-950/40 w-fit">
                    <Sparkles className="w-3.5 h-3.5 animate-spin" />
                    <span>Copilot đang suy nghĩ và tìm kiếm chương trình phù hợp...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}

          </div>

          {/* =========================================================================
              3. INPUT BAR & PRIVACY DISCLAIMER (BOTTOM SECTION)
              ========================================================================= */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            
            {/* Input Container */}
            <div className="relative flex items-center bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80 focus-within:ring-2 focus-within:ring-purple-500 focus-within:bg-white dark:focus-within:bg-slate-800 transition">
              <input
                ref={inputRef}
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Hỏi bất cứ điều gì..."
                className="w-full pl-4 pr-12 py-3.5 text-xs sm:text-sm bg-transparent text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />

              {/* Up Arrow Send Button */}
              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={!inputMessage.trim() || isThinking}
                className={`absolute right-2 p-2 rounded-xl transition flex items-center justify-center cursor-pointer ${
                  inputMessage.trim() && !isThinking
                    ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-xs'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                }`}
                title="Gửi câu hỏi"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {/* Chú thích Bản quyền & Bảo mật chuẩn NexaLearn */}
            <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center leading-normal px-2">
              Công cụ này được hỗ trợ bởi AI, vì vậy hãy kiểm tra lỗi và không chia sẻ thông tin nhạy cảm. Dữ liệu của bạn sẽ được bảo mật theo Thông báo về quyền riêng tư của NexaLearn.
            </p>

          </div>

        </div>
      </div>
    </div>
  );
}

