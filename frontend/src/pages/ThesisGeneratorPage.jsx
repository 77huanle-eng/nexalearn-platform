import React, { useState, useEffect } from 'react';
import { thesisApi } from '../api/endpoints';
import { downloadBlob, parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import {
  Sparkles,
  BookOpen,
  Download,
  GraduationCap,
  Search,
  ExternalLink,
  Loader2,
} from 'lucide-react';

export default function ThesisGeneratorPage() {
  const { addToast } = useAppStore();

  const [topic, setTopic] = useState('Nghiên Cứu và Hiện Thực Hệ Thống AI Agent Tự Hành Điều Phối Đa Bước');
  const [field, setField] = useState('Trí Tuệ Nhân Tạo & Kỹ Thuật Phần Mềm');

  // IEEE Paper Search State
  const [searchQuery, setSearchQuery] = useState('AI Agent LangGraph');
  const [searchingPapers, setSearchingPapers] = useState(false);
  const [papers, setPapers] = useState([]);
  const [paperError, setPaperError] = useState(null);

  // Outline Generation State
  const [isGeneratingOutline, setIsGeneratingOutline] = useState(false);
  const [outlineError, setOutlineError] = useState(null);
  const [outline, setOutline] = useState({ chapters: [] });

  // Chapter Writer State
  const [selectedChapter, setSelectedChapter] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [isWritingChapter, setIsWritingChapter] = useState(false);
  const [writeSeconds, setWriteSeconds] = useState(0);
  const [writeError, setWriteError] = useState(null);
  const [chapterContent, setChapterContent] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    let interval = null;
    if (isWritingChapter) {
      setWriteSeconds(0);
      interval = setInterval(() => {
        setWriteSeconds((s) => s + 1);
      }, 1000);
    } else {
      setWriteSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isWritingChapter]);

  useEffect(() => {
    fetchInitialPapers();
  }, []);

  const fetchInitialPapers = async () => {
    setSearchingPapers(true);
    setPaperError(null);
    try {
      const res = await thesisApi.searchPapers(searchQuery);
      setPapers(Array.isArray(res) ? res : []);
    } catch (err) {
      setPaperError(parseFastAPIError(err));
    } finally {
      setSearchingPapers(false);
    }
  };

  const handleSearchPapers = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim() || searchingPapers) return;
    setSearchingPapers(true);
    setPaperError(null);
    try {
      const res = await thesisApi.searchPapers(searchQuery.trim());
      const list = Array.isArray(res) ? res : [];
      setPapers(list);
      addToast({
        type: 'success',
        title: 'Đã tìm thấy bài báo',
        message: `Tìm thấy ${list.length} bài báo khoa học chuẩn IEEE/arXiv.`,
      });
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setPaperError(errMsg);
      addToast({
        type: 'error',
        title: 'Lỗi tìm kiếm bài báo',
        message: errMsg,
      });
    } finally {
      setSearchingPapers(false);
    }
  };

  const handleGenerateOutline = async () => {
    if (!topic.trim() || isGeneratingOutline) return;
    setIsGeneratingOutline(true);
    setOutlineError(null);
    try {
      const res = await thesisApi.generateOutline(topic.trim(), field);
      if (!Array.isArray(res?.chapters) || res.chapters.length === 0) {
        throw new Error('Máy chủ AI không trả về danh sách chương đề cương hợp lệ.');
      }
      setOutline(res);
      const first = res.chapters[0];
      setSelectedChapter(`Chương ${first?.number || 1}: ${first?.title || ''}`);
      addToast({
        type: 'success',
        title: 'Đã sinh đề cương',
        message: `Dàn ý ${res.chapters.length} chương luận văn đã được xây dựng theo chuẩn học thuật IEEE.`,
      });
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setOutlineError(errMsg);
      addToast({
        type: 'error',
        title: 'Lỗi lập dàn ý',
        message: errMsg,
      });
    } finally {
      setIsGeneratingOutline(false);
    }
  };

  const handleWriteChapter = async () => {
    const chapterTarget = selectedChapter || 'Chương 1: Tổng Quan & Đặt Vấn Đề Nghiên Cứu';
    if (isWritingChapter || !topic.trim()) return;
    setIsWritingChapter(true);
    setWriteError(null);

    try {
      const activePapers = Array.isArray(papers) ? papers.slice(0, 5) : [];
      const res = await thesisApi.writeChapter(topic.trim(), chapterTarget, userNotes, activePapers);
      if (!res?.content) {
        throw new Error('Máy chủ AI không trả về nội dung chương.');
      }
      if (!selectedChapter) setSelectedChapter(chapterTarget);
      setChapterContent(res.content);
      addToast({
        type: 'success',
        title: 'Soạn thảo hoàn tất',
        message: `AI Professor đã hoàn thành nội dung cho [${chapterTarget}].`,
      });
    } catch (err) {
      const errMsg = parseFastAPIError(err);
      setWriteError(errMsg);
      addToast({
        type: 'error',
        title: 'Lỗi soạn thảo',
        message: errMsg,
      });
    } finally {
      setIsWritingChapter(false);
    }
  };

  const handleExportDocx = async () => {
    if (isExporting || !topic.trim()) return;
    setIsExporting(true);
    try {
      addToast({
        type: 'info',
        title: 'Đang kết xuất tài liệu',
        message: 'Đang tạo file Microsoft Word (.docx) chuẩn cấu trúc đồ án tốt nghiệp...',
      });
      await downloadBlob(
        `/thesis/export-docx?topic=${encodeURIComponent(topic.trim())}&field=${encodeURIComponent(field.trim())}`,
        'thesis_report.docx'
      );
      addToast({
        type: 'success',
        title: 'Tải xuống thành công',
        message: 'File luận văn (.docx) đã được xuất và lưu vào máy tính của bạn.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi xuất file Word',
        message: parseFastAPIError(err),
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-500/30 mb-2">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>AI Thesis Co-Pilot (IEEE Academic Standard)</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Trợ Lý AI Đồng Hành Viết Khóa Luận Tốt Nghiệp
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Tự động tìm kiếm bài báo khoa học chuẩn IEEE, xây dựng đề cương 5 chương học thuật, soạn thảo chuyên sâu và xuất file báo cáo đồ án hoàn chỉnh.
          </p>
        </div>

        <button
          onClick={handleExportDocx}
          disabled={isExporting}
          className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm shrink-0 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>{isExporting ? 'Đang Kết Xuất...' : 'Xuất Báo Cáo (.docx)'}</span>
        </button>
      </div>

      {/* Main Grid: Left 2 Cols (Outline & Writer) + Right 1 Col (IEEE Search) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Outline Generator & Chapter Writer */}
        <div className="lg:col-span-2 space-y-6">
          {/* Topic Configuration & Outline Generation */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
                <span>Đề Tài Khóa Luận & Lập Dàn Ý Tự Động</span>
              </h3>
              <button
                onClick={handleGenerateOutline}
                disabled={isGeneratingOutline || !topic.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGeneratingOutline ? 'AI Đang Lập Dàn Ý...' : 'Tạo Dàn Ý Chuẩn'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Nhập tên đề tài nghiên cứu..."
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
            </div>

            {/* Chapters Accordion / List */}
            {outlineError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {outlineError}
              </div>
            )}
            <div className="space-y-2 pt-1">
              {(!outline.chapters || outline.chapters.length === 0) ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
                  Chưa có dàn ý. Nhập tên đề tài và nhấn &quot;Tạo Dàn Ý Chuẩn&quot; để AI Professor khởi tạo cấu trúc 5 chương.
                </div>
              ) : (
                outline.chapters.map((ch, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedChapter(`Chương ${ch.number || idx + 1}: ${ch.title}`)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition flex items-center justify-between ${selectedChapter.includes(ch.title)
                        ? 'border-[#0056D2] bg-[#EBF3FF] text-[#0056D2] dark:bg-blue-950 dark:text-blue-300 font-semibold'
                        : 'border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-white dark:bg-slate-800 border flex items-center justify-center font-mono font-bold text-[11px] shrink-0">
                        {ch.number || idx + 1}
                      </span>
                      <span>{ch.title}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      Mục tiêu: {ch.pages_target || 20} trang
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Chapter Content Editor & AI Writer */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">
                  Đang Soạn Thảo
                </span>
                <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {selectedChapter || 'Chưa chọn chương (mặc định Chương 1 khi tạo)'}
                </h4>
              </div>

              <button
                onClick={handleWriteChapter}
                disabled={isWritingChapter}
                className="px-4 py-2 rounded-lg bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {isWritingChapter ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isWritingChapter ? `AI Đang Soạn Thảo (${writeSeconds}s)...` : 'AI Viết Chương Này'}</span>
              </button>
            </div>

            {isWritingChapter && (
              <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#0056D2] dark:text-blue-300">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>
                      {writeSeconds < 3
                        ? '🔍 Đang kết nối trích dẫn học thuật IEEE / arXiv...'
                        : writeSeconds < 8
                          ? '✍️ AI Professor đang lập luận & biên soạn nội dung chuyên sâu...'
                          : '📊 Đang hoàn tất cấu trúc Markdown, bảng số liệu & tài liệu tham khảo...'}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-[11px] bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
                    {writeSeconds}s
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-blue-100 dark:bg-blue-900/50 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(95, Math.max(15, writeSeconds * 12))}%` }}
                  />
                </div>
              </div>
            )}

            {writeError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {writeError}
              </div>
            )}

            {/* User Guidance Notes */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Gợi ý / Ghi chú của bạn cho AI Professor:
              </label>
              <input
                type="text"
                placeholder="VD: Nhấn mạnh vào Transactional Outbox Pattern và giải thích độ phức tạp O(n)..."
                value={userNotes}
                onChange={(e) => setUserNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
            </div>

            <textarea
              rows={12}
              value={chapterContent}
              onChange={(e) => setChapterContent(e.target.value)}
              placeholder={
                isWritingChapter
                  ? `⏳ AI Professor đang biên soạn nội dung học thuật cho [${selectedChapter || 'Chương 1'}]... Vui lòng đợi trong giây lát.`
                  : "Chọn một chương từ dàn ý và nhấn 'AI Viết Chương Này', hoặc tự soạn thảo nội dung học thuật tại đây..."
              }
              className="w-full p-4 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
            />
          </div>
        </div>

        {/* Right 1 Col: IEEE & arXiv Academic Paper Search */}
        <div className="space-y-5">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Search className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
                <span>Tra Cứu Bài Báo IEEE & arXiv</span>
              </h3>
            </div>

            <form onSubmit={handleSearchPapers} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Từ khóa tra cứu..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
              />
              <button
                type="submit"
                disabled={searchingPapers}
                className="px-3.5 py-2 rounded-lg bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition disabled:opacity-50"
              >
                Tìm
              </button>
            </form>

            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1 scrollbar-thin">
              {searchingPapers ? (
                <div className="py-8 text-center text-xs text-slate-400">Đang tìm kiếm bài báo học thuật...</div>
              ) : paperError ? (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 space-y-2 text-center">
                  <p>{paperError}</p>
                  <button
                    type="button"
                    onClick={fetchInitialPapers}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                  >
                    Thử lại
                  </button>
                </div>
              ) : papers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">Không tìm thấy bài báo liên quan.</div>
              ) : (
                papers.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-xs space-y-1.5"
                  >
                    <h5 className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {p.title}
                    </h5>
                    <div className="text-[11px] text-slate-500">
                      Tác giả: {Array.isArray(p.authors) ? p.authors.join(', ') : p.authors} • ({p.year})
                    </div>
                    {p.abstract && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {p.abstract}
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                      <span className="font-mono">{p.citations ?? '—'} citations</span>
                      <a
                        href={p.url || `https://doi.org/${p.doi || ''}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#0056D2] dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <span>Xem Nguồn</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
