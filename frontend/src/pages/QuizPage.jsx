import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { quizApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { repairVietnameseText } from '../utils/utf8Fixer';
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

export default function QuizPage() {
  const { id, lessonId } = useParams();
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
  const previewRef = useRef(null);
  const cameraStream = useRef(null);
  const cameraRequest = useRef(0);
  const [cameraMessage, setCameraMessage] = useState('');

  useEffect(() => {
    fetchQuiz();
    return stopCameraStream;
  }, [id, lessonId, currentLanguage]);

  function stopCameraStream() {
    cameraRequest.current += 1;
    cameraStream.current?.getTracks().forEach((track) => track.stop());
    cameraStream.current = null;
    if (previewRef.current) previewRef.current.srcObject = null;
  }

  const startPreview = async () => {
    if (cameraStream.current) {
      stopCameraStream();
      setCameraMessage('Đã tắt camera.');
      return;
    }
    const request = ++cameraRequest.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (request !== cameraRequest.current || !previewRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStream.current = stream;
      previewRef.current.srcObject = stream;
      setCameraMessage('Đang xem camera trên thiết bị này.');
    } catch {
      if (request === cameraRequest.current) {
        setCameraMessage('Không mở được camera. Bạn vẫn có thể làm bài bình thường.');
      }
    }
  };

  const handleStartExam = () => setIsExamStarted(true);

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
    setIsExamStarted(false);
    setLoading(true);
    setQuizError(null);
    setQuiz(null);
    setSubmitted(false);
    setResult(null);
    setFeedbackMap({});
    setSelectedAnswers({});

    try {
      const target = lessonId || id;
      if (!/^\d+$/.test(target || '')) {
        setQuizError('Chọn một bài kiểm tra từ khóa học của bạn.');
        return;
      }
      const data = lessonId ? await quizApi.getQuizByLesson(lessonId) : await quizApi.getQuiz(id);
      const loaded = sanitizeQuizData(data, target);
      if (!loaded) {
        setQuizError('Bài kiểm tra chưa có câu hỏi.');
        return;
      }
      setQuiz(loaded);
      setTimeLeft((loaded.time_limit_minutes || 20) * 60);
    } catch (err) {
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
    if (!isExamStarted || submitted || timeLeft <= 0 || loading) return;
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
  }, [isExamStarted, submitted, timeLeft, loading]);

  // Dọn dẹp luồng camera khi rời khỏi component (Unmount)
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // 6. Chọn đáp án (Bị khóa khi isBanned)
  const handleSelectOption = (questionId, optionIndex) => {
    if (!isExamStarted || submitted) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  // 7. Nộp bài & Chấm điểm tức thì (Bị khóa khi isBanned)
  const handleSubmitQuiz = async () => {
    if (submitted || isSubmitting) return;
    setIsSubmitting(true);

    // Tự động tắt Camera khi nộp bài: Dừng tất cả tracks để giải phóng phần cứng webcam
    stopCameraStream();

    try {
      const answersList = Object.entries(selectedAnswers).map(([qId, optIdx]) => ({
        question_id: parseInt(qId, 10),
        selected_option_index: parseInt(optIdx, 10),
      }));

      const res = await quizApi.submitQuiz(quiz.id, { answers: answersList });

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
          message: `Điểm số của bạn: ${score}% - Bạn có thể xem điều kiện cấp chứng chỉ của khóa học.`,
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
        message: 'Đang tải chứng chỉ PDF…',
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
              Chứng chỉ: <strong className="text-emerald-600 dark:text-emerald-400">Chứng chỉ NexaLearn</strong>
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
                  Hướng dẫn làm bài
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  Sẵn Sàng Bắt Đầu Làm Bài Thi
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Khi bạn bấm <strong>"Bắt đầu làm bài"</strong>, đồng hồ thi bắt đầu tính giờ và các câu hỏi trắc nghiệm sẽ được mở khóa. Bạn có thể xem thử camera tùy chọn ở khung bên cạnh (chỉ hiển thị trên thiết bị của bạn).
                </p>
              </div>

              {/* 3 Quy tắc cốt lõi */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Camera className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">Camera tùy chọn</span>
                    <span className="text-[11px] text-slate-500">Không bắt buộc; từ chối quyền vẫn làm bài bình thường</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">Theo dõi thời gian</span>
                    <span className="text-[11px] text-slate-500">Hệ thống tự nộp bài khi hết thời gian làm bài</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-start gap-2.5">
                  <Award className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">Chứng chỉ</span>
                    <span className="text-[11px] text-slate-500">Hoàn thành khóa học và đạt các bài kiểm tra để nhận chứng chỉ.</span>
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
                  <span>Bắt đầu làm bài</span>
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
                          disabled={submitted}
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
                disabled={isSubmitting}
                className="w-full py-4 rounded-2xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-black text-sm sm:text-base shadow-lg shadow-orange-500/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
              >
                <span>{isSubmitting ? 'Đang chấm điểm bài thi...' : 'Nộp Bài & Kết Thúc'}</span>
                <CheckCircle2 className="w-5 h-5" />
              </button>
            ) : null
          ) : (
            /* Khối Kết Quả Tổng Kết & Cấp Chứng chỉ */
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
                    ? 'Bạn đã đạt bài kiểm tra này.'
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
                      Bài thi đã đạt! Hoàn thành toàn bộ bài giảng trong khóa học để hệ thống cấp chứng chỉ hoàn thành khóa học.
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
                        <span>Tải Chứng Chỉ PDF (Chứng chỉ NexaLearn)</span>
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

        <aside className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Xem thử camera</h2>
          <p className="mt-1 text-sm text-slate-500">Tính năng tùy chọn. Hình ảnh chỉ hiển thị trên thiết bị của bạn.</p>
          <video ref={previewRef} className="mt-3 aspect-video w-full rounded-lg bg-slate-950" autoPlay muted playsInline />
          <button type="button" onClick={startPreview} className="mt-3 rounded-lg border px-3 py-2 text-sm">
            Bật hoặc tắt xem thử camera
          </button>
          {cameraMessage && <p className="mt-2 text-sm text-slate-500" role="status">{cameraMessage}</p>}
        </aside>

      </div>

    </div>
  );
}
