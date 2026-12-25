import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { marketplaceApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';
import { useTranslation } from '../i18n/I18nContext';
import { useAgentStore } from '../store/useAgentStore';
import { SkeletonLoader, EmptyState } from '../components/CommonUI';
import {
  Store,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Users,
  Star,
  BookOpen,
  Zap,
} from 'lucide-react';

export default function MarketplacePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addToast, fetchNotifications } = useAppStore();
  const {
    courses,
    isLoadingCourses: loadingCourses,
    fetchCourses,
  } = useAgentStore();

  const [topicInput, setTopicInput] = useState('Lập Trình Lượng Tử Thực Chiến với IBM Qiskit & Mật Mã Kyber');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCourse, setGeneratedCourse] = useState(null);

  useEffect(() => {
    fetchMarketplaceCourses();
  }, []);

  const fetchMarketplaceCourses = async () => {
    try {
      await fetchCourses();
    } catch {
      // Handled inside useAgentStore
    }
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    if (!topicInput.trim() || isGenerating) return;

    setIsGenerating(true);
    setGeneratedCourse(null);

    try {
      const res = await marketplaceApi.generateCurriculum(topicInput.trim());

      setGeneratedCourse({
        title: res.course_title || `Chuyên Đề: ${res.domain || topicInput.trim()}`,
        status: res.status || 'CRAWLER_DATABASE_SYNCED',
        course_id: res.course_id,
        lesson_id: res.lesson_id,
        youtube_embed_url: res.youtube_embed_url,
        thumbnail_url: res.thumbnail_url,
        source_feeds: res.source_feeds || ['YouTube & Subtitle Ingestion', 'GitHub Open Source', 'Courses Synchronized'],
        content: res.generated_module || 'Đã hoàn tất cấu trúc khóa học và sẵn sàng học tập.',
        synthesized_at: res.synthesized_at || new Date().toISOString(),
      });

      await Promise.allSettled([
        fetchCourses(),
        fetchNotifications?.(),
      ]);

      addToast({
        type: 'success',
        title: '✨ Tạo khóa học thành công!',
        message: `Khóa học "${res.course_title || topicInput.trim()}" đã sẵn sàng trong danh mục học tập của bạn!`,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Thông báo tạo khóa học',
        message: parseFastAPIError(err) || 'Không thể tạo khóa học lúc này. Vui lòng thử lại sau.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* 1. Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-semibold border border-indigo-500/30 mb-2">
            <Store className="w-3.5 h-3.5" />
            <span>AI Course Factory & Curriculum Synthesizer</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {t('courseFactory')}
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Nhập bất kỳ công nghệ hoặc chủ đề bạn muốn học, hệ thống AI sẽ tự động tìm kiếm bài giảng chất lượng cao, xây dựng lộ trình học tập và biên soạn bài giảng chi tiết dành cho bạn.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 text-center text-xs">
          <span className="text-[10px] text-slate-400 block">Tổng số khóa học</span>
          <strong className="text-emerald-400 text-base font-mono">
            {courses.length} Khóa Học Sẵn Sàng
          </strong>
        </div>
      </div>

      {/* 2. AI Course Generator Studio */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
            <span>Xưởng Tạo Khóa Học Tự Động (Curriculum Synthesizer)</span>
          </h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-[#0056D2] dark:text-blue-300">
            Powered by Gemini & LangGraph
          </span>
        </div>

        <form onSubmit={handleCreateCourse} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Chủ đề công nghệ bạn muốn AI thiết kế khóa học mới:
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="VD: Mô hình Diffusion Model, NIST Kyber-1024, LangGraph Multi-Agent..."
              className="flex-1 px-4 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-[#0056D2]"
            />
            <button
              type="submit"
              disabled={isGenerating || !topicInput.trim()}
              className="px-6 py-2.5 rounded-xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition flex items-center gap-2 shadow-xs disabled:opacity-50 shrink-0"
            >
              {isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{t('synthesizingCourse')}</span>
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5" />
                  <span>{t('synthesizeNow')}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Generated Course Output */}
        {generatedCourse && (
          <div className="mt-4 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4 animate-in fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {generatedCourse.status}
                </span>
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {generatedCourse.title}
                </h4>
              </div>

              <div className="flex items-center gap-2">
                {generatedCourse.source_feeds?.map((feed) => (
                  <span
                    key={feed}
                    className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-100 dark:bg-blue-950 text-[#0056D2] dark:text-blue-300"
                  >
                    {feed}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-mono leading-relaxed max-h-96 overflow-y-auto scrollbar-thin">
              {generatedCourse.content}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                onClick={() => navigate(generatedCourse.course_id ? `/courses/${generatedCourse.course_id}` : '/my-courses')}
                className="px-5 py-2.5 rounded-xl bg-[#0056D2] hover:bg-[#00419e] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                <span>Vào Học Ngay (Bài học #{generatedCourse.lesson_id || 1})</span>
              </button>
              <button
                onClick={() => navigate('/mock-interview')}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Luyện Phỏng Vấn Kỹ Thuật (4 Câu Mới)</span>
              </button>
              <button
                onClick={() => navigate('/catalog')}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Xem Trong Danh Mục Khóa Học</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. Community / Database Course Catalog */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0056D2] dark:text-blue-400" />
            <span>Các Khóa Học Sẵn Sàng Học Tập</span>
          </h3>
          <span className="text-xs text-slate-500">Khám phá và vào học ngay</span>
        </div>

        {loadingCourses ? (
          <SkeletonLoader count={3} type="card" />
        ) : courses.length === 0 ? (
          <EmptyState
            title="Chưa có khóa học nào"
            description="Hãy sử dụng xưởng chế tạo phía trên để tạo khóa học đầu tiên!"
            actionText="Tải Lại"
            onAction={fetchMarketplaceCourses}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((c) => (
              <div
                key={c.id}
                onClick={() => navigate(`/courses/${c.id}`)}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-xl transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-video overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={
                        c.thumbnail_url ||
                        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80'
                      }
                      alt={c.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold uppercase">
                      {c.level || 'ADVANCED'}
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-amber-500 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{c.rating > 0 ? c.rating : 'Mới'}</span>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug group-hover:text-[#0056D2] transition-colors">
                      {c.title}
                    </h4>

                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {c.description}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800/60 mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>{(c.duration_seconds ? Math.round(c.duration_seconds / 3600) : 40)} giờ học</span>
                  <span className="font-bold text-[#0056D2] dark:text-blue-400 flex items-center gap-1">
                    <span>Xem chi tiết</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
