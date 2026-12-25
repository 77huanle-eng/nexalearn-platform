import React, { useState, useEffect } from 'react';
import {
  X,
  Flag,
  ChevronDown,
  Calendar,
  Check,
  Sparkles,
  Clock,
  ArrowRight,
  Compass,
} from 'lucide-react';

/**
 * TargetCompletionModal Component
 * Modal to customize target completion date, priority program, and weekly study schedule.
 * Accurately replicates the NexaLearn Learner Homepage modal.
 *
 * @param {boolean} isOpen - Whether modal is visible
 * @param {function} onClose - Callback to close modal
 * @param {object} currentPriority - Current priority program info { title, targetDate, status }
 * @param {function} onSaveGoal - Callback to persist goal changes ({ priorityProgram, targetDate, selectedDays })
 * @param {Array} enrolledPrograms - Optional list of enrolled programs for the dropdown
 */
export default function TargetCompletionModal({
  isOpen,
  onClose,
  currentPriority = {
    title: '',
    targetDate: '',
    status: 'none',
  },
  onSaveGoal,
  isStudent = true,
  enrolledPrograms = [],
  initialStudyDays = ['mon', 'wed', 'fri', 'sun'],
  onExploreCourses,
}) {
  const getDefaultTargetDate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().split('T')[0];
  };

  // Local state initialized strictly from the student's real enrolled courses & saved goal
  const [selectedProgram, setSelectedProgram] = useState(currentPriority?.title || '');
  const [targetDate, setTargetDate] = useState(currentPriority?.targetDate || getDefaultTargetDate());
  const [selectedDays, setSelectedDays] = useState(
    Array.isArray(initialStudyDays) && initialStudyDays.length > 0
      ? initialStudyDays
      : ['mon', 'wed', 'fri', 'sun']
  );
  const [activePreset, setActivePreset] = useState('custom');

  // Sync state when modal opens or student's enrolled courses / saved goal change
  useEffect(() => {
    if (isOpen) {
      const validSaved =
        currentPriority?.title && enrolledPrograms.includes(currentPriority.title)
          ? currentPriority.title
          : enrolledPrograms?.[0] || '';
      setSelectedProgram(validSaved);
      setTargetDate(currentPriority?.targetDate || getDefaultTargetDate());
      if (Array.isArray(initialStudyDays) && initialStudyDays.length > 0) {
        setSelectedDays(initialStudyDays);
      }
      setActivePreset('custom');
    }
  }, [isOpen, currentPriority, enrolledPrograms, initialStudyDays]);

  // Handle ESC key to close modal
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

  // Days of week definition
  const WEEK_DAYS = [
    { key: 'mon', label: 'T2', name: 'Thứ Hai' },
    { key: 'tue', label: 'T3', name: 'Thứ Ba' },
    { key: 'wed', label: 'T4', name: 'Thứ Tư' },
    { key: 'thu', label: 'T5', name: 'Thứ Năm' },
    { key: 'fri', label: 'T6', name: 'Thứ Sáu' },
    { key: 'sat', label: 'T7', name: 'Thứ Bảy' },
    { key: 'sun', label: 'CN', name: 'Chủ Nhật' },
  ];

  // Quick preset helper
  const handleApplyPreset = (months, presetKey) => {
    setActivePreset(presetKey);
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    const formatted = d.toISOString().split('T')[0];
    setTargetDate(formatted);
  };

  // Toggle day selection
  const handleToggleDay = (key) => {
    if (selectedDays.includes(key)) {
      if (selectedDays.length === 1) return; // keep at least one day
      setSelectedDays(selectedDays.filter((d) => d !== key));
    } else {
      setSelectedDays([...selectedDays, key]);
    }
  };

  // Handle Save
  const handleSave = () => {
    if (!selectedProgram) return;
    if (onSaveGoal) {
      onSaveGoal({
        priorityProgram: selectedProgram,
        targetDate,
        selectedDays,
      });
    }
    onClose();
  };

  // Format date display for current priority (Vietnamese locale, never hardcoded fake date)
  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return 'Chưa thiết lập';
    try {
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('vi-VN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const hasEnrolledCourses = Array.isArray(enrolledPrograms) && enrolledPrograms.length > 0;
  const activePriorityTitle =
    currentPriority?.title && enrolledPrograms.includes(currentPriority.title)
      ? currentPriority.title
      : '';
  const statusType = !hasEnrolledCourses || !currentPriority?.targetDate
    ? 'none'
    : currentPriority?.status === 'overdue'
      ? 'overdue'
      : 'on_track';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline"
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 animate-fadeIn overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-[560px] w-full bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 relative border border-slate-200 dark:border-slate-800 transition-all my-8 max-h-[92vh] flex flex-col justify-between"
      >
        {/* =========================================================================
            HEADER & CLOSE BUTTON
            ========================================================================= */}
        <div>
          <div className="flex items-start justify-between gap-4">
            <h2
              id="modal-headline"
              className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight"
            >
              Kế hoạch & Ngày dự kiến hoàn thành
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại"
              className="p-1.5 -mr-1.5 -mt-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {hasEnrolledCourses
              ? 'Chọn khóa học bạn đang theo học và ngày mục tiêu bên dưới để hệ thống cá nhân hóa lịch học cho riêng bạn.'
              : 'Kế hoạch học tập sẽ tự động đồng bộ theo các khóa học bạn đã đăng ký.'}
          </p>

          {/* =========================================================================
              CURRENT PRIORITY STATUS BLOCK (REAL STUDENT DATA ONLY)
              ========================================================================= */}
          <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-[#E11D48] dark:text-rose-400 shrink-0 mt-0.5">
                <Flag className="w-4 h-4 fill-current" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                  Ưu tiên hiện tại:{' '}
                  <span className={activePriorityTitle ? 'text-slate-900 dark:text-white font-extrabold' : 'text-slate-400 font-normal italic'}>
                    {activePriorityTitle || (hasEnrolledCourses ? 'Chưa thiết lập ưu tiên' : 'Chưa có khóa học đang theo học')}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    Ngày dự kiến:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {hasEnrolledCourses ? formatDisplayDate(currentPriority?.targetDate) : 'Chưa thiết lập'}
                    </strong>
                  </span>

                  {statusType === 'overdue' && (
                    <span className="inline-flex items-center gap-1 bg-amber-300 text-slate-900 font-bold text-[11px] px-2.5 py-0.5 rounded-full shadow-xs">
                      <Clock className="w-3 h-3 text-slate-900" />
                      Chậm tiến độ
                    </span>
                  )}
                  {statusType === 'on_track' && (
                    <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] px-2.5 py-0.5 rounded-full">
                      <Check className="w-3 h-3" />
                      Đúng tiến độ
                    </span>
                  )}
                  {statusType === 'none' && (
                    <span className="inline-flex items-center gap-1 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[11px] px-2.5 py-0.5 rounded-full">
                      {hasEnrolledCourses ? 'Chưa đặt lịch' : '0 khóa học đã đăng ký'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* =========================================================================
              PROGRAM SELECTOR DROPDOWN (CHỈ HIỆN KHÓA HỌC HỌC VIÊN ĐÃ ĐĂNG KÝ)
              ========================================================================= */}
          <div className="mt-5">
            <label
              htmlFor="priority-program-select"
              className="block text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-200 mb-1.5"
            >
              Khóa học ưu tiên của bạn ({enrolledPrograms.length})
            </label>

            {hasEnrolledCourses ? (
              <div className="relative">
                <select
                  id="priority-program-select"
                  value={selectedProgram}
                  onChange={(e) => setSelectedProgram(e.target.value)}
                  className="w-full appearance-none pl-3.5 pr-10 py-2.5 sm:py-3 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6A00] transition cursor-pointer shadow-xs"
                >
                  <option value="">-- Chọn khóa học bạn đang theo học --</option>
                  {enrolledPrograms.map((prog, idx) => (
                    <option key={idx} value={prog}>
                      {prog}
                    </option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-slate-500 dark:text-slate-400">
                  <ChevronDown className="w-4 h-4" />
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 text-center space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Bạn chưa đăng ký khóa học nào. Hãy đăng ký khóa học trước để chọn chương trình ưu tiên và lập lịch học hằng tuần.
                </p>
                {onExploreCourses && (
                  <button
                    type="button"
                    onClick={onExploreCourses}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Khám phá & đăng ký khóa học ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* =========================================================================
            DYNAMIC CONTENT: STATE 1 (UNSELECTED) VS STATE 2 (SELECTED)
            ========================================================================= */}
        <div className="my-5 overflow-y-auto max-h-[46vh] pr-1">
          {!selectedProgram ? (
            /* -------------------------------------------------------------
               STATE 1: NO PROGRAM SELECTED (ISOMETRIC SVG ILLUSTRATION)
               ------------------------------------------------------------- */
            <div className="py-6 flex flex-col items-center justify-center text-center animate-fadeIn">
              {/* Isometric SVG Illustration: Signpost, 3D Steps & Learning Path */}
              <div className="w-64 sm:w-72 h-44 relative flex items-center justify-center">
                <svg
                  viewBox="0 0 320 220"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full drop-shadow-md"
                >
                  {/* Subtle Background Glow Grid */}
                  <ellipse cx="160" cy="180" rx="130" ry="32" fill="#E2E8F0" fillOpacity="0.45" />

                  {/* Isometric Step 1 (Bottom) */}
                  <g id="step-1">
                    <path d="M 60 145 L 120 115 L 170 140 L 110 170 Z" fill="#E0E7FF" />
                    <path d="M 60 145 L 110 170 L 110 185 L 60 160 Z" fill="#C7D2FE" />
                    <path d="M 110 170 L 170 140 L 170 155 L 110 185 Z" fill="#A5B4FC" />
                  </g>

                  {/* Isometric Step 2 (Middle) */}
                  <g id="step-2">
                    <path d="M 110 115 L 160 90 L 210 115 L 160 140 Z" fill="#C7D2FE" />
                    <path d="M 110 115 L 160 140 L 160 155 L 110 130 Z" fill="#818CF8" />
                    <path d="M 160 140 L 210 115 L 210 130 L 160 155 Z" fill="#6366F1" />
                  </g>

                  {/* Isometric Step 3 (Top Platform) */}
                  <g id="step-3">
                    <path d="M 160 85 L 210 60 L 260 85 L 210 110 Z" fill="#A5B4FC" />
                    <path d="M 160 85 L 210 110 L 210 125 L 160 100 Z" fill="#6366F1" />
                    <path d="M 210 110 L 260 85 L 260 100 L 210 125 Z" fill="#4F46E5" />
                  </g>

                  {/* Isometric Signpost Stand */}
                  <g id="signpost">
                    {/* Base cylinder on bottom left */}
                    <ellipse cx="90" cy="148" rx="14" ry="7" fill="#64748B" />
                    <ellipse cx="90" cy="145" rx="14" ry="7" fill="#94A3B8" />

                    {/* Pole */}
                    <rect x="87" y="65" width="6" height="80" rx="3" fill="#475569" />

                    {/* Sign Arrow 1: Pointing Right (NexaLearn Blue) */}
                    <path
                      d="M 92 72 L 140 72 L 152 82 L 140 92 L 92 92 Z"
                      fill="#FF6A00"
                      className="shadow-sm"
                    />
                    <circle cx="102" cy="82" r="3" fill="#FFFFFF" />
                    <line x1="110" y1="82" x2="135" y2="82" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />

                    {/* Sign Arrow 2: Pointing Left (Amber Accent) */}
                    <path
                      d="M 88 98 L 40 98 L 28 108 L 40 118 L 88 118 Z"
                      fill="#F59E0B"
                      className="shadow-sm"
                    />
                    <circle cx="78" cy="108" r="3" fill="#FFFFFF" />
                    <line x1="48" y1="108" x2="72" y2="108" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />

                    {/* Signpost Cap */}
                    <circle cx="90" cy="63" r="5" fill="#E2E8F0" stroke="#475569" strokeWidth="2" />
                  </g>

                  {/* Flag on top step */}
                  <g id="target-flag">
                    <line x1="220" y1="40" x2="220" y2="80" stroke="#E11D48" strokeWidth="3" strokeLinecap="round" />
                    <path
                      d="M 220 40 L 252 50 L 220 62 Z"
                      fill="#E11D48"
                    />
                    <circle cx="220" cy="38" r="2.5" fill="#FDA4AF" />
                  </g>

                  {/* Floating Achievement Stars */}
                  <g id="sparkles" fill="#FBBF24">
                    <path d="M 245 28 L 247 34 L 253 36 L 247 38 L 245 44 L 243 38 L 237 36 L 243 34 Z" opacity="0.9" />
                    <path d="M 65 55 L 66 59 L 70 60 L 66 61 L 65 65 L 64 61 L 60 60 L 64 59 Z" opacity="0.75" />
                    <circle cx="195" cy="50" r="2.5" fill="#38BDF8" opacity="0.8" />
                  </g>
                </svg>
              </div>

              {/* State 1 Helper Caption */}
              <p className="mt-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium max-w-xs leading-relaxed">
                Chọn một chương trình ưu tiên để đặt ngày mục tiêu và các ngày học của bạn
              </p>
            </div>
          ) : (
            /* -------------------------------------------------------------
               STATE 2: PROGRAM SELECTED (DATE PICKER & STUDY DAYS)
               ------------------------------------------------------------- */
            <div className="space-y-5 animate-fadeIn">
              {/* 1. Target Completion Date */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="target-completion-date"
                    className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2"
                  >
                    <Calendar className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                    <span>Ngày mục tiêu hoàn thành</span>
                  </label>

                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Gợi ý thời gian
                  </span>
                </div>

                {/* Preset Chips */}
                <div className="grid grid-cols-4 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(3, '3m')}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-lg border transition text-center ${activePreset === '3m'
                        ? 'bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 border-[#FF6A00]'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    3 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(6, '6m')}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-lg border transition text-center ${activePreset === '6m'
                        ? 'bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 border-[#FF6A00]'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    6 tháng
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(12, '1y')}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-lg border transition text-center ${activePreset === '1y'
                        ? 'bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 border-[#FF6A00]'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    1 năm
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePreset('custom')}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-lg border transition text-center ${activePreset === 'custom'
                        ? 'bg-blue-50 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 border-[#FF6A00]'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    Tùy chỉnh
                  </button>
                </div>

                {/* Date Input */}
                <input
                  id="target-completion-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => {
                    setTargetDate(e.target.value);
                    setActivePreset('custom');
                  }}
                  className="w-full px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6A00] transition shadow-xs"
                />
              </div>

              {/* 2. Days of week selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                    <span>Các ngày học trong tuần</span>
                  </label>
                  <span className="text-[11px] font-bold text-[#FF6A00] dark:text-blue-400">
                    {selectedDays.length} ngày/tuần
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                  Chọn các ngày bạn dự định dành thời gian học để chúng tôi tính toán khối lượng bài học phù hợp.
                </p>

                {/* Day of Week Chips */}
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {WEEK_DAYS.map((day) => {
                    const isSelected = selectedDays.includes(day.key);
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => handleToggleDay(day.key)}
                        title={day.name}
                        className={`h-11 rounded-xl text-xs sm:text-sm font-bold transition flex flex-col items-center justify-center border ${isSelected
                            ? 'bg-[#FF6A00] text-white border-[#FF6A00] shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-750'
                          }`}
                      >
                        <span>{day.label}</span>
                        {isSelected && <span className="w-1 h-1 rounded-full bg-white mt-0.5" />}
                      </button>
                    );
                  })}
                </div>

                {/* Study Pace Insight */}
                <div className="mt-3 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/50 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#FF6A00] dark:text-blue-400 shrink-0" />
                  <p className="text-[11px] text-blue-900 dark:text-blue-200 leading-tight">
                    Với <strong>{selectedDays.length} ngày học/tuần</strong>, bạn chỉ cần dành khoảng{' '}
                    <strong>{Math.max(1, Math.round(7 / selectedDays.length))} giờ mỗi ngày</strong> để về đích đúng hạn!
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            FOOTER ACTION BUTTONS (LEFT-ALIGNED AS PER NEXALEARN SPEC)
            ========================================================================= */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
          {/* Primary Save Button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={!selectedProgram}
            className={`px-6 py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-all shadow-xs ${selectedProgram
                ? 'bg-[#FF6A00] hover:bg-[#EA580C] text-white cursor-pointer active:scale-95'
                : 'bg-slate-300 dark:bg-slate-700 text-white dark:text-slate-400 cursor-not-allowed'
              }`}
          >
            Lưu
          </button>

          {/* Secondary Cancel Button */}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-xs sm:text-sm font-bold text-[#FF6A00] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-[#FF6A00] dark:border-blue-500 rounded-lg transition-colors"
          >
            Hủy
          </button>
        </div>
      </div>
    </div>
  );
}

