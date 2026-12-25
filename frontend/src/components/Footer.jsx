import React from 'react';
import { Link } from 'react-router-dom';
import NexaLogo from './NexaLogo';
import {
  Code2,
  Sparkles,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { useTranslation } from '../i18n/I18nContext';

export default function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-[#27334B] bg-[#080D1C] text-[#AAB5C8] text-xs pt-7 pb-28 md:py-12 mt-8 sm:mt-16 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-10">

        {/* Mobile Compact Footer (< md) */}
        <div className="md:hidden space-y-4">
          <div className="flex items-center justify-between gap-3">
            <NexaLogo variant="horizontal" size="sm" showSlogan={false} darkSurface />
            <span className="text-[11px] font-bold text-[#FF6A00]">Learn. Code. Grow.</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-medium text-slate-300">
            <Link to="/catalog" className="hover:text-[#FF6A00]">{t('explore')}</Link>
            <Link to="/privacy" className="hover:text-[#FF6A00]">Bảo mật</Link>
            <Link to="/terms" className="hover:text-[#FF6A00]">Điều khoản</Link>
            <Link to="/degrees" className="hover:text-[#FF6A00]">{t('degrees')}</Link>
            <Link to="/partners" className="hover:text-[#FF6A00]">Đối tác</Link>
            <Link to="/sandbox" className="hover:text-[#FF6A00]">Sandbox</Link>
            <Link to="/mock-interview" className="hover:text-[#FF6A00]">Phỏng vấn AI</Link>
            <Link to="/forums" className="hover:text-[#FF6A00]">{t('forums')}</Link>
            <Link to="/help" className="hover:text-[#FF6A00]">{t('helpCenter')}</Link>
          </div>
        </div>

        {/* Desktop Main Grid (md+) */}
        <div className="hidden md:grid md:grid-cols-5 gap-8">
          
          {/* Brand Col */}
          <div className="sm:col-span-2 space-y-4">
            <NexaLogo variant="horizontal" size="lg" showSlogan={true} darkSurface />
            <p className="text-xs text-[#AAB5C8] leading-relaxed max-w-sm">
              {t('footerDesc')}
            </p>
            <div className="flex items-center gap-2 text-xs font-bold text-[#FF6A00]">
              <span>Learn. Code. Grow.</span>
            </div>
          </div>

          {/* Col 1: Lộ trình & Kỹ năng */}
          <div className="space-y-3">
            <h4 className="font-extrabold text-[#F8FAFC] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>{t('learningPath')}</span>
            </h4>
            <ul className="space-y-2 text-[11px]">
              <li><Link to="/catalog" className="hover:text-[#FF6A00] transition">{t('explore')}</Link></li>
              <li><Link to="/degrees" className="hover:text-[#FF6A00] transition">{t('degrees')}</Link></li>
              <li><Link to="/sandbox" className="hover:text-[#FF6A00] transition">{t('sandbox')}</Link></li>
              <li><Link to="/marketplace" className="hover:text-[#FF6A00] transition">{t('marketplace')}</Link></li>
            </ul>
          </div>

          {/* Col 2: Không gian AI */}
          <div className="space-y-3">
            <h4 className="font-extrabold text-[#F8FAFC] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>{t('aiTech')}</span>
            </h4>
            <ul className="space-y-2 text-[11px]">
              <li><Link to="/mock-interview" className="hover:text-[#FF6A00] transition">{t('mockInterview')}</Link></li>
              <li><Link to="/thesis-generator" className="hover:text-[#FF6A00] transition">{t('thesisGenerator')}</Link></li>
              <li><Link to="/my-courses" className="hover:text-[#FF6A00] transition">{t('quizCertificates')}</Link></li>
            </ul>
          </div>

          {/* Col 3: Hỗ trợ & Cộng đồng */}
          <div className="space-y-3">
            <h4 className="font-extrabold text-[#F8FAFC] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>{t('supportLegal')}</span>
            </h4>
            <ul className="space-y-2 text-[11px]">
              <li><Link to="/help" className="hover:text-[#FF6A00] transition">{t('helpCenter')}</Link></li>
              <li><Link to="/updates" className="hover:text-[#FF6A00] transition">{t('platformUpdates')}</Link></li>
              <li><Link to="/forums" className="hover:text-[#FF6A00] transition">{t('forums')}</Link></li>
              <li><Link to="/privacy" className="hover:text-[#FF6A00] transition">{t('privacyPolicy')}</Link></li>
              <li><Link to="/terms" className="hover:text-[#FF6A00] transition">{t('termsOfService')}</Link></li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="pt-6 border-t border-[#27334B] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-slate-500 text-center sm:text-left">
          <p>© 2026 NexaLearn. {t('allRightsReserved')}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Cổng học tập NexaLearn</span>
            </span>
            <span className="hidden sm:inline">•</span>
            <span>Learn. Code. Grow.</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
