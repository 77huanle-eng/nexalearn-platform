import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { useAppStore } from '../store/useAppStore';

const PROVIDER_LABELS = {
  google: 'Google',
  facebook: 'Facebook',
  apple: 'Apple ID',
};

// Chống React 18 StrictMode gọi đôi POST /oauth/exchange khi mount 2 lần ở môi trường dev
const exchangePromiseCache = new Map();

function getOrCreateExchangePromise(code) {
  if (!exchangePromiseCache.has(code)) {
    const p = authApi.exchangeOAuthCode(code).finally(() => {
      setTimeout(() => exchangePromiseCache.delete(code), 10000);
    });
    exchangePromiseCache.set(code, p);
  }
  return exchangePromiseCache.get(code);
}

export default function OAuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setAuth, addToast, initAuth } = useAppStore();
  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [message, setMessage] = useState('Đang xác thực liên kết tài khoản...');

  useEffect(() => {
    let active = true;
    const exchangeCode = searchParams.get('exchange_code');
    const provider = (searchParams.get('provider') || 'google').toLowerCase();
    const mode = searchParams.get('mode') || 'login';
    const errorParam = searchParams.get('error');
    const label = PROVIDER_LABELS[provider] || provider;

    if (errorParam || !exchangeCode) {
      setStatus('error');
      setMessage(errorParam ? `Xác thực ${label} thất bại: ${errorParam}` : 'Thiếu mã xác thực OAuth.');
      addToast({
        type: 'error',
        title: `Liên kết ${label} không thành công`,
        message: errorParam || 'Vui lòng thử lại.',
        duration: 4500,
      });
      const timer = setTimeout(() => {
        if (active) navigate(mode === 'link' ? '/settings' : '/login', { replace: true });
      }, 2200);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }

    let redirectTimer = null;
    (async () => {
      try {
        const res = await getOrCreateExchangePromise(exchangeCode);
        if (!active) return;
        setAuth(res.user, res.access_token, res.refresh_token);
        await initAuth?.();
        if (!active) return;
        setStatus('success');
        setMessage(
          mode === 'link'
            ? `Đã liên kết tài khoản ${label} thành công!`
            : `Đăng nhập bằng ${label} thành công! Đang chuyển hướng...`
        );
        addToast({
          type: 'success',
          title: mode === 'link' ? `Đã liên kết ${label}` : `Đăng nhập ${label} thành công!`,
          message: `Chào mừng ${res.user?.full_name || res.user?.email || ''} đã kết nối an toàn với ${label}.`,
          duration: 4000,
        });
        redirectTimer = setTimeout(() => {
          if (active) navigate(mode === 'link' ? '/settings' : '/dashboard', { replace: true });
        }, 900);
      } catch (err) {
        if (!active) return;
        const detail = err?.response?.data?.detail || err?.message || 'Không thể hoàn tất đăng nhập OAuth.';
        setStatus('error');
        setMessage(detail);
        addToast({
          type: 'error',
          title: `Lỗi xác thực ${label}`,
          message: detail,
          duration: 4500,
        });
        redirectTimer = setTimeout(() => {
          if (active) navigate(mode === 'link' ? '/settings' : '/login', { replace: true });
        }, 2500);
      }
    })();

    return () => {
      active = false;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [searchParams, navigate, setAuth, addToast, initAuth]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center shadow-xl space-y-4">
        {status === 'loading' && (
          <RefreshCw className="w-10 h-10 mx-auto text-[#FF6A00] animate-spin" />
        )}
        {status === 'success' && (
          <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" />
        )}
        {status === 'error' && (
          <AlertCircle className="w-10 h-10 mx-auto text-rose-500" />
        )}
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {status === 'loading'
            ? 'Đang xử lý liên kết OAuth 2.0'
            : status === 'success'
              ? 'Liên kết thành công'
              : 'Liên kết chưa thành công'}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>
      </div>
    </div>
  );
}
