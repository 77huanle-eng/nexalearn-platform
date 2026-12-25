import React, { useState, useEffect } from 'react';
import { forumApi } from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { SkeletonLoader, EmptyState } from '../components/CommonUI';
import {
  MessageSquare,
  ThumbsUp,
  Sparkles,
  Plus,
  Search,
  Send,
  X,
  MessageCircle,
  Eye,
} from 'lucide-react';

export default function ForumPage() {
  const { addToast } = useAppStore();

  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('Tất cả');

  // Modal create thread
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState('Transformer');
  const [requestAIAssist, setRequestAIAssist] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Expanded thread replies
  const [expandedThreadId, setExpandedThreadId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replySubmittingId, setReplySubmittingId] = useState(null);
  const [aiReplyingId, setAiReplyingId] = useState(null);

  useEffect(() => {
    fetchThreads();

    realtimeClient.subscribeTopic('forum');

    const mergeIncomingThread = (incomingThread) => {
      if (!incomingThread?.id) return;
      setThreads((prev) => {
        const exists = prev.find((t) => Number(t.id) === Number(incomingThread.id));
        if (!exists) {
          return [incomingThread, ...prev];
        }
        return prev.map((t) =>
          Number(t.id) === Number(incomingThread.id)
            ? {
              ...t,
              ...incomingThread,
              hasUpvoted: t.hasUpvoted ?? t.has_upvoted ?? incomingThread.has_upvoted,
              replies: Array.isArray(incomingThread.replies) ? incomingThread.replies : t.replies,
            }
            : t
        );
      });
    };

    const unsubForumUpdated = realtimeClient.on('FORUM_UPDATED', (envelope) => {
      const payload = envelope?.data || envelope || {};
      if (payload.thread) {
        mergeIncomingThread(payload.thread);
        return;
      }
      if (payload.reply && payload.thread_id) {
        setThreads((prev) =>
          prev.map((t) => {
            if (Number(t.id) !== Number(payload.thread_id)) return t;
            const currentReplies = Array.isArray(t.replies) ? t.replies : [];
            if (payload.reply.id && currentReplies.some((r) => r.id === payload.reply.id)) {
              return t;
            }
            return { ...t, replies: [...currentReplies, payload.reply] };
          })
        );
      }
    });

    const unsubThreadUpdated = realtimeClient.on('FORUM_THREAD_UPDATED', (envelope) => {
      const payload = envelope?.data || envelope || {};
      if (payload.thread) {
        mergeIncomingThread(payload.thread);
      } else if (payload.thread_id && typeof payload.views === 'number') {
        setThreads((prev) =>
          prev.map((t) =>
            Number(t.id) === Number(payload.thread_id) ? { ...t, views: payload.views } : t
          )
        );
      }
    });

    return () => {
      unsubForumUpdated();
      unsubThreadUpdated();
      realtimeClient.unsubscribeTopic('forum');
    };
  }, []);

  const handleToggleThread = async (threadId) => {
    if (expandedThreadId === threadId) {
      setExpandedThreadId(null);
      return;
    }
    setExpandedThreadId(threadId);
    try {
      const detailed = await forumApi.getThread(threadId);
      if (detailed?.id) {
        setThreads((prev) =>
          prev.map((t) =>
            Number(t.id) === Number(detailed.id)
              ? {
                ...t,
                ...detailed,
                hasUpvoted: detailed.has_upvoted ?? t.hasUpvoted ?? t.has_upvoted,
              }
              : t
          )
        );
      }
    } catch {
      // Keep cached thread open even if view-sync fails
    }
  };

  const fetchThreads = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await forumApi.getThreads();
      setThreads(Array.isArray(data) ? data : []);
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setLoadError(errMsg);
      addToast({
        type: 'error',
        title: 'Lỗi tải diễn đàn',
        message: errMsg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUpvote = async (threadId) => {
    const prevThreads = threads;
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, upvotes: (t.upvotes || 0) + 1, hasUpvoted: true } : t))
    );
    try {
      const res = await forumApi.upvoteThread(threadId);
      if (res && typeof res.upvotes === 'number') {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                ...t,
                upvotes: res.upvotes,
                hasUpvoted: res.has_upvoted ?? true,
              }
              : t
          )
        );
      }
    } catch (err) {
      setThreads(prevThreads);
      addToast({
        type: 'error',
        title: 'Không thể bình chọn',
        message: parseFastAPIError(err),
      });
    }
  };

  const handleCreateThread = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập đầy đủ tiêu đề và nội dung câu hỏi.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await forumApi.createThread({
        title: newTitle.trim(),
        content: newContent.trim(),
        tags: [newTag],
        ask_ai: requestAIAssist,
      });

      setThreads((prev) =>
        created?.id && prev.some((t) => Number(t.id) === Number(created.id))
          ? prev.map((t) => (Number(t.id) === Number(created.id) ? created : t))
          : [created, ...prev]
      );
      setModalOpen(false);
      setNewTitle('');
      setNewContent('');

      addToast({
        type: 'success',
        title: 'Đã Đăng Câu Hỏi',
        message: requestAIAssist
          ? 'AI Trợ Giảng đã phân tích và tự động phản hồi trong thảo luận của bạn.'
          : 'Câu hỏi của bạn đã được đưa lên diễn đàn lớp học.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi đăng bài',
        message: parseFastAPIError(err),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAskAIAssist = async (threadId) => {
    setAiReplyingId(threadId);
    try {
      const res = await forumApi.addReply(
        threadId,
        'Nhờ AI Coach giải đáp sâu hơn và tổng hợp các tài liệu liên quan đến chủ đề này.',
        true
      );
      if (res.thread) {
        setThreads((prev) => prev.map((t) => (t.id === threadId ? res.thread : t)));
      } else {
        await fetchThreads();
      }
      setExpandedThreadId(threadId);
      addToast({
        type: 'success',
        title: 'AI đã phản hồi',
        message: 'Trợ lý AI Coach đã phân tích và thêm câu trả lời học thuật.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi gọi AI',
        message: parseFastAPIError(err),
      });
    } finally {
      setAiReplyingId(null);
    }
  };

  const handleAddReply = async (threadId) => {
    if (!replyText.trim() || replySubmittingId === threadId) return;
    const textToSend = replyText.trim();
    setReplySubmittingId(threadId);

    try {
      const res = await forumApi.addReply(threadId, textToSend, false);
      setReplyText('');
      if (res.thread) {
        setThreads((prev) => prev.map((t) => (t.id === threadId ? res.thread : t)));
      } else if (res.reply) {
        setThreads((prev) =>
          prev.map((t) => {
            if (t.id === threadId) {
              const currentReplies = t.replies || [];
              if (res.reply.id && currentReplies.some((r) => r.id === res.reply.id)) {
                return t;
              }
              return {
                ...t,
                replies: [...currentReplies, res.reply],
              };
            }
            return t;
          })
        );
      }
      addToast({
        type: 'success',
        title: 'Đã gửi phản hồi',
        message: 'Bình luận của bạn đã được thêm vào luồng thảo luận.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi gửi phản hồi',
        message: parseFastAPIError(err),
      });
    } finally {
      setReplySubmittingId(null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Vừa xong';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('vi-VN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const filteredThreads = threads.filter((t) => {
    const matchTag =
      selectedTag === 'Tất cả' ||
      t.tags?.includes(selectedTag) ||
      t.title?.toLowerCase().includes(selectedTag.toLowerCase()) ||
      t.content?.toLowerCase().includes(selectedTag.toLowerCase());

    const matchSearch =
      !searchQuery ||
      t.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.content?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.author?.toLowerCase().includes(searchQuery.toLowerCase());

    return matchTag && matchSearch;
  });

  return (
    <div className="space-y-6 pb-16 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#FF6A00] dark:text-blue-400" />
            <span>Diễn Đàn Thảo Luận Môn Học</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Trao đổi chuyên môn cùng bạn học và nhận câu trả lời phân tích chuyên sâu từ NexaLearn AI Coach.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition flex items-center gap-2 shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Đặt Câu Hỏi Mới</span>
        </button>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {['Tất cả', 'Transformer', 'PQC', 'LangGraph', 'ReAct', 'Agent'].map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${selectedTag === tag
                  ? 'bg-[#FF6A00] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <div className="relative min-w-[260px]">
          <input
            type="text"
            placeholder="Tìm kiếm chủ đề thảo luận..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Threads List */}
      <div className="space-y-4">
        {loading ? (
          <SkeletonLoader count={3} type="card" />
        ) : loadError ? (
          <EmptyState
            title="Không thể tải diễn đàn"
            description={loadError}
            actionText="Thử lại"
            onAction={fetchThreads}
          />
        ) : filteredThreads.length === 0 ? (
          <EmptyState
            title="Chưa có bài thảo luận phù hợp"
            description="Hãy là người đầu tiên đặt câu hỏi hoặc thử tìm kiếm với từ khóa khác!"
            actionText="Đặt Câu Hỏi Mới"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          filteredThreads.map((thread) => {
            const isExpanded = expandedThreadId === thread.id;
            const repliesList = thread.replies || [];
            const hasAIReply = repliesList.some(
              (r) => r.is_ai || r.author_role === 'AI_BOT' || r.author?.includes('AI')
            );

            return (
              <div
                key={thread.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3 transition-colors"
              >
                {/* Author & Tags */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 flex items-center justify-center font-bold text-xs uppercase">
                      {thread.author ? thread.author.charAt(0) : 'U'}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {thread.author || 'Học viên NexaLearn'}
                      </div>
                      <div className="text-[10px] text-slate-400">{formatDate(thread.created_at)}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {hasAIReply && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                        <Sparkles className="w-3 h-3 text-amber-500" /> AI Coach Đã Trả Lời
                      </span>
                    )}
                  </div>
                </div>

                {/* Title & Content */}
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-snug">
                    {thread.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {thread.content || thread.preview}
                  </p>
                </div>

                {/* Actions Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => handleUpvote(thread.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${thread.hasUpvoted ?? thread.has_upvoted
                          ? 'border-[#FF6A00] bg-[#EBF3FF] text-[#FF6A00] dark:bg-blue-950 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50'
                        }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>{thread.upvotes || 0} Hữu ích</span>
                    </button>

                    <button
                      onClick={() => handleToggleThread(thread.id)}
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{repliesList.length} Phản hồi</span>
                    </button>

                    <span className="text-slate-400 flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" />
                      <span>{thread.views ?? 0} lượt xem</span>
                    </span>
                  </div>

                  <button
                    onClick={() => handleAskAIAssist(thread.id)}
                    disabled={aiReplyingId === thread.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-xs font-bold transition disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiReplyingId === thread.id ? 'AI Đang Phân Tích...' : 'Nhờ AI Coach Giải Đáp'}</span>
                  </button>
                </div>

                {/* Nested Replies Drawer */}
                {isExpanded && (
                  <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="space-y-2">
                      {repliesList.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-2">
                          Chưa có phản hồi nào. Hãy viết phản hồi đầu tiên hoặc nhờ AI Trợ Giảng!
                        </p>
                      ) : (
                        repliesList.map((rep) => {
                          const isAI =
                            rep.is_ai || rep.author_role === 'AI_BOT' || rep.author?.includes('AI');
                          return (
                            <div
                              key={rep.id}
                              className={`p-3 rounded-xl text-xs space-y-1 ${isAI
                                  ? 'bg-blue-50/70 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900/60'
                                  : 'bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800'
                                }`}
                            >
                              <div className="flex items-center justify-between font-semibold">
                                <span
                                  className={
                                    isAI
                                      ? 'text-[#FF6A00] dark:text-blue-300 flex items-center gap-1'
                                      : 'text-slate-800 dark:text-slate-200'
                                  }
                                >
                                  {isAI && <Sparkles className="w-3 h-3 text-amber-500" />}
                                  {rep.author}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {formatDate(rep.created_at || rep.time)}
                                </span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                                {rep.content || rep.text}
                              </p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Quick Reply Form */}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Viết câu trả lời hoặc góp ý của bạn..."
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddReply(thread.id);
                          }
                        }}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                      <button
                        onClick={() => handleAddReply(thread.id)}
                        disabled={replySubmittingId === thread.id || !replyText.trim()}
                        className="px-4 py-2 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{replySubmittingId === thread.id ? 'Đang gửi...' : 'Gửi'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Thread Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-lg p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Đặt Câu Hỏi Mới Trong Diễn Đàn
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Chia sẻ thắc mắc về bài học và kích hoạt AI Trợ Giảng giải đáp tự động.
            </p>

            <form onSubmit={handleCreateThread} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tiêu đề câu hỏi
                </label>
                <input
                  type="text"
                  placeholder="VD: Làm thế nào để trực quan hóa Attention Weights?"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Chủ đề học thuật
                </label>
                <select
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  <option value="Transformer">Transformer Architecture</option>
                  <option value="PQC">Post-Quantum Cryptography (PQC)</option>
                  <option value="LangGraph">LangGraph & Agentic AI</option>
                  <option value="Deep Learning">Deep Learning Fundamentals</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nội dung chi tiết
                </label>
                <textarea
                  rows={4}
                  placeholder="Mô tả cụ thể vấn đề hoặc đoạn code bạn đang thắc mắc..."
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="aiAssistCheck"
                  checked={requestAIAssist}
                  onChange={(e) => setRequestAIAssist(e.target.checked)}
                  className="rounded text-[#FF6A00] focus:ring-[#FF6A00]"
                />
                <label htmlFor="aiAssistCheck" className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1 font-semibold cursor-pointer">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF6A00]" />
                  <span>Kích hoạt AI Trợ Giảng giải đáp tự động ngay sau khi đăng</span>
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang gửi câu hỏi lên máy chủ...' : 'Đăng Lên Diễn Đàn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
