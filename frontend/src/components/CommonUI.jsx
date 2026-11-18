import React from 'react';
import { AlertCircle, Inbox, ChevronLeft, ChevronRight, X, RefreshCw } from 'lucide-react';

// ==================== 1. SKELETON LOADER ====================
export function SkeletonLoader({ variant = 'card', count = 3, className = '' }) {
  if (variant === 'card') {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${className}`}>
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5 animate-pulse"
          >
            <div className="w-full h-40 bg-slate-200 dark:bg-slate-800 rounded-xl" />
            <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-3/4" />
            <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-md w-1/2" />
            <div className="pt-2 flex justify-between">
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-24" />
              <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-20" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className={`space-y-2.5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 ${className}`}>
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="h-10 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="h-4 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
      ))}
    </div>
  );
}

// ==================== 2. EMPTY STATE ====================
export function EmptyState({
  icon: Icon = Inbox,
  title = 'Chưa Có Dữ Liệu',
  description = 'Hiện chưa có mục nào được tìm thấy trong cơ sở dữ liệu.',
  actionLabel,
  actionText,
  onAction,
  className = '',
}) {
  const label = actionLabel || actionText;
  return (
    <div className={`py-16 px-4 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 flex flex-col items-center justify-center space-y-3 ${className}`}>
      <div className="p-3.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">
        <Icon className="w-8 h-8" />
      </div>
      <div className="space-y-1 max-w-sm">
        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">{title}</h4>
        <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
      </div>
      {label && onAction && (
        <button
          onClick={onAction}
          className="mt-2 px-4 py-2 rounded-xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition shadow-xs"
        >
          {label}
        </button>
      )}
    </div>
  );
}

// ==================== 3. ERROR ALERT ====================
export function ErrorAlert({ message, onRetry, className = '' }) {
  if (!message) return null;
  return (
    <div className={`p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 flex items-start justify-between gap-3 text-xs ${className}`}>
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block mb-0.5">Thông báo lỗi:</span>
          <span className="opacity-95 leading-relaxed">{message}</span>
        </div>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-2.5 py-1 rounded-lg bg-rose-200/80 dark:bg-rose-900 hover:bg-rose-300 text-rose-900 dark:text-rose-100 font-bold flex items-center gap-1 shrink-0 transition"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Thử lại</span>
        </button>
      )}
    </div>
  );
}

// ==================== 4. PAGINATION CONTROLS ====================
export function Pagination({ currentPage = 1, totalPages = 1, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-center gap-1.5 pt-4 text-xs font-semibold">
      <button
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        disabled={currentPage <= 1}
        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 disabled:opacity-40 transition"
      >
        <ChevronLeft className="w-3.5 h-3.5" />
      </button>

      {Array.from({ length: totalPages }).map((_, idx) => {
        const pageNum = idx + 1;
        const isCurrent = pageNum === currentPage;
        return (
          <button
            key={pageNum}
            onClick={() => onPageChange(pageNum)}
            className={`w-8 h-8 rounded-lg border transition ${
              isCurrent
                ? 'bg-[#0056D2] border-[#0056D2] text-white shadow-xs'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
            }`}
          >
            {pageNum}
          </button>
        );
      })}

      <button
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage >= totalPages}
        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 disabled:opacity-40 transition"
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// ==================== 5. ACCESSIBLE MODAL ====================
export function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className={`relative w-full ${maxWidth} p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4`}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
