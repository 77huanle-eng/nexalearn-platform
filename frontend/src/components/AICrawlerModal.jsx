import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Sparkles,
  Database,
  CheckCircle2,
  AlertCircle,
  Loader2,
  HelpCircle,
  X,
  Play,
  Cpu,
} from 'lucide-react';
import { crawlerApi } from '../api/endpoints';
import { useAgentStore } from '../store/useAgentStore';
import { useAppStore } from '../store/useAppStore';

export default function AICrawlerModal({ isOpen, onClose, onCourseCreated }) {
  const navigate = useNavigate();

  const [targetUrl, setTargetUrl] = useState('');
  const [category, setCategory] = useState('AI & Machine Learning');
  const [level, setLevel] = useState('Mid');
  const [topicHint, setTopicHint] = useState('');

  // Execution states
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0); // 1: Crawl, 2: Gemini 1.5, 3: Schema Enforcer, 4: MySQL Sync
  const [stepMessage, setStepMessage] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [syncResult, setSyncResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [n8nStatus, setN8nStatus] = useState(null);

  if (!isOpen) return null;

  const handleStartIngest = async () => {
    if (!targetUrl.trim()) {
      setErrorMsg('Vui lòng nhập đường dẫn URL YouTube, GitHub hoặc Web.');
      return;
    }

    setIsRunning(true);
    setErrorMsg('');
    setSyncResult(null);
    setN8nStatus(null);
    setCurrentStep(2);
    setProgressPercent(45);
    setStepMessage('🕷️🧠 Đang gửi yêu cầu đến Pipeline Backend: Bóc tách nội dung, phân tích AI & chuẩn hóa MySQL...');

    try {
      const res = await crawlerApi.ingestUrl({
        url: targetUrl,
        topic_hint: `${category} - ${topicHint} (Level: ${level})`,
        auto_save_to_db: true,
        target_type: 'course',
      });

      setCurrentStep(4);
      setProgressPercent(100);
      setStepMessage('💾 Hoàn tất! Đã lưu trực tiếp vào CSDL MySQL (Courses, Lessons, Videos, Questions).');

      const firstResult = res.results?.[0];
      setSyncResult(firstResult);

      try {
        useAgentStore.getState().fetchCourses?.();
        useAppStore.getState().fetchNotifications?.();
      } catch { }

      if (onCourseCreated) {
        onCourseCreated(firstResult);
      }
    } catch (err) {
      console.error('Crawler Ingest Error:', err);
      setErrorMsg(err.response?.data?.detail || err.message || 'Lỗi trong quá trình cào và tổng hợp AI.');
      setCurrentStep(0);
    } finally {
      setIsRunning(false);
    }
  };

  const courseData = syncResult?.database_sync;
  const courseId = courseData?.course_id;
  const lessonId = courseData?.lesson_id;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#0D1527] border border-orange-500/30 text-white shadow-2xl p-6 sm:p-8 space-y-6">

        {/* Close Button */}
        <button
          onClick={onClose}
          disabled={isRunning}
          className="absolute top-5 right-5 p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-[11px] font-black uppercase text-[#FF9D1E]">
            <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] animate-spin" />
            <span>AI Automated Scraping & Multi-AI Hub (Native Backend + MySQL)</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-3">
            <Cpu className="w-7 h-7 text-[#FF6A00]" />
            <span>Cào Học Liệu Tự Động & Đồng Bộ MySQL</span>
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Hệ thống tự động bóc tách nội dung từ <strong>YouTube (Video ID & Transcript)</strong>, <strong>GitHub Repo</strong> và <strong>Tài liệu kỹ thuật</strong>. Sau đó quy trình 3 AI (Gemini 1.5 + Schema Enforcer) sẽ phân tích, sinh 4 câu hỏi phỏng vấn và đổ trực tiếp vào MySQL.
          </p>
        </div>

        {/* Configuration Form */}
        <div className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FF6A00]" />
              <span>Đường dẫn URL đích (YouTube Video / Playlist / GitHub / Web Article):</span>
            </label>
            <input
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... hoặc https://github.com/..."
              disabled={isRunning}
              className="w-full px-4 py-3 rounded-xl bg-[#090E1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-[#FF6A00] transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Chuyên Mục (Category):</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={isRunning}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090E1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
              >
                <option value="AI & Machine Learning">AI & Machine Learning</option>
                <option value="Backend & Distributed Systems">Backend & Distributed Systems</option>
                <option value="Cybersecurity & Post-Quantum">Cybersecurity & Post-Quantum</option>
                <option value="Frontend Architect & WebXR">Frontend Architect & WebXR</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Cấp Độ (Level):</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                disabled={isRunning}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090E1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
              >
                <option value="Junior">Junior</option>
                <option value="Mid">Mid-Level</option>
                <option value="Senior">Senior Architect</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">Gợi Ý Chủ Đề:</label>
              <input
                type="text"
                value={topicHint}
                onChange={(e) => setTopicHint(e.target.value)}
                disabled={isRunning}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090E1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#FF6A00]"
              />
            </div>
          </div>
        </div>

        {/* Live Progress Pipeline Tracker */}
        {isRunning && (
          <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/30 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#FF9D1E]">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#FF6A00]" />
                <span>Tiến Trình Tự Động Hóa ({progressPercent}%)</span>
              </div>
              <span>Bước {currentStep}/4</span>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FF6A00] to-orange-400 transition-all duration-500 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <p className="text-xs text-slate-300 font-medium animate-pulse">{stepMessage}</p>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-red-300 text-xs">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">Đã có lỗi xảy ra:</div>
              <div>{errorMsg}</div>
            </div>
          </div>
        )}

        {/* Completion Success Card */}
        {syncResult && (
          <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="w-6 h-6" />
              <div>
                <h4 className="text-sm font-black text-white">
                  Đồng Bộ Dữ Liệu Khóa Học Thành Công!
                </h4>
                <p className="text-xs text-emerald-300">
                  {syncResult.source || 'Học liệu mới đã sẵn sàng phục vụ học tập và luyện phỏng vấn.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Mã Khóa Học</span>
                <span className="font-mono font-bold text-orange-400">ID #{courseId || 'Đã tạo'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Bài Học & Video</span>
                <span className="font-mono font-bold text-emerald-400">Lesson #{lessonId || 'Đã gắn'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Câu Hỏi Phỏng Vấn</span>
                <span className="font-mono font-bold text-blue-400">4 Câu Kỹ Thuật</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-[10px] text-slate-400 block">Trạng Thái MySQL</span>
                <span className="font-mono font-bold text-emerald-400">SYNCED</span>
              </div>
            </div>

            {/* Quick Action Navigation */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (lessonId) {
                    navigate(`/learn/${lessonId}`);
                  } else if (courseId) {
                    navigate(`/courses/${courseId}`);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-black shadow-lg shadow-orange-500/25 flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Vào Học Ngay (Video & Phụ Đề)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/mock-interview');
                }}
                className="px-5 py-2.5 rounded-xl bg-[#16213A] hover:bg-[#27334B] text-slate-200 text-xs font-bold border border-slate-700 flex items-center gap-2 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-blue-400" />
                <span>Luyện Phỏng Vấn Câu Hỏi Mới</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {!syncResult && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800">
            <div className="text-[11px] text-slate-400 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              <span>Tự động cập nhật đầy đủ cấu trúc: Khóa học, Chương, Bài giảng, Video, Phụ đề, Câu hỏi</span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isRunning}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Hủy Bỏ
              </button>

              <button
                type="button"
                onClick={handleStartIngest}
                disabled={isRunning}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-black text-xs sm:text-sm shadow-xl shadow-orange-500/30 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang Xử Lý & Đồng Bộ...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>🚀 Kích Hoạt Tự Động Cào & Đồng Bộ MySQL</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

