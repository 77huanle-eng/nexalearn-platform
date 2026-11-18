import React, { useState, useEffect } from 'react';
import {
  X,
  Send,
  FileText,
  ShieldAlert,
} from 'lucide-react';

/**
 * ExtensionRequestModal Component - NexaLearn V9
 * Modal gửi Đơn xin gia hạn nộp bài / hạn chót dành cho Học viên
 * Tuân thủ quy chế học thuật: Học viên không có quyền tự ý đổi deadline,
 * phải làm đơn giải trình có lý do chính đáng để Giảng viên phê duyệt.
 */
export default function ExtensionRequestModal({
  isOpen,
  onClose,
  programTitle = '',
  currentDeadline = 'Chưa thiết lập',
  instructorName = 'Giảng viên phụ trách',
  onSubmit = () => { },
}) {
  const [extensionDays, setExtensionDays] = useState(3);
  const [reasonCategory, setReasonCategory] = useState('medical');
  const [reasonDetail, setReasonDetail] = useState('');
  const [hasAgreed, setHasAgreed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!reasonDetail.trim()) {
      setErrorMsg('Vui lòng nhập chi tiết lý do và kế hoạch hoàn thành bài học bù.');
      return;
    }
    if (!hasAgreed) {
      setErrorMsg('Bạn cần tích xác nhận cam kết trước khi gửi đơn.');
      return;
    }
    setErrorMsg('');

    onSubmit({
      programTitle,
      extensionDays,
      reasonCategory,
      reasonDetail: reasonDetail.trim(),
      commitAgreement: true,
      timestamp: new Date().toISOString(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-[#F97316] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Đơn Xin Gia Hạn Hạn Chót
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Gửi tới Giảng viên phụ trách xét duyệt theo quy chế
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Policy Notice Box */}
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Lưu ý quy chế học thuật:</strong> Theo quy định đào tạo, <strong>học viên không có quyền tự ý đặt lại hạn chót</strong>. Đơn xin gia hạn cần có lý do chính đáng và phải được Giảng viên bộ môn phê duyệt.
            </div>
          </div>

          {/* Program & Current Deadline Info */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2 text-xs">
            <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
              <span>Học phần / Khóa học:</span>
              <span className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]">
                {programTitle}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-500 dark:text-slate-400">
              <span>Giảng viên tiếp nhận:</span>
              <span className="font-bold text-[#F97316]">{instructorName}</span>
            </div>
            <div className="flex justify-between items-center text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
              <span>Hạn chót hiện tại:</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{currentDeadline}</span>
            </div>
          </div>

          {/* Extension Duration Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
              Thời gian xin gia hạn thêm:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { days: 3, label: '+3 ngày', note: 'Gia hạn ngắn' },
                { days: 7, label: '+7 ngày', note: '1 tuần học bù' },
                { days: 14, label: '+14 ngày', note: '2 tuần tối đa' },
              ].map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setExtensionDays(opt.days)}
                  className={`p-3 rounded-2xl border text-center transition cursor-pointer active:scale-95 ${extensionDays === opt.days
                      ? 'bg-orange-50 dark:bg-orange-950/40 border-[#F97316] text-[#F97316] font-extrabold shadow-sm'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                >
                  <div className="text-sm font-black">{opt.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{opt.note}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Reason Category Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Nhóm lý do xin gia hạn:
            </label>
            <select
              value={reasonCategory}
              onChange={(e) => setReasonCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="medical">Lý do sức khỏe / Y tế (Có xác nhận y tế)</option>
              <option value="technical">Sự cố kỹ thuật / Hỏng thiết bị làm bài</option>
              <option value="academic_clash">Trùng lịch thi học phần / Đồ án tốt nghiệp</option>
              <option value="emergency">Việc khẩn cấp gia đình / Công tác đột xuất</option>
              <option value="other">Lý do học tập đặc biệt khác</option>
            </select>
          </div>

          {/* Reason Detail Textarea */}
          <div>
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Giải trình chi tiết lý do & kế hoạch học bù:
            </label>
            <textarea
              rows={3}
              value={reasonDetail}
              onChange={(e) => setReasonDetail(e.target.value)}
              placeholder="Nêu rõ hoàn cảnh phát sinh và cam kết mốc thời gian hoàn thành toàn bộ bài tập còn thiếu..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Agreement Checkbox */}
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 dark:text-slate-300 select-none">
            <input
              type="checkbox"
              checked={hasAgreed}
              onChange={(e) => setHasAgreed(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-slate-300 dark:border-slate-700"
            />
            <span>
              Tôi cam kết các thông tin khai báo trên là trung thực và cam kết nộp bài đúng hạn chót mới nếu được Giảng viên phê duyệt.
            </span>
          </label>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400 font-bold">
              {errorMsg}
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-extrabold text-xs shadow-md shadow-orange-500/25 transition cursor-pointer active:scale-95"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Gửi Đơn Đến Giảng Viên</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

