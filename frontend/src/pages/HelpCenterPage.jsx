import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  User,
  CreditCard,
  BookOpen,
  Award,
  GraduationCap,
  FileText,
  MessageSquare,
  Sparkles,
  ChevronRight,
  X,
  MessageCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

// 6 Danh mục trợ giúp chính chuẩn NexaLearn
const HELP_CATEGORIES = [
  {
    id: 'account',
    title: 'Account & notifications',
    titleVi: 'Tài khoản & Thông báo',
    description: 'Cài đặt tài khoản, đổi mật khẩu, xác thực 2 yếu tố (2FA) và tùy chọn email.',
    icon: User,
    color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/60',
  },
  {
    id: 'payments',
    title: 'Payments & subscriptions',
    titleVi: 'Thanh toán & Gói đăng ký',
    description: 'Dùng thử 7 ngày miễn phí, thanh toán hàng tháng, hoàn tiền và hỗ trợ tài chính.',
    icon: CreditCard,
    color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
  },
  {
    id: 'enrollment',
    title: 'Enrollment',
    titleVi: 'Ghi danh & Đăng ký học',
    description: 'Cách đăng ký khóa học, hủy ghi danh và điều kiện nhận chứng chỉ.',
    icon: BookOpen,
    color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/60',
  },
  {
    id: 'grades',
    title: 'Grades & assignments',
    titleVi: 'Điểm số & Bài tập',
    description: 'Nộp bài tập, điểm số bài thi trắc nghiệm, chấm chéo (Peer Review) và phòng Lab.',
    icon: FileText,
    color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60',
  },
  {
    id: 'certificates',
    title: 'Certificates & verification',
    titleVi: 'Chứng chỉ & Xác minh chứng chỉ',
    description: 'Nhận chứng chỉ số kháng lượng tử, xác minh danh tính và chia sẻ lên LinkedIn.',
    icon: Award,
    color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60',
  },
  {
    id: 'content',
    title: 'Course content & Degrees',
    titleVi: 'Nội dung khóa học & Bằng cấp',
    description: 'Chuyên môn, chương trình cấp bằng cử nhân & thạc sĩ trực tuyến, thư viện video.',
    icon: GraduationCap,
    color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60',
  },
];

// Các bài viết phổ biến (Popular articles)
const POPULAR_ARTICLES = [
  {
    id: 'honor-code',
    title: 'NexaLearn Honor Code & Academic Integrity',
    category: 'Chính sách & Quy định',
    snippet: 'Tìm hiểu về quy tắc liêm chính học thuật, chống gian lận và quy định làm bài kiểm tra.',
    content: `Quy tắc danh dự của NexaLearn (Honor Code) yêu cầu tất cả học viên cam kết:
1. Chỉ nộp các bài tập do chính mình hoàn thành mà không có sự trợ giúp trái phép.
2. Không chia sẻ lời giải bài tập hoặc đề thi trắc nghiệm lên các diễn đàn công cộng.
3. Luôn giữ khuôn mặt hướng vào màn hình trong suốt quá trình làm bài thi có giám sát AI Proctoring.
4. Tôn trọng giảng viên và các học viên khác trong diễn đàn thảo luận chung.`,
  },
  {
    id: 'financial-aid',
    title: 'Apply for Financial Aid or a Scholarship',
    category: 'Hỗ trợ tài chính',
    snippet: 'Hướng dẫn nộp đơn xin miễn giảm học phí cho các khóa học và chứng chỉ nghề nghiệp.',
    content: `NexaLearn cam kết mang lại cơ hội giáo dục bình đẳng cho tất cả mọi người:
• Học viên có hoàn cảnh khó khăn có thể nộp đơn xin Hỗ trợ Tài chính (Financial Aid) trực tiếp trên trang chi tiết khóa học.
• Hồ sơ xét duyệt yêu cầu trả lời 2 câu hỏi ngắn về lý do xin hỗ trợ và mục tiêu nghề nghiệp.
• Thời gian phê duyệt đơn là khoảng 15 ngày làm việc kể từ thời điểm gửi đơn.`,
  },
  {
    id: 'cancel-subscription',
    title: 'Cancel a subscription or trial',
    category: 'Thanh toán & Đăng ký',
    snippet: 'Cách hủy thời gian dùng thử miễn phí 7 ngày và quản lý gia hạn hàng tháng.',
    content: `Cách hủy gói đăng ký cực kỳ đơn giản và không ràng buộc:
1. Truy cập vào mục **Mua hàng của tôi** hoặc **Cài đặt tài khoản**.
2. Tìm đến khóa học đang dùng thử và nhấn nút **Hủy đăng ký**.
3. Nếu hủy trong thời gian 7 ngày dùng thử miễn phí, thẻ của bạn sẽ tuyệt đối không bị trừ bất kỳ khoản phí nào.
4. Sau khi hủy, bạn vẫn có thể tiếp tục học và xem tài liệu cho đến hết chu kỳ dùng thử hiện tại.`,
  },
  {
    id: 'verify-id',
    title: 'Tra cứu chứng chỉ hoàn thành',
    category: 'Chứng chỉ',
    snippet: 'Kiểm tra mã xác thực trên chứng chỉ PDF.',
    content: `Sau khi đạt điều kiện hoàn thành khóa học, mở hồ sơ học viên để tải PDF. Quét mã QR hoặc truy cập đường dẫn xác thực trên chứng chỉ để kiểm tra tên khóa và thông tin cấp.`,
  },
];

