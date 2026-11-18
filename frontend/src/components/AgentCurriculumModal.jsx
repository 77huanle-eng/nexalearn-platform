import React from 'react';
import {
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowRight,
  X,
  Layers,
  Shrink,
  Expand,
} from 'lucide-react';
import { PIPELINE_STEPS } from '../services/courseDiscoveryAgent';

export default function AgentCurriculumModal({
  isOpen,
  onClose,
  isMinimized = false,
  onMinimize,
  onExpand,
  step = 1,
  progress = 25,
  currentMessage = '',
  prompt = '',
  completedCourse = null,
  onViewCourse,
}) {
  if (!isOpen) return null;

  const isCompleted = step >= 4 && progress >= 100;

  // =========================================================================
  // 1. FLOATING MINI WIDGET (KHI THU NHỎ / CHẠY NGẦM)
  // =========================================================================
  if (isMinimized) {
    return (
      <div className="fixed bottom-5 right-5 left-5 sm:left-auto sm:w-[380px] z-50 animate-slideUp">
        <div className="relative rounded-2xl bg-[#0F172A]/95 border border-[#334155] shadow-2xl shadow-black/60 p-4 text-white backdrop-blur-xl space-y-3 overflow-hidden">
          {/* Subtle glow effect */}
          <div
            className={`absolute -top-12 -right-12 w-28 h-28 rounded-full blur-2xl pointer-events-none ${isCompleted ? 'bg-emerald-500/25' : 'bg-[#FF6A00]/25'
              }`}
          />

          {/* Top row: badge & action buttons */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isCompleted ? (
                <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              ) : (
                <Loader2 className="w-4 h-4 animate-spin text-[#FF6A00] shrink-0" />
              )}
              <span
                className={`text-xs font-black uppercase tracking-wider ${isCompleted ? 'text-emerald-400' : 'text-[#FF9D1E]'
                  }`}
              >
                {isCompleted ? '✨ Đã Hoàn Thành Khóa Học!' : `Hệ Thống Đang Soạn (${progress}%)`}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onExpand}
                title="Phóng to xem chi tiết"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              >
                <Expand className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Đóng thông báo"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Prompt / Course title */}
          <div className="space-y-1">
            <p className="text-xs font-bold text-white line-clamp-1">
              {completedCourse?.title || prompt}
            </p>
            <p className="text-[11px] text-slate-400 line-clamp-1">
              {isCompleted
                ? 'Khóa học đã sẵn sàng! Bấm "Vào Học Ngay" để bắt đầu bài học đầu tiên.'
                : (currentMessage || 'Hệ thống đang chuẩn bị giáo trình và bài giảng...')}
            </p>
          </div>

          {/* Mini progress bar if in progress */}
          {!isCompleted && (
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-[#FF6A00] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {/* Action button if completed */}
          {isCompleted && (
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onViewCourse && completedCourse) {
                    onViewCourse(completedCourse);
                  } else {
                    onClose();
                  }
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-extrabold text-xs shadow-md shadow-orange-500/20 transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <span>Vào Học Ngay</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onExpand}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                Xem chi tiết
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. FULL MODAL VIEW (CÓ NÚT THU NHỎ / CHẠY NGẦM & ĐÓNG)
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (onMinimize) onMinimize();
          else onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-xl rounded-3xl bg-[#0F172A] border border-[#334155] shadow-2xl text-white overflow-hidden p-6 sm:p-8 space-y-6"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Glow ambient background effects */}
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-[#FF6A00]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1E293B] border border-[#475569] text-xs font-bold text-[#FF9D1E]">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6A00] animate-spin" />
              <span>Hệ Thống Học Tập NexaLearn</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <span>Tự Động Biên Soạn Khóa Học</span>
            </h2>
            <p className="text-xs text-slate-400">
              Hệ thống đang tìm kiếm bài giảng chuẩn và thiết kế giáo trình học tập riêng theo yêu cầu của bạn
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isCompleted && onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                title="Thu nhỏ chạy ngầm (tiếp tục duyệt khóa học)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold transition cursor-pointer"
              >
                <Shrink className="w-3.5 h-3.5 text-[#FF6A00]" />
                <span className="hidden sm:inline">Chạy ngầm</span>
              </button>
            )}

            <button
              type="button"
              onClick={isCompleted ? onClose : (onMinimize || onClose)}
              title={isCompleted ? 'Đóng' : 'Ẩn xuống góc'}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Prompt Card */}
        <div className="relative z-10 p-3.5 rounded-2xl bg-[#1E293B]/80 border border-[#334155] text-xs space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Chủ đề bạn yêu cầu biên soạn:
          </span>
          <p className="font-extrabold text-sm text-[#FF9D1E] line-clamp-2">
            "{prompt || 'Chuyên đề học tập'}"
          </p>
        </div>

        {/* Active Agent Status Indicator */}
        {!isCompleted && (
          <div className="relative z-10 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 text-xs font-bold text-[#FF9D1E] shadow-inner">
            <Loader2 className="w-4 h-4 animate-spin text-[#FF6A00] shrink-0" />
            <span className="animate-pulse">
              {currentMessage || 'Hệ thống đang chuẩn bị nội dung và tài liệu học tập...'}
            </span>
          </div>
        )}

        {/* Animated Progress Bar */}
        <div className="relative z-10 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-300 flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#FF6A00]" />
              Tiến độ hoàn thiện
            </span>
            <span className="text-[#FF6A00] font-black text-sm">{progress}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-800 border border-slate-700 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-[#FF6A00] to-orange-400 transition-all duration-500 shadow-md shadow-[#FF6A00]/50"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Pipeline Steps List */}
        <div className="relative z-10 space-y-3">
          {PIPELINE_STEPS.map((s) => {
            const isStepActive = step === s.step;
            const isStepDone = step > s.step || (isCompleted && s.step === 4);

            return (
              <div
                key={s.step}
                className={`p-3.5 rounded-2xl border transition-all duration-300 flex items-start gap-3.5 ${isStepDone
                    ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                    : isStepActive
                      ? 'bg-[#1E293B] border-[#FF6A00]/60 shadow-lg shadow-[#FF6A00]/10 text-white'
                      : 'bg-slate-900/40 border-slate-800/80 text-slate-500 opacity-60'
                  }`}
              >
                {/* Step Icon */}
                <div className="shrink-0 mt-0.5">
                  {isStepDone ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  ) : isStepActive ? (
                    <div className="w-6 h-6 rounded-full bg-orange-500/20 text-[#FF6A00] flex items-center justify-center">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-slate-800 text-slate-500 flex items-center justify-center text-xs font-bold">
                      {s.step}
                    </div>
                  )}
                </div>

                {/* Step Content */}
                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold tracking-tight">
                      {s.title}
                    </span>
                    {isStepActive && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-orange-500/20 text-[#FF6A00] border border-orange-500/30">
                        Đang xử lý
                      </span>
                    )}
                    {isStepDone && (
                      <span className="text-[10px] font-bold text-emerald-400">
                        Xong ✓
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {s.message}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="relative z-10 pt-2">
          {isCompleted ? (
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (onViewCourse && completedCourse) {
                    onViewCourse(completedCourse);
                  } else {
                    onClose();
                  }
                }}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#FF6A00] to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-extrabold text-sm shadow-xl shadow-orange-500/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
              >
                <span>Xem Khóa Học Vừa Tạo Ngay</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto py-3.5 px-5 rounded-2xl bg-[#1E293B] hover:bg-[#334155] text-slate-300 font-bold text-xs transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF6A00]" />
                <span className="line-clamp-1">
                  {currentMessage || 'Hệ thống đang chuẩn bị nội dung và tài liệu học tập...'}
                </span>
              </div>
              {onMinimize && (
                <button
                  type="button"
                  onClick={onMinimize}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#1E293B] hover:bg-[#334155] border border-slate-700 text-slate-200 hover:text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Shrink className="w-3.5 h-3.5 text-[#FF6A00]" />
                  <span>Chạy ngầm &amp; Tiếp tục duyệt web</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

