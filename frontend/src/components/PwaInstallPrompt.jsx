import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Smartphone,
  Download,
  X,
  Share,
  PlusSquare,
  MoreVertical,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const DISMISS_STORAGE_KEY = 'nexa_pwa_banner_dismissed_at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 ngày

function detectEnvironment() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { platform: 'desktop', isIosSafari: false, isStandalone: false, isMobile: false };
  }
  const ua = navigator.userAgent || '';
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isIos = /iPhone|iPad|iPod/i.test(ua) || isIpadOs;
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIos || isAndroid || window.innerWidth < 768;

  const isIosSafari =
    isIos &&
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Zalo/i.test(ua);

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true;

  const platform = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';
  return { platform, isIosSafari, isStandalone, isMobile };
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(
    () => (typeof window !== 'undefined' ? window.__nexaDeferredPrompt || null : null)
  );
  const [env, setEnv] = useState(() => detectEnvironment());
  const [isInstalled, setIsInstalled] = useState(() => detectEnvironment().isStandalone);

  useEffect(() => {
    const syncPrompt = () => {
      if (window.__nexaDeferredPrompt) {
        setDeferredPrompt(window.__nexaDeferredPrompt);
      }
    };

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__nexaDeferredPrompt = e;
      setDeferredPrompt(e);
    };

    const handleInstalled = () => {
      window.__nexaDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    const handleResize = () => setEnv(detectEnvironment());

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('nexa-pwa-prompt-ready', syncPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('resize', handleResize);

    syncPrompt();

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('nexa-pwa-prompt-ready', syncPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const triggerNativeInstall = async () => {
    const promptEvent = deferredPrompt || (typeof window !== 'undefined' ? window.__nexaDeferredPrompt : null);
    if (!promptEvent) return { supported: false, outcome: null };
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        window.__nexaDeferredPrompt = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
      }
      return { supported: true, outcome: choice?.outcome || null };
    } catch {
      return { supported: false, outcome: null };
    }
  };

  return {
    ...env,
    isInstalled: isInstalled || env.isStandalone,
    canNativeInstall: Boolean(deferredPrompt),
    triggerNativeInstall,
  };
}

export default function PwaInstallPrompt({ isOpen, onClose, onOpen }) {
  const location = useLocation();
  const { addToast } = useAppStore();
  const {
    platform,
    isIosSafari,
    isMobile,
    isInstalled,
    canNativeInstall,
    triggerNativeInstall,
  } = usePwaInstall();

  const [activeTab, setActiveTab] = useState(() => (platform === 'ios' ? 'ios' : 'android'));
  const [installing, setInstalling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      const ts = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || 0);
      return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (platform === 'ios') setActiveTab('ios');
    else if (platform === 'android') setActiveTab('android');
  }, [platform]);

  // Tự động đồng bộ theo đúng đường dẫn web hiện tại (kể cả khi đổi domain, tunnel HTTPS hoặc chuyển trang)
  const [currentUrl, setCurrentUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.href : ''
  );
  const [isLocalHttp, setIsLocalHttp] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const configuredBase = (import.meta.env.VITE_PUBLIC_WEB_URL || '').trim().replace(/\/+$/, '');
    const liveHref = configuredBase
      ? `${configuredBase}${location.pathname}${location.search}${location.hash}`
      : window.location.href;
    setCurrentUrl(liveHref);

    try {
      const parsed = new URL(liveHref);
      setIsLocalHttp(
        parsed.protocol === 'http:' &&
          parsed.hostname !== 'localhost' &&
          parsed.hostname !== '127.0.0.1'
      );
    } catch {
      setIsLocalHttp(false);
    }
  }, [isOpen, location.pathname, location.search, location.hash]);

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      setInstalling(true);
      const res = await triggerNativeInstall();
      setInstalling(false);
      if (res.outcome === 'accepted') {
        addToast({
          type: 'success',
          title: 'Đang cài đặt NexaLearn',
          message: 'Biểu tượng ứng dụng NexaLearn đang được thêm vào màn hình chính của bạn.',
        });
        onClose?.();
      }
      return;
    }
    onOpen?.();
  };

  const handleDismissBanner = () => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const handleCopyLink = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      addToast({
        type: 'success',
        title: 'Đã sao chép liên kết',
        message: 'Mở liên kết này trên trình duyệt điện thoại để cài ứng dụng NexaLearn.',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  const isFocusedActionRoute = /^\/(courses\/|learn\/|quiz\/|checkout|sandbox)/i.test(location.pathname || '');
  const showMobileBanner = isMobile && !isInstalled && !bannerDismissed && !isOpen && !isFocusedActionRoute;

  return (
    <>
      {/* 1. Compact Floating Bottom Banner dành riêng cho điện thoại (nằm gọn phía trên Mobile Bottom Nav + chừa khoảng cho nút AI Lab) */}
      {showMobileBanner && (
        <div className="fixed bottom-[82px] left-3 right-3 max-w-[calc(100vw-24px)] mx-auto z-30 md:hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-slate-900/95 text-white border border-[#FF6A00]/40 shadow-2xl backdrop-blur-md">
            <img
              src="/icons/icon-192x192.png"
              alt="NexaLearn App"
              className="w-9 h-9 rounded-xl shrink-0 border border-white/15"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold truncate">Cài App NexaLearn</p>
              <p className="text-[11px] text-slate-300 truncate">
                {platform === 'ios'
                  ? 'Học mượt toàn màn hình trên iPhone'
                  : 'Cài nhanh về màn hình chính'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallClick}
              disabled={installing}
              className="px-2.5 py-1.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-[11px] font-bold shrink-0 whitespace-nowrap shadow-md shadow-orange-500/25 transition active:scale-95 cursor-pointer"
            >
              {canNativeInstall ? 'Cài ngay' : 'Hướng dẫn'}
            </button>
            <button
              type="button"
              onClick={handleDismissBanner}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
              aria-label="Đóng gợi ý cài ứng dụng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Modal Cài Đặt App cho cả Android & iOS */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={onClose}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-[#FF6A00]/10 via-amber-500/5 to-transparent">
              <div className="flex items-center gap-3.5">
                <img
                  src="/icons/icon-192x192.png"
                  alt="NexaLearn"
                  className="w-12 h-12 rounded-2xl shadow-md border border-[#FF6A00]/30"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Cài App NexaLearn
                    </h2>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-[#FF6A00]">
                      Android & iOS
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Trải nghiệm ứng dụng toàn màn hình, mở nhanh từ màn hình chính
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              {isInstalled ? (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      Ứng dụng NexaLearn đã được cài đặt!
                    </p>
                    <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                      Bạn đang sử dụng phiên bản ứng dụng độc lập (Standalone App).
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Nút cài đặt nhanh nếu trình duyệt (Android Chrome / Edge / Desktop Chrome) hỗ trợ */}
                  {canNativeInstall && (
                    <button
                      type="button"
                      onClick={handleInstallClick}
                      disabled={installing}
                      className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#FF6A00] to-amber-500 hover:from-[#EA580C] hover:to-amber-600 text-white font-extrabold text-sm shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{installing ? 'Đang mở hộp thoại cài đặt...' : 'Cài đặt NexaLearn ngay'}</span>
                    </button>
                  )}

                  {/* Tab chuyển đổi Android / iOS */}
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setActiveTab('android')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeTab === 'android'
                          ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Android (Chrome)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ios')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeTab === 'ios'
                          ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>iOS (iPhone / iPad)</span>
                    </button>
                  </div>

                  {/* Nội dung hướng dẫn theo hệ điều hành */}
                  {activeTab === 'android' ? (
                    <div className="space-y-3">
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          1
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Mở trang web <strong>NexaLearn</strong> bằng trình duyệt <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong> hoặc <strong>Samsung Internet</strong> trên điện thoại Android.
                        </p>
                      </div>
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          2
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Chạm biểu tượng menu{' '}
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 align-middle">
                            <MoreVertical className="w-3 h-3" />
                          </span>{' '}
                          ở góc trên bên phải trình duyệt.
                        </p>
                      </div>
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          3
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Chọn <strong>&ldquo;Cài đặt ứng dụng&rdquo;</strong> (hoặc <strong>&ldquo;Thêm vào màn hình chính&rdquo;</strong>) → nhấn <strong>Cài đặt</strong>. Biểu tượng NexaLearn sẽ xuất hiện như app gốc trên máy.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {platform === 'ios' && !isIosSafari && (
                        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                          <ExternalLink className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Trên iOS, Apple yêu cầu mở trang bằng trình duyệt <strong>Safari</strong> để cài ứng dụng về màn hình chính.
                          </span>
                        </div>
                      )}
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          1
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Mở <strong>NexaLearn</strong> bằng trình duyệt <strong>Safari</strong> trên iPhone hoặc iPad.
                        </p>
                      </div>
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          2
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Chạm nút <strong>Chia sẻ (Share)</strong>{' '}
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-300 align-middle">
                            <Share className="w-3 h-3" />
                          </span>{' '}
                          ở thanh công cụ phía dưới màn hình Safari.
                        </p>
                      </div>
                      <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                        <span className="w-6 h-6 rounded-full bg-[#FF6A00]/15 text-[#FF6A00] text-xs font-black flex items-center justify-center shrink-0">
                          3
                        </span>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          Cuộn xuống và chọn{' '}
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-semibold text-slate-800 dark:text-slate-100 align-middle">
                            <PlusSquare className="w-3 h-3" />
                            <span>Thêm vào MH chính</span>
                          </span>{' '}
                          → chạm <strong>Thêm</strong> ở góc phải trên cùng.
                        </p>
                      </div>
                    </div>
                  )}

                  {isLocalHttp && (
                    <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-800 dark:text-sky-300 leading-relaxed">
                      <strong>Lưu ý khi test qua Wi-Fi nội bộ (HTTP):</strong> Trên Android Chrome, hộp thoại cài đặt tự động yêu cầu địa chỉ <strong>HTTPS</strong> (khi deploy domain thật hoặc dùng tunnel HTTPS). Ở chế độ HTTP nội bộ, bạn vẫn có thể chọn <em>Thêm vào màn hình chính</em> thủ công trên cả Android và iOS Safari.
                    </div>
                  )}

                  {/* Liên kết nhanh để mở trên điện thoại */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{currentUrl}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Đã chép' : 'Sao chép link'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