export default function HelpCenterPage() {
  const navigate = useNavigate();
  const { openAiCopilot } = useAppStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState(null);

  const filteredArticles = POPULAR_ARTICLES.filter(
    (art) =>
      art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.snippet.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">

      {/* =========================================================================
          1. HERO BANNER XANH DƯƠNG CHUẨN NEXALEARN HELP CENTER
          ========================================================================= */}
      <section className="bg-gradient-to-r from-[#00254D] via-[#003B7A] to-[#FF6A00] text-white py-14 lg:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-blue-200 backdrop-blur-xs border border-white/10">
            <Sparkles className="w-3.5 h-3.5 text-blue-300" />
            <span>Hệ thống Hỗ trợ Trực tuyến 24/7 • Chuẩn NexaLearn V9</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
            Learner Help Center
          </h1>
          <p className="text-sm sm:text-base text-blue-100 max-w-xl mx-auto leading-relaxed">
            Chúng tôi có thể giúp gì cho bạn hôm nay? Tìm kiếm câu trả lời nhanh chóng hoặc kết nối với trợ lý AI.
          </p>

          {/* Ô Tìm kiếm Trợ Giúp Lớn */}
          <div className="max-w-2xl mx-auto relative pt-2">
            <div className="relative">
              <input
                type="text"
                placeholder="Tìm kiếm theo chủ đề: Thanh toán, Hủy dùng thử, Xác minh chứng chỉ..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-4 rounded-2xl bg-white text-slate-900 placeholder-slate-400 text-sm shadow-xl focus:outline-none focus:ring-4 focus:ring-blue-400/40"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          2. LƯỚI DANH MỤC TRỢ GIÚP (HELP CATEGORIES GRID)
          ========================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {HELP_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <div
                key={cat.id}
                onClick={() => setSearchQuery(cat.titleVi)}
                className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-700 transition-all duration-200 cursor-pointer group flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${cat.color}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors">
                      {cat.title}
                    </h3>
                    <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                      {cat.titleVi}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {cat.description}
                  </p>
                </div>

                <div className="pt-4 flex items-center gap-1 text-xs font-bold text-[#FF6A00] dark:text-blue-400">
                  <span>Khám phá chủ đề</span>
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =========================================================================
          3. BÀI VIẾT PHỔ BIẾN (POPULAR ARTICLES)
          ========================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {searchQuery ? `Kết quả tìm kiếm cho "${searchQuery}"` : 'Bài viết phổ biến (Popular articles)'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Các hướng dẫn chi tiết được học viên tham khảo nhiều nhất trên nền tảng.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredArticles.map((article) => (
            <div
              key={article.id}
              onClick={() => setSelectedArticle(article)}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 transition shadow-2xs cursor-pointer group flex items-start gap-4"
            >
              <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400 shrink-0 mt-0.5">
                <FileText className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  {article.category}
                </span>
                <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors line-clamp-1">
                  {article.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                  {article.snippet}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6A00] transition shrink-0 self-center" />
            </div>
          ))}
        </div>
      </section>

      {/* =========================================================================
          4. CỘNG ĐỒNG & HỖ TRỢ TRỰC TIẾP
          ========================================================================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white rounded-3xl p-8 sm:p-10 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-blue-200 border border-white/10">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Cộng đồng học viên NexaLearn</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Bạn vẫn còn câu hỏi thắc mắc?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Tham gia thảo luận với hơn 140 triệu học viên và chuyên gia giảng dạy trên Diễn đàn, hoặc trò chuyện trực tiếp với Trợ lý AI Nexa Copilot 24/7.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/forums')}
              className="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs sm:text-sm bg-white text-slate-900 hover:bg-slate-100 transition shadow-sm cursor-pointer"
            >
              Visit the Community
            </button>
            <button
              type="button"
              onClick={openAiCopilot}
              className="w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs sm:text-sm bg-purple-600 hover:bg-purple-700 text-white transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Hỏi AI Copilot</span>
            </button>
          </div>
        </div>
      </section>

      {/* =========================================================================
          NÚT CHAT HỖ TRỢ TRỰC TIẾN NỔI GÓC DƯỚI BÊN PHẢI ("CHAT WITH US")
          ========================================================================= */}
      <button
        type="button"
        onClick={openAiCopilot}
        className="fixed bottom-6 right-6 z-40 px-5 py-3.5 rounded-full bg-[#FF6A00] hover:bg-[#EA580C] text-white font-bold text-xs sm:text-sm shadow-2xl flex items-center gap-2 cursor-pointer transition-transform hover:scale-105 active:scale-98 border-2 border-white/20"
        title="Trò chuyện với trợ lý hỗ trợ trực tuyến"
      >
        <MessageCircle className="w-5 h-5" />
        <span>Chat with us</span>
      </button>

      {/* =========================================================================
          MODAL: ĐỌC CHI TIẾT BÀI VIẾT HỖ TRỢ
          ========================================================================= */}
      {selectedArticle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                  {selectedArticle.category}
                </span>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {selectedArticle.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {selectedArticle.content}
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400">Bài viết có hữu ích với bạn không?</span>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-[#FF6A00] hover:bg-[#EA580C] shadow-xs cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

