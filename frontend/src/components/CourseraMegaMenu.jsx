import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Briefcase,
  BookOpen,
  Award,
  GraduationCap,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  ArrowRight,
  Compass,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useAgentStore } from '../store/useAgentStore';
import { coursesApi } from '../api/endpoints';
import { useTranslation } from '../i18n/I18nContext';

// =========================================================================
// 1. DATA DEFINITIONS FOR 4-COLUMN NEXALEARN MEGA MENU (NO PLACEHOLDERS)
// =========================================================================

// Cột 1: Khám phá vai trò (Explore by Role)
const ROLES_DATA = [
  { label: { vi: 'Nhà phân tích dữ liệu (Data Analyst)', en: 'Data Analyst', jp: 'データアナリスト' }, query: 'Data Analyst', category: 'Data Science' },
  { label: { vi: 'Quản lý dự án (Project Manager)', en: 'Project Manager', jp: 'プロジェクトマネージャー' }, query: 'Project Management', category: 'Software Engineering' },
  { label: { vi: 'Nhà phân tích An ninh Mạng', en: 'Cybersecurity Analyst', jp: 'サイバーセキュリティアナリスト' }, query: 'Cybersecurity Analyst', category: 'Cybersecurity' },
  { label: { vi: 'Nhà khoa học dữ liệu (Data Scientist)', en: 'Data Scientist', jp: 'データサイエンティスト' }, query: 'Data Scientist', category: 'Data Science' },
  { label: { vi: 'Chuyên viên Phân tích BI', en: 'Business Intelligence Analyst', jp: 'BIアナリスト' }, query: 'Business Intelligence', category: 'Data Science' },
  { label: { vi: 'Trình thiết kế UI/UX (Designer)', en: 'UI/UX Designer', jp: 'UI/UXデザイナー' }, query: 'UI/UX Design', category: 'Software Engineering' },
  { label: { vi: 'Kỹ sư học máy (Machine Learning)', en: 'Machine Learning Engineer', jp: '機械学習エンジニア' }, query: 'Machine Learning', category: 'AI & Machine Learning' },
  { label: { vi: 'Kỹ sư phần mềm Full-Stack', en: 'Full-Stack Software Engineer', jp: 'フルスタックエンジニア' }, query: 'Fullstack', category: 'Software Engineering' },
  { label: { vi: 'Kỹ sư điện toán đám mây (Cloud)', en: 'Cloud Computing Engineer', jp: 'クラウドエンジニア' }, query: 'Cloud Computing', category: 'Software Engineering' },
];

// Cột 2: Khám phá danh mục (Explore Categories)
const CATEGORIES_DATA = [
  { label: { vi: 'Trí tuệ nhân tạo (AI & Agents)', en: 'Artificial Intelligence (AI & Agents)', jp: '人工知能 (AI & エージェント)' }, category: 'AI & Machine Learning', query: 'AI' },
  { label: { vi: 'Khoa học dữ liệu (Data Science)', en: 'Data Science', jp: 'データサイエンス' }, category: 'Data Science', query: 'Data' },
  { label: { vi: 'An ninh mạng & Mật mã PQC', en: 'Cybersecurity & Post-Quantum Cryptography', jp: 'サイバーセキュリティ & 耐量子暗号' }, category: 'Cybersecurity', query: 'Post-Quantum' },
  { label: { vi: 'Kỹ thuật phần mềm (Software)', en: 'Software Engineering', jp: 'ソフトウェア工学' }, category: 'Software Engineering', query: 'Software' },
  { label: { vi: 'Khoa học máy tính & Thuật toán', en: 'Computer Science & Algorithms', jp: 'コンピュータサイエンス & アルゴリズム' }, category: 'Software Engineering', query: 'Computer Science' },
  { label: { vi: 'Media & Streaming đa phương tiện', en: 'Media & Multimedia Streaming', jp: 'メディア & マルチメディア配信' }, category: 'Media & Streaming', query: 'Streaming' },
  { label: { vi: 'Kinh doanh & Quản trị Công nghệ', en: 'Business & Tech Management', jp: 'ビジネス & テックマネジメント' }, category: 'Software Engineering', query: 'Business' },
  { label: { vi: 'Phát triển năng lực cá nhân', en: 'Personal Development', jp: '自己啓発・スキルアップ' }, category: 'Tất Cả', query: 'Skills' },
];

