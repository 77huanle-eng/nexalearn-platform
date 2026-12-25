import React, { useState, useMemo } from 'react';
import {
  Search,
  X,
  CheckCircle2,
  Circle,
  Code2,
  ChevronRight,
  PlusCircle,
  Layers,
  Shuffle,
  Flame,
  Sparkles,
  Clock,
  Cpu,
  TrendingUp,
  ChevronLeft,
} from 'lucide-react';

// Default tag taxonomy if not passed via props
const DEFAULT_TAGS = [
  { name: 'TẤT CẢ', count: 50 },
  { name: 'QUY HOẠCH ĐỘNG', count: 18 },
  { name: 'CẤU TRÚC DỮ LIỆU', count: 14 },
  { name: 'ĐỒ THỊ', count: 12 },
  { name: 'THAM LAM', count: 10 },
  { name: 'HAI CON TRỎ', count: 8 },
  { name: 'TOÁN HỌC', count: 7 },
  { name: 'LẬP TRÌNH CÁ NHÂN THẮNG', count: 9 },
  { name: 'CỬA SỔ TRƯỢT', count: 6 },
  { name: 'TÌM KIẾM NHỊ PHÂN', count: 11 },
];

/**
 * ProblemBankView Component - NexaLearn V9
 * Phân hệ Kho bài tập thuật toán (Online Judge Problem Bank)
 * Thiết kế Full-Width hiện đại theo chuẩn LeetCode / Codeforces.
 */
