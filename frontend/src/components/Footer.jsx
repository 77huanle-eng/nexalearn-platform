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
    <footer className="border-t border-[#27334B] bg-[#080D1C] text-[#AAB5C8] text-xs py-12 mt-16 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        
        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <NexaLogo variant="horizontal" size="lg" showSlogan={true} />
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
              <li><Link to="/quiz/1" className="hover:text-[#FF6A00] transition">{t('quizCertificates')}</Link></li>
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
              <li><a href="#" className="hover:text-[#FF6A00] transition">{t('privacyPolicy')}</a></li>
              <li><a href="#" className="hover:text-[#FF6A00] transition">{t('termsOfService')}</a></li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="pt-6 border-t border-[#27334B] flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <p>© 2026 NexaLearn. {t('allRightsReserved')}</p>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ISO 27001 & OWASP Top 10 Certified</span>
            </span>
            <span>•</span>
            <span>Learn. Code. Grow.</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
