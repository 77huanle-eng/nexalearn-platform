import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  GraduationCap,
  Briefcase,
  Handshake,
  CheckCircle2,
  Clock,
  XCircle,
  Send,
  Globe,
  Users,
  ShieldCheck,
  ArrowRight,
  Loader2,
  FileText,
} from 'lucide-react';
import { partnersApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';
import { useAppStore } from '../store/useAppStore';

const ORGANIZATION_TYPES = [
  { value: 'UNIVERSITY', label: 'Trường Đại học / Cao đẳng / Học viện' },
  { value: 'ENTERPRISE', label: 'Doanh nghiệp / Tập đoàn đào tạo' },
  { value: 'TRAINING_CENTER', label: 'Trung tâm đào tạo chuyên môn' },
];

const PROGRAM_LEVELS = [
  { value: 'CERTIFICATE', label: 'Chứng chỉ Chuyên môn / Nghề nghiệp' },
  { value: 'CORPORATE_TRAINING', label: 'Đào tạo theo đơn đặt hàng Doanh nghiệp' },
  { value: 'BACHELOR', label: 'Chương trình Cử nhân Trực tuyến (Bachelor)' },
  { value: 'MASTER', label: 'Chương trình Thạc sĩ (Master)' },
];

const PARTNERSHIP_GOALS = [
  'Đào tạo gắn kết tuyển dụng & thực tập doanh nghiệp',
  'Đồng cấp chứng chỉ chuyên môn & văn bằng số NIST PQC',
  'Chuyển đổi tín chỉ học thuật & học phần trực tuyến',
  'Tài trợ học bổng, phòng Lab & dự án thực chiến doanh nghiệp',
];

const SUGGESTED_CATEGORIES = [
  'AI & Machine Learning',
  'Web Development',
  'UI/UX Design',
  'Tài chính & Ngân hàng',
  'Marketing & Truyền thông',
  'Quản trị Kinh doanh & Nhân sự',
  'Tiếng Anh Giao Tiếp',
  'Y tế & Chăm sóc Sức khỏe',
  'Kỹ thuật & Chuỗi cung ứng',
];

const STATUS_BADGE = {
  PENDING: {
    label: 'Chờ thẩm định',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    icon: Clock,
  },
  APPROVED: {
    label: 'Đã duyệt & Công bố',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Cần bổ sung / Từ chối',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    icon: XCircle,
  },
};

export default function PartnerPortalPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, addToast } = useAppStore();
  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

  const [activeTab, setActiveTab] = useState('register'); // 'register' | 'directory' | 'manage'
  const [approvedList, setApprovedList] = useState([]);
  const [manageList, setManageList] = useState([]);
  const [loadingLists, setLoadingLists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);
  const [reviewNotes, setReviewNotes] = useState({});

  const [form, setForm] = useState({
    organization_type: 'UNIVERSITY',
    institution_name: '',
    institution_short: '',
    website_url: '',
    contact_name: user?.full_name || '',
    contact_role: 'Trưởng phòng Hợp tác Doanh nghiệp',
    contact_email: user?.email || '',
    contact_phone: user?.phone || '',
    partnership_goal: PARTNERSHIP_GOALS[0],
    course_title: '',
    program_level: 'CERTIFICATE',
    category: '',
    duration_display: '12 Tuần',
    tuition_display: 'Doanh nghiệp tài trợ / Miễn phí sinh viên',
    expected_students: 200,
    enterprise_partners: '',
    syllabus_summary: '',
    banner_url: '',
  });

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        contact_name: prev.contact_name || user.full_name || '',
        contact_email: prev.contact_email || user.email || '',
        contact_phone: prev.contact_phone || user.phone || '',
      }));
    }
  }, [user]);

  const fetchAllProposals = async () => {
    setLoadingLists(true);
    try {
      const approvedRes = await partnersApi.getProposals({ scope: 'approved' });
      setApprovedList(Array.isArray(approvedRes?.items) ? approvedRes.items : []);
    } catch {
      // ignore
    }

    if (isAuthenticated) {
      try {
        const scope = isAdmin ? 'all' : 'mine';
        const manageRes = await partnersApi.getProposals({ scope });
        setManageList(Array.isArray(manageRes?.items) ? manageRes.items : []);
      } catch {
        setManageList([]);
      }
    } else {
      setManageList([]);
    }
    setLoadingLists(false);
  };

  useEffect(() => {
    fetchAllProposals();
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    const off = realtimeClient.on('PARTNER_PROPOSAL_UPDATED', fetchAllProposals);
    return () => off();
  }, [isAuthenticated, isAdmin]);

  const handleField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.institution_name.trim() || !form.course_title.trim() || !form.category.trim() || !form.contact_email.trim()) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin bắt buộc',
        message: 'Vui lòng điền đầy đủ Tên trường/đơn vị, Email liên hệ, Tên khóa học và Chuyên ngành.',
      });
      return;
    }
    if (form.syllabus_summary.trim().length < 10) {
      addToast({
        type: 'warning',
        title: 'Đề cương quá ngắn',
        message: 'Vui lòng mô tả đề cương & chuẩn đầu ra tối thiểu 10 ký tự.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await partnersApi.submitProposal({
        ...form,
        expected_students: Math.max(1, Number(form.expected_students) || 100),
      });
      addToast({
        type: 'success',
        title: 'Gửi hồ sơ liên kết thành công!',
        message: `Hồ sơ "${form.course_title}" của ${form.institution_name} đã lưu trên hệ thống và gửi email xác nhận.`,
        duration: 5000,
      });
      setForm((prev) => ({
        ...prev,
        course_title: '',
        category: '',
        enterprise_partners: '',
        syllabus_summary: '',
        banner_url: '',
      }));
      await fetchAllProposals();
      setActiveTab(isAuthenticated ? 'manage' : 'directory');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể gửi hồ sơ',
        message: parseFastAPIError(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (proposalId, nextStatus) => {
    setReviewingId(proposalId);
    try {
      await partnersApi.reviewProposal(proposalId, nextStatus, reviewNotes[proposalId] || '');
      addToast({
        type: 'success',
        title: nextStatus === 'APPROVED' ? 'Đã phê duyệt & công bố' : 'Đã cập nhật trạng thái',
        message:
          nextStatus === 'APPROVED'
            ? 'Chương trình liên kết đã được công bố trên Cổng Đối tác và trang Bằng cấp.'
            : 'Đã ghi nhận kết quả xét duyệt và gửi thông báo qua email.',
      });
      await fetchAllProposals();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lỗi xét duyệt',
        message: parseFastAPIError(err),
      });
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* 1. HERO BANNER */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#080D1C] via-[#10182B] to-[#1A2542] text-white p-4 sm:p-10 lg:p-12 border border-[#27334B] shadow-2xl">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-[#FF6A00]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-sky-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-4xl space-y-3.5 sm:space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full bg-white/10 border border-white/15 text-[10px] sm:text-xs font-bold text-amber-300">
            <Handshake className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF6A00]" />
            <span>NexaLearn Partner Hub &bull; Cổng Liên Kết Trường &amp; DN</span>
          </div>

          <h1 className="text-xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
            Đăng ký Khóa học Trường học &amp;{' '}
            <span className="text-[#FF6A00]">Liên kết Đối tác Doanh nghiệp</span>
          </h1>

          <p className="text-xs sm:text-base text-slate-300 leading-relaxed max-w-2xl line-clamp-3 sm:line-clamp-none">
            Không gian riêng dành cho các Trường Đại học, Cao đẳng, Học viện và Trung tâm đào tạo đăng ký xuất bản khóa học, chương trình đào tạo theo đơn đặt hàng và kết nối trực tiếp sinh viên với mạng lưới doanh nghiệp tuyển dụng.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 pt-1 sm:pt-2">
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white/5 border border-white/10 flex items-start gap-2.5 sm:gap-3">
              <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-[#FF6A00] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold">Chuẩn hóa Đề cương Trường học</p>
                <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Xuất bản đa ngành, hỗ trợ công nhận tín chỉ &amp; LMS AI.</p>
              </div>
            </div>
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white/5 border border-white/10 flex items-start gap-2.5 sm:gap-3">
              <Briefcase className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold">Kết nối Doanh nghiệp Đầu ra</p>
                <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Gắn trực tiếp đối tác tuyển dụng, thực tập và học bổng.</p>
              </div>
            </div>
            <div className="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white/5 border border-white/10 flex items-start gap-2.5 sm:gap-3">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold">Chứng chỉ số NIST PQC</p>
                <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Đồng cấp văn bằng số xác thực chống giả mạo cho doanh nghiệp.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TABS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${activeTab === 'register'
                ? 'bg-[#FF6A00] text-white shadow-md shadow-orange-500/25'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#FF6A00]/50'
              }`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>Đăng ký Khóa học Liên kết</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${activeTab === 'directory'
                ? 'bg-[#FF6A00] text-white shadow-md shadow-orange-500/25'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#FF6A00]/50'
              }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>Chương trình Đối tác ({approvedList.length})</span>
          </button>

          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={`px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${activeTab === 'manage'
                  ? 'bg-[#FF6A00] text-white shadow-md shadow-orange-500/25'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-[#FF6A00]/50'
                }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{isAdmin ? `Quản lý xét duyệt (${manageList.length})` : `Hồ sơ đã gửi (${manageList.length})`}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/degrees')}
          className="text-xs font-bold text-[#FF6A00] hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <span>Xem trang Bằng cấp Đại học</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      {/* 3. TAB 1: FORM ĐĂNG KÝ KHÓA HỌC LIÊN KẾT */}
      {activeTab === 'register' && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#FF6A00]" />
                <span>Biểu mẫu Đăng ký Khóa học Liên kết Trường học – Doanh nghiệp</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Hồ sơ sẽ được lưu vào hệ thống NexaLearn, gửi email xác nhận ngay lập tức và chuyển tới Ban Hợp tác Học thuật &amp; Doanh nghiệp thẩm định.
              </p>
            </div>
          </div>

          {/* Nhóm 1: Thông tin đơn vị */}
          <div className="space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FF6A00]">
              1. Thông tin Trường học / Đơn vị đăng ký
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Loại hình đơn vị *
                </label>
                <select
                  value={form.organization_type}
                  onChange={(e) => handleField('organization_type', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  {ORGANIZATION_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tên Trường / Đơn vị đầy đủ *
                </label>
                <input
                  type="text"
                  required
                  value={form.institution_name}
                  onChange={(e) => handleField('institution_name', e.target.value)}
                  placeholder="VD: Đại học Công nghệ TP.HCM (HUTECH)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tên viết tắt / Mã trường
                </label>
                <input
                  type="text"
                  value={form.institution_short}
                  onChange={(e) => handleField('institution_short', e.target.value)}
                  placeholder="VD: HUTECH, BKU, FPTU..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Website chính thức
                </label>
                <input
                  type="url"
                  value={form.website_url}
                  onChange={(e) => handleField('website_url', e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
            </div>
          </div>

          {/* Nhóm 2: Người đại diện */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FF6A00]">
              2. Thông tin Đại diện Phụ trách Hợp tác
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Họ tên người đại diện *
                </label>
                <input
                  type="text"
                  required
                  value={form.contact_name}
                  onChange={(e) => handleField('contact_name', e.target.value)}
                  placeholder="VD: TS. Nguyễn Văn A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Chức vụ / Phòng ban
                </label>
                <input
                  type="text"
                  value={form.contact_role}
                  onChange={(e) => handleField('contact_role', e.target.value)}
                  placeholder="VD: Trưởng khoa CNTT / Phòng Quan hệ Doanh nghiệp"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email công vụ *
                </label>
                <input
                  type="email"
                  required
                  value={form.contact_email}
                  onChange={(e) => handleField('contact_email', e.target.value)}
                  placeholder="hoptac@truong.edu.vn"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Số điện thoại / Zalo liên hệ
                </label>
                <input
                  type="tel"
                  value={form.contact_phone}
                  onChange={(e) => handleField('contact_phone', e.target.value)}
                  placeholder="09xx xxx xxx"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
            </div>
          </div>

          {/* Nhóm 3: Khóa học & Liên kết doanh nghiệp */}
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#FF6A00]">
              3. Chi tiết Khóa học &amp; Mục tiêu Liên kết Doanh nghiệp
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tên Khóa học / Chương trình đào tạo liên kết *
                </label>
                <input
                  type="text"
                  required
                  value={form.course_title}
                  onChange={(e) => handleField('course_title', e.target.value)}
                  placeholder="VD: Chương trình Kỹ sư AI & Hệ thống Thực chiến Liên kết Doanh nghiệp"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Chuyên ngành (chọn hoặc nhập ngành mới) *
                </label>
                <input
                  type="text"
                  list="partner-category-suggestions"
                  required
                  value={form.category}
                  onChange={(e) => handleField('category', e.target.value)}
                  placeholder="VD: AI & Machine Learning, Tài chính, Marketing..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <datalist id="partner-category-suggestions">
                  {SUGGESTED_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Cấp độ / Loại hình đào tạo *
                </label>
                <select
                  value={form.program_level}
                  onChange={(e) => handleField('program_level', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  {PROGRAM_LEVELS.map((lv) => (
                    <option key={lv.value} value={lv.value}>{lv.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mục tiêu liên kết đối tác doanh nghiệp *
                </label>
                <select
                  value={form.partnership_goal}
                  onChange={(e) => handleField('partnership_goal', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  {PARTNERSHIP_GOALS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Doanh nghiệp đối tác đồng hành / tuyển dụng
                </label>
                <input
                  type="text"
                  value={form.enterprise_partners}
                  onChange={(e) => handleField('enterprise_partners', e.target.value)}
                  placeholder="VD: FPT Software, VNG, Viettel, Bosch..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Thời lượng đào tạo
                </label>
                <input
                  type="text"
                  value={form.duration_display}
                  onChange={(e) => handleField('duration_display', e.target.value)}
                  placeholder="VD: 12 Tuần / 1 Học kỳ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Học phí / Chính sách tài trợ
                </label>
                <input
                  type="text"
                  value={form.tuition_display}
                  onChange={(e) => handleField('tuition_display', e.target.value)}
                  placeholder="VD: Miễn phí tài trợ doanh nghiệp / 3.500.000 VNĐ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Quy mô sinh viên / học viên dự kiến
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={form.expected_students}
                  onChange={(e) => handleField('expected_students', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Ảnh bìa khóa học (URL tùy chọn)
                </label>
                <input
                  type="url"
                  value={form.banner_url}
                  onChange={(e) => handleField('banner_url', e.target.value)}
                  placeholder="https://... (để trống sẽ dùng ảnh mặc định)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tóm tắt đề cương, chuẩn đầu ra &amp; quyền lợi sinh viên khi liên kết doanh nghiệp *
                </label>
                <textarea
                  rows={4}
                  required
                  value={form.syllabus_summary}
                  onChange={(e) => handleField('syllabus_summary', e.target.value)}
                  placeholder="Mô tả các học phần chính, dự án thực tế từ doanh nghiệp, tiêu chí cấp chứng chỉ và cơ hội thực tập / tuyển dụng..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bằng việc gửi biểu mẫu, đại diện đơn vị xác nhận thông tin khóa học hợp pháp để thẩm định liên kết trên NexaLearn.
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-extrabold shadow-lg shadow-orange-500/25 flex items-center gap-2 transition cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{submitting ? 'Đang gửi hồ sơ...' : 'Gửi Hồ sơ Đăng ký Liên kết'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 4. TAB 2: DANH SÁCH CHƯƠNG TRÌNH ĐỐI TÁC ĐÃ CÔNG BỐ */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {loadingLists ? (
            <div className="p-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#FF6A00]" />
              <span>Đang tải danh sách chương trình đối tác...</span>
            </div>
          ) : approvedList.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Chưa có chương trình liên kết nào được công bố
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Các trường đại học và đơn vị đào tạo có thể đăng ký khóa học liên kết doanh nghiệp ở tab <strong>Đăng ký Khóa học Liên kết</strong> để Ban Quản trị thẩm định và công bố tại đây.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('register')}
                className="px-5 py-2.5 rounded-xl bg-[#FF6A00] text-white text-xs font-bold hover:bg-[#EA580C] transition cursor-pointer"
              >
                Đăng ký chương trình đầu tiên
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {approvedList.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-xl hover:border-[#FF6A00]/50 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-44 bg-slate-800 overflow-hidden">
                      <img
                        src={item.banner_url}
                        alt={item.course_title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[11px] font-black shadow-xs">
                        {item.institution_short}
                      </div>
                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#FF6A00] text-white text-[10px] font-bold">
                        {item.category}
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <p className="text-[11px] text-amber-300 font-bold truncate">{item.institution_name}</p>
                        <h3 className="text-sm font-extrabold line-clamp-2 leading-snug">{item.course_title}</h3>
                      </div>
                    </div>

                    <div className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <Handshake className="w-3.5 h-3.5 text-[#FF6A00] shrink-0" />
                        <span className="font-semibold">{item.partnership_goal}</span>
                      </div>
                      {item.enterprise_partners && (
                        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                          <Briefcase className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-bold">DN đồng hành: {item.enterprise_partners}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 pt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {item.duration_display}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> ~{item.expected_students} HV
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed pt-1">
                        {item.syllabus_summary}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-950/40">
                    <span className="text-xs font-extrabold text-[#FF6A00] truncate">{item.tuition_display}</span>
                    {item.website_url ? (
                      <a
                        href={item.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF6A00] flex items-center gap-1 shrink-0"
                      >
                        <Globe className="w-3.5 h-3.5" /> Website trường
                      </a>
                    ) : (
                      <span className="text-[11px] text-emerald-600 font-bold flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đối tác xác thực
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB 3: QUẢN LÝ HỒ SƠ ĐÃ GỬI & XÉT DUYỆT (ADMIN) */}
      {activeTab === 'manage' && isAuthenticated && (
        <div className="space-y-4">
          {manageList.length === 0 ? (
            <div className="p-10 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
              Chưa có hồ sơ đăng ký liên kết nào.
            </div>
          ) : (
            manageList.map((item) => {
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.PENDING;
              const BadgeIcon = badge.icon;
              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {item.institution_short}
                        </span>
                        <span className="text-xs font-bold text-[#FF6A00]">{item.category}</span>
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
                          <BadgeIcon className="w-3 h-3" />
                          {badge.label}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-1.5">
                        {item.course_title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.institution_name} • Đại diện: <strong>{item.contact_name}</strong> ({item.contact_email}
                        {item.contact_phone ? ` • ${item.contact_phone}` : ''})
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3.5">
                    <p><strong>Mục tiêu liên kết:</strong> {item.partnership_goal}</p>
                    {item.enterprise_partners && (
                      <p><strong>Doanh nghiệp đồng hành:</strong> {item.enterprise_partners}</p>
                    )}
                    <p><strong>Thời lượng &amp; Học phí:</strong> {item.duration_display} • {item.tuition_display} (~{item.expected_students} học viên)</p>
                    <p className="pt-1"><strong>Đề cương:</strong> {item.syllabus_summary}</p>
                  </div>

                  {item.admin_note && (
                    <p className="text-xs text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800">
                      <strong>Phản hồi Ban Quản trị:</strong> {item.admin_note}
                    </p>
                  )}

                  {isAdmin && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="text"
                        value={reviewNotes[item.id] ?? item.admin_note ?? ''}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Ghi chú thẩm định gửi về đại diện trường (tùy chọn)..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === item.id}
                          onClick={() => handleReview(item.id, 'APPROVED')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Duyệt &amp; Công bố</span>
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === item.id}
                          onClick={() => handleReview(item.id, 'REJECTED')}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