// Cột 3: Nhận Chứng chỉ Chuyên môn & Bằng trực tuyến
const CERTIFICATES_DATA = [
  { label: { vi: 'Chứng chỉ Kinh doanh & Quản trị', en: 'Business & Management Certificates', jp: 'ビジネス・マネジメント認定証' }, query: 'Chứng chỉ Kinh doanh' },
  { label: { vi: 'Chứng chỉ Khoa học máy tính', en: 'Computer Science Certificates', jp: 'コンピュータサイエンス認定証' }, query: 'Chứng chỉ Khoa học máy tính' },
  { label: { vi: 'Chứng chỉ Khoa học dữ liệu', en: 'Data Science Certificates', jp: 'データサイエンス認定証' }, query: 'Chứng chỉ Dữ liệu' },
  { label: { vi: 'Chứng chỉ CNTT & Cloud Computing', en: 'IT & Cloud Computing Certificates', jp: 'IT・クラウド認定証' }, query: 'Chứng chỉ Cloud' },
  { label: { vi: 'Chứng chỉ hoàn thành khóa học', en: 'Course completion certificate', jp: '修了証' }, query: 'PQC Dilithium', path: '/my-courses' },
];

const DEGREES_DATA = [
  { label: { vi: 'Bằng Cử nhân Đại học (Bachelor)', en: "Bachelor's Degrees", jp: '学士号 (Bachelor)' }, path: '/degrees' },
  { label: { vi: 'Bằng Thạc sĩ Chuyên ngành (Master)', en: "Master's Degrees", jp: '修士号 (Master)' }, path: '/degrees' },
  { label: { vi: 'Chương trình Tuyển sinh theo Năng lực', en: 'Performance-Based Admissions', jp: '実力評価型入学プログラム' }, path: '/degrees' },
];

// Cột 4: Kỹ năng thịnh hành & Chuẩn bị thi
const TRENDING_SKILLS_DATA = [
  { label: { vi: 'Python & Lập trình AI', en: 'Python & AI Programming', jp: 'Python & AIプログラミング' }, query: 'Python' },
  { label: { vi: 'Trí tuệ nhân tạo (Generative AI)', en: 'Generative AI', jp: '生成AI (Generative AI)' }, query: 'Generative AI' },
  { label: { vi: 'Excel & Phân tích trang tính', en: 'Excel & Spreadsheet Analytics', jp: 'Excel・スプレッドシート分析' }, query: 'Excel' },
  { label: { vi: 'Học máy (Machine Learning)', en: 'Machine Learning', jp: '機械学習 (Machine Learning)' }, query: 'Machine Learning' },
  { label: { vi: 'SQL & Quản trị cơ sở dữ liệu', en: 'SQL & Database Management', jp: 'SQL・データベース管理' }, query: 'SQL' },
  { label: { vi: 'Quản lý dự án Agile / Scrum', en: 'Agile & Scrum Project Management', jp: 'アジャイル・スクラムプロジェクト管理' }, query: 'Agile' },
  { label: { vi: 'Power BI & Trực quan hóa dữ liệu', en: 'Power BI & Data Visualization', jp: 'Power BI・データ可視化' }, query: 'Power BI' },
  { label: { vi: 'Tiếp thị số (Digital Marketing)', en: 'Digital Marketing', jp: 'デジタルマーケティング' }, query: 'Marketing' },
];

const EXAM_PREP_DATA = [
  { label: { vi: 'Luyện thi Chứng chỉ NexaLearn', en: 'Course assessments', jp: 'コースの確認テスト' }, path: '/my-courses' },
  { label: { vi: 'Luyện thi Google Cloud Professional', en: 'Google Cloud Professional Prep', jp: 'Google Cloud 認定試験対策' }, query: 'Google Cloud' },
  { label: { vi: 'Luyện thi AWS Solutions Architect', en: 'AWS Solutions Architect Prep', jp: 'AWS ソリューションアーキテクト対策' }, query: 'AWS' },
];

