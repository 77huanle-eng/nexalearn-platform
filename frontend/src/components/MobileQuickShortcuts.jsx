import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Terminal,
  Mic,
  Sparkles,
  GraduationCap,
  Building2,
  Smartphone,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export default function MobileQuickShortcuts() {
  const navigate = useNavigate();
  const { openAiCopilot } = useAppStore();

  const shortcuts = [
    {
      label: 'Khám phá',
      icon: BookOpen,
      bg: 'bg-orange-500/15 text-[#FF6A00]',
      onClick: () => navigate('/catalog'),
    },
    {
      label: 'AI Copilot',
      icon: Sparkles,
      bg: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
      onClick: () => openAiCopilot(),
    },
    {
      label: 'Sandbox',
      icon: Terminal,
      bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      onClick: () => navigate('/sandbox'),
    },
    {
      label: 'Phỏng vấn',
      icon: Mic,
      bg: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
      onClick: () => navigate('/mock-interview'),
    },
    {
      label: 'Bằng cấp',
      icon: GraduationCap,
      bg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
      onClick: () => navigate('/degrees'),
    },
    {
      label: 'Đối tác',
      icon: Building2,
      bg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
      onClick: () => navigate('/partners'),
    },
    {
      label: 'Cài App',
      icon: Smartphone,
      bg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      onClick: () => window.dispatchEvent(new Event('nexa-open-pwa-install')),
    },
  ];

  return (
    <div className="md:hidden w-full overflow-hidden">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="flex flex-col items-center gap-1 shrink-0 w-[54px] active:scale-95 transition cursor-pointer"
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-xs border border-slate-200/70 dark:border-slate-800 ${item.bg}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 leading-tight text-center truncate w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
