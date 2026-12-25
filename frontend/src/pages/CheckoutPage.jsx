import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  CreditCard,
  Wallet,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Sparkles,
  Clock,
  Trash2,
  QrCode,
  Copy,
  Check,
  Zap,
  RefreshCw,
  Plus,
  X,
  ShoppingCart,
  BookOpen,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { parseFastAPIError } from '../api/axiosClient';
import { authApi, coursesApi, paymentApi } from '../api/endpoints';
import { realtimeClient } from '../api/streamClient';

// Hàm sinh mã đơn hàng độc nhất dạng NXL + 6 số ngẫu nhiên
function generateOrderCode() {
  const randomNum = Math.floor(100000 + Math.random() * 900000);
  return `NXL${randomNum}`;
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    addToast,
    savedPaymentMethods = [],
    walletBalance = 0,
    payWithWallet,
    cart = [],
    addToCart,
    removeFromCart,
    clearCart,
    enrollCourse,
  } = useAppStore();

  // Tự động đồng bộ khóa học từ navigation state vào mục mua hàng (nếu chưa có)
  useEffect(() => {
    if (location.state?.course) {
      const incoming = location.state.course;
      if (!cart.some((c) => String(c.id) === String(incoming.id))) {
        addToCart(incoming);
      }
    }
  }, [location.state?.course]);

  // Danh sách các khóa học thanh toán (ưu tiên cart; nếu cart có thì dùng cart, nếu không fallback qua location.state)
  const selectedItems =
    cart.length > 0
      ? cart
      : location.state?.course
        ? [location.state.course]
        : [];

  const cartKey = JSON.stringify(selectedItems.map(item => String(item.id)));
  const [quote, setQuote] = useState(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  useEffect(() => {
    const ids = JSON.parse(cartKey);
    if (!ids.length) return;
    let active = true;
    async function loadPrices() {
      try {
        const plans = ids.some(id => id.startsWith('PLAN:')) ? (await paymentApi.getPlans()).plans : [];
        const products = await Promise.all(ids.map(async id => {
          const isPlan = id.startsWith('PLAN:');
          const item = isPlan ? plans.find(plan => plan.code === id) : await coursesApi.getCourseDetail(id);
          if (!item || item.price == null || !Number.isFinite(Number(item.price))) {
            throw new Error('Sản phẩm chưa có giá.');
          }
          return {
            id,
            title: item.title || item.name,
            price: Number(item.price),
            original_price: Number(item.original_price ?? item.price),
            course_count: item.course_count,
            discount_percent: item.discount_percent,
            included_courses: item.included_courses,
          };
        }));
        if (active) setQuote({ key: cartKey, products });
      } catch {
        if (active) setQuote({ key: cartKey, error: true });
      }
    }
    loadPrices();
    return () => { active = false; };
  }, [cartKey, quoteAttempt]);
  const checkoutItems = quote?.key === cartKey && quote.products
    ? selectedItems.map((item, i) => ({ ...item, ...quote.products[i], amount: quote.products[i].price })) : [];

  const totalAmount = checkoutItems.reduce(
    (sum, c) => sum + Number(c.price ?? c.amount ?? c.amountVnd ?? 0),
    0
  );
  const totalOriginalPrice = checkoutItems.reduce(
    (sum, c) => sum + Number(c.original_price ?? c.price ?? c.amount ?? c.amountVnd ?? 0),
    0
  );
  const totalDiscount = totalOriginalPrice > totalAmount ? totalOriginalPrice - totalAmount : 0;
  const courseAmount = totalAmount;
  const formattedAmount = `${totalAmount.toLocaleString('vi-VN')} ₫`;

  // Kiểm tra học viên đã tích hợp phương thức thanh toán trong hồ sơ chưa
  const hasSavedMethods = Boolean(savedPaymentMethods && savedPaymentMethods.length > 0);

  // Tab hình thức thanh toán khi đã tích hợp: 'wallet' (Số dư ví) | 'vietqr' (Chuyển khoản trực tiếp)
  const [checkoutMode, setCheckoutMode] = useState('wallet');

  // Phương thức thanh toán được chọn
  const [selectedMethodId, setSelectedMethodId] = useState(() => {
    const defaultMethod = savedPaymentMethods.find((m) => m.isDefault) || savedPaymentMethods[0];
    return defaultMethod?.id || null;
  });

  // Modal xác nhận yêu cầu thanh toán khóa học
  const [isConfirmPayModalOpen, setIsConfirmPayModalOpen] = useState(false);
  const [confirmPayMethod, setConfirmPayMethod] = useState('wallet'); // 'wallet' | 'card' | 'linked_wallet'

  // Tự động cập nhật selectedMethodId khi danh sách thay đổi
  useEffect(() => {
    if (savedPaymentMethods.length > 0) {
      if (!selectedMethodId || !savedPaymentMethods.some((m) => m.id === selectedMethodId)) {
        const defaultMethod = savedPaymentMethods.find((m) => m.isDefault) || savedPaymentMethods[0];
        setSelectedMethodId(defaultMethod?.id);
      }
    } else {
      setSelectedMethodId(null);
    }
  }, [savedPaymentMethods, selectedMethodId]);

  const activeMethod =
    savedPaymentMethods.find((m) => m.id === selectedMethodId) || savedPaymentMethods[0] || null;

  // State đơn hàng & VietQR
  const orderCartRef = useRef(null);
  const [orderCode, setOrderCode] = useState(() => generateOrderCode());
  const [qrUrl, setQrUrl] = useState('');
  const [orderPaymentInfo, setOrderPaymentInfo] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('PENDING'); // 'PENDING' | 'PAID'
  const [copiedField, setCopiedField] = useState(null);
  const [countdownSeconds, setCountdownSeconds] = useState(15 * 60); // 15 phút
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [isItemRemoved, setIsItemRemoved] = useState(false);
  const [firstLearnRoute, setFirstLearnRoute] = useState('/my-courses');
  const confirmedOrderRef = useRef(null);

  // Tạo URL VietQR thuần túy (template=qronly: mã QR sạch, KHÔNG có logo bên thứ 3)
  const buildQrUrl = (code, bank = '', acc = '', amount = totalAmount) => {
    if (!code || !bank || !acc) return '';
    const params = new URLSearchParams({
      bank: bank,
      acc: acc,
      amount: String(amount),
      des: code,
      template: 'qronly',
    });
    return `https://vietqr.app/img?${params.toString()}`;
  };

  // Khởi tạo đơn hàng trên Backend khi mount hoặc đổi tổng tiền (không chặn bởi localStorage savedPaymentMethods)
  useEffect(() => {
    if (checkoutItems.length === 0 || paymentStatus === 'PAID') return;

    const orderKey = JSON.stringify([cartKey, totalAmount]);
    const code = orderCartRef.current === orderKey ? orderCode : generateOrderCode();
    orderCartRef.current = orderKey;
    let active = true;
    setOrderCode(code);

    const bankName = activeMethod?.bank || '';
    const accNum = activeMethod?.accountNumber || '';
    if (bankName && accNum) {
      setQrUrl(buildQrUrl(code, bankName, accNum, totalAmount));
    }

    paymentApi
      .createOrder({
        order_code: code,
        course_id: checkoutItems.map((c) => String(c.id)).join(','),
        course_title: checkoutItems.map((c) => c.title).join(' | '),
        amount: totalAmount,
        user_email: user?.email || '',
        user_name: user?.full_name || '',
      })
      .then((res) => {
        const orderData = res?.data || res;
        if (active && orderData?.order_code) {
          setOrderCode(orderData.order_code);
          setOrderPaymentInfo(orderData);
          const resolvedBank = orderData.bank_gateway || bankName;
          const resolvedAcc = orderData.account_number || accNum;
          setQrUrl(orderData.qr_url || buildQrUrl(orderData.order_code, resolvedBank, resolvedAcc, totalAmount));
        }
      })
      .catch((err) => {
        console.warn('[Checkout] Order creation error:', err.message);
      });
    return () => { active = false; };
  }, [cartKey, totalAmount, checkoutItems.length, activeMethod?.id]);

  // Bộ đếm lùi thời gian QR (15 phút)
  useEffect(() => {
    if (paymentStatus === 'PAID' || checkoutItems.length === 0) return;
    const timer = setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [paymentStatus, checkoutItems.length]);

  // Lắng nghe sự kiện realtime SePay / Wallet / Enrollment để mở khóa khóa học tức thì
  useEffect(() => {
    if (paymentStatus === 'PAID' || checkoutItems.length === 0) return;
    const checkoutCourseIds = new Set(checkoutItems.map((c) => String(c.id)));

    const unsubOrderPaid = realtimeClient.on('ORDER_PAID', (payload) => {
      const paidCode = payload?.order_code || payload?.orderCode;
      const paidCourseIds = String(payload?.course_id || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      const matchesOrder = paidCode && orderCode && paidCode === orderCode;
      const matchesCourses = paidCourseIds.some((id) => checkoutCourseIds.has(id));
      if (matchesOrder || matchesCourses) {
        handlePaymentConfirmed(paidCode || orderCode, { alreadyVerified: true });
      }
    });

    const unsubWallet = realtimeClient.on('WALLET_UPDATED', () => {
      useAppStore.getState().fetchWalletTransactions?.();
    });

    const unsubEnrollment = realtimeClient.on('ENROLLMENT_UPDATED', (payload) => {
      const enrolledId = payload?.course_id != null ? String(payload.course_id) : null;
      if (enrolledId && checkoutCourseIds.has(enrolledId)) {
        handlePaymentConfirmed(orderCode, { alreadyVerified: true });
      }
    });

    const unsubVip = realtimeClient.on('VIP_UPDATED', () => {
      if (checkoutItems.some((c) => String(c.id).startsWith('PLAN:'))) {
        handlePaymentConfirmed(orderCode, { alreadyVerified: true });
      }
    });

    return () => {
      unsubOrderPaid();
      unsubWallet();
      unsubEnrollment();
      unsubVip();
    };
  }, [paymentStatus, orderCode, checkoutItems.length]);

  // Polling dự phòng nhẹ mỗi 10 giây phòng trường hợp SSE/WS bị gián đoạn
  useEffect(() => {
    if (paymentStatus === 'PAID' || !orderCode || checkoutItems.length === 0) return;

    const pollInterval = setInterval(async () => {
      try {
        const data = await paymentApi.checkStatus(orderCode);
        if (data?.status === 'PAID') {
          clearInterval(pollInterval);
          await handlePaymentConfirmed(orderCode, { alreadyVerified: true });
        }
      } catch {
        // Silent catch for lightweight backup polling
      }
    }, 10000);

    return () => clearInterval(pollInterval);
  }, [paymentStatus, orderCode, checkoutItems.length]);

  // Xử lý kích hoạt khóa học thật trên Backend khi thanh toán đã được xác thực
  const handlePaymentConfirmed = async (code, { alreadyVerified = false } = {}) => {
    const resolvedCode = code || orderCode;
    if (resolvedCode && confirmedOrderRef.current === resolvedCode) return;
    const itemsToEnroll = [...checkoutItems];
    if (itemsToEnroll.length === 0) return;

    setIsProcessing(true);
    try {
      // Nếu gọi thủ công, kiểm tra trạng thái thật với backend trước
      if (!alreadyVerified) {
        const statusRes = await paymentApi.checkStatus(resolvedCode);
        if (statusRes?.status !== 'PAID') {
          addToast({
            type: 'warning',
            title: 'Giao dịch chưa được xác nhận',
            message: 'Hệ thống chưa nhận được tín hiệu PAID từ ngân hàng cho mã đơn này. Vui lòng hoàn tất chuyển khoản VietQR.',
            duration: 4500,
          });
          return;
        }
      }

      if (resolvedCode) {
        confirmedOrderRef.current = resolvedCode;
      }

      const regularCourseItems = itemsToEnroll.filter((c) => !String(c.id).startsWith('PLAN:'));
      const hasPlanItem = itemsToEnroll.some((c) => String(c.id).startsWith('PLAN:'));

      // Đảm bảo ghi danh trên Backend (webhook SePay thường đã tạo Enrollment sẵn nên bỏ qua 409)
      for (const c of regularCourseItems) {
        try {
          await coursesApi.enroll(c.id);
        } catch (enrollErr) {
          if (enrollErr?.response?.status !== 409) {
            throw enrollErr;
          }
        }
      }

      // Đồng bộ lại thông tin user (wallet_balance, is_vip), giao dịch ví & danh sách khóa học đã đăng ký trên cả 2 store
      try {
        const me = await authApi.getCurrentUser();
        if (me) useAppStore.getState().updateUser(me);
      } catch { }
      await Promise.all([
        useAppStore.getState().fetchEnrolledCourses?.(),
        useAgentStore.getState().fetchEnrolledCourses?.(),
        useAgentStore.getState().fetchCourses?.(),
        useAppStore.getState().fetchWalletTransactions?.(),
        useAppStore.getState().fetchNotifications?.(),
      ]);

      // Tìm lesson_id đầu tiên thực tế để điều hướng nút "Vào Không gian Học tập"
      const firstCourse = regularCourseItems[0];
      if (firstCourse?.first_lesson_id) {
        setFirstLearnRoute(`/learn/${firstCourse.first_lesson_id}`);
      } else if (firstCourse?.id) {
        try {
          const detail = await coursesApi.getCourseDetail(firstCourse.id);
          const firstLessonId = detail?.modules?.[0]?.lessons?.[0]?.id;
          setFirstLearnRoute(firstLessonId ? `/learn/${firstLessonId}` : `/courses/${firstCourse.id}`);
        } catch {
          setFirstLearnRoute(`/courses/${firstCourse.id}`);
        }
      } else if (hasPlanItem) {
        setFirstLearnRoute('/catalog');
      }

      setPaymentStatus('PAID');
      setIsSuccessModalOpen(true);
      clearCart();

      addToast({
        type: 'success',
        title: '🎉 Thanh toán & Ghi danh thành công!',
        message: `Đơn hàng ${resolvedCode} gồm ${itemsToEnroll.length} khóa học đã được kích hoạt trên hệ thống.`,
        duration: 5000,
      });
    } catch (err) {
      confirmedOrderRef.current = null;
      addToast({
        type: 'error',
        title: 'Không thể kích hoạt khóa học',
        message: parseFastAPIError(err),
        duration: 5000,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Sao chép thông tin vào Clipboard
  const handleCopy = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
    addToast({
      type: 'info',
      title: 'Đã sao chép',
      message: `Đã sao chép ${fieldName} vào bộ nhớ tạm.`,
      duration: 2000,
    });
  };

  // Làm mới mã QR & đơn hàng mới
  const handleRefreshQr = () => {
    const newCode = generateOrderCode();
    setOrderCode(newCode);
    const bankName = orderPaymentInfo?.bank_gateway || activeMethod?.bank || '';
    const accNum = orderPaymentInfo?.account_number || activeMethod?.accountNumber || '';
    if (bankName && accNum) {
      setQrUrl(buildQrUrl(newCode, bankName, accNum, totalAmount));
    } else {
      setQrUrl('');
    }
    setPaymentStatus('PENDING');
    setCountdownSeconds(15 * 60);

    paymentApi
      .createOrder({
        order_code: newCode,
        course_id: checkoutItems.map((c) => String(c.id)).join(','),
        course_title: checkoutItems.map((c) => c.title).join(' | '),
        amount: totalAmount,
        user_email: user?.email || '',
        user_name: user?.full_name || '',
      })
      .then((res) => {
        const orderData = res?.data || res;
        if (orderData?.order_code) {
          setOrderCode(orderData.order_code);
          setOrderPaymentInfo(orderData);
          const resolvedBank = orderData.bank_gateway || bankName;
          const resolvedAcc = orderData.account_number || accNum;
          setQrUrl(orderData.qr_url || buildQrUrl(orderData.order_code, resolvedBank, resolvedAcc, totalAmount));
        }
      })
      .catch(() => { });

    addToast({
      type: 'info',
      title: 'Làm mới mã đơn hàng',
      message: `Đã sinh mã đơn hàng mới: ${newCode}`,
      duration: 2500,
    });
  };

  // Thanh toán bằng thẻ/ví bên thứ 3 chưa tích hợp gateway trực tiếp
  const handleDirectPay = () => {
    addToast({
      type: 'info',
      title: 'Cổng thanh toán thẻ/ví ngoài chưa được kích hoạt',
      message: 'Vui lòng sử dụng phương thức "Ví Học Viên" hoặc chuyển khoản "VietQR Napas 24/7" để được xác thực tự động.',
      duration: 4500,
    });
  };

  // Thanh toán bằng số dư Ví Học Viên qua useAppStore.payWithWallet (atomic Order + WalletTransaction + Enrollment + Notification)
  const handleWalletCheckout = async () => {
    if (checkoutItems.length === 0) return;
    setIsProcessing(true);
    try {
      const courseIds = checkoutItems.map((c) => Number(c.id) || c.id);
      const res = await useAppStore.getState().payWithWallet(courseIds);
      if (res?.order_code) {
        setOrderCode(res.order_code);
        confirmedOrderRef.current = res.order_code;
      }

      try {
        const me = await authApi.getCurrentUser();
        if (me) useAppStore.getState().updateUser(me);
      } catch { }
      await Promise.all([
        useAgentStore.getState().fetchCourses?.(),
        useAgentStore.getState().fetchEnrolledCourses?.(),
      ]);

      const regularCourseItems = checkoutItems.filter((c) => !String(c.id).startsWith('PLAN:'));
      const firstCourse = regularCourseItems[0];
      if (firstCourse?.first_lesson_id) {
        setFirstLearnRoute(`/learn/${firstCourse.first_lesson_id}`);
      } else if (firstCourse?.id) {
        try {
          const detail = await coursesApi.getCourseDetail(firstCourse.id);
          const firstLessonId = detail?.modules?.[0]?.lessons?.[0]?.id;
          setFirstLearnRoute(firstLessonId ? `/learn/${firstLessonId}` : `/courses/${firstCourse.id}`);
        } catch {
          setFirstLearnRoute(`/courses/${firstCourse.id}`);
        }
      } else {
        setFirstLearnRoute('/catalog');
      }

      setIsConfirmPayModalOpen(false);
      setPaymentStatus('PAID');
      setIsSuccessModalOpen(true);
      clearCart();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Thanh toán ví không thành công',
        message: parseFastAPIError(err),
        duration: 4500,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Format đếm ngược phút:giây
  const formatCountdown = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (selectedItems.length && !checkoutItems.length && paymentStatus !== 'PAID') {
    return quote?.key === cartKey && quote.error ? (
      <div role="alert">Không thể xác nhận giá hiện hành.
        <button onClick={() => { setQuote(null); setQuoteAttempt(n => n + 1); }}>Thử lại</button>
      </div>
    ) : <div role="status">Đang đối chiếu giá khóa học…</div>;
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* =========================================================================
            HEADER TIÊU ĐỀ
            ========================================================================= */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <span>Mục mua hàng & Thanh toán</span>
              <span className="text-xs font-bold text-orange-600 bg-orange-100 dark:bg-orange-950/80 dark:text-orange-400 px-2.5 py-0.5 rounded-full border border-orange-200 dark:border-orange-900">
                Napas 24/7
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {checkoutItems.length > 1
                ? `Thanh toán đồng loạt ${checkoutItems.length} khóa học an toàn qua phương thức bạn đã tích hợp.`
                : 'Thanh toán an toàn qua phương thức học viên đã tích hợp trong hồ sơ cá nhân.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/catalog')}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm khóa học khác</span>
            </button>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Thanh toán an toàn &amp; Kích hoạt tức thì</span>
            </div>
          </div>
        </div>

        {/* =========================================================================
            BỐ CỤC: NẾU MỤC MUA HÀNG RỖNG THÌ HIỂN THỊ THÔNG BÁO RỖNG
            ========================================================================= */}
        {checkoutItems.length === 0 ? (
          <div className="py-20 text-center max-w-lg mx-auto space-y-6 animate-fade-in">
            <div className="w-20 h-20 rounded-3xl bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-[#FF6A00] mx-auto shadow-sm">
              <ShoppingCart className="w-10 h-10" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                Mục mua hàng của bạn đang trống
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Bạn chưa thêm khóa học nào vào mục mua hàng. Hãy khám phá kho khóa học để lựa chọn và thêm nhiều khóa học vào giỏ để thanh toán cùng lúc!
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/catalog')}
                className="px-6 py-3.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-extrabold transition shadow-md shadow-orange-500/25 cursor-pointer flex items-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                <span>Khám phá khóa học ngay</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-8">
            {/* CỘT TRÁI: GIAO DIỆN THANH TOÁN (7 COLS) */}
            <div className="lg:col-span-7 space-y-6">
              {/* HIỂN THỊ CÁC HÌNH THỨC THANH TOÁN TRỰC TIẾP (SỐ DƯ VÍ / CHUYỂN KHOẢN VIETQR) */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#FF6A00]" />
                      <span>Chọn phương thức thanh toán</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sử dụng số dư ví học viên hoặc chuyển khoản trực tiếp qua VietQR
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
                    className="text-xs font-bold text-[#FF6A00] hover:underline flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                  >
                    <span>Quản lý Ví & Tài khoản trong Hồ sơ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 2 Tabs: Ví Học Viên (Khuyên dùng) | Chuyển khoản VietQR */}
                <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('wallet')}
                    className={`py-3 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${checkoutMode === 'wallet'
                        ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-sm font-extrabold'
                        : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    <Wallet className="w-4 h-4" />
                    <span>Số dư ví ({walletBalance.toLocaleString('vi-VN')} ₫)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCheckoutMode('vietqr')}
                    className={`py-3 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${checkoutMode === 'vietqr'
                        ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-sm font-extrabold'
                        : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Chuyển khoản VietQR 24/7</span>
                  </button>
                </div>

                {/* TAB 1: THANH TOÁN BẰNG SỐ DƯ VÍ HỌC VIÊN */}
                {checkoutMode === 'wallet' && (
                  <div className="space-y-5 pt-1">
                    <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white border border-slate-700/80 shadow-md space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Wallet className="w-5 h-5 text-[#FF6A00]" />
                          <span className="text-xs uppercase font-extrabold tracking-wider text-slate-300">
                            Ví Học Viên NexaLearn
                          </span>
                        </div>
                        {walletBalance >= courseAmount ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            Đủ số dư thanh toán
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            Chưa đủ số dư
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between pt-1">
                        <div>
                          <div className="text-[11px] text-slate-400">Số dư ví hiện tại:</div>
                          <div className="text-2xl sm:text-3xl font-black font-mono text-white">
                            {walletBalance.toLocaleString('vi-VN')} <span className="text-sm font-bold text-[#FF6A00]">₫</span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">Số tiền cần thanh toán:</div>
                          <div className="text-xl sm:text-2xl font-black font-mono text-[#FF6A00]">
                            -{formattedAmount}
                          </div>
                        </div>
                      </div>

                      {walletBalance >= courseAmount ? (
                        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                          <span>Số dư còn lại sau thanh toán:</span>
                          <span className="font-mono font-bold text-emerald-400">
                            {(walletBalance - courseAmount).toLocaleString('vi-VN')} ₫
                          </span>
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-white/10 text-xs text-amber-300 flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>
                            Số dư còn thiếu: <strong>{(courseAmount - walletBalance).toLocaleString('vi-VN')} ₫</strong>. Vui lòng nạp thêm tiền hoặc chuyển sang tab Chuyển khoản VietQR.
                          </span>
                        </div>
                      )}
                    </div>

                    {walletBalance >= courseAmount ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmPayMethod('wallet');
                          setIsConfirmPayModalOpen(true);
                        }}
                        className="w-full py-4 px-6 rounded-2xl bg-[#FF6A00] hover:bg-[#EA580C] active:scale-99 text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/30 cursor-pointer"
                      >
                        <Zap className="w-5 h-5 fill-current" />
                        <span>Thanh toán {formattedAmount} cho {checkoutItems.length} khóa học từ Số dư ví</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
                          className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Nạp thêm tiền vào ví trong Hồ sơ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCheckoutMode('vietqr')}
                          className="w-full sm:flex-1 py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>Chuyển khoản VietQR trực tiếp</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: CHUYỂN KHOẢN VIETQR TRỰC TIẾP */}
                {checkoutMode === 'vietqr' && (
                  <div className="space-y-5 pt-1">
                    <div className="p-3.5 rounded-xl bg-orange-50/80 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-orange-900 dark:text-orange-200 font-medium">
                        <Sparkles className="w-4 h-4 text-[#FF6A00] shrink-0 animate-pulse" />
                        <span>Hệ thống tự động kích hoạt khóa học ngay sau khi nhận được tiền.</span>
                      </div>
                      <div className="flex items-center gap-1 font-mono text-[11px] text-orange-700 dark:text-orange-400 shrink-0 font-bold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatCountdown(countdownSeconds)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                      {/* Box QR Code thuần túy (template=qronly) */}
                      <div className="md:col-span-5 flex flex-col items-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
                        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          Quét mã bằng App Ngân Hàng
                        </div>

                        {/* Khung QR Code với viền VietQR / Napas đẹp mắt */}
                        <div className="relative p-2.5 bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden group">
                          {/* Banner Napas trên đầu QR */}
                          <div className="flex items-center justify-between pb-1 px-1 border-b border-slate-100 mb-1">
                            <span className="text-[10px] font-black tracking-tight text-blue-700 font-sans">
                              VIETQR
                            </span>
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded">
                              Napas 24/7
                            </span>
                          </div>

                          {qrUrl ? (
                            <img
                              src={qrUrl}
                              alt={`VietQR ${orderCode}`}
                              className="w-44 h-44 object-contain transition-transform duration-300 group-hover:scale-102"
                              onError={(e) => {
                                const accNum = orderPaymentInfo?.account_number || activeMethod?.accountNumber;
                                const accName = orderPaymentInfo?.account_name || activeMethod?.accountName || user?.full_name || '';
                                if (!e.currentTarget.dataset.fallback && accNum && activeMethod?.bankBin) {
                                  e.currentTarget.dataset.fallback = 'true';
                                  e.currentTarget.src = `https://api.vietqr.io/image/${activeMethod.bankBin}-${accNum}-compact.jpg?amount=${courseAmount}&addInfo=${orderCode}&accountName=${encodeURIComponent(accName)}`;
                                }
                              }}
                            />
                          ) : (
                            <div className="w-44 h-44 flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-3 text-center">
                              <QrCode className="w-10 h-10 mb-1" />
                              <span className="text-[10px]">Chưa có cấu hình tài khoản VietQR</span>
                            </div>
                          )}

                          <div className="text-[10px] font-mono text-slate-500 text-center pt-1 border-t border-slate-100 mt-1">
                            {orderCode}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-semibold bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-900/60">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                          <span>Đang chờ xác thực realtime...</span>
                        </div>

                        <button
                          type="button"
                          onClick={handleRefreshQr}
                          className="text-[11px] font-bold text-slate-500 hover:text-[#FF6A00] flex items-center gap-1 transition cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Làm mới mã đơn hàng</span>
                        </button>
                      </div>

                      {/* Chi tiết thông tin chuyển khoản */}
                      <div className="md:col-span-7 space-y-3">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="text-[10px] uppercase font-bold text-slate-400">
                            Ngân hàng thụ hưởng
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center justify-between">
                            <span>{orderPaymentInfo?.bank_gateway || activeMethod?.title || activeMethod?.bank || 'Chưa cấu hình'}</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                              Napas 24/7
                            </span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] uppercase font-bold text-slate-400">
                              Số tài khoản
                            </div>
                            <div className="text-sm sm:text-base font-black font-mono text-slate-900 dark:text-white tracking-wider">
                              {orderPaymentInfo?.account_number || activeMethod?.accountNumber || 'Chưa cấu hình'}
                            </div>
                          </div>
                          {(orderPaymentInfo?.account_number || activeMethod?.accountNumber) && (
                            <button
                              type="button"
                              onClick={() => handleCopy(orderPaymentInfo?.account_number || activeMethod?.accountNumber, 'Số tài khoản')}
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-600 flex items-center gap-1 transition cursor-pointer shadow-xs active:scale-95"
                            >
                              {copiedField === 'Số tài khoản' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedField === 'Số tài khoản' ? 'Đã chép' : 'Sao chép'}</span>
                            </button>
                          )}
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] uppercase font-bold text-slate-400">
                            Chủ tài khoản
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                            {orderPaymentInfo?.account_name || activeMethod?.accountName || user?.full_name || 'Chưa cấu hình'}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] uppercase font-bold text-slate-400">
                              Số tiền thanh toán
                            </div>
                            <div className="text-base sm:text-lg font-black text-[#FF6A00] dark:text-orange-400 font-mono">
                              {formattedAmount}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(String(courseAmount), 'Số tiền')}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-600 flex items-center gap-1 transition cursor-pointer shadow-xs active:scale-95"
                          >
                            {copiedField === 'Số tiền' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedField === 'Số tiền' ? 'Đã chép' : 'Sao chép'}</span>
                          </button>
                        </div>

                        <div className="p-3.5 rounded-xl bg-orange-500/10 border-2 border-orange-500/60 dark:border-orange-500/80 flex items-center justify-between">
                          <div>
                            <div className="text-[10px] uppercase font-black text-[#FF6A00] dark:text-orange-400">
                              Nội dung chuyển khoản (Bắt buộc)
                            </div>
                            <div className="text-lg sm:text-xl font-black font-mono text-slate-900 dark:text-white tracking-widest mt-0.5">
                              {orderCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(orderCode, 'Nội dung chuyển khoản')}
                            className="px-3 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm active:scale-95"
                          >
                            {copiedField === 'Nội dung chuyển khoản' ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>{copiedField === 'Nội dung chuyển khoản' ? 'Đã chép' : 'Sao chép'}</span>
                          </button>
                        </div>

                        <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-snug">
                          ⚠️ <strong>Lưu ý:</strong> Vui lòng giữ nguyên nội dung chuyển khoản là{' '}
                          <strong className="font-mono text-slate-900 dark:text-white">{orderCode}</strong> để hệ thống
                          tự động nhận diện và kích hoạt khóa học trong 3 giây.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* HIỂN THỊ KHI CHỌN THẺ THANH TOÁN (1-CLICK CHECKOUT) */}
                {activeMethod?.type === 'card' && (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-blue-100 dark:bg-blue-900 text-blue-600">
                          <CreditCard className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="font-black text-sm text-slate-900 dark:text-white">
                            {activeMethod.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            Chủ thẻ: <strong>{activeMethod.cardholderName}</strong> • Hết hạn: {activeMethod.expiry}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 border border-blue-200 dark:border-blue-800">
                        Thẻ đã xác thực
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setConfirmPayMethod('card');
                        setIsConfirmPayModalOpen(true);
                      }}
                      disabled={isProcessing}
                      className="w-full py-3.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-sm font-bold flex items-center justify-center gap-2 transition shadow-md shadow-orange-500/25 cursor-pointer disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Đang xử lý giao dịch...</span>
                        </>
                      ) : (
                        <>
                          <span>Thanh toán {formattedAmount} bằng thẻ này</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* HIỂN THỊ KHI CHỌN VÍ ĐIỆN TỬ */}
                {activeMethod?.type === 'wallet' && (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-purple-100 dark:bg-purple-900 text-purple-600">
                          <Wallet className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="font-black text-sm text-slate-900 dark:text-white">
                            {activeMethod.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            Số điện thoại ví: <strong>{activeMethod.phone}</strong>
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setConfirmPayMethod('linked_wallet');
                        setIsConfirmPayModalOpen(true);
                      }}
                      disabled={isProcessing}
                      className="w-full py-3.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-sm font-bold flex items-center justify-center gap-2 transition shadow-md shadow-orange-500/25 cursor-pointer disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Đang kết nối ví điện tử...</span>
                        </>
                      ) : (
                        <>
                          <span>Thanh toán {formattedAmount} qua ví</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* CHỨNG NHẬN BẢO MẬT */}
                <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Cổng thanh toán mô phỏng Sandbox (Đồ án)</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Lock className="w-4 h-4 text-blue-600" />
                    <span>Bảo vệ quyền riêng tư người học</span>
                  </span>
                </div>
              </div>
            </div>

            {/* CỘT PHẢI: TÓM TẮT ĐƠN HÀNG (5 COLS) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
                      <ShoppingCart className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                        Mục mua hàng ({checkoutItems.length})
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Các khóa học được chọn thanh toán cùng lúc
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/catalog')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold text-[#FF6A00] transition cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Thêm khóa khác</span>
                  </button>
                </div>

                {/* Danh sách các khóa học trong cart */}
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                  {checkoutItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="pt-3 first:pt-0 flex items-start justify-between gap-3 group"
                    >
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded bg-blue-50 text-[#FF6A00] dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                            {item.partner || 'NexaLearn'}
                          </span>
                          {item.is_ai_course && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-300">
                              AI Course
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {item.title}
                        </h4>
                        <div className="flex items-baseline gap-2 pt-0.5">
                          <span className="font-mono font-black text-xs sm:text-sm text-[#FF6A00]">
                            {Number(item.price ?? item.amount ?? 0).toLocaleString('vi-VN')} ₫
                          </span>
                          {item.original_price && Number(item.original_price) > Number(item.price ?? item.amount ?? 0) && (
                            <span className="text-[10px] text-slate-400 line-through">
                              {Number(item.original_price).toLocaleString('vi-VN')} ₫
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="text-slate-400 hover:text-rose-600 transition p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        title="Xóa khóa học này khỏi mục mua hàng"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Chi tiết biểu phí */}
                <div className="space-y-2.5 text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Mã đơn hàng:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {orderCode}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Cổng thanh toán:</span>
                    <span className="font-bold text-orange-600 dark:text-orange-400">
                      VietQR Napas 24/7
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Tổng số lượng:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {checkoutItems.length} khóa học
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Giá gốc niêm yết:</span>
                    <span className="line-through text-slate-400 font-mono">
                      {totalOriginalPrice.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Ưu đãi học viên:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      -{totalDiscount.toLocaleString('vi-VN')} ₫ ({Math.round((totalDiscount / (totalOriginalPrice || 1)) * 100)}%)
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Tổng thanh toán:
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      (Kích hoạt {checkoutItems.length} khóa học trọn đời)
                    </div>
                  </div>
                  <div className="text-2xl font-black text-[#FF6A00] dark:text-orange-400 font-mono">
                    {formattedAmount}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#FF6A00]" />
                    <span>Cơ chế Xử lý Tự động 24/7:</span>
                  </div>
                  <p>
                    Khi quý học viên chuyển khoản thành công với đúng nội dung{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">{orderCode}</strong>, hệ thống
                    sẽ tự động xác thực và kích hoạt cả {checkoutItems.length} khóa học vào mục{' '}
                    <strong>"Khóa học của tôi"</strong> trong vòng 3 đến 5 giây mà không cần nhân viên hỗ trợ duyệt tay.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          MODAL XÁC NHẬN YÊU CẦU THANH TOÁN KHÓA HỌC
          ========================================================================= */}
      {isConfirmPayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00]">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Xác nhận yêu cầu thanh toán
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Vui lòng kiểm tra kỹ thông tin đơn hàng trước khi thanh toán
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmPayModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thông tin đơn hàng & Khóa học */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <div className="flex justify-between items-start gap-3">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">
                  Khóa học thanh toán ({checkoutItems.length}):
                </span>
                <div className="text-right space-y-1">
                  {checkoutItems.map((c, idx) => (
                    <div key={idx} className="font-extrabold text-slate-900 dark:text-white max-w-[260px] truncate">
                      • {c.title}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400">Số tiền thanh toán:</span>
                <span className="text-base sm:text-lg font-black font-mono text-[#FF6A00]">
                  {formattedAmount}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-500 dark:text-slate-400">Phương thức thanh toán:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {confirmPayMethod === 'wallet' && 'Số dư Ví Học Viên NexaLearn'}
                  {confirmPayMethod === 'card' && `Thẻ quốc tế (${activeMethod?.title || 'Visa/Mastercard'})`}
                  {confirmPayMethod === 'linked_wallet' && `Ví điện tử (${activeMethod?.title || 'Ví MoMo/ZaloPay'})`}
                </span>
              </div>

              {confirmPayMethod === 'wallet' && (
                <>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Số dư ví hiện tại:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {walletBalance.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-bold">
                    <span>Số dư ví còn lại sau thanh toán:</span>
                    <span className="font-mono">
                      {(walletBalance - totalAmount).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                </>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Bạn có chắc chắn muốn thực hiện yêu cầu thanh toán {checkoutItems.length} khóa học này không? Khóa học sẽ được kích hoạt ngay lập tức vào tài khoản của bạn.
            </p>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsConfirmPayModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  if (confirmPayMethod === 'wallet') {
                    handleWalletCheckout();
                  } else {
                    setIsConfirmPayModalOpen(false);
                    handleDirectPay();
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-extrabold transition shadow-md shadow-orange-500/25 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>Xác nhận thực hiện yêu cầu</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL THÔNG BÁO THANH TOÁN THÀNH CÔNG RỰC RỠ
          ========================================================================= */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 text-center space-y-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="absolute -top-24 -left-24 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative mx-auto w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" />
              <Sparkles className="w-5 h-5 text-amber-500 absolute -top-1 -right-1 animate-bounce" />
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                Xác thực thanh toán thành công
              </span>
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                Chúc mừng bạn đã ghi danh!
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Đơn hàng <strong className="font-mono text-slate-900 dark:text-white">{orderCode}</strong> đã được thanh
                toán thành công qua cổng VietQR Napas 24/7. Quyền truy cập học phần đã sẵn sàng.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-left space-y-2 text-xs">
              <div className="flex justify-between items-start gap-2">
                <span className="text-slate-500 shrink-0">Khóa học ({checkoutItems.length}):</span>
                <div className="text-right space-y-1">
                  {checkoutItems.map((c, i) => (
                    <div key={i} className="font-bold text-slate-900 dark:text-white truncate max-w-[240px]">
                      • {c.title}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mã giao dịch:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{orderCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Số tiền đã trả:</span>
                <span className="font-black font-mono text-emerald-600 dark:text-emerald-400">
                  {formattedAmount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hình thức thanh toán:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {activeMethod?.title || orderPaymentInfo?.bank_gateway || 'Thanh toán trực tuyến'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Thời gian kích hoạt:</span>
                <span className="text-slate-700 dark:text-slate-300">{new Date().toLocaleTimeString()}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  navigate('/my-courses');
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-sm font-bold flex items-center justify-center gap-2 transition shadow-md shadow-orange-500/25 cursor-pointer active:scale-98"
              >
                <span>Đến Khóa học của tôi</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  navigate(firstLearnRoute || '/my-courses');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                <span>Vào Không gian Học tập ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
