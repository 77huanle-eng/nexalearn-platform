import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ErrorBoundary from './components/ErrorBoundary';
import App from './App.jsx';
import './index.css';
import { getTranslation } from './i18n/translations';
import { useAppStore } from './store/useAppStore';

// Safe universal fallback for t() and localize() across all components & scripts
if (typeof window !== 'undefined') {
  window.t = (keyOrObj, fallback = '') => {
    try {
      const lang = useAppStore?.getState?.()?.currentLanguage || 'vi';
      if (typeof keyOrObj === 'object' && keyOrObj !== null) {
        const normLang = lang === 'ja' ? 'jp' : lang;
        return keyOrObj[normLang] || keyOrObj.vi || keyOrObj.en || Object.values(keyOrObj)[0] || fallback;
      }
      return getTranslation(keyOrObj, lang, fallback);
    } catch {
      return fallback || (typeof keyOrObj === 'string' ? keyOrObj : '');
    }
  };

  window.localize = (field, fallback = '') => {
    const lang = useAppStore?.getState?.()?.currentLanguage || 'vi';
    if (!field) return fallback;
    if (typeof field === 'string') return field;
    if (typeof field === 'object') {
      const normLang = lang === 'ja' ? 'jp' : lang;
      return field[normLang] || field.vi || field.en || Object.values(field)[0] || fallback;
    }
    return String(field);
  };
}

// Initialize dark/light mode class before first render
try {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
} catch (e) {
  console.warn('Could not read theme from localStorage:', e);
}

// Enterprise React Query Client configuration
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Register NexaLearn PWA Service Worker (Android & iOS Standalone App)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          if (reg && typeof reg.update === 'function') {
            reg.update().catch(() => {});
          }
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration skipped:', err);
        });
    });
  } else {
    // In dev mode, unregister any stale SW to avoid false 'Offline' intercepts
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const reg of registrations) {
        reg.unregister().catch(() => {});
      }
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