export default function ProblemBankView({
  problems = [],
  onSelectProblem = () => { },
  onContributeProblem = () => { },
  solvedProblemCodes = [],
  userStats = {
    xp: 1250,
    streak: 12,
  },
}) {
  // Filters & Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState('ALL'); // 'ALL' | 'Dễ' | 'Trung bình' | 'Khó'
  const [selectedStatus, setSelectedStatus] = useState('ALL'); // 'ALL' | 'SOLVED' | 'TODO'
  const [selectedTag, setSelectedTag] = useState('TẤT CẢ');
  const [sortBy, setSortBy] = useState('DEFAULT'); // 'DEFAULT' | 'AC_DESC' | 'AC_ASC' | 'DIFF_ASC' | 'DIFF_DESC'
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Set of solved codes for O(1) lookup
  const solvedSet = useMemo(() => {
    return new Set(solvedProblemCodes.map((c) => String(c).toUpperCase().trim()));
  }, [solvedProblemCodes]);

  // Overall Statistics Calculation
  const stats = useMemo(() => {
    const total = problems.length;
    const solved = problems.filter((p) => solvedSet.has(String(p.code || p.id).toUpperCase().trim())).length;
    const totalAc = problems.reduce((acc, p) => acc + (p.acCount || 0), 0);
    const totalSubs = problems.reduce((acc, p) => acc + (p.totalSubmissions || 1), 0);
    const acRate = totalSubs > 0 ? Math.round((totalAc / totalSubs) * 100) : 0;

    // Difficulty breakdown
    const easyCount = problems.filter((p) => p.difficulty === 'Dễ' || p.difficulty === 'Easy').length;
    const medCount = problems.filter((p) => p.difficulty === 'Trung bình' || p.difficulty === 'Medium').length;
    const hardCount = problems.filter((p) => p.difficulty === 'Khó' || p.difficulty === 'Hard').length;

    const easySolved = problems.filter(
      (p) => (p.difficulty === 'Dễ' || p.difficulty === 'Easy') && solvedSet.has(String(p.code || p.id).toUpperCase().trim())
    ).length;
    const medSolved = problems.filter(
      (p) => (p.difficulty === 'Trung bình' || p.difficulty === 'Medium') && solvedSet.has(String(p.code || p.id).toUpperCase().trim())
    ).length;
    const hardSolved = problems.filter(
      (p) => (p.difficulty === 'Khó' || p.difficulty === 'Hard') && solvedSet.has(String(p.code || p.id).toUpperCase().trim())
    ).length;

    return {
      total,
      solved,
      acRate,
      easyCount,
      medCount,
      hardCount,
      easySolved,
      medSolved,
      hardSolved,
    };
  }, [problems, solvedSet]);

  // Dynamic tags with actual counts (deduplicated per problem so total topics align with problem count)
  const tagList = useMemo(() => {
    const counts = {};
    problems.forEach((p) => {
      const uniqueTopics = new Set();
      if (Array.isArray(p.tags)) {
        p.tags.forEach((t) => {
          if (t) uniqueTopics.add(t);
        });
      }
      if (p.category && uniqueTopics.size === 0) {
        uniqueTopics.add(p.category);
      }
      uniqueTopics.forEach((topic) => {
        counts[topic] = (counts[topic] || 0) + 1;
      });
    });

    const dynamic = [
      { name: 'TẤT CẢ', count: problems.length },
      ...Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 9)
        .map(([name, count]) => ({ name, count })),
    ];

    return dynamic.length > 1 ? dynamic : DEFAULT_TAGS;
  }, [problems]);

  // Filtered and Sorted Problems
  const filteredProblems = useMemo(() => {
    let result = problems.filter((p) => {
      const pCode = String(p.code || p.id || '').toUpperCase();
      const pTitle = String(p.title || '').toLowerCase();
      const pCat = String(p.category || '').toLowerCase();
      const q = searchQuery.toLowerCase().trim();

      // 1. Text Search (Matches Code, Title, Category, or Tags)
      const matchSearch =
        !q ||
        pCode.includes(q.toUpperCase()) ||
        pTitle.includes(q) ||
        pCat.includes(q) ||
        (Array.isArray(p.tags) && p.tags.some((t) => t.toLowerCase().includes(q)));

      // 2. Difficulty Filter
      const matchDifficulty =
        selectedDifficulty === 'ALL' ||
        p.difficulty === selectedDifficulty ||
        (selectedDifficulty === 'Dễ' && p.difficulty === 'Easy') ||
        (selectedDifficulty === 'Trung bình' && p.difficulty === 'Medium') ||
        (selectedDifficulty === 'Khó' && p.difficulty === 'Hard');

      // 3. Status Filter (Solved vs Todo)
      const isSolved = solvedSet.has(pCode);
      const matchStatus =
        selectedStatus === 'ALL' ||
        (selectedStatus === 'SOLVED' && isSolved) ||
        (selectedStatus === 'TODO' && !isSolved);

      // 4. Tag Filter
      const matchTag =
        selectedTag === 'TẤT CẢ' ||
        (Array.isArray(p.tags) && p.tags.includes(selectedTag)) ||
        p.category === selectedTag;

      return matchSearch && matchDifficulty && matchStatus && matchTag;
    });

    // Sorting
    result.sort((a, b) => {
      const acRateA = a.totalSubmissions ? a.acCount / a.totalSubmissions : 0;
      const acRateB = b.totalSubmissions ? b.acCount / b.totalSubmissions : 0;

      const diffRank = (diff) => {
        if (diff === 'Dễ' || diff === 'Easy') return 1;
        if (diff === 'Trung bình' || diff === 'Medium') return 2;
        if (diff === 'Khó' || diff === 'Hard') return 3;
        return 2;
      };

      switch (sortBy) {
        case 'AC_DESC':
          return acRateB - acRateA;
        case 'AC_ASC':
          return acRateA - acRateB;
        case 'DIFF_ASC':
          return diffRank(a.difficulty) - diffRank(b.difficulty);
        case 'DIFF_DESC':
          return diffRank(b.difficulty) - diffRank(a.difficulty);
        default:
          return String(a.code || a.id).localeCompare(String(b.code || b.id), undefined, { numeric: true });
      }
    });

    return result;
  }, [problems, searchQuery, selectedDifficulty, selectedStatus, selectedTag, sortBy, solvedSet]);

  // Pagination logic
  const totalPages = Math.max(1, Math.ceil(filteredProblems.length / itemsPerPage));
  const paginatedProblems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredProblems.slice(start, start + itemsPerPage);
  }, [filteredProblems, currentPage]);

  // Handler for Random Problem
  const handleRandomProblem = () => {
    if (problems.length === 0) return;
    const randomIndex = Math.floor(Math.random() * problems.length);
    const chosen = problems[randomIndex];
    onSelectProblem(chosen);
  };

  // Helper for Difficulty Badges
  const renderDifficultyBadge = (difficulty) => {
    const isEasy = difficulty === 'Dễ' || difficulty === 'Easy';
    const isHard = difficulty === 'Khó' || difficulty === 'Hard';

    if (isEasy) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shadow-2xs">
          Dễ
        </span>
      );
    }
    if (isHard) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 shadow-2xs">
          Khó
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 shadow-2xs">
        Trung bình
      </span>
    );
  };

  return (
    <div className="w-full space-y-6 animate-fadeIn">
      {/* =========================================================================
          1. HEADER BANNER: WELCOME, STATS & QUICK ACTIONS (LeetCode / Codeforces)
      ========================================================================= */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-[#1e130c] text-white p-6 sm:p-8 shadow-xl border border-orange-500/20">
        {/* Ambient Glow Effects */}
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-96 h-96 bg-[#F97316]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-10 w-64 h-64 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          {/* Left: Title & Subtitle */}
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
              NexaLearn Online Judge &bull; Micro-VM Sandbox 2026
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Kho Bài Tập <span className="text-[#F97316]">Thuật Toán & Giải Đấu</span>
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Luyện tập các bài toán kinh điển từ ICPC, Olympic Tin học và phỏng vấn Big Tech với hệ thống chấm mã tự động đa luồng.
            </p>
          </div>

          {/* Right: Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={handleRandomProblem}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-bold text-xs backdrop-blur-md border border-white/10 transition shadow-sm cursor-pointer"
              title="Mở ngẫu nhiên một bài tập để bắt đầu luyện tập ngay"
            >
              <Shuffle className="w-4 h-4 text-[#F97316]" />
              <span>Bài ngẫu nhiên</span>
            </button>

            <button
              type="button"
              onClick={onContributeProblem}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#F97316] hover:bg-[#EA580C] active:scale-95 text-white font-extrabold text-xs shadow-lg shadow-orange-500/25 transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Đóng góp bài tập</span>
            </button>
          </div>
        </div>

        {/* Bottom Banner Stats Cards Grid */}
        <div className="relative z-10 grid grid-cols-4 gap-1.5 sm:gap-4 mt-4 sm:mt-6 pt-3 sm:pt-6 border-t border-white/10">
          {/* Stat 1: Total Problems */}
          <div className="p-2 sm:p-3.5 rounded-xl sm:rounded-2xl bg-black/30 backdrop-blur-md border border-white/5 flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-orange-500/20 text-[#F97316] flex items-center justify-center shrink-0">
              <Code2 className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="text-xs sm:text-xl font-black">{stats.total}</div>
              <div className="text-[9px] sm:text-[11px] text-white/70 font-medium truncate">Tổng bài</div>
            </div>
          </div>

          {/* Stat 2: Solved Problems */}
          <div className="p-2 sm:p-3.5 rounded-xl sm:rounded-2xl bg-black/30 backdrop-blur-md border border-white/5 flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="text-xs sm:text-xl font-black text-emerald-400">
                {stats.solved}{' '}
                <span className="text-[10px] sm:text-xs text-white/60 font-normal">/{stats.total}</span>
              </div>
              <div className="text-[9px] sm:text-[11px] text-white/70 font-medium truncate">Đã giải</div>
            </div>
          </div>

          {/* Stat 3: AC Acceptance Rate */}
          <div className="p-2 sm:p-3.5 rounded-xl sm:rounded-2xl bg-black/30 backdrop-blur-md border border-white/5 flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="text-xs sm:text-xl font-black">{stats.acRate}%</div>
              <div className="text-[9px] sm:text-[11px] text-white/70 font-medium truncate">Tỷ lệ AC</div>
            </div>
          </div>

          {/* Stat 4: XP Rewards & Streak */}
          <div className="p-2 sm:p-3.5 rounded-xl sm:rounded-2xl bg-black/30 backdrop-blur-md border border-white/5 flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <Flame className="w-3.5 h-3.5 sm:w-5 sm:h-5 fill-amber-400" />
            </div>
            <div>
              <div className="text-xs sm:text-xl font-black text-amber-300">
                {userStats.xp}
              </div>
              <div className="text-[9px] sm:text-[11px] text-white/70 font-medium truncate">
                {userStats.streak}d streak
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          2. SEARCH, QUICK FILTER TABS & ADVANCED TOOLBAR
      ========================================================================= */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
        {/* Row 1: Search Input & Difficulty / Status Quick Tabs */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Input Box */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm theo tên bài, mã bài (VD: P2053, NL-101) hoặc chuyên đề..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500 transition shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filter: Difficulty Buttons */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shrink-0 overflow-x-auto custom-scrollbar">
            {['ALL', 'Dễ', 'Trung bình', 'Khó'].map((diff) => {
              const isActive = selectedDifficulty === diff;
              const label = diff === 'ALL' ? 'Tất cả' : diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    setSelectedDifficulty(diff);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all duration-150 cursor-pointer whitespace-nowrap active:scale-95 ${isActive
                      ? 'bg-[#F97316] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-700/50'
                    }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Quick Filter: Status & Sort */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Status Select */}
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="SOLVED">Đã giải (AC)</option>
              <option value="TODO">Chưa giải</option>
            </select>

            {/* Sort Select */}
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="DEFAULT">Sắp xếp: Mã bài</option>
              <option value="AC_DESC">Tỷ lệ AC (Cao → Thấp)</option>
              <option value="AC_ASC">Tỷ lệ AC (Thấp → Cao)</option>
              <option value="DIFF_ASC">Độ khó (Dễ → Khó)</option>
              <option value="DIFF_DESC">Độ khó (Khó → Dễ)</option>
            </select>
          </div>
        </div>

        {/* Row 2: Tag Cloud Pills (Full-Width, Wrap on Desktop, Horizontal Scroll on Mobile) */}
        <div className="pt-2 sm:pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 overflow-x-auto sm:flex-wrap no-scrollbar pb-1 sm:pb-0">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1 hidden sm:inline-flex items-center gap-1 shrink-0">
            <Layers className="w-3.5 h-3.5 text-[#F97316]" /> Chuyên đề:
          </span>
          {tagList.map((tag) => {
            const isSelected = selectedTag === tag.name;
            return (
              <button
                key={tag.name}
                type="button"
                onClick={() => {
                  setSelectedTag(tag.name);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 flex items-center gap-1.5 border cursor-pointer active:scale-95 ${isSelected
                    ? 'bg-[#F97316] text-white border-[#F97316] shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-orange-50 dark:hover:bg-orange-950/30 text-slate-700 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 border-slate-200/80 dark:border-slate-700/60'
                  }`}
              >
                <span>{tag.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isSelected
                      ? 'bg-orange-800 text-orange-100'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                >
                  {tag.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Filter Indicators Bar */}
      {(selectedTag !== 'TẤT CẢ' ||
        selectedDifficulty !== 'ALL' ||
        selectedStatus !== 'ALL' ||
        searchQuery) && (
          <div className="flex items-center justify-between text-xs px-2 text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>
                Tìm thấy: <strong className="text-slate-900 dark:text-white font-extrabold">{filteredProblems.length}</strong> bài tập phù hợp
              </span>
              {selectedTag !== 'TẤT CẢ' && (
                <span className="px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/50 text-[#F97316] font-bold">
                  Tag: {selectedTag}
                </span>
              )}
              {selectedDifficulty !== 'ALL' && (
                <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                  Độ khó: {selectedDifficulty}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedDifficulty('ALL');
                setSelectedStatus('ALL');
                setSelectedTag('TẤT CẢ');
                setSortBy('DEFAULT');
                setCurrentPage(1);
              }}
              className="text-xs text-orange-600 dark:text-orange-400 hover:underline font-bold cursor-pointer"
            >
              Xóa toàn bộ bộ lọc
            </button>
          </div>
        )}

      {/* =========================================================================
          3. PROBLEM LIST (TABLE FORMAT ON DESKTOP, MODERN CARD ON MOBILE)
      ========================================================================= */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Table Column Headers (Desktop) */}
        <div className="hidden lg:grid grid-cols-12 gap-4 px-6 py-3.5 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <div className="col-span-1 text-center">TRẠNG THÁI</div>
          <div className="col-span-2">MÃ BÀI</div>
          <div className="col-span-4">TÊN BÀI TẬP & CHUYÊN ĐỀ</div>
          <div className="col-span-2 text-center">ĐỘ KHÓ</div>
          <div className="col-span-2 text-right">TỶ LỆ CHẤP NHẬN</div>
          <div className="col-span-1 text-center">HÀNH ĐỘNG</div>
        </div>

        {/* Problem Rows */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {paginatedProblems.length > 0 ? (
            paginatedProblems.map((prob) => {
              const code = String(prob.code || prob.id || '');
              const isSolved = solvedSet.has(code.toUpperCase());
              const percent = prob.totalSubmissions
                ? Math.round((prob.acCount / prob.totalSubmissions) * 100)
                : 50;

              return (
                <div
                  key={code}
                  onClick={() => onSelectProblem(prob)}
                  className="p-3 sm:p-4 sm:px-6 hover:bg-orange-50/30 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group flex flex-col lg:grid lg:grid-cols-12 lg:items-center gap-2 sm:gap-3 lg:gap-4"
                >
                  {/* 1. Status Column */}
                  <div className="lg:col-span-1 flex items-center justify-between lg:justify-center">
                    <div className="flex items-center gap-2">
                      {isSolved ? (
                        <div
                          className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs"
                          title="Bạn đã hoàn thành chính xác bài tập này (Accepted)"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                      ) : (
                        <div
                          className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0"
                          title="Chưa giải bài này"
                        >
                          <Circle className="w-3.5 h-3.5 stroke-[2.5]" />
                        </div>
                      )}
                      <span className="lg:hidden text-xs font-bold text-slate-500">
                        {isSolved ? 'Đã giải' : 'Chưa giải'}
                      </span>
                    </div>

                    {/* Mobile Only: Difficulty badge on right */}
                    <div className="lg:hidden">
                      {renderDifficultyBadge(prob.difficulty)}
                    </div>
                  </div>

                  {/* 2. Code Badge */}
                  <div className="lg:col-span-2 flex items-center gap-2">
                    <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 group-hover:border-[#F97316] group-hover:text-[#F97316] transition shadow-2xs">
                      {code}
                    </span>
                  </div>

                  {/* 3. Title, Category & Tags */}
                  <div className="lg:col-span-4 space-y-1.5">
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 group-hover:text-[#F97316] transition line-clamp-1">
                      {prob.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {prob.category && (
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                          {prob.category}
                        </span>
                      )}
                      {prob.timeLimit && (
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" /> {prob.timeLimit}
                        </span>
                      )}
                      {prob.memoryLimit && (
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 hidden sm:inline-flex">
                          <Cpu className="w-3 h-3 text-slate-400" /> {prob.memoryLimit}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 4. Difficulty Badge (Desktop) */}
                  <div className="hidden lg:flex lg:col-span-2 items-center justify-center">
                    {renderDifficultyBadge(prob.difficulty)}
                  </div>

                  {/* 5. Acceptance Rate & Mini Progress Bar */}
                  <div className="lg:col-span-2 flex flex-col items-start lg:items-end justify-center">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
                      <span>{percent}%</span>
                      <span className="text-[10px] text-slate-400 font-sans font-normal">
                        ({prob.acCount || 0}/{prob.totalSubmissions || 0})
                      </span>
                    </div>
                    <div className="w-full lg:w-28 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(5, percent))}%` }}
                      />
                    </div>
                  </div>

                  {/* 6. Action Button: Vào Workspace IDE */}
                  <div className="lg:col-span-1 flex items-center justify-end lg:justify-center pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectProblem(prob);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#F97316] dark:hover:bg-[#F97316] text-slate-700 dark:text-slate-200 hover:text-white dark:hover:text-white font-extrabold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-xs group-hover:bg-[#F97316] group-hover:text-white"
                      title="Vào Workspace IDE làm bài"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Giải bài</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            /* Empty State */
            <div className="p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/40 text-[#F97316] flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-200">
                Không tìm thấy bài tập nào
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Không có bài toán nào khớp với từ khóa tìm kiếm hoặc các tiêu chí bộ lọc đã chọn.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedDifficulty('ALL');
                  setSelectedStatus('ALL');
                  setSelectedTag('TẤT CẢ');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <span>Xóa bộ lọc để xem tất cả</span>
              </button>
            </div>
          )}
        </div>

        {/* =========================================================================
            4. PAGINATION FOOTER
        ========================================================================= */}
        {filteredProblems.length > itemsPerPage && (
          <div className="p-4 sm:px-6 bg-slate-50/60 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-semibold">
              Hiển thị{' '}
              <strong className="text-slate-800 dark:text-white">
                {(currentPage - 1) * itemsPerPage + 1} -{' '}
                {Math.min(currentPage * itemsPerPage, filteredProblems.length)}
              </strong>{' '}
              trên tổng số <strong>{filteredProblems.length}</strong> bài tập
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`w-8 h-8 rounded-lg font-bold text-xs transition cursor-pointer ${currentPage === page
                      ? 'bg-[#F97316] text-white shadow-xs'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

