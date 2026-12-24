import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { quizApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { repairVietnameseText } from '../utils/utf8Fixer';
import ProctoringLockoutModal from '../components/ProctoringLockoutModal';
import { useRealFaceProctoring } from '../hooks/useRealFaceProctoring';
import { useTranslation } from '../i18n/I18nContext';
import {
  Camera,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Play,
  Award,
  CheckCircle2,
  XCircle,
  FileDown,
  Sparkles,
  RotateCcw,
  Lightbulb,
  ShieldAlert,
  Lock,
} from 'lucide-react';

// =========================================================================
// CẤU HÌNH NGHIÊM NGẶT HỆ THỐNG GIÁM SÁT THI (STRICT PROCTORING CONFIG)
// =========================================================================
const MAX_PROCTOR_WARNINGS = 3; // Ngưỡng tối đa cảnh báo vi phạm
const LOCKOUT_DURATION_SECONDS = 30; // Thời gian cấm thi tạm thời khi vi phạm 3 lần (30 giây)

export default function QuizPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const { t, currentLanguage = 'vi' } = useTranslation();

  // Exam States: Chỉ mở camera và tính giờ khi bấm Bắt Đầu Làm Bài
  const [isExamStarted, setIsExamStarted] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [quizError, setQuizError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(1200); // 20 phút (1200s)
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [feedbackMap, setFeedbackMap] = useState({});
  const [showLockoutModal, setShowLockoutModal] = useState(false);

  // Real-Time AI Face Proctoring Hook (Native FaceDetector + Canvas CV + Snapshot Vision)
  const {
    videoRef,
    isCameraActive: cameraActive,
    startCamera: startCameraStream,
    stopCamera: stopCameraStream,
    isFaceDetected,
    hasMultipleFaces,
    faceCount,
    proctorWarnings,
    isDisqualified: isBanned,
    banTimeLeft,
    absenceSeconds,
    statusMessage: proctorStatusMessage,
    violationLogs,
    isVerifyingProctor,
    verifyProctorConnection,
    resetViolations,
  } = useRealFaceProctoring({
    quizId: Number(id) || 0,
    isActive: isExamStarted && !submitted,
    maxWarnings: MAX_PROCTOR_WARNINGS,
    lockoutDurationSeconds: LOCKOUT_DURATION_SECONDS,
    onViolation: (count, reason) => {
      if (count < MAX_PROCTOR_WARNINGS) {
        addToast({
          type: 'warning',
          title: `Cảnh báo vi phạm (${count}/${MAX_PROCTOR_WARNINGS})`,
          message: reason,
          duration: 4000,
        });
      }
    },
    onDisqualified: (notice) => {
      setShowLockoutModal(true);
      addToast({
        type: 'error',
        title: 'TRUẤT QUYỀN THI ĐẤU (DISQUALIFIED)',
        message: `${notice} (Phòng thi tạm khóa ${LOCKOUT_DURATION_SECONDS} giây).`,
        duration: 5000,
      });
    },
    onLockoutEnd: () => {
      setShowLockoutModal(false);
      addToast({
        type: 'success',
        title: 'Đã mở khóa phòng thi!',
        message: 'Thời gian cấm thi tạm thời đã kết thúc. Vui lòng tập trung nhìn màn hình để hoàn thành bài thi.',
        duration: 4000,
      });
    },
  });

  const faceValid = isFaceDetected && !hasMultipleFaces;

  // 1. Fetch & Sanitize Quiz Data from API (with Safe Fallback)
  useEffect(() => {
    fetchQuiz();
  }, [id, currentLanguage]);

  // Handler: Bắt đầu làm bài thi
  const handleStartExam = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      addToast({
        type: 'warning',
        title: 'Yêu cầu đăng nhập',
        message: 'Vui lòng đăng nhập để hệ thống ghi nhận kết quả bài thi và cấp Chứng Chỉ Số Kháng Lượng Tử.',
        duration: 4000,
      });
      useAppStore.getState().openAuthModal?.('login');
      return;
    }

    setIsExamStarted(true);
    const started = await startCameraStream();
    if (!started) {
      addToast({
        type: 'warning',
        title: 'Chưa cấp quyền Camera',
        message: 'Vui lòng cho phép quyền truy cập webcam trên trình duyệt để kích hoạt tính năng giám sát AI Proctoring.',
        duration: 4000,
      });
    } else {
      addToast({
        type: 'success',
        title: 'Phòng thi đã bắt đầu! 🚀',
        message: 'Hệ thống giám sát AI Proctoring đã bật camera. Thời gian làm bài bắt đầu tính giờ.',
        duration: 4000,
      });
    }
  };

  // Handler: Kiểm tra kết nối AI Proctor & xác thực snapshot thực tế
  const handleCheckProctorConnection = async () => {
    const checkRes = await verifyProctorConnection();
    if (checkRes?.ok) {
      addToast({
        type: 'success',
        title: 'Kết nối AI Proctor ổn định',
        message: checkRes.hasFrame
          ? 'Đã xác thực luồng ảnh chụp webcam thực tế với hệ thống giám sát AI Proctor Vision.'
          : 'Hệ thống giám sát AI Proctor trên máy chủ đang sẵn sàng hoạt động.',
        duration: 4000,
      });
    } else {
      addToast({
        type: 'error',
        title: 'Không thể kết nối AI Proctor',
        message: parseFastAPIError(checkRes?.error) || 'Vui lòng kiểm tra kết nối mạng hoặc đăng nhập lại.',
        duration: 4000,
      });
    }
  };

  // Helper chuẩn hóa dữ liệu quiz
  const sanitizeQuizData = (data, fallbackId) => {
    if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
      return null;
    }
    return {
      ...data,
      title: repairVietnameseText(data.title || `Bài kiểm tra #${fallbackId}`),
      questions: data.questions.map((q) => {
        let parsedOpts = q.options;
        if (typeof parsedOpts === 'string') {
          try {
            parsedOpts = JSON.parse(parsedOpts);
          } catch {
            parsedOpts = [];
          }
        }
        if (!Array.isArray(parsedOpts)) {
          parsedOpts = [];
        }
        return {
          ...q,
          question_text: repairVietnameseText(q.question_text || q.question || q.title || ''),
          options: parsedOpts.map((opt) =>
            typeof opt === 'object' && opt !== null
              ? repairVietnameseText(opt.text || opt.title || '')
              : repairVietnameseText(String(opt))
          ),
          explanation: q.explanation ? repairVietnameseText(q.explanation) : undefined,
        };
      }),
    };
  };

  const fetchQuiz = async () => {
    stopCameraStream();
    resetViolations();
    setIsExamStarted(false);
    setLoading(true);
    setQuizError(null);
    setQuiz(null);
    setSubmitted(false);
    setResult(null);
    setFeedbackMap({});
    setSelectedAnswers({});
    setShowLockoutModal(false);

    const targetId = id && id !== 'undefined' && id !== 'null' ? id : 1;

    try {
      const data = await quizApi.getQuiz(targetId);
      const cleanQuiz = sanitizeQuizData(data, targetId);
      if (cleanQuiz) {
        setQuiz(cleanQuiz);
        setTimeLeft((cleanQuiz.time_limit_minutes || 20) * 60);
      } else {
        // Fallback sang đề thi tiêu chuẩn NIST PQC (Quiz ID 1)
        const fallbackData = await quizApi.getQuiz(1);
        const fallbackClean = sanitizeQuizData(fallbackData, 1);
        if (fallbackClean) {
          setQuiz(fallbackClean);
          setTimeLeft((fallbackClean.time_limit_minutes || 20) * 60);
        } else {
          setQuizError('Bài kiểm tra này hiện chưa có câu hỏi trong cơ sở dữ liệu.');
        }
      }
    } catch (err) {
      // Thử fallback sang Quiz ID 1 nếu lỗi xảy ra ở đề phụ
      try {
        if (String(targetId) !== '1') {
          const fallbackData = await quizApi.getQuiz(1);
          const fallbackClean = sanitizeQuizData(fallbackData, 1);
          if (fallbackClean) {
            setQuiz(fallbackClean);
            setTimeLeft((fallbackClean.time_limit_minutes || 20) * 60);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Tiếp tục xử lý lỗi nếu fallback cũng thất bại
      }

      const msg = parseFastAPIError(err);
      setQuizError(msg);
      addToast({
        type: 'error',
        title: 'Không thể tải bài kiểm tra',
        message: msg,
        duration: 4500,
      });
    } finally {
      setLoading(false);
    }
  };

  // 2. Main Quiz Countdown Timer: Chỉ đếm ngược khi ĐÃ BẮT ĐẦU THI
  useEffect(() => {
    if (!isExamStarted || submitted || timeLeft <= 0 || loading || isBanned) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitQuiz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isExamStarted, submitted, timeLeft, loading, isBanned]);

  // Dọn dẹp luồng camera khi rời khỏi component (Unmount)
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // 6. Chọn đáp án (Bị khóa khi isBanned)
  const handleSelectOption = (questionId, optionIndex) => {
    if (!isExamStarted || submitted || isBanned) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  // 7. Nộp bài & Chấm điểm tức thì (Bị khóa khi isBanned)
  const handleSubmitQuiz = async () => {
    if (submitted || isSubmitting || isBanned) return;
    setIsSubmitting(true);

    // Tự động tắt Camera khi nộp bài: Dừng tất cả tracks để giải phóng phần cứng webcam
    stopCameraStream();

    try {
      const answersList = Object.entries(selectedAnswers).map(([qId, optIdx]) => ({
        question_id: parseInt(qId, 10),
        selected_option_index: parseInt(optIdx, 10),
      }));

      const res = await quizApi.submitQuiz(id, { answers: answersList });

      setResult(res);
      setSubmitted(true);

      // Map feedback theo question_id và làm sạch font chữ giải thích
      if (Array.isArray(res.feedback)) {
        const fMap = {};
        res.feedback.forEach((f) => {
          fMap[f.question_id] = {
            ...f,
            explanation: repairVietnameseText(f.explanation || ''),
          };
        });
        setFeedbackMap(fMap);
      }

      const isPassed =
        res.is_passed !== undefined
          ? res.is_passed
          : (res.score_percent || 0) >= (quiz?.passing_score_percent || 80);
      const score = res.score_percent !== undefined ? res.score_percent : res.score;

      if (isPassed) {
        useAppStore.getState().completeDailyTask('quiz');
      }

      // Immediately refresh enrolled courses, user profile/certificates, notifications, and streak
      Promise.allSettled([
        useAgentStore.getState().fetchEnrolledCourses(),
        useAppStore.getState().fetchEnrolledCourses?.(),
        useAppStore.getState().initAuth(),
        useAppStore.getState().fetchNotifications(),
        useAppStore.getState().fetchActivityStreak(),
      ]).catch(() => { });

      if (isPassed) {
        addToast({
          type: 'success',
          title: 'Xuất Sắc! Bạn Đã Vượt Qua Kỳ Thi',
          message: `Điểm số của bạn: ${score}% - Đã mở khóa Chứng Chỉ Số Kháng Lượng Tử NIST PQC.`,
          duration: 4500,
        });

        // Kích hoạt pháo hoa chúc mừng
        try {
          confetti({
            particleCount: 120,
            spread: 80,
            origin: { y: 0.6 },
            colors: ['#FF6A00', '#10B981', '#F59E0B', '#6366F1'],
          });
        } catch {
          // Confetti optional
        }
      } else {
        addToast({
          type: 'warning',
          title: 'Chưa Đạt Điểm Chuẩn',
          message: `Điểm số của bạn: ${score}% (Yêu cầu >= ${quiz?.passing_score_percent || 80}%). Bạn có thể xem lại giải thích chi tiết và thi lại.`,
          duration: 4500,
        });
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi nộp bài kiểm tra',
        message: parseFastAPIError(err),
        duration: 5000,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Trích xuất certificate_id thực tế từ phản hồi backend
  const resolveCertificateId = () => {
    const certObj = result?.certificate_issued;
    if (certObj?.id) return certObj.id;
    if (certObj?.certificate_id) return certObj.certificate_id;
    if (result?.certificate_id) return result.certificate_id;
    const pdfUrl = certObj?.pdf_url || result?.pdf_url;
    if (typeof pdfUrl === 'string') {
      const m = pdfUrl.match(/certificate\/(\d+)\/download/);
      if (m) return Number(m[1]);
    }
    return null;
  };

  // 8. Tải chứng chỉ PDF
  const handleDownloadCertificate = async () => {
    const certId = resolveCertificateId();
    if (!certId) {
      addToast({
        type: 'warning',
        title: 'Chưa có chứng chỉ hợp lệ',
        message: 'Hệ thống chưa ghi nhận mã chứng chỉ được cấp cho lần thi này.',
        duration: 4000,
      });
      return;
    }

    try {
      addToast({
        type: 'info',
        title: 'Đang chuẩn bị chứng chỉ',
        message: 'Đang kết xuất chứng chỉ PDF bảo mật kháng lượng tử NIST PQC...',
        duration: 3000,
      });
      await quizApi.downloadCertificatePdf(certId);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi tải chứng chỉ',
        message: parseFastAPIError(err),
      });
    }
  };

  // Định dạng đồng hồ đếm ngược
  const formatTimer = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="py-24 text-center space-y-4 max-w-4xl mx-auto">
        <div className="w-10 h-10 border-4 border-[#FF6A00] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-slate-500">Đang kích hoạt phòng thi và nạp đề kiểm tra từ máy chủ...</p>
      </div>
    );
  }

  if (quizError || !quiz) {
    return (
      <div className="py-20 max-w-xl mx-auto px-4">
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            Không Thể Nạp Bài Kiểm Tra
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {quizError || 'Không tìm thấy dữ liệu bài kiểm tra hợp lệ trên hệ thống.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!localStorage.getItem('access_token') && (
              <button
                type="button"
                onClick={() => {
                  useAppStore.getState().openAuthModal?.('login');
                }}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
              >
                <span>Đăng Nhập Ngay</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchQuiz}
              className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Thử Lại</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/courses')}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              Danh Sách Khóa Học
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuiz = quiz;
  const questions = currentQuiz.questions || [];

  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto px-4 sm:px-6 relative">

      {/* =========================================================================
          CƠ CHẾ CẤM THI TẠM THỜI: LOCAL PROCTORING LOCKOUT MODAL (KHÓA CỤC BỘ CONTAINER)
          ========================================================================= */}
      {isBanned && (
        <ProctoringLockoutModal
          isOpen={showLockoutModal}
          onClose={() => setShowLockoutModal(false)}
          onAcknowledge={() => setShowLockoutModal(false)}
          banTimeLeft={banTimeLeft}
          totalLockoutSeconds={LOCKOUT_DURATION_SECONDS}
          proctorWarnings={proctorWarnings}
          maxWarnings={MAX_PROCTOR_WARNINGS}
          violationLogs={violationLogs}
        />
      )}

      {/* Alert Banner khi thí sinh đã bấm dấu X / tạm ẩn modal nhưng vẫn đang trong thời gian phạt */}
      {isBanned && !showLockoutModal && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border-2 border-rose-500 text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-pulse shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Cảnh Báo Chống Gian Lận (AI Proctoring Lockout)
              </div>
              <p className="text-xs font-semibold mt-0.5">
                Phòng thi đang bị khóa tạm thời ({String(Math.floor(banTimeLeft / 60)).padStart(2, '0')}:{String(banTimeLeft % 60).padStart(2, '0')}) do đạt ngưỡng 3/3 lần vi phạm quy chế thi.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowLockoutModal(true)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 active:scale-95 transition cursor-pointer shrink-0"
          >
            Mở Lại Bảng Cảnh Báo
          </button>
        </div>
      )}

      {/* =========================================================================
          1. QUIZ HEADER & COUNTDOWN TIMER
          ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#FF6A00] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-900 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Kỳ Thi Đánh Giá Năng Lực Chuẩn NexaLearn V9</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
            {repairVietnameseText(currentQuiz.title)}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-2">
            <span>
              Tiêu chuẩn qua môn: <strong className="text-slate-800 dark:text-slate-200">{currentQuiz.passing_score_percent || 80}%</strong>
            </span>
            <span>•</span>
            <span>
              Tổng số câu hỏi: <strong className="text-slate-800 dark:text-slate-200">{questions.length} câu</strong>
            </span>
            <span>•</span>
            <span>
              Chứng chỉ: <strong className="text-emerald-600 dark:text-emerald-400">NIST PQC Verified</strong>
            </span>
          </div>
        </div>

        {/* Đồng hồ đếm ngược Countdown Timer */}
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border font-mono text-sm font-bold shadow-xs transition-colors ${timeLeft < 180
                ? 'bg-rose-50 border-rose-300 text-rose-600 dark:bg-rose-950/60 dark:border-rose-900 animate-pulse'
                : 'bg-blue-50 border-blue-200 text-[#FF6A00] dark:bg-blue-950/60 dark:border-blue-900 dark:text-blue-300'
              }`}
          >
            <Clock className="w-4 h-4" />
            <span>{!isExamStarted && !submitted ? `${Math.floor(timeLeft / 60)}:00 (Chờ)` : formatTimer(timeLeft)}</span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. MAIN GRID: QUESTIONS LIST (2 COLS) | PROCTORING CAMERA (1 COL)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* CỘT TRÁI: DANH SÁCH CÂU HỎI & NỘP BÀI (2 COLS) */}
        <div className="lg:col-span-2 space-y-5">
          {/* Card Hướng Dẫn & Nút Bắt Đầu Thi (Hiển thị trước khi thi) */}
          {!isExamStarted && !submitted && (
            <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#FF6A00]/40 dark:border-[#FF6A00]/30 shadow-lg shadow-orange-500/5 space-y-5 text-center">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00] flex items-center justify-center shadow-md shadow-orange-500/20">
                <Sparkles className="w-8 h-8" />
              </div>

              <div className="space-y-1.5 max-w-lg mx-auto">
                <span className="text-xs font-black uppercase tracking-wider text-[#FF6A00]">
                  Quy chế phòng thi AI Proctoring 2026
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  Sẵn Sàng Bắt Đầu Làm Bài Thi
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Khi bạn bấm <strong>"Bắt Đầu Làm Bài"</strong>, webcam sẽ được kích hoạt để AI nhận diện góc nhìn tập trung, đồng hồ thi bắt đầu tính giờ và các câu hỏi trắc nghiệm sẽ được mở khóa.
                </p>
              </div>

              {/* 3 Quy tắc cốt lõi */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Camera className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">Bật Camera</span>
                    <span className="text-[11px] text-slate-500">Duy trì khuôn mặt trong khung hình</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">Không chuyển tab</span>
                    <span className="text-[11px] text-slate-500">Vi phạm 3 lần sẽ bị khóa thi tạm thời</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Award className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">NIST PQC</span>
                    <span className="text-[11px] text-slate-500">Đạt &gt;= {currentQuiz.passing_score_percent || 80}% nhận chứng chỉ</span>
                  </div>
                </div>
              </div>

              {/* Nút Bắt Đầu Làm Bài Thi */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleStartExam}
                  className="px-8 py-3.5 rounded-2xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-black text-sm transition shadow-xl shadow-orange-500/30 active:scale-95 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Bắt Đầu Làm Bài & Kích Hoạt Camera</span>
                </button>
              </div>
            </div>
          )}

          {/* Khung danh sách câu hỏi: BỊ ẨN / KHÓA (pointer-events-none opacity-40) trước khi bấm Bắt đầu thi */}
          <div
            className={`space-y-5 transition-all duration-300 ${!isExamStarted && !submitted
                ? 'pointer-events-none opacity-40 select-none blur-[0.5px]'
                : ''
              }`}
          >
            {questions.map((q, idx) => {
              const selectedOpt = selectedAnswers[q.id];
              const feedbackItem = feedbackMap[q.id];
              const isCorrect = submitted && feedbackItem?.is_correct;
              const isWrong = submitted && feedbackItem && !feedbackItem.is_correct;

              return (
                <div
                  key={q.id}
                  className={`p-6 rounded-2xl border bg-white dark:bg-slate-900 shadow-2xs transition-all ${submitted
                      ? isCorrect
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/15'
                        : 'border-rose-300 dark:border-rose-800 bg-rose-50/15'
                      : isBanned
                        ? 'opacity-60 border-slate-200 pointer-events-none'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                >
                  {/* Tiêu đề câu hỏi (Đã qua hàm làm sạch repairVietnameseText) */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      <span className="text-[#FF6A00] dark:text-blue-400 mr-2 font-black">
                        Câu {idx + 1}.
                      </span>
                      {repairVietnameseText(q.question_text || q.question || q.title || '')}
                    </h3>
                    {submitted && (
                      <span className="shrink-0 mt-0.5">
                        {isCorrect ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        )}
                      </span>
                    )}
                  </div>

                  {/* Danh sách các phương án trả lời */}
                  <div className="space-y-2.5">
                    {q.options?.map((rawOpt, optIdx) => {
                      const optText = typeof rawOpt === 'object' && rawOpt !== null
                        ? repairVietnameseText(rawOpt.text || rawOpt.title || '')
                        : repairVietnameseText(String(rawOpt));

                      const isChosen = selectedOpt === optIdx;
                      const isCorrectAnswer = submitted && feedbackItem?.correct_option_index === optIdx;

                      let optionStyle =
                        'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';

                      if (isChosen && !submitted) {
                        optionStyle =
                          'bg-blue-50/80 border-[#FF6A00] text-[#FF6A00] dark:bg-blue-950/70 dark:border-blue-500 dark:text-blue-200 font-semibold shadow-xs';
                      } else if (submitted) {
                        if (isCorrectAnswer) {
                          optionStyle =
                            'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold shadow-xs';
                        } else if (isChosen && !isCorrect) {
                          optionStyle =
                            'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200 font-bold shadow-xs';
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectOption(q.id, optIdx)}
                          disabled={submitted || isBanned}
                          className={`w-full p-3.5 rounded-xl text-left text-xs sm:text-sm font-medium transition flex items-center justify-between border cursor-pointer disabled:cursor-not-allowed ${optionStyle}`}
                        >
                          <span className="flex-1 pr-3 leading-snug">{optText}</span>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition ${isChosen
                                ? 'border-[#FF6A00] bg-[#FF6A00] text-white'
                                : 'border-slate-300 dark:border-slate-600'
                              }`}
                          >
                            {isChosen && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Phần Giải thích chi tiết sau khi nộp bài */}
                  {submitted && feedbackItem?.explanation && (
                    <div className="mt-4 p-3.5 rounded-xl bg-blue-50/80 dark:bg-slate-800/80 text-xs text-slate-700 dark:text-slate-300 border border-blue-200 dark:border-slate-700 leading-relaxed flex items-start gap-2.5">
                      <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-slate-900 dark:text-white">Giải thích sư phạm: </strong>
                        <span>{repairVietnameseText(feedbackItem.explanation)}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

          </div>

          {/* Action Button: Nộp bài thi HOẶC Kết quả tổng kết */}
          {!submitted ? (
            isExamStarted ? (
              <button
                type="button"
                onClick={handleSubmitQuiz}
                disabled={isSubmitting || isBanned}
                className="w-full py-4 rounded-2xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-black text-sm sm:text-base shadow-lg shadow-orange-500/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
              >
                <span>{isSubmitting ? 'Đang chấm điểm bài thi...' : 'Nộp Bài & Kết Thúc'}</span>
                <CheckCircle2 className="w-5 h-5" />
              </button>
            ) : null
          ) : (
            /* Khối Kết Quả Tổng Kết & Cấp Chứng Chỉ PQC */
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-5 shadow-sm">
              <div
                className={`inline-flex p-4 rounded-full ${result?.is_passed
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                    : 'bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400'
                  }`}
              >
                <Award className="w-10 h-10" />
              </div>

              <div>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  Kết Quả: {result?.score_percent || 0}% —{' '}
                  <span className={result?.is_passed ? 'text-emerald-600' : 'text-rose-600'}>
                    {result?.is_passed ? 'ĐẠT (PASSED)' : 'CHƯA ĐẠT'}
                  </span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-2 leading-relaxed">
                  {result?.is_passed
                    ? 'Chúc mừng! Bạn đã hoàn thành xuất sắc bài kiểm tra năng lực. Chữ ký số mật mã kháng lượng tử NIST ML-KEM đã được xác nhận an toàn trên sổ cái.'
                    : `Bạn cần đạt tối thiểu ${currentQuiz.passing_score_percent || 80}% để nhận chứng chỉ số. Hãy xem lại phần giải thích phía trên và thi lại.`}
                </p>
              </div>

              {result?.is_passed ? (
                <div className="space-y-4 pt-2">
                  {result?.certificate_issued?.certificate_code ? (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl font-mono text-xs text-slate-700 dark:text-slate-300 max-w-lg mx-auto border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Mã chứng chỉ: {result.certificate_issued.certificate_code}</span>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl text-xs text-amber-700 dark:text-amber-300 max-w-lg mx-auto border border-amber-200 dark:border-amber-800">
                      Bài thi đã đạt! Hoàn thành toàn bộ bài giảng trong khóa học để hệ thống cấp chứng chỉ PQC chính thức.
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                    {resolveCertificateId() && (
                      <button
                        type="button"
                        onClick={handleDownloadCertificate}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition shadow-md cursor-pointer"
                      >
                        <FileDown className="w-4 h-4" />
                        <span>Tải Chứng Chỉ PDF (NIST PQC Verified)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard')}
                      className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-semibold transition cursor-pointer"
                    >
                      Về Trang Chủ Học Viên
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={fetchQuiz}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold transition shadow-md cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Ôn Tập & Thi Lại Bài Trắc Nghiệm</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CỘT PHẢI: KHUNG GIÁM SÁT AI PROCTORING CAMERA & BAN STATUS (1 COL) */}
        <div className="space-y-5">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-2xs">

            {/* Header Khung Giám Sát */}
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                <span>Giám Sát AI (Proctoring Camera)</span>
              </h3>
              {submitted ? (
                <span className="flex items-center gap-1.5 text-[10px] text-slate-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-slate-500" />
                  <span>Đã tắt camera</span>
                </span>
              ) : isExamStarted && cameraActive ? (
                <span className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Đang ghi hình</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-[10px] text-slate-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  <span>Chờ bắt đầu thi</span>
                </span>
              )}
            </div>

            {/* Khung hình Live Video Viewport */}
            <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 flex items-center justify-center border border-slate-800 shadow-inner">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover mirror ${!cameraActive ? 'hidden' : 'block'}`}
              />

              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                  <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center mb-2">
                    <Camera className="w-6 h-6 text-slate-500" />
                  </div>
                  {submitted ? (
                    <>
                      <span className="text-xs font-bold text-emerald-400">
                        Đã hoàn thành bài thi
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5">
                        Phần cứng webcam đã được tắt và giải phóng hoàn toàn
                      </span>
                    </>
                  ) : !isExamStarted ? (
                    <>
                      <span className="text-xs font-bold text-slate-300">
                        Camera đang ở chế độ chờ
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5 max-w-[200px]">
                        Webcam sẽ tự động kích hoạt khi bạn bấm "Bắt Đầu Làm Bài"
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-semibold text-slate-300">
                        Đang kết nối luồng camera...
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5">
                        Vui lòng chấp thuận quyền truy cập camera
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* Khung Bounding Box Nhận Diện Khuôn Mặt */}
              {cameraActive && (
                <div
                  className={`absolute inset-3 sm:inset-4 rounded-xl pointer-events-none transition-all duration-200 ${isBanned
                      ? 'border-4 border-rose-600 bg-rose-950/30 animate-pulse ring-4 ring-rose-600/30'
                      : !faceValid
                        ? 'border-4 border-rose-500 bg-rose-950/40 animate-pulse ring-4 ring-rose-500/40 shadow-xl shadow-rose-500/50'
                        : 'border-2 border-emerald-400/80 shadow-xs'
                    }`}
                >
                  {/* Tag Trạng Thái Nhận Diện Trên Cùng */}
                  <div
                    className={`absolute top-2 left-2 text-[10px] font-mono px-2.5 py-1 rounded-lg backdrop-blur-md font-black flex items-center gap-1.5 shadow-md ${isBanned
                        ? 'bg-rose-950 text-rose-200 border border-rose-700'
                        : !faceValid
                          ? 'bg-rose-600 text-white border-2 border-rose-400 animate-bounce'
                          : 'bg-emerald-950/90 text-emerald-300 border border-emerald-700'
                      }`}
                  >
                    {!faceValid && <AlertTriangle className="w-3.5 h-3.5 text-white animate-spin" />}
                    {faceValid && !isBanned && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    <span>
                      {isBanned
                        ? t('disqualified', 'TRUẤT QUYỀN THI ĐẤU')
                        : hasMultipleFaces
                          ? `Cảnh báo: Phát hiện ${faceCount} người!`
                          : !isFaceDetected
                            ? t('noFaceWarning', 'Cảnh báo: Không tìm thấy khuôn mặt!')
                            : t('validFace', 'Khuôn mặt hợp lệ')}
                    </span>
                  </div>

                  {/* Đếm Ngược Vi Phạm Tự Động Góc Phải Dưới */}
                  {!isFaceDetected && !isBanned && (
                    <div className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/85 text-amber-300 text-[10px] font-mono border border-amber-500/60 flex items-center gap-1.5 shadow-lg animate-pulse">
                      <Clock className="w-3 h-3 text-amber-400 animate-spin" />
                      <span>Vi phạm sau: {Math.max(1, 3 - absenceSeconds)}s ({proctorWarnings}/3)</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Chỉ Số Giám Sát (Metrics Grid) */}
            <div className="grid grid-cols-2 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80">
                <span className="text-[10px] text-slate-400 block mb-0.5">Trạng thái</span>
                <strong
                  className={`font-bold ${isBanned
                      ? 'text-rose-600 dark:text-rose-400'
                      : faceValid
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-500'
                    }`}
                >
                  {isBanned ? 'Đang bị khóa thi' : faceValid ? 'Bình thường' : 'Cảnh báo'}
                </strong>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700/80">
                <span className="text-[10px] text-slate-400 block mb-0.5">Vi phạm quy chế</span>
                <strong
                  className={`font-black ${proctorWarnings >= MAX_PROCTOR_WARNINGS
                      ? 'text-rose-600 dark:text-rose-400'
                      : proctorWarnings > 0
                        ? 'text-amber-500'
                        : 'text-slate-900 dark:text-white'
                    }`}
                >
                  {proctorWarnings} / {MAX_PROCTOR_WARNINGS} lần
                </strong>
              </div>
            </div>

            {/* Thanh tiến trình cảnh báo trước khi bị Ban */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Ngưỡng cảnh báo cấm thi:</span>
                <span>{proctorWarnings}/3 lần</span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${proctorWarnings >= 3
                      ? 'bg-rose-600 w-full'
                      : proctorWarnings === 2
                        ? 'bg-orange-500 w-2/3'
                        : proctorWarnings === 1
                          ? 'bg-amber-500 w-1/3'
                          : 'bg-emerald-500 w-0'
                    }`}
                />
              </div>
            </div>

            {/* Nút Kiểm Tra Kết Nối AI Proctor (Xác thực Snapshot Thực Tế) */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleCheckProctorConnection}
                disabled={submitted || isBanned || isVerifyingProctor}
                className="w-full py-2.5 px-3.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 active:scale-98 bg-blue-500/10 text-[#0056D2] dark:text-blue-300 hover:bg-blue-500/20 border border-blue-300 dark:border-blue-800"
                title={proctorStatusMessage}
              >
                {isVerifyingProctor ? (
                  <div className="w-3.5 h-3.5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
                )}
                <span>{isVerifyingProctor ? 'Đang xác thực AI Proctor...' : 'Kiểm tra kết nối AI Proctor'}</span>
              </button>
            </div>

            {/* Chú Thích Bảo Vệ Chứng Nhận Số */}
            <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
              Hệ thống giám sát bảo mật chống gian lận kiểm tra góc nhìn liên tục và phát hiện chuyển tab để bảo vệ giá trị chứng nhận số PQC.
            </p>
          </div>

        </div>

      </div>

    </div>
  );
}
