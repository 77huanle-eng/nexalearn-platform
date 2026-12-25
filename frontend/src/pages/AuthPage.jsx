import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import axiosClient, { API_BASE_URL, smartLogin, parseFastAPIError } from '../api/axiosClient';
import { authApi } from '../api/endpoints';
import { useAppStore } from '../store/useAppStore';
import NexaLogo from '../components/NexaLogo';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';

export default function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const previous = location.state?.from;
  const redirectTarget = previous?.pathname?.startsWith('/') && !previous.pathname.startsWith('//')
    ? `${previous.pathname}${previous.search || ''}${previous.hash || ''}`
    : '/';
  const { setAuth, addToast } = useAppStore();

  const [isLoginTab, setIsLoginTab] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState('');

  const completeLoginSuccess = async (data) => {
    if (data.access_token) {
      localStorage.setItem('access_token', data.access_token);
      axiosClient.defaults.headers.common.Authorization = `Bearer ${data.access_token}`;
    }
    if (data.refresh_token) {
      localStorage.setItem('refresh_token', data.refresh_token);
    }
    let userData = data.user || {
      id: data.user_id,
      email: data.email || email.trim(),
      full_name: data.full_name || email.trim().split('@')[0],
      role: data.role || 'STUDENT',
    };
    try {
      const me = await authApi.getCurrentUser();
      if (me) userData = me;
    } catch {}

    setAuth(userData, data.access_token, data.refresh_token);
    addToast({
      type: 'success',
      title: 'Đăng Nhập Thành Công',
      message: `Chào mừng ${userData.full_name} quay trở lại NexaLearn!`,
    });
    navigate(redirectTarget, { replace: true });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (totpRequired && totpCode.trim().length < 6) {
      setErrorMsg('Vui lòng nhập đầy đủ mã xác thực 2FA gồm 6 chữ số.');
      return;
    }
    setLoading(true);

    try {
      if (totpRequired || totpCode.trim()) {
        const res = await axios.post(`${API_BASE_URL}/auth/login`, {
          email: email.trim(),
          username: email.trim(),
          password,
          totp_code: totpCode.trim().replace(/\s+/g, ''),
        });
        await completeLoginSuccess(res.data);
      } else {
        const res = await smartLogin(email.trim(), password);
        if (res.success) {
          await completeLoginSuccess(res.data);
        }
      }
    } catch (err) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      if (status === 403 && (detail === '2FA_REQUIRED' || detail === 'INVALID_2FA_CODE')) {
        setTotpRequired(true);
        if (detail === '2FA_REQUIRED') {
          setErrorMsg('');
          addToast({
            type: 'info',
            title: 'Yêu cầu xác thực 2 lớp (2FA)',
            message: 'Vui lòng nhập mã TOTP 6 chữ số từ ứng dụng Authenticator.',
          });
        } else {
          const msg = 'Mã xác thực 2FA không chính xác hoặc đã hết hạn.';
          setErrorMsg(msg);
          addToast({ type: 'error', title: 'Mã 2FA không hợp lệ', message: msg });
        }
      } else {
        const parsed = parseFastAPIError(err);
        setErrorMsg(parsed);
        addToast({ type: 'error', title: 'Đăng nhập không thành công', message: parsed });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên đầy đủ.');
      return;
    }
    setErrorMsg('');
    setLoading(true);

    try {
      await authApi.register({
        email: email.trim(),
        password: password,
        full_name: fullName.trim(),
      });

      addToast({
        type: 'success',
        title: 'Đăng Ký Thành Công',
        message: 'Tài khoản NexaLearn đã được khởi tạo thành công! Vui lòng đăng nhập.',
      });
      setIsLoginTab(true);
    } catch (err) {
      const parsed = parseFastAPIError(err);
      setErrorMsg(parsed);
      addToast({ type: 'error', title: 'Lỗi đăng ký tài khoản', message: parsed });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 bg-[#080D1C] text-[#F8FAFC]">
      <div className="w-full max-w-md p-8 rounded-3xl bg-[#10182B] border border-[#27334B] shadow-2xl space-y-6">
        
        {/* Official NexaLearn Logo & Tagline */}
        <div className="flex flex-col items-center text-center space-y-2">
          <NexaLogo variant="symbol" size="lg" linkTo="/" />
          <div className="flex items-center text-2xl font-black tracking-tight">
            <span className="text-[#F8FAFC]">Nexa</span>
            <span className="text-[#FF6A00] ml-0.5">Learn</span>
          </div>
          <p className="text-xs text-[#AAB5C8] font-medium">
            Nền tảng học tập công nghệ thế hệ mới • Learn. Code. Grow.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#080D1C] border border-[#27334B] text-xs font-semibold">
          <button
            onClick={() => {
              setIsLoginTab(true);
              setErrorMsg('');
            }}
            className={`py-2 rounded-lg transition ${
              isLoginTab
                ? 'bg-[#16213A] text-[#FF6A00] shadow-xs font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Đăng Nhập
          </button>
          <button
            onClick={() => {
              setIsLoginTab(false);
              setErrorMsg('');
              setTotpRequired(false);
              setTotpCode('');
            }}
            className={`py-2 rounded-lg transition ${
              !isLoginTab
                ? 'bg-[#16213A] text-[#FF6A00] shadow-xs font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Đăng Ký
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-900/60 text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={isLoginTab ? handleLogin : handleRegister} className="space-y-4">
          {!isLoginTab && (
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Họ và Tên *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Lê Hoàng Long"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#27334B] bg-[#080D1C] text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Email *
            </label>
            <div className="relative">
              <input
                type="email"
                required
                placeholder="student@nexalearn.dev"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#27334B] bg-[#080D1C] text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Mật khẩu *
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isLoginTab ? undefined : 12}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-10 py-2.5 text-xs rounded-xl border border-[#27334B] bg-[#080D1C] text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isLoginTab && totpRequired && (
            <div className="p-4 rounded-2xl bg-[#16213A] border border-emerald-500/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Xác thực hai yếu tố (2FA TOTP)</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setTotpRequired(false);
                    setTotpCode('');
                    setErrorMsg('');
                  }}
                  className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Đổi tài khoản
                </button>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Nhập mã 6 chữ số đang hiển thị trong ứng dụng Google Authenticator / Authy của bạn.
              </p>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tracking-[0.35em] rounded-xl border border-[#27334B] bg-[#080D1C] text-[#F8FAFC] placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <KeyRound className="w-4 h-4 text-emerald-400 absolute left-3 top-3" />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-orange-500/25 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : isLoginTab ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>Đăng Nhập NexaLearn</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Tạo Tài Khoản Mới</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
