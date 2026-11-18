import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  X,
  Clock,
  Lock,
} from 'lucide-react';
import { useTranslation } from '../i18n/I18nContext';

/**
 * ProctoringLockoutModal (Compact & Responsive Redesign)
 * Modal cảnh báo chống gian lận (AI Proctoring) khóa cục bộ khi học viên vi phạm hoặc vắng mặt
 */
const ProctoringLockoutModal = ({
  isOpen = true,
  onClose,
  banTimeLeft = 30,
  totalLockoutSeconds = 30,
  proctorWarnings = 3,
  maxWarnings = 3,
  violationLogs = [],
  onAcknowledge,
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const isDisqualified = proctorWarnings >= maxWarnings;

  // Format MM:SS
  const minutes = String(Math.floor(banTimeLeft / 60)).padStart(2, '0');
  const seconds = String(banTimeLeft % 60).padStart(2, '0');

  // Percentage of lockout remaining
  const progressPercent = totalLockoutSeconds > 0
    ? Math.max(0, Math.min(100, (banTimeLeft / totalLockoutSeconds) * 100))
    : 0;

  const logsToRender = Array.isArray(violationLogs) ? violationLogs : [];

  return (
    <div className="absolute inset-0 z-40 bg-slate-950/85 backdrop-blur-md rounded-2xl sm:rounded-3xl flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="max-w-md w-full max-h-[85vh] overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900 border-2 border-rose-500 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-2xl text-center space-y-3 relative text-slate-800 dark:text-slate-100 my-auto">
        {/* Subtle red background glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-20 bg-rose-500/15 rounded-full blur-2xl pointer-events-none" />

        {/* Nút Đóng (Dấu X) ở góc trên bên phải */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer z-10 active:scale-95"
            title="Đóng bảng cảnh báo (Tạm ẩn overlay)"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Compact Header: Shield Icon + Warning Badge on 1 Row */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center ring-4 ring-rose-50 dark:ring-rose-900/30 shrink-0">
            <ShieldAlert className="w-4 h-4 animate-pulse" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <Lock className="w-3 h-3" />
            <span>
              {isDisqualified
                ? `AI PROCTORING • TRUẤT QUYỀN THI ĐẤU (${proctorWarnings}/${maxWarnings})`
                : `AI PROCTORING LOCKOUT • VI PHẠM ${proctorWarnings}/${maxWarnings}`}
            </span>
          </div>
        </div>

        {/* Main Warning Heading & Short Description */}
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-black text-rose-600 dark:text-rose-400 leading-tight">
            {isDisqualified
              ? t('disqualified', 'TRUẤT QUYỀN THI ĐẤU (DISQUALIFIED)')
              : 'TẠM KHÓA PHÒNG THI DO VI PHẠM'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed px-1">
            {isDisqualified
              ? `Hệ thống AI Proctoring phát hiện học viên vắng mặt hoặc vi phạm quy chế (${proctorWarnings}/${maxWarnings} lần). Khung làm bài tạm khóa để bảo vệ tính công bằng kỳ thi.`
              : `Phát hiện học viên rời mắt khỏi camera, không thấy mặt hoặc chuyển tab trình duyệt (${proctorWarnings} lần). Khung làm bài tạm khóa để bảo vệ tính công bằng kỳ thi.`}
          </p>
        </div>

        {/* Real-time Countdown Timer Display - Compact Single Row Layout */}
        <div className="bg-rose-50 dark:bg-rose-950/50 py-2.5 px-3.5 sm:px-4 rounded-xl border border-rose-200 dark:border-rose-900/60 shadow-inner space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              <Clock className="w-3.5 h-3.5 animate-spin" />
              <span>Thời gian mở khóa còn lại:</span>
            </div>
            <div className="font-mono text-2xl font-black text-rose-600 dark:text-rose-400 tracking-wider">
              {minutes}:{seconds}
            </div>
          </div>

          {/* Countdown Progress Bar */}
          <div className="w-full h-1.5 bg-rose-200/60 dark:bg-rose-900/40 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-red-600 transition-all duration-1000 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Violation Log Details - Compact Single-line Format */}
        <div className="p-2.5 sm:p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-left text-xs border border-slate-200 dark:border-slate-700/80">
          <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200 pb-1.5 mb-1 border-b border-slate-200/60 dark:border-slate-700/60 text-[11px]">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>Nhật ký vi phạm quy chế thi:</span>
            </div>
            <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">
              {proctorWarnings} lần ghi nhận
            </span>
          </div>

          {logsToRender.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {logsToRender.map((log, index) => (
                <li key={log.id || index} className="flex items-center justify-between text-[11px] py-1 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3.5 h-3.5 rounded-full bg-rose-500/10 text-rose-500 font-bold flex items-center justify-center shrink-0 text-[9px]">
                      {index + 1}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {log.reason || log.text}
                    </span>
                  </div>
                  {log.time && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0 bg-slate-100 dark:bg-slate-700/50 px-1.5 py-0.5 rounded">
                      {log.time}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-slate-400 py-2 text-center">
              Chưa có chi tiết nhật ký vi phạm.
            </p>
          )}
        </div>

        {/* Bottom Actions - Compact py-2 Buttons */}
        <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tạm ẩn cảnh báo</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAcknowledge || onClose}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs transition shadow-md shadow-rose-600/25 active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Tôi Đã Hiểu & Cam Kết Trung Thực</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProctoringLockoutModal;
