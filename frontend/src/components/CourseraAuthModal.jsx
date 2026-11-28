import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { smartLogin } from '../api/axiosClient';
import { authApi } from '../api/endpoints';
import NexaLogo from './NexaLogo';

export default function CourseraAuthModal() {
  const {
    isAuthModalOpen,
    authModalMode,
    closeAuthModal,
    setAuth,
    addToast,
  } = useAppStore();

  const [mode, setMode] = useState(authModalMode || 'login'); // 'login' | 'signup' | 'forgot'
  const [step, setStep] = useState(1); // 1: Email check, 2: Password / Full Info
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Forgot Password flow state
  const [forgotStep, setForgotStep] = useState(1); // 1: Enter email -> get OTP, 2: Enter OTP & new password
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // OAuth 2.0 Social Connect state (Google / Facebook / Apple)
  const [oauthProvider, setOauthProvider] = useState('google');
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthFullName, setOauthFullName] = useState('');
  const [oauthLoadingProvider, setOauthLoadingProvider] = useState('');
  const [legalView, setLegalView] = useState(null); // null | 'terms' | 'privacy'

  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  // Sync mode whenever opened from store
  useEffect(() => {
    if (isAuthModalOpen) {
      setMode(authModalMode || 'login');
      setStep(1);
      setErrorMsg('');
      setPassword('');
      setTimeout(() => {
        emailInputRef.current?.focus();
      }, 100);
    }
  }, [isAuthModalOpen, authModalMode]);

  // Lock scroll on background body and listen for Escape key
  useEffect(() => {
    if (!isAuthModalOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  // Validate email format
  const isValidEmail = (val) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  };

  // Step 1 -> Step 2 transition
  const handleNextStep = (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim()) {
      setErrorMsg('Vui lòng nhập địa chỉ email của bạn.');
      return;
    }
    if (!isValidEmail(email.trim())) {
      setErrorMsg('Địa chỉ email không đúng định dạng. Ví dụ: name@email.com');
      return;
    }

    setStep(2);
    setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 100);
  };

  // Submit Sign In
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      const res = await smartLogin(email.trim(), password);
      if (res && res.success) {
        let userData = res.data.user || {
          id: res.data.user_id,
          email: email.trim(),
          full_name: res.data.full_name || email.trim().split('@')[0],
          role: res.data.role || 'STUDENT',
        };
        try {
          const me = await authApi.getCurrentUser();
          if (me) userData = me;
        } catch { }

        setAuth(userData, res.data.access_token, res.data.refresh_token);
        addToast({
          type: 'success',
          title: 'Đăng nhập thành công',
          message: `Chào mừng bạn trở lại, ${userData.full_name}!`,
          duration: 3000,
        });
        closeAuthModal();
      }
    } catch (err) {
      console.error('Login error:', err);
      setErrorMsg(err.message || 'Email hoặc mật khẩu không chính xác. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Sign Up
  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên của bạn.');
      return;
    }
    if (!email.trim() || !isValidEmail(email.trim())) {
      setErrorMsg('Vui lòng nhập email hợp lệ.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }

    setLoading(true);
    try {
      // 1. Call Register API
      await authApi.register({
        email: email.trim(),
        password: password,
        full_name: fullName.trim(),
      });

      // 2. Automatically log in after registration
      const loginRes = await smartLogin(email.trim(), password);
      if (loginRes && loginRes.success) {
        let userData = loginRes.data.user || {
          id: loginRes.data.user_id,
          email: email.trim(),
          full_name: fullName.trim(),
          role: loginRes.data.role || 'STUDENT',
        };
        try {
          const me = await authApi.getCurrentUser();
          if (me) userData = me;
        } catch { }

        setAuth(userData, loginRes.data.access_token, loginRes.data.refresh_token);
        addToast({
          type: 'success',
          title: 'Đăng ký tài khoản thành công',
          message: `Chào mừng ${fullName.trim()} đã gia nhập hệ sinh thái NexaLearn!`,
          duration: 3500,
        });
        closeAuthModal();
      }
    } catch (err) {
      console.error('Signup error:', err);
      setErrorMsg(
        err.response?.data?.detail ||
        err.message ||
        'Không thể đăng ký tài khoản. Email này có thể đã được sử dụng.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Send OTP for Forgot Password
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !isValidEmail(email.trim())) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setForgotStep(2);
      if (res?.debug_otp) {
        setOtpCode(res.debug_otp);
        addToast({
          type: 'success',
          title: 'Mã xác nhận OTP',
          message: `Mã OTP của bạn là: ${res.debug_otp} (Hệ thống đã tự động điền sẵn).`,
          duration: 9000,
        });
      } else {
        addToast({
          type: 'success',
          title: 'Đã gửi mã xác nhận OTP',
          message: res?.message || `Mã OTP đã được gửi đến hộp thư ${email.trim()}.`,
          duration: 5000,
        });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Không thể gửi mã xác nhận. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // Confirm OTP and Reset Password
  const handleResetPasswordSubmit = async (e) => {
    e?.preventDefault();
    setErrorMsg('');
    if (!otpCode.trim() || otpCode.trim().length < 4) {
      setErrorMsg('Vui lòng nhập mã OTP xác nhận hợp lệ.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setErrorMsg('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.resetPassword({
        email: email.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
      });
      addToast({
        type: 'success',
        title: 'Đặt lại mật khẩu thành công!',
        message: res?.message || 'Bạn có thể đăng nhập bằng mật khẩu mới ngay.',
        duration: 5000,
      });
      setMode('login');
      setStep(2);
      setPassword('');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setForgotStep(1);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Mã OTP không đúng hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  const OAUTH_META = {
    google: { label: 'Google', badge: 'bg-white text-slate-800', accent: 'text-[#4285F4]' },
    facebook: { label: 'Facebook', badge: 'bg-[#1877F2] text-white', accent: 'text-[#1877F2]' },
    apple: { label: 'Apple ID', badge: 'bg-slate-900 text-white border border-slate-700', accent: 'text-white' },
  };

  // OAuth 2.0 thực tế (chuyển hướng chính thức khi có Client ID/Secret, hoặc mở màn hình liên kết cục bộ khi dev)
  const handleOAuthLogin = async (providerName) => {
    const providerKey = providerName.toLowerCase();
    setErrorMsg('');
    setOauthLoadingProvider(providerKey);
    try {
      const res = await authApi.startOAuth(providerKey, 'login');
      if (res?.mode === 'oauth2' && res?.auth_url) {
        window.location.href = res.auth_url;
        return;
      }
      // Chế độ liên kết tài khoản cục bộ (dev_consent): lưu thật vào MySQL + cấp JWT thật
      setOauthProvider(providerKey);
      if (email.trim() && !oauthEmail) {
        setOauthEmail(email.trim());
      }
      setMode('oauth_connect');
    } catch (err) {
      const detail =
        err.response?.data?.detail ||
        err.message ||
        `Không thể khởi tạo kết nối ${providerName}. Vui lòng thử lại.`;
      setErrorMsg(detail);
      addToast({
        type: 'error',
        title: `Kết nối ${providerName} gặp lỗi`,
        message: detail,
        duration: 4000,
      });
    } finally {
      setOauthLoadingProvider('');
    }
  };

  const handleOAuthDevConnectSubmit = async (e) => {
    e?.preventDefault();
    setErrorMsg('');
    if (!oauthEmail.trim() || !isValidEmail(oauthEmail.trim())) {
      setErrorMsg(`Vui lòng nhập email tài khoản ${OAUTH_META[oauthProvider]?.label || oauthProvider} hợp lệ.`);
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.devConnectOAuth(oauthProvider, {
        email: oauthEmail.trim(),
        full_name: oauthFullName.trim() || undefined,
        mode: 'login',
      });
      setAuth(res.user, res.access_token, res.refresh_token);
      const label = OAUTH_META[oauthProvider]?.label || oauthProvider;
      addToast({
        type: 'success',
        title: `Liên kết ${label} thành công!`,
        message: `Chào mừng ${res.user?.full_name || res.user?.email} đã đăng nhập qua ${label}.`,
        duration: 4000,
      });
      closeAuthModal();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Không thể liên kết tài khoản.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200 overflow-y-auto"
      onClick={closeAuthModal}
    >
      <div
        className="relative w-full sm:max-w-[440px] max-h-[92dvh] overflow-y-auto custom-scrollbar bg-[#10182B] rounded-t-3xl sm:rounded-2xl shadow-2xl px-5 pt-3 pb-7 sm:p-8 border-t sm:border border-[#27334B] animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 sm:my-auto text-left text-[#F8FAFC] pwa-safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-slate-600/80 mx-auto mb-3" />

        {/* Close Button */}
        <button
          onClick={closeAuthModal}
          className="absolute top-4 right-4 sm:top-5 sm:right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-200 hover:bg-[#16213A] transition cursor-pointer z-10"
          aria-label="Đóng hộp thoại"
        >
          <X className="w-5 h-5" />
        </button>

        {/* NexaLearn Brand Header */}
        <div className="mb-3 pr-8">
          <NexaLogo variant="horizontal" size="md" showSlogan={false} darkSurface />
        </div>

        {/* Title & Subtitle */}
        <h2 className="text-2xl font-bold text-white tracking-tight">
          {mode === 'forgot'
            ? 'Khôi phục mật khẩu'
            : mode === 'oauth_connect'
              ? `Liên kết tài khoản ${OAUTH_META[oauthProvider]?.label || oauthProvider}`
              : 'Đăng nhập hoặc tạo tài khoản'}
        </h2>
        <p className="text-xs text-[#AAB5C8] mt-1 leading-relaxed">
          {mode === 'forgot'
            ? forgotStep === 1
              ? 'Nhập email tài khoản để nhận mã OTP xác thực đặt lại mật khẩu'
              : `Mã OTP đã được gửi đến hộp thư ${email}. Vui lòng nhập OTP và mật khẩu mới.`
            : mode === 'oauth_connect'
              ? `Xác nhận email ${OAUTH_META[oauthProvider]?.label || oauthProvider} của bạn để đăng nhập hoặc liên kết đồng bộ vào hồ sơ NexaLearn.`
              : 'Nền tảng học tập công nghệ thế hệ mới • Learn. Code. Grow.'}
        </p>

        {/* Mode Selector (Tabs) */}
        {mode !== 'forgot' && mode !== 'oauth_connect' ? (
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#080D1C] text-xs font-bold mt-5 mb-4 border border-[#27334B]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`flex-1 py-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${mode === 'login'
                  ? 'bg-[#16213A] text-[#FF6A00] shadow-xs'
                  : 'text-slate-400 hover:text-white'
                }`}
            >
              <span>Đăng Nhập</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
              }}
              className={`flex-1 py-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${mode === 'signup'
                  ? 'bg-[#16213A] text-[#FF6A00] shadow-xs'
                  : 'text-slate-400 hover:text-white'
                }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Tạo Tài Khoản Mới</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setForgotStep(1);
                setErrorMsg('');
              }}
              className="text-xs font-bold text-[#FF6A00] hover:underline flex items-center gap-1 cursor-pointer"
            >
              ← Quay lại Đăng nhập
            </button>
          </div>
        )}

        {/* Error Alert Message */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <span className="flex-1 leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {/* ===================== OAUTH CONNECT FLOW ===================== */}
        {mode === 'oauth_connect' ? (
          <form onSubmit={handleOAuthDevConnectSubmit} className="space-y-3.5">
            <div className="p-3 rounded-xl bg-[#080D1C] border border-[#27334B] flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${OAUTH_META[oauthProvider]?.badge || 'bg-slate-800 text-white'}`}>
                {oauthProvider === 'google' ? 'G' : oauthProvider === 'facebook' ? 'f' : ''}
              </div>
              <div className="text-xs leading-snug">
                <p className="font-bold text-white">
                  Cấp quyền liên kết {OAUTH_META[oauthProvider]?.label || oauthProvider}
                </p>
                <p className="text-slate-400 text-[11px]">
                  Đồng bộ hồ sơ học viên, trạng thái liên kết và bảo mật JWT 2 chiều.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Email tài khoản {OAUTH_META[oauthProvider]?.label || oauthProvider} *
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  placeholder={oauthProvider === 'apple' ? 'name@icloud.com' : 'name@gmail.com'}
                  value={oauthEmail}
                  onChange={(e) => setOauthEmail(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Tên hiển thị (tùy chọn nếu tạo tài khoản mới)
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ví dụ: Nguyễn Văn Học Viên"
                  value={oauthFullName}
                  onChange={(e) => setOauthFullName(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang xác thực & liên kết...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Cho phép liên kết & Tiếp tục</span>
                </>
              )}
            </button>
          </form>
        ) : mode === 'forgot' ? (
          forgotStep === 1 ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Địa chỉ Email tài khoản *
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="name@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang gửi mã OTP qua email...</span>
                  </>
                ) : (
                  <>
                    <span>Gửi Mã Xác Nhận OTP</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-300">
                    Email nhận mã
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotStep(1)}
                    className="text-[11px] font-bold text-[#FF6A00] hover:underline cursor-pointer"
                  >
                    Đổi email
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="email"
                    readOnly
                    value={email}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#27334B] bg-[#080D1C]/60 text-xs sm:text-sm font-medium text-slate-400 outline-none"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-300">
                    Mã OTP 6 chữ số *
                  </label>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={loading}
                    className="text-[11px] font-bold text-blue-400 hover:underline cursor-pointer"
                  >
                    Gửi lại mã OTP
                  </button>
                </div>
                {otpCode && (
                  <div className="mb-2 p-2 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs text-center font-medium">
                    Mã OTP của bạn: <strong className="text-white font-mono text-sm tracking-widest">{otpCode}</strong> (Đã được tự động điền)
                  </div>
                )}
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="Nhập 6 số OTP (VD: 777888)"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-center tracking-widest text-lg font-mono font-bold py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#FF6A00] placeholder-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Mật khẩu mới *
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    placeholder="Tối thiểu 6 ký tự"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 transition"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Xác nhận mật khẩu mới *
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    placeholder="Nhập lại mật khẩu mới"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer mt-1"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang cập nhật mật khẩu...</span>
                  </>
                ) : (
                  <span>Xác Nhận Đổi Mật Khẩu</span>
                )}
              </button>
            </form>
          )
        ) : (
          /* ===================== LOGIN / SIGNUP FORM ===================== */
          <form
            onSubmit={
              mode === 'login'
                ? step === 1
                  ? handleNextStep
                  : handleLoginSubmit
                : handleSignupSubmit
            }
            className="space-y-3.5"
          >
            {/* Sign Up Mode: Full Name Field */}
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Họ và tên *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Trần Thị Học Viên"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                </div>
              </div>
            )}

            {/* Email Field (Step 1 or visible) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-300">
                  Email *
                </label>
                {mode === 'login' && step === 2 && (
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-[11px] font-bold text-[#FF6A00] hover:underline cursor-pointer"
                  >
                    Thay đổi email
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  ref={emailInputRef}
                  type="email"
                  required
                  readOnly={mode === 'login' && step === 2}
                  placeholder="name@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#27334B] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500 transition ${mode === 'login' && step === 2
                      ? 'bg-[#16213A] text-slate-400 cursor-not-allowed'
                      : 'bg-[#080D1C]'
                    }`}
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              </div>
            </div>

            {/* Password Field (Step 2 in login, or always in signup) */}
            {(mode === 'signup' || step === 2) && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-300">
                    Mật khẩu *
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setForgotStep(1);
                        setErrorMsg('');
                      }}
                      className="text-[11px] font-bold text-[#FF6A00] hover:underline cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-[#27334B] bg-[#080D1C] text-xs sm:text-sm font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none text-[#F8FAFC] placeholder-slate-500"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {mode === 'signup' && (
                  <p className="text-[10px] text-slate-400 mt-1">Mật khẩu cần tối thiểu 6 ký tự</p>
                )}
              </div>
            )}

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold shadow-md shadow-orange-500/25 transition disabled:opacity-50 cursor-pointer mt-1"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang xử lý xác thực...</span>
                </>
              ) : mode === 'login' ? (
                step === 1 ? (
                  <>
                    <span>Tiếp tục</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <span>Đăng Nhập</span>
                )
              ) : (
                <span>Tạo Tài Khoản Miễn Phí</span>
              )}
            </button>
          </form>
        )}

        {/* Divider & OAuth: Only when mode !== 'forgot' and mode !== 'oauth_connect' */}
        {mode !== 'forgot' && mode !== 'oauth_connect' && (
          <>
            <div className="relative flex py-4 items-center">
              <div className="flex-grow border-t border-[#27334B]"></div>
              <span className="flex-shrink mx-3 text-xs text-slate-400 uppercase tracking-wider font-semibold">
                hoặc
              </span>
              <div className="flex-grow border-t border-[#27334B]"></div>
            </div>

            {/* 3 OAuth SSO Buttons (Colored Real SVGs) */}
            <div className="space-y-2.5">
              {/* Google */}
              <button
                type="button"
                disabled={Boolean(oauthLoadingProvider)}
                onClick={() => handleOAuthLogin('Google')}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                {oauthLoadingProvider === 'google' ? (
                  <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-[#4285F4]" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                )}
                <span>{oauthLoadingProvider === 'google' ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}</span>
              </button>

              {/* Facebook */}
              <button
                type="button"
                disabled={Boolean(oauthLoadingProvider)}
                onClick={() => handleOAuthLogin('Facebook')}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-[#27334B] bg-[#080D1C] hover:bg-[#16213A] text-[#F8FAFC] text-xs sm:text-sm font-semibold transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                {oauthLoadingProvider === 'facebook' ? (
                  <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-[#1877F2]" />
                ) : (
                  <svg className="w-4 h-4 shrink-0 text-[#1877F2]" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                )}
                <span>{oauthLoadingProvider === 'facebook' ? 'Đang kết nối Facebook...' : 'Tiếp tục với Facebook'}</span>
              </button>

              {/* Apple */}
              <button
                type="button"
                disabled={Boolean(oauthLoadingProvider)}
                onClick={() => handleOAuthLogin('Apple')}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-[#27334B] bg-[#080D1C] hover:bg-[#16213A] text-[#F8FAFC] text-xs sm:text-sm font-semibold transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                {oauthLoadingProvider === 'apple' ? (
                  <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-white" />
                ) : (
                  <svg className="w-4 h-4 shrink-0 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.62-.75 1.04-1.8 1.01-2.85-.9.04-1.99.6-2.63 1.35-.57.65-1.07 1.71-1.02 2.73 1.01.08 2.02-.48 2.64-1.23z" />
                  </svg>
                )}
                <span>{oauthLoadingProvider === 'apple' ? 'Đang kết nối Apple...' : 'Tiếp tục với Apple'}</span>
              </button>
            </div>
          </>
        )}

        {/* Inline Legal Notice Panel (Điều khoản dịch vụ & Chính sách quyền riêng tư) */}
        {legalView && (
          <div className="mt-4 p-3.5 rounded-xl bg-[#080D1C] border border-[#27334B] text-[11px] text-slate-300 space-y-2 animate-in fade-in">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#FF6A00]">
                {legalView === 'terms' ? 'Điều khoản dịch vụ NexaLearn' : 'Chính sách quyền riêng tư NexaLearn'}
              </span>
              <button
                type="button"
                onClick={() => setLegalView(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
            {legalView === 'terms' ? (
              <p className="leading-relaxed text-slate-400">
                Học viên cam kết sử dụng tài khoản trung thực khi tham gia khóa học, bài thi trắc nghiệm và cấp chứng chỉ số NIST PQC. Mọi nội dung học liệu và chứng chỉ thuộc quyền sở hữu trí tuệ của NexaLearn AI Platform và đối tác đào tạo.
              </p>
            ) : (
              <p className="leading-relaxed text-slate-400">
                NexaLearn chỉ thu thập thông tin định danh cần thiết (họ tên, email, ảnh đại diện, liên kết OAuth) để đồng bộ tiến độ học tập và cấp văn bằng. Mật khẩu được mã hóa PBKDF2-HMAC-SHA256 và không chia sẻ dữ liệu cá nhân cho bên thứ ba trái phép.
              </p>
            )}
          </div>
        )}

        {/* Terms and Privacy Policy Footer */}
        <p className="text-[11px] text-slate-400 text-center leading-relaxed mt-4">
          Bằng việc tiếp tục, bạn đồng ý với{' '}
          <button
            type="button"
            onClick={() => setLegalView((v) => (v === 'terms' ? null : 'terms'))}
            className="text-slate-300 underline hover:text-[#FF6A00] cursor-pointer"
          >
            Điều khoản dịch vụ
          </button>{' '}
          và{' '}
          <button
            type="button"
            onClick={() => setLegalView((v) => (v === 'privacy' ? null : 'privacy'))}
            className="text-slate-300 underline hover:text-[#FF6A00] cursor-pointer"
          >
            Chính sách quyền riêng tư
          </button>{' '}
          của NexaLearn.
        </p>
      </div>
    </div>
  );
}

