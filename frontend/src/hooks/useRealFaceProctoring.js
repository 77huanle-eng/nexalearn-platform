/**
 * =========================================================================
 * USE REAL FACE PROCTORING HOOK (NexaLearn V9)
 * Real-Time Computer Vision & Multi-Face Detection Proctoring Engine
 * =========================================================================
 * Processes real HTMLVideoElement webcam frames every 450ms using:
 * - Native Browser FaceDetector API (when available in modern browsers)
 * - Real-time HTML5 Canvas Computer Vision (RGB skin-chroma clustering,
 *   luminance analysis, and left/right blob face detection)
 * - Compressed JPEG snapshot capture (canvas.toDataURL('image/jpeg', 0.6))
 *   sent to backend POST /api/v1/quizzes/{quiz_id}/proctor-log with cooldown throttling.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { quizApi } from '../api/endpoints';
import { LiveTelemetryAgent } from '../services/agentOrchestrator';

const MAX_VIOLATIONS = 3;
const DISQUALIFIED_NOTICE =
  'Bạn đã mất quyền thi đấu hãy thử lại lần sau, chúc bạn đạt được kết quả như mong muốn';
const DEFAULT_FRAME_COOLDOWN_MS = 8000;

export function useRealFaceProctoring({
  quizId = 0,
  isActive = true,
  onViolation = null,
  onDisqualified = null,
  onLockoutEnd = null,
  maxWarnings = MAX_VIOLATIONS,
  lockoutDurationSeconds = 30,
  frameUploadCooldownMs = DEFAULT_FRAME_COOLDOWN_MS,
} = {}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cvCanvasRef = useRef(null);
  const snapshotCanvasRef = useRef(null);
  const absenceTimerRef = useRef(null);

  // Refs for stable callbacks & throttling
  const isDisqualifiedRef = useRef(false);
  const lastFrameUploadAtRef = useRef(0);
  const lastMultiFaceAtRef = useRef(0);
  const lastFocusViolationAtRef = useRef(0);

  // States
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isFaceDetected, setIsFaceDetected] = useState(true);
  const [faceCount, setFaceCount] = useState(1);
  const [hasMultipleFaces, setHasMultipleFaces] = useState(false);
  const [proctorWarnings, setProctorWarnings] = useState(0);
  const [isDisqualified, setIsDisqualified] = useState(false);
  const [banTimeLeft, setBanTimeLeft] = useState(0);
  const [absenceSeconds, setAbsenceSeconds] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Đang giám sát hợp lệ');
  const [violationLogs, setViolationLogs] = useState([]);
  const [isVerifyingProctor, setIsVerifyingProctor] = useState(false);
  const [lastProctorVerdict, setLastProctorVerdict] = useState(null);

  useEffect(() => {
    isDisqualifiedRef.current = isDisqualified;
  }, [isDisqualified]);

  // Initialize offscreen canvases for CV sampling and compressed JPEG snapshots
  useEffect(() => {
    if (typeof document !== 'undefined') {
      const cvCanvas = document.createElement('canvas');
      cvCanvas.width = 160;
      cvCanvas.height = 120;
      cvCanvasRef.current = cvCanvas;

      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = 320;
      snapCanvas.height = 240;
      snapshotCanvasRef.current = snapCanvas;
    }
  }, []);

  /**
   * Capture compressed JPEG base64 snapshot from active webcam video element
   */
  const captureFrameBase64 = useCallback((quality = 0.6) => {
    try {
      const video = videoRef.current;
      const canvas = snapshotCanvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return null;
      }

      const targetWidth = 320;
      const targetHeight = Math.max(180, Math.round((video.videoHeight / video.videoWidth) * targetWidth));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', quality);
    } catch {
      return null;
    }
  }, []);

  /**
   * Send anomaly frame & metadata to backend proctor_vision with cooldown throttling
   */
  const uploadProctorAnomaly = useCallback(
    async ({ warningType, details, imageBase64 = null, force = false } = {}) => {
      const now = Date.now();
      const canAttachFrame = Boolean(imageBase64) && (force || now - lastFrameUploadAtRef.current >= frameUploadCooldownMs);

      if (!force && !canAttachFrame && now - lastFrameUploadAtRef.current < frameUploadCooldownMs) {
        return null;
      }

      if (canAttachFrame) {
        lastFrameUploadAtRef.current = now;
      } else if (!force) {
        lastFrameUploadAtRef.current = now;
      }

      try {
        const res = await quizApi.logProctorWarning(quizId || 0, {
          warning_type: warningType || 'PROCTOR_ANOMALY',
          details: details || '',
          ...(canAttachFrame ? { image_base64: imageBase64 } : {}),
        });
        if (res) {
          setLastProctorVerdict(res);
        }
        return res;
      } catch {
        return null;
      }
    },
    [quizId, frameUploadCooldownMs]
  );

  /**
   * Helper ghi nhật ký, chụp frame bất thường và kích hoạt vi phạm
   */
  const recordViolation = useCallback(
    (reason, detail = '', warningType = 'PROCTOR_ANOMALY') => {
      if (isDisqualifiedRef.current) return;

      const now = new Date();
      const timeStr = now.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const detailText =
        detail || 'Hành vi không hợp lệ được ghi nhận bởi AI Vision Proctoring';
      const imageBase64 = captureFrameBase64(0.6);

      // Upload compressed snapshot to backend proctor_vision (throttled)
      uploadProctorAnomaly({
        warningType,
        details: `${reason}: ${detailText}`,
        imageBase64,
      });

      setProctorWarnings((prev) => {
        if (prev >= maxWarnings) return prev;

        const next = prev + 1;
        const newLog = {
          id: Date.now(),
          reason,
          detail: `${detailText} (${next}/${maxWarnings})`,
          time: `${timeStr} (Vi phạm ${next})`,
        };

        setViolationLogs((logs) => [...logs, newLog]);

        // Broadcast to telemetry bus
        LiveTelemetryAgent.broadcast('PROCTORING_VIOLATION', {
          count: next,
          max: maxWarnings,
          reason,
          warningType,
          time: timeStr,
        });

        if (onViolation) {
          onViolation(next, reason, {
            warningType,
            detail: detailText,
            imageBase64,
            isDisqualified: next >= maxWarnings,
          });
        }

        if (next >= maxWarnings) {
          isDisqualifiedRef.current = true;
          setIsDisqualified(true);
          setBanTimeLeft(lockoutDurationSeconds);
          setStatusMessage(DISQUALIFIED_NOTICE);
          if (onDisqualified) onDisqualified(DISQUALIFIED_NOTICE);
        }

        return next;
      });
    },
    [
      captureFrameBase64,
      uploadProctorAnomaly,
      maxWarnings,
      lockoutDurationSeconds,
      onViolation,
      onDisqualified,
    ]
  );

  /**
   * Manual connection & real snapshot verification check ("Kiểm tra kết nối AI Proctor")
   */
  const verifyProctorConnection = useCallback(async () => {
    setIsVerifyingProctor(true);
    try {
      const imageBase64 = captureFrameBase64(0.6);
      const res = await quizApi.logProctorWarning(quizId || 0, {
        warning_type: 'CONNECTION_CHECK',
        details: imageBase64
          ? 'Kiểm tra kết nối AI Proctor Vision với ảnh chụp webcam thực tế'
          : 'Kiểm tra kết nối AI Proctor (chưa có luồng video hoạt động)',
        ...(imageBase64 ? { image_base64: imageBase64 } : {}),
      });
      setLastProctorVerdict(res);
      return { ok: true, hasFrame: Boolean(imageBase64), data: res };
    } catch (error) {
      return { ok: false, hasFrame: false, error };
    } finally {
      setIsVerifyingProctor(false);
    }
  }, [quizId, captureFrameBase64]);

  /**
   * Khởi động camera phần cứng
   */
  const startCamera = useCallback(async () => {
    if (streamRef.current) return true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsCameraActive(false);
        setStatusMessage('Trình duyệt không hỗ trợ truy cập camera');
        return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setIsCameraActive(true);
      setIsFaceDetected(true);
      setFaceCount(1);
      setHasMultipleFaces(false);
      setStatusMessage('Khuôn mặt hợp lệ • Camera đang ghi hình');
      return true;
    } catch (err) {
      console.warn('[RealFaceProctor] Webcam permission error or not available:', err);
      setIsCameraActive(false);
      setStatusMessage('Camera chưa kích hoạt hoặc không tìm thấy thiết bị');
      return false;
    }
  }, []);

  /**
   * Tắt camera và giải phóng tài nguyên phần cứng
   */
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  /**
   * Core Computer Vision Algorithm (Chạy mỗi 450ms)
   * Sử dụng Native FaceDetector nếu trình duyệt hỗ trợ, kết hợp Canvas Skin-Chroma Clustering
   */
  useEffect(() => {
    if (!isActive || !isCameraActive || isDisqualified) return;

    const interval = setInterval(async () => {
      const video = videoRef.current;
      const canvas = cvCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      let detectedCount = 1;

      // 1. Thử dùng Chrome/Edge Native FaceDetector API
      if (typeof window !== 'undefined' && 'FaceDetector' in window) {
        try {
          const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
          const faces = await detector.detect(video);
          detectedCount = faces.length;
        } catch {
          detectedCount = analyzeFrameWithCanvas(video, canvas);
        }
      } else {
        // 2. Fallback Canvas Real Computer Vision
        detectedCount = analyzeFrameWithCanvas(video, canvas);
      }

      setFaceCount(detectedCount);

      if (detectedCount === 0) {
        setIsFaceDetected(false);
        setHasMultipleFaces(false);
        setStatusMessage('Không phát hiện khuôn mặt trong vùng giám sát!');
      } else if (detectedCount > 1) {
        setIsFaceDetected(true);
        setHasMultipleFaces(true);
        setStatusMessage('Phát hiện nhiều người trong khung hình!');

        const now = Date.now();
        if (now - lastMultiFaceAtRef.current >= 6000) {
          lastMultiFaceAtRef.current = now;
          recordViolation(
            'Phát hiện nhiều hơn 1 người trước camera thi',
            `AI Vision phát hiện ${detectedCount} khuôn mặt/vùng người trong khung hình`,
            'MULTIPLE_FACES'
          );
        }
      } else {
        setIsFaceDetected(true);
        setHasMultipleFaces(false);
        setStatusMessage('Khuôn mặt hợp lệ • Đang giám sát');
      }
    }, 450);

    return () => clearInterval(interval);
  }, [isActive, isCameraActive, isDisqualified, recordViolation]);

  /**
   * Vòng lặp đếm thời gian vắng mặt: Cứ sau mỗi 3s vắng mặt -> Tự động +1 vi phạm & gửi frame
   */
  useEffect(() => {
    if (!isActive || !isCameraActive || isDisqualified) {
      setAbsenceSeconds(0);
      return;
    }

    if (!isFaceDetected) {
      absenceTimerRef.current = setInterval(() => {
        setAbsenceSeconds((prev) => {
          const next = prev + 1;
          if (next >= 3) {
            recordViolation(
              'Không phát hiện khuôn mặt trong vùng giám sát (>3s)',
              'Thí sinh đã rời khỏi khung hình hoặc che khuất camera quá thời gian quy định',
              'NO_FACE_DETECTED'
            );
            return 0;
          }
          return next;
        });
      }, 1000);
    } else {
      setAbsenceSeconds(0);
      if (absenceTimerRef.current) {
        clearInterval(absenceTimerRef.current);
      }
    }

    return () => {
      if (absenceTimerRef.current) clearInterval(absenceTimerRef.current);
    };
  }, [isActive, isCameraActive, isFaceDetected, isDisqualified, recordViolation]);

  /**
   * Lắng nghe chuyển đổi tab hoặc mất tiêu điểm cửa sổ (dedup 1.5s tránh double-count)
   */
  useEffect(() => {
    if (!isActive || isDisqualified) return;

    const triggerFocusViolation = (reason, detail, warningType) => {
      const now = Date.now();
      if (now - lastFocusViolationAtRef.current < 1500) return;
      lastFocusViolationAtRef.current = now;
      recordViolation(reason, detail, warningType);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerFocusViolation(
          'Chuyển đổi tab duyệt web ra bên ngoài',
          'Phát hiện sự kiện document.visibilitychange = hidden',
          'TAB_SWITCH'
        );
      }
    };

    const handleWindowBlur = () => {
      triggerFocusViolation(
        'Mất tiêu điểm cửa sổ làm bài',
        'Phát hiện cửa sổ trình duyệt bị thu nhỏ hoặc mất focus',
        'WINDOW_BLUR'
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isActive, isDisqualified, recordViolation]);

  /**
   * Đếm ngược thời gian cấm thi khi bị Disqualified
   */
  useEffect(() => {
    if (!isDisqualified || banTimeLeft <= 0) return;

    const timer = setInterval(() => {
      setBanTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          isDisqualifiedRef.current = false;
          setIsDisqualified(false);
          setProctorWarnings(1);
          setIsFaceDetected(true);
          setFaceCount(1);
          setHasMultipleFaces(false);
          setAbsenceSeconds(0);
          setStatusMessage('Khuôn mặt hợp lệ • Đã mở khóa giám sát');
          if (onLockoutEnd) onLockoutEnd();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isDisqualified, banTimeLeft, onLockoutEnd]);

  const resetViolations = useCallback(() => {
    isDisqualifiedRef.current = false;
    setProctorWarnings(0);
    setIsDisqualified(false);
    setBanTimeLeft(0);
    setAbsenceSeconds(0);
    setViolationLogs([]);
    setIsFaceDetected(true);
    setFaceCount(1);
    setHasMultipleFaces(false);
    setLastProctorVerdict(null);
    setStatusMessage('Đang giám sát hợp lệ');
  }, []);

  return {
    videoRef,
    isCameraActive,
    startCamera,
    stopCamera,
    isFaceDetected,
    faceCount,
    hasMultipleFaces,
    proctorWarnings,
    maxWarnings,
    isDisqualified,
    banTimeLeft,
    absenceSeconds,
    statusMessage,
    violationLogs,
    disqualifiedNotice: DISQUALIFIED_NOTICE,
    isVerifyingProctor,
    lastProctorVerdict,
    captureFrameBase64,
    recordViolation,
    verifyProctorConnection,
    resetViolations,
  };
}

/**
 * Thuật toán phân tích Canvas Skin-Chroma & Luminance Clustering
 * Nhận diện vùng da người ở 2 nửa khung hình để phát hiện vắng mặt hoặc nhiều người
 */
function analyzeFrameWithCanvas(video, canvas) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 1;

    const w = canvas.width;
    const h = canvas.height;
    ctx.drawImage(video, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h);
    const data = frame.data;

    let totalBrightness = 0;
    let sampleCount = 0;
    let skinPixels = 0;
    let leftSkinPixels = 0;
    let rightSkinPixels = 0;
    let centerSkinPixels = 0;

    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
        totalBrightness += brightness;
        sampleCount++;

        const isSkin =
          r > 90 &&
          g > 40 &&
          b > 20 &&
          r > g &&
          r > b &&
          r - g > 15 &&
          r - b > 15;

        if (isSkin && brightness > 30 && brightness < 235) {
          skinPixels++;
          if (x < w * 0.42) leftSkinPixels++;
          else if (x > w * 0.58) rightSkinPixels++;
          else centerSkinPixels++;
        }
      }
    }

    if (sampleCount === 0) return 1;
    const avgBrightness = totalBrightness / sampleCount;
    const skinRatio = skinPixels / sampleCount;
    const leftRatio = leftSkinPixels / sampleCount;
    const rightRatio = rightSkinPixels / sampleCount;
    const centerRatio = centerSkinPixels / sampleCount;

    // Camera bị che tối om hoặc ánh sáng quá thấp
    if (avgBrightness < 12) {
      return 0;
    }

    // Tỷ lệ da người quá ít (< 4% khung hình) -> Không có người
    if (skinRatio < 0.04) {
      return 0;
    }

    // Hai cụm da tách biệt ở bên trái & phải với khoảng trống ở giữa -> nhiều người
    if (leftRatio > 0.12 && rightRatio > 0.12 && centerRatio < Math.min(leftRatio, rightRatio) * 0.65) {
      return 2;
    }

    // Tổng diện tích da quá lớn (> 48%) -> nhiều người trong khung hình
    if (skinRatio > 0.48) {
      return 2;
    }

    return 1;
  } catch {
    return 1;
  }
}

export default useRealFaceProctoring;