// =========================================================================
// 2. MAIN COMPONENT: NexaLearnMegaMenu
// =========================================================================
export default function NexaLearnMegaMenu() {
  const { t, localize } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const { setSelectedCategory, setSearchQuery, setActiveTab } = useAppStore();
  const storeCourses = useAgentStore((s) => s.courses) || [];
  const [liveMenuCategories, setLiveMenuCategories] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    coursesApi
      .getCourses({ limit: 200 })
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        const map = new Map();
        for (const c of list) {
          const cat = String(c?.category || '').trim();
          if (!cat) continue;
          const k = cat.toLowerCase();
          const prev = map.get(k);
          if (prev) prev.count += 1;
          else map.set(k, { name: cat, count: 1 });
        }
        const sorted = Array.from(map.values()).sort(
          (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi')
        );
        if (sorted.length > 0) setLiveMenuCategories(sorted);
      })
      .catch(() => { });
  }, [isOpen]);

  const dynamicCategoryItems = useMemo(() => {
    const map = new Map();
    for (const item of liveMenuCategories) {
      map.set(item.name.toLowerCase(), item);
    }
    for (const c of storeCourses) {
      const cat = String(c?.category || '').trim();
      if (!cat) continue;
      const k = cat.toLowerCase();
      if (!map.has(k)) map.set(k, { name: cat, count: 1 });
    }
    const list = Array.from(map.values());
    if (list.length > 0) {
      return list.map((item) => ({
        label: item.name,
        category: item.name,
        query: '',
        count: item.count,
      }));
    }
    return CATEGORIES_DATA;
  }, [liveMenuCategories, storeCourses]);

  // Dynamic Viewport-Clamped Positioning State for Seamless Resize
  const [dropdownStyle, setDropdownStyle] = useState({
    position: 'fixed',
    top: 64,
    left: 16,
    width: 'auto',
    maxWidth: 'calc(100vw - 32px)',
    maxHeight: 'calc(100vh - 80px)',
  });

  const updatePosition = useCallback(() => {
    if (!menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Mobile / Tablet (< 768px): fixed centered sheet with comfortable 12px margin
    if (vw < 768) {
      const topOffset = Math.max(56, Math.min(rect.bottom + 8, vh - 200));
      setDropdownStyle({
        position: 'fixed',
        top: `${topOffset}px`,
        left: '12px',
        right: '12px',
        width: 'auto',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: `${Math.max(280, vh - topOffset - 16)}px`,
      });
    } else {
      // Desktop: Ideal width 920px, but bounded cleanly by viewport
      const targetWidth = Math.min(940, vw - 32);
      // Align with trigger button's left, but clamp so it NEVER overflows the right edge
      const maxLeft = vw - targetWidth - 16;
      const computedLeft = Math.max(16, Math.min(rect.left, maxLeft));
      const topOffset = rect.bottom + 8;

      setDropdownStyle({
        position: 'fixed',
        top: `${topOffset}px`,
        left: `${computedLeft}px`,
        right: 'auto',
        width: `${targetWidth}px`,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: `${Math.max(340, vh - topOffset - 24)}px`,
      });
    }
  }, []);

  // Recalculate on open, window resize, or scroll
  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleResize = () => updatePosition();
    const handleScroll = () => updatePosition();

    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen, updatePosition]);

  // Xử lý Click Outside & Phím ESC để đóng Dropdown an toàn
  useEffect(() => {
    const handleClickOutside = (event) => {
      const clickedMenuTrigger = menuRef.current && menuRef.current.contains(event.target);
      const clickedDropdown = dropdownRef.current && dropdownRef.current.contains(event.target);

      if (!clickedMenuTrigger && !clickedDropdown) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Điều hướng và lọc dữ liệu tương ứng khi bấm vào mục
  const handleItemClick = (item) => {
    if (setActiveTab) setActiveTab('courses');
    setIsOpen(false);

    if (item.path) {
      navigate(item.path);
      return;
    }

    if (item.category) {
      setSelectedCategory(item.category);
    }
    if (item.query) {
      setSearchQuery(item.query);
    } else if (item.category && !item.query) {
      setSearchQuery('');
    }

    navigate('/catalog');

    // Tự động cuộn trang mượt mà xuống danh sách khóa học (tính toán trừ hao sticky header)
    setTimeout(() => {
      const el = document.getElementById('courses-grid');
      if (el) {
        const yOffset = -90;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 460, behavior: 'smooth' });
      }
    }, 150);
  };

  const handleViewAll = (category = 'Tất Cả') => {
    if (setActiveTab) setActiveTab('courses');
    setIsOpen(false);
    setSelectedCategory(category);
    setSearchQuery('');
    navigate('/catalog');
    setTimeout(() => {
      const el = document.getElementById('courses-grid');
      if (el) {
        const yOffset = -90;
        const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 460, behavior: 'smooth' });
      }
    }, 150);
  };

  return (
    <div className="relative inline-block" ref={menuRef}>
      {/* Mega Menu Trigger Button - Hoạt động linh hoạt trên mọi kích thước màn hình */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition shadow-xs cursor-pointer select-none border whitespace-nowrap shrink-0 ${isOpen
            ? 'bg-[#FF6A00] text-white border-[#FF6A00] shadow-md shadow-[#FF6A00]/25'
            : 'bg-blue-50/70 hover:bg-blue-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#FF6A00] dark:text-blue-400 border-blue-200/80 dark:border-slate-700'
          }`}
        aria-expanded={isOpen}
        aria-haspopup="true"
        title="Bấm để xem danh mục khóa học, vai trò nghề nghiệp và kỹ năng"
      >
        <Compass className={`w-4 h-4 shrink-0 ${isOpen ? 'text-white' : 'text-[#FF6A00] dark:text-blue-400'}`} />
        <span className="inline-block whitespace-nowrap">{t('explore')}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180' : 'rotate-0'
            }`}
        />
      </button>

      {/* 4-Column Dropdown Container - Fluid Positioning & Viewport Clamping */}
      {isOpen && (
        <div
          ref={dropdownRef}
          style={dropdownStyle}
          className="z-50 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-7 overflow-y-auto custom-scrollbar animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Header Mobile Bar for Quick Close */}
          <div className="flex md:hidden items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#FF6A00]" /> Danh Mục Khám Phá
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Đóng menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6 text-left">
            {/* =============================================================== */}
            {/* CỘT 1: KHÁM PHÁ VAI TRÒ NGHỀ NGHIỆP                             */}
            {/* =============================================================== */}
            <div className="space-y-3 border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800/80 pb-4 md:pb-0 md:pr-4 lg:pr-5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                <Briefcase className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                <span>{t('exploreRoles', 'Khám phá vai trò')}</span>
              </div>

              <ul className="space-y-1">
                {ROLES_DATA.map((role, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => handleItemClick(role)}
                      className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-1 cursor-pointer block truncate"
                      title={localize(role.label)}
                    >
                      {localize(role.label)}
                    </button>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleViewAll('Tất Cả')}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline cursor-pointer group"
                >
                  <span>{t('viewAllRoles', 'Xem tất cả vai trò')}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

            {/* =============================================================== */}
            {/* CỘT 2: KHÁM PHÁ DANH MỤC LĨNH VỰC                               */}
            {/* =============================================================== */}
            <div className="space-y-3 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800/80 pb-4 lg:pb-0 lg:pr-4 lg:pr-5">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                <BookOpen className="w-4 h-4 text-[#FF6A00] dark:text-blue-400" />
                <span>{t('exploreCategories', 'Khám phá danh mục')}</span>
              </div>

              <ul className="space-y-1">
                {dynamicCategoryItems.map((cat, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => handleItemClick(cat)}
                      className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-1 cursor-pointer flex items-center justify-between gap-2"
                      title={typeof cat.label === 'string' ? cat.label : localize(cat.label)}
                    >
                      <span className="truncate">{typeof cat.label === 'string' ? cat.label : localize(cat.label)}</span>
                      {typeof cat.count === 'number' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {cat.count}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleViewAll('Tất Cả')}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline cursor-pointer group"
                >
                  <span>{t('viewAllCategories', 'Xem tất cả danh mục')}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

            {/* =============================================================== */}
            {/* CỘT 3: CHỨNG CHỈ CHUYÊN MÔN & BẰNG TRỰC TUYẾN                   */}
            {/* =============================================================== */}
            <div className="space-y-4 border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800/80 pb-4 md:pb-0 md:pr-4 lg:pr-5">
              {/* Tiểu mục 1: Nhận Chứng chỉ Chuyên môn */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <Award className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>{t('professionalCertificates', 'Chứng chỉ Chuyên môn')}</span>
                </div>
                <ul className="space-y-1">
                  {CERTIFICATES_DATA.map((cert, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(cert)}
                        className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-0.5 cursor-pointer block truncate"
                        title={localize(cert.label)}
                      >
                        {localize(cert.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tiểu mục 2: Nhận bằng trực tuyến */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('onlineDegrees', 'Bằng trực tuyến')}</span>
                </div>
                <ul className="space-y-1">
                  {DEGREES_DATA.map((deg, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(deg)}
                        className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-0.5 cursor-pointer block truncate"
                        title={localize(deg.label)}
                      >
                        {localize(deg.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* =============================================================== */}
            {/* CỘT 4: KỸ NĂNG THỊNH HÀNH & CHUẨN BỊ THI                        */}
            {/* =============================================================== */}
            <div className="space-y-4">
              {/* Tiểu mục 1: Kỹ năng thịnh hành */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <TrendingUp className="w-4 h-4 text-amber-500" />
                  <span>{t('trendingSkills', 'Kỹ năng thịnh hành')}</span>
                </div>
                <ul className="space-y-1">
                  {TRENDING_SKILLS_DATA.map((skill, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(skill)}
                        className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-0.5 cursor-pointer block truncate"
                        title={localize(skill.label)}
                      >
                        {localize(skill.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tiểu mục 2: Chuẩn bị thi chứng chỉ */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>{t('examPreparation', 'Chuẩn bị bài thi chứng chỉ')}</span>
                </div>
                <ul className="space-y-1">
                  {EXAM_PREP_DATA.map((exam, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(exam)}
                        className="w-full text-left text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#FF6A00] dark:hover:text-blue-400 hover:translate-x-1 transition-all py-0.5 cursor-pointer block truncate"
                        title={localize(exam.label)}
                      >
                        {localize(exam.label)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Mega Menu Footer Banner */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="line-clamp-1">Tìm khóa học và xem điều kiện hoàn thành trong giáo trình.</span>
            </div>
            <button
              type="button"
              onClick={() => handleViewAll('Tất Cả')}
              className="text-[#FF6A00] dark:text-blue-400 font-bold hover:underline cursor-pointer shrink-0"
            >
              Duyệt Toàn Bộ Danh Mục →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
