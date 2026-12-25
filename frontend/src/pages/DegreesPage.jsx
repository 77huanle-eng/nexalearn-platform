import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  Building2,
  Calendar,
  Clock,
  DollarSign,
  Search,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Award,
  Video,
  Play,
  FileText,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  X,
  Mail,
  Send,
  Star,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { degreesApi, partnersApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';

// =========================================================================
// 1. DATA REPOSITORY: ACCREDITED UNIVERSITY DEGREE PROGRAMS (NO PLACEHOLDERS)
// =========================================================================

function formatUpcomingDeadline(month, day, year) {
  const now = new Date();
  let targetYear = year;
  const candidate = new Date(Date.UTC(targetYear, month - 1, day, 23, 59, 59));
  if (candidate < now) {
    targetYear = now.getUTCFullYear() + 1;
  }
  return `${String(day).padStart(2, '0')} Tháng ${month}, ${targetYear}`;
}

function classifyWebinarByDate(wb) {
  const base = { ...wb };
  if (base.type === 'recorded' || base.event_status === 'recorded') {
    return { ...base, event_status: 'recorded' };
  }
  if (base.event_status === 'past') {
    return {
      ...base,
      type: 'recorded',
      tag: base.tag || 'ĐÃ DIỄN RA • XEM LẠI',
      seatsLeft: null,
      event_status: 'past',
    };
  }
  if (base.scheduledAt) {
    const sched = new Date(base.scheduledAt);
    if (!Number.isNaN(sched.getTime()) && sched < new Date()) {
      return {
        ...base,
        type: 'recorded',
        tag: 'ĐÃ DIỄN RA • XEM LẠI',
        seatsLeft: null,
        event_status: 'past',
      };
    }
  }
  return { ...base, event_status: base.event_status || 'upcoming' };
}

const DEGREE_PROGRAMS = [
  {
    id: 'illinois-imba',
    university: 'University of Illinois Urbana-Champaign',
    universityShort: 'UIUC',
    logo: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600&auto=format&fit=crop&q=80',
    title: 'Master of Business Administration (iMBA)',
    level: "Master's Degree",
    subject: 'Business & MBA',
    tuition: 24900,
    tuitionDisplay: '$24,900 USD (~620 triệu VNĐ)',
    durationMonths: 24,
    durationDisplay: '24 - 36 Tháng (Linh hoạt)',
    deadline: formatUpcomingDeadline(11, 15, 2026),
    admissionType: 'Performance-based Admission (Xét qua năng lực)',
    rank: 'Online MBA tham khảo theo chương trình đối tác (dữ liệu đồ án)',
    credits: '72 Tín chỉ',
    featured: true,
  },
  {
    id: 'london-bsc-cs',
    university: 'University of London',
    universityShort: 'UOL',
    logo: 'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&auto=format&fit=crop&q=80',
    title: 'Bachelor of Science in Computer Science',
    level: "Bachelor's Degree",
    subject: 'Computer Science & IT',
    tuition: 16800,
    tuitionDisplay: '$16,800 USD (~420 triệu VNĐ)',
    durationMonths: 36,
    durationDisplay: '36 - 72 Tháng',
    deadline: formatUpcomingDeadline(12, 1, 2026),
    admissionType: 'Xét tuyển học bạ THPT hoặc Tín chỉ chuyển tiếp',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '360 UK Credits (120 ECTS)',
    featured: true,
  },
  {
    id: 'colorado-msds',
    university: 'University of Colorado Boulder',
    universityShort: 'CU Boulder',
    logo: 'https://images.unsplash.com/photo-1562774053-701939374585?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&auto=format&fit=crop&q=80',
    title: 'Master of Science in Data Science (MS-DS)',
    level: "Master's Degree",
    subject: 'Data Science & AI',
    tuition: 15750,
    tuitionDisplay: '$15,750 USD (~390 triệu VNĐ)',
    durationMonths: 18,
    durationDisplay: '12 - 24 Tháng',
    deadline: 'Tuyển sinh mở quanh năm (Không cần GRE/GMAT)',
    admissionType: '100% Nhận học theo năng lực làm bài',
    rank: 'Thông tin minh họa trong đồ án',
    credits: '30 Tín chỉ học thuật',
    featured: true,
  },
  {
    id: 'michigan-mads',
    university: 'University of Michigan',
    universityShort: 'UMich',
    logo: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=600&auto=format&fit=crop&q=80',
    title: 'Master of Applied Data Science (MADS)',
    level: "Master's Degree",
    subject: 'Data Science & AI',
    tuition: 32000,
    tuitionDisplay: '$32,000 USD (~800 triệu VNĐ)',
    durationMonths: 24,
    durationDisplay: '12 - 36 Tháng',
    deadline: formatUpcomingDeadline(11, 20, 2026),
    admissionType: 'Hồ sơ năng lực & Bài kiểm tra đầu vào Python/SQL',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '34 Tín chỉ',
    featured: false,
  },
  {
    id: 'imperial-gmph',
    university: 'Imperial College London',
    universityShort: 'Imperial',
    logo: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&auto=format&fit=crop&q=80',
    title: 'Global Master of Public Health (GMPH)',
    level: "Master's Degree",
    subject: 'Public Health & Medicine',
    tuition: 26500,
    tuitionDisplay: '$26,500 USD (~660 triệu VNĐ)',
    durationMonths: 24,
    durationDisplay: '24 Tháng',
    deadline: formatUpcomingDeadline(12, 10, 2026),
    admissionType: 'Xét duyệt hồ sơ học thuật & Thư giới thiệu',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '180 ECTS',
    featured: false,
  },
  {
    id: 'northeastern-msm',
    university: 'Northeastern University',
    universityShort: 'NEU',
    logo: 'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=600&auto=format&fit=crop&q=80',
    title: 'Master of Science in Management (MSM)',
    level: "Master's Degree",
    subject: 'Business & MBA',
    tuition: 18500,
    tuitionDisplay: '$18,500 USD (~460 triệu VNĐ)',
    durationMonths: 18,
    durationDisplay: '12 - 18 Tháng',
    deadline: formatUpcomingDeadline(12, 5, 2026),
    admissionType: 'Xét tuyển linh hoạt cho người đã đi làm',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '30 Tín chỉ',
    featured: false,
  },
  {
    id: 'unt-baas',
    university: 'University of North Texas',
    universityShort: 'UNT',
    logo: 'https://images.unsplash.com/photo-1562774053-701939374585?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=600&auto=format&fit=crop&q=80',
    title: 'Bachelor of Applied Arts and Sciences (B.A.A.S.)',
    level: "Bachelor's Degree",
    subject: 'Business & MBA',
    tuition: 14900,
    tuitionDisplay: '$14,900 USD (~370 triệu VNĐ)',
    durationMonths: 24,
    durationDisplay: '12 - 36 Tháng',
    deadline: formatUpcomingDeadline(11, 18, 2026),
    admissionType: 'Chuyển tiếp tối đa đến 90 tín chỉ đại học cũ',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '120 Tín chỉ Cử nhân',
    featured: false,
  },
  {
    id: 'asu-bsit',
    university: 'Arizona State University',
    universityShort: 'ASU',
    logo: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=120&auto=format&fit=crop&q=80',
    bannerImage: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=600&auto=format&fit=crop&q=80',
    title: 'Bachelor of Science in Information Technology',
    level: "Bachelor's Degree",
    subject: 'Computer Science & IT',
    tuition: 19200,
    tuitionDisplay: '$19,200 USD (~480 triệu VNĐ)',
    durationMonths: 36,
    durationDisplay: '36 Tháng',
    deadline: formatUpcomingDeadline(11, 30, 2026),
    admissionType: 'Nhập học mở theo tiến độ học trực tuyến',
    rank: 'Chương trình tham khảo (dữ liệu mô phỏng trong đồ án)',
    credits: '120 Tín chỉ',
    featured: false,
  },
];

// Dữ liệu Webinar trực tiếp & Video sự kiện
const WEBINARS_DATA = [
  {
    id: 'webinar-1',
    type: 'live',
    scheduledAt: '2026-11-12T12:30:00Z',
    tag: 'TRỰC TIẾP (LIVE WEBINAR)',
    date: '19:30 - Thứ Tư, 12 Tháng 11, 2026',
    title: 'Quy trình Tuyển sinh & Cơ hội Học bổng iMBA University of Illinois',
    speaker: 'Prof. Gary Hecht & Ban Tuyển sinh Illinois Gies',
    university: 'University of Illinois Urbana-Champaign',
    seatsLeft: 'Còn 24 chỗ',
  },
  {
    id: 'webinar-2',
    type: 'live',
    scheduledAt: '2026-11-15T13:00:00Z',
    tag: 'TRỰC TIẾP (LIVE WEBINAR)',
    date: '20:00 - Thứ Bảy, 15 Tháng 11, 2026',
    title: 'Nhận học theo năng lực: Học Thạc sĩ Khoa học Dữ liệu không cần GRE/GMAT',
    speaker: 'Dr. Jane Thorne, Trưởng khoa Trực tuyến CU Boulder',
    university: 'University of Colorado Boulder',
    seatsLeft: 'Còn 18 chỗ',
  },
  {
    id: 'webinar-3',
    type: 'recorded',
    tag: 'VIDEO THÔNG TIN ĐÃ GHI HÌNH',
    date: 'Thời lượng: 45 Phút • Xem theo nhu cầu',
    title: 'Trải nghiệm học Cử nhân Khoa học Máy tính University of London',
    speaker: 'Alumni Panel & Giảng viên Goldsmiths',
    university: 'University of London',
    views: '3,420 lượt xem',
  },
].map(classifyWebinarByDate);

// Đội ngũ Giảng viên Đẳng cấp
const FACULTY_DATA = [
  {
    name: 'Prof. Gary Hecht',
    title: 'Associate Dean & Professor of Accountancy',
    university: 'University of Illinois Urbana-Champaign',
    avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=300&auto=format&fit=crop&q=80',
    bio: 'Chuyên gia hàng đầu thế giới về Kế toán quản trị và Chiến lược vận hành doanh nghiệp đa quốc gia.',
  },
  {
    name: 'Dr. Morgan Frank',
    title: 'Assistant Professor of Informatics & AI',
    university: 'University of Pittsburgh & MIT Media Lab',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=300&auto=format&fit=crop&q=80',
    bio: 'Nghiên cứu sinh trưởng về Tương lai của Việc làm dưới tác động của Trí tuệ Nhân tạo và Hệ thống Tự hành.',
  },
  {
    name: 'Dr. Julia Lane',
    title: 'Professor of Public Policy & Data Science',
    university: 'New York University (NYU)',
    avatar: 'https://images.unsplash.com/photo-1580894732444-8ecded7900cd?w=300&auto=format&fit=crop&q=80',
    bio: 'Cố vấn dữ liệu chiến lược cho Ngân hàng Thế giới (World Bank) và Quỹ Khoa học Quốc gia Hoa Kỳ.',
  },
  {
    name: 'Dr. Raj Rajkumar',
    title: 'Professor of Electrical & Computer Engineering',
    university: 'Carnegie Mellon University',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
    bio: 'Tiên phong trong lĩnh vực Hệ thống Nhúng An toàn và Mật mã học Bảo vệ Cơ sở Hạ tầng Trọng yếu.',
  },
];

// Trải nghiệm học viên thực tế (Testimonials)
const TESTIMONIALS_DATA = [
  {
    quote:
      'Chương trình iMBA trên NexaLearn đã thay đổi hoàn toàn sự nghiệp của tôi. Tôi có thể học khi đi công tác và áp dụng ngay chiến lược vào việc điều hành doanh nghiệp thực tế ngày hôm sau.',
    author: 'Patricia Ribeiro Peña',
    role: 'Giám đốc Tiếp thị Toàn cầu',
    program: 'iMBA - University of Illinois',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  },
  {
    quote:
      'Chất lượng giáo trình từ trường Đại học London vô cùng khắt khe và thực tiễn. Nhờ tấm bằng cử nhân này, tôi đã được tập đoàn công nghệ hàng đầu tại Singapore tuyển dụng.',
    author: 'David Kovacs',
    role: 'Senior Software Engineer',
    program: 'BSc Computer Science - University of London',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  },
  {
    quote:
      'Cơ chế nhận học theo năng lực (Performance-based) của CU Boulder cho phép tôi chứng minh khả năng mà không cần mất cả năm ôn thi GRE. Học phí trả theo từng môn cực kỳ nhẹ nhàng.',
    author: 'Mai Anh Nguyễn',
    role: 'Lead Data Scientist',
    program: 'MS in Data Science - CU Boulder',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  },
];

// Câu hỏi thường gặp (FAQ Accordion)
const FAQ_DATA = [
  {
    question: 'Bằng trực tuyến trên NexaLearn có giống bằng tốt nghiệp học trực tiếp tại trường không?',
    answer:
      'Hoàn toàn giống nhau! Bằng tốt nghiệp cử nhân và thạc sĩ do chính trường đại học danh tiếng cấp, có giá trị học thuật và pháp lý tương đương 100% với văn bằng của sinh viên học tại khuôn viên trường. Trên văn bằng không ghi chữ "học trực tuyến", và học viên tốt nghiệp được mời tham dự lễ tốt nghiệp trực tiếp tại trường.',
  },
  {
    question: 'Quy trình xét tuyển theo năng lực (Performance-based Admission) hoạt động như thế nào?',
    answer:
      'Với các chương trình như University of Colorado Boulder, bạn không cần nộp hồ sơ xét duyệt phức tạp, không cần thi SAT/GRE/GMAT, và không cần thư giới thiệu. Bạn chỉ cần đăng ký các học phần nền tảng và đạt điểm B trở lên là được trường chính thức công nhận và nhập học bằng chính quy.',
  },
  {
    question: 'Tôi có thể chuyển đổi tín chỉ từ trường đại học khác sang không?',
    answer:
      'Có! Nhiều trường đối tác (ví dụ Đại học North Texas) cho phép bạn chuyển tiếp tối đa đến 90 tín chỉ đại học đã tích lũy trước đây, giúp bạn rút ngắn thời gian lấy bằng cử nhân chỉ còn từ 12 đến 18 tháng.',
  },
  {
    question: 'Học phí thanh toán như thế nào? Có phải đóng toàn bộ một lần không?',
    answer:
      'Bạn KHÔNG phải đóng trọn gói toàn bộ học phí một lần. Bạn chỉ thanh toán học phí theo từng môn học (pay-as-you-go) khi bạn đăng ký môn vào đầu mỗi kỳ học, giúp bạn chủ động hoàn toàn về mặt tài chính.',
  },
  {
    question: 'NexaLearn có trực tiếp cấp văn bằng quốc tế không?',
    answer:
      'NexaLearn cấp chứng chỉ hoàn thành các khóa trên hệ thống. Thông tin chương trình quốc tế trên trang này là ví dụ tham khảo và cần kiểm tra trực tiếp với từng trường.',
  },
];

// =========================================================================
// 2. MAIN COMPONENT: DegreesPage
// =========================================================================

export default function DegreesPage() {
  const navigate = useNavigate();
  const { addToast, user, isAuthenticated, fetchNotifications, openAuthModal } = useAppStore();

  // Filters State
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('ALL'); // 'ALL' | "Bachelor's Degree" | "Master's Degree"
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [selectedTuition, setSelectedTuition] = useState('ALL');
  const [selectedDuration, setSelectedDuration] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Webinars & Inquiries State (Backed by MySQL via degreesApi)
  const [webinars, setWebinars] = useState(WEBINARS_DATA);
  const [inquiries, setInquiries] = useState([]);
  const [approvedPartnerPrograms, setApprovedPartnerPrograms] = useState([]);
  const [rsvpLoadingId, setRsvpLoadingId] = useState(null);
  const [submittingInquiry, setSubmittingInquiry] = useState(false);

  // Modal Email Info Request
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [infoForm, setInfoForm] = useState({
    name: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    educationLevel: 'Đại học / Cử nhân',
    notes: '',
    degreeInterest: DEGREE_PROGRAMS[0]?.title || '',
  });

  useEffect(() => {
    if (user) {
      setInfoForm((prev) => ({
        ...prev,
        name: prev.name || user.full_name || '',
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || '',
      }));
    }
  }, [user]);

  const loadDegreesData = async () => {
    try {
      const wbRes = await degreesApi.getWebinars();
      const wbItems = Array.isArray(wbRes) ? wbRes : wbRes?.items || [];
      if (wbItems.length > 0) {
        setWebinars(wbItems.map(classifyWebinarByDate));
      }
    } catch { }

    try {
      const pRes = await partnersApi.getProposals({ scope: 'approved' });
      setApprovedPartnerPrograms(Array.isArray(pRes?.items) ? pRes.items : []);
    } catch { }

    if (localStorage.getItem('access_token')) {
      try {
        const inqRes = await degreesApi.getInquiries({ mine_only: true });
        const inqItems = Array.isArray(inqRes) ? inqRes : inqRes?.items || [];
        setInquiries(inqItems);
      } catch { }
    } else {
      setInquiries([]);
    }
  };

  useEffect(() => {
    loadDegreesData();
  }, [isAuthenticated]);

  useEffect(() => {
    const offInq = realtimeClient.on('DEGREE_INQUIRY_CREATED', loadDegreesData);
    const offWb = realtimeClient.on('WEBINAR_REGISTERED', loadDegreesData);
    const offPartner = realtimeClient.on('PARTNER_PROPOSAL_UPDATED', loadDegreesData);
    return () => {
      offInq();
      offWb();
      offPartner();
    };
  }, []);

  // FAQ Accordion State
  const [expandedFaq, setExpandedFaq] = useState({ 0: true });

  const toggleFaq = (idx) => {
    setExpandedFaq((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  // Filter Logic
  const filteredDegrees = useMemo(() => {
    return DEGREE_PROGRAMS.filter((deg) => {
      // Search Keyword
      if (searchKeyword.trim()) {
        const kw = searchKeyword.toLowerCase();
        const matchTitle = deg.title.toLowerCase().includes(kw);
        const matchUniv = deg.university.toLowerCase().includes(kw);
        const matchSubject = deg.subject.toLowerCase().includes(kw);
        if (!matchTitle && !matchUniv && !matchSubject) return false;
      }

      // Degree Level
      if (selectedLevel !== 'ALL' && deg.level !== selectedLevel) {
        return false;
      }

      // Subject
      if (selectedSubject !== 'ALL' && deg.subject !== selectedSubject) {
        return false;
      }

      // Tuition
      if (selectedTuition === 'UNDER_20K' && deg.tuition >= 20000) return false;
      if (selectedTuition === '20K_30K' && (deg.tuition < 20000 || deg.tuition > 30000)) return false;
      if (selectedTuition === 'ABOVE_30K' && deg.tuition <= 30000) return false;

      // Duration
      if (selectedDuration === 'SHORT' && deg.durationMonths > 24) return false;
      if (selectedDuration === 'LONG' && deg.durationMonths <= 24) return false;

      return true;
    });
  }, [searchKeyword, selectedLevel, selectedSubject, selectedTuition, selectedDuration]);

  // Pagination Logic
  const totalPages = Math.ceil(filteredDegrees.length / itemsPerPage) || 1;
  const currentDegrees = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredDegrees.slice(start, start + itemsPerPage);
  }, [filteredDegrees, currentPage]);

  const handleResetFilters = () => {
    setSearchKeyword('');
    setSelectedLevel('ALL');
    setSelectedSubject('ALL');
    setSelectedTuition('ALL');
    setSelectedDuration('ALL');
    setCurrentPage(1);
  };

  // Submit Degree Inquiry to Backend API
  const handleInfoSubmit = async (e) => {
    e.preventDefault();
    if (submittingInquiry) return;
    const matchedProgram =
      DEGREE_PROGRAMS.find((p) => p.title === infoForm.degreeInterest) || DEGREE_PROGRAMS[0];

    setSubmittingInquiry(true);
    try {
      const res = await degreesApi.submitInquiry({
        program_id: matchedProgram?.id || 'custom-degree',
        program_title: infoForm.degreeInterest || matchedProgram?.title,
        university: matchedProgram?.university || '',
        full_name: infoForm.name.trim(),
        email: infoForm.email.trim(),
        phone: infoForm.phone.trim() || null,
        education_level: infoForm.educationLevel || null,
        notes: infoForm.notes?.trim() || null,
      });

      if (res?.inquiry) {
        setInquiries((prev) => [res.inquiry, ...prev.filter((item) => item.id !== res.inquiry.id)]);
      }
      await Promise.allSettled([loadDegreesData(), fetchNotifications?.()]);

      setInfoModalOpen(false);
      setInfoForm((prev) => ({ ...prev, notes: '' }));
      addToast({
        type: 'success',
        title: 'Đã gửi hồ sơ tư vấn thành công!',
        message: `Yêu cầu tư vấn chương trình "${infoForm.degreeInterest}" đã được ghi nhận vào hệ thống.`,
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Gửi hồ sơ thất bại',
        message: parseFastAPIError(err),
        duration: 4000,
      });
    } finally {
      setSubmittingInquiry(false);
    }
  };

  // Register Webinar RSVP via Backend API
  const handleWebinarRsvp = async (wb) => {
    if (!wb || rsvpLoadingId) return;
    if (!isAuthenticated && (!infoForm.name.trim() || !infoForm.email.trim())) {
      addToast({
        type: 'info',
        title: 'Đăng nhập để giữ chỗ Webinar',
        message: 'Vui lòng đăng nhập tài khoản NexaLearn để đăng ký tham gia hội thảo.',
        duration: 3500,
      });
      openAuthModal?.('login');
      return;
    }

    setRsvpLoadingId(wb.id);
    try {
      const res = await degreesApi.registerWebinar(wb.id, {
        full_name: user?.full_name || infoForm.name.trim() || undefined,
        email: user?.email || infoForm.email.trim() || undefined,
        phone: user?.phone || infoForm.phone.trim() || undefined,
        webinar_title: wb.title,
      });

      await Promise.allSettled([loadDegreesData(), fetchNotifications?.()]);

      addToast({
        type: 'success',
        title: res?.already_registered ? 'Bạn đã giữ chỗ trước đó' : 'Đăng ký Webinar thành công!',
        message: `Đã xác nhận giữ chỗ cho sự kiện "${wb.title}".`,
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Đăng ký Webinar thất bại',
        message: parseFastAPIError(err),
        duration: 4000,
      });
    } finally {
      setRsvpLoadingId(null);
    }
  };

  return (
    <div className="space-y-12 pb-20">
      <div role="note" className="mx-auto my-3 max-w-6xl rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        Dữ liệu minh họa cho đồ án. Thông tin tuyển sinh, học phí và văn bằng cần được xác nhận trực tiếp với cơ sở đào tạo.
      </div>
      {/* ========================================================================= */}
      {/* 1. HERO SECTION (NEXALEARN SIGNATURE DARK UI #10182B)                   */}
      {/* ========================================================================= */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#10182B] text-white p-4 sm:p-10 lg:p-16 shadow-2xl border border-[#27334B]">
        {/* Ambient background spheres */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-4xl space-y-4 sm:space-y-6">
          <div className="flex items-center gap-2 text-[10px] sm:text-xs font-black uppercase tracking-wider text-blue-300">
            <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            <span>NexaLearn Online Degrees &bull; Văn Bằng Quốc Tế</span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
            Online degrees from accredited universities
          </h1>

          <p className="text-xs sm:text-base text-slate-200 leading-relaxed font-normal max-w-2xl line-clamp-3 sm:line-clamp-none">
            Explore online degree programs from top universities. Compare bachelor's and master's degrees,
            learn how transfer credits and admissions work, and start with online degree courses you can
            take from anywhere.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 pt-1 sm:pt-2">
            <button
              type="button"
              onClick={() => setInfoModalOpen(true)}
              className="px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-xl bg-white hover:bg-slate-100 text-[#00254D] text-xs sm:text-sm font-bold transition shadow-xl hover:shadow-2xl flex items-center gap-2 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF6A00]" />
              <span>Gửi thông tin cho tôi qua email</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/partners')}
              className="px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold shadow-xl shadow-orange-500/25 transition cursor-pointer flex items-center gap-2"
            >
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Dành cho Trường học &amp; Doanh nghiệp</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('degrees-catalog-grid');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-xl bg-blue-700/60 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold border border-blue-400/40 transition cursor-pointer flex items-center gap-2"
            >
              <span>Xem tất cả chương trình</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {/* Quick Stats Highlights */}
          <div className="pt-4 sm:pt-8 mt-4 sm:mt-6 border-t border-blue-800/60 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center sm:text-left">
            <div>
              <div className="text-xl sm:text-3xl font-extrabold text-white">40+</div>
              <div className="text-[11px] sm:text-xs text-blue-200 mt-0.5">Bằng Cử nhân &amp; Thạc sĩ</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-amber-300">Top 1%</div>
              <div className="text-xs text-blue-200 mt-0.5">Đại học danh tiếng toàn cầu</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-emerald-400">60%</div>
              <div className="text-xs text-blue-200 mt-0.5">Tiết kiệm học phí & chi phí ăn ở</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-purple-300">100%</div>
              <div className="text-xs text-blue-200 mt-0.5">Học trực tuyến linh hoạt</div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 1B. CỔNG ĐỐI TÁC TRƯỜNG HỌC & CHƯƠNG TRÌNH LIÊN KẾT DOANH NGHIỆP ĐÃ DUYỆT */}
      {/* ========================================================================= */}
      <section className="rounded-3xl border border-orange-200/80 dark:border-orange-900/50 bg-gradient-to-r from-orange-50 via-amber-50/60 to-white dark:from-slate-900 dark:via-orange-950/20 dark:to-slate-900 p-6 sm:p-8 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-[#FF6A00]/15 text-[#FF6A00]">
              <Building2 className="w-3.5 h-3.5" />
              <span>CỔNG ĐỐI TÁC TRƯỜNG HỌC &amp; LIÊN KẾT DOANH NGHIỆP</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Trường Đại học / Học viện đăng ký Khóa học Liên kết Doanh nghiệp
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Các trường đại học, cao đẳng và tổ chức đào tạo có thể đăng ký trực tiếp chương trình liên kết tuyển dụng, thực tập, học bổng hoặc chứng chỉ doanh nghiệp tại Cổng Đối tác riêng của NexaLearn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/partners')}
            className="px-5 py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-extrabold shadow-md shadow-orange-500/20 flex items-center gap-2 shrink-0 self-start md:self-auto cursor-pointer transition"
          >
            <Building2 className="w-4 h-4" />
            <span>Mở Cổng Đăng Ký Đối Tác</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {approvedPartnerPrograms.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {approvedPartnerPrograms.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-xs hover:border-[#FF6A00]/50 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-orange-100 dark:bg-orange-950/60 text-[#FF6A00]">
                      {item.institution_short}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      {item.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                    {item.course_title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.institution_name}
                  </p>
                  {item.enterprise_partners && (
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                      DN liên kết: {item.enterprise_partners}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="font-bold text-[#FF6A00] truncate">{item.tuition_display}</span>
                  <button
                    type="button"
                    onClick={() => navigate('/partners')}
                    className="font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF6A00] flex items-center gap-0.5 shrink-0 cursor-pointer"
                  >
                    <span>Chi tiết</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 2. DEGREE FILTER BAR (SEARCH & MULTI-DROPDOWNS)                          */}
      {/* ========================================================================= */}
      <section id="degrees-catalog-grid" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex flex-wrap items-center gap-2">
              <span>Chương Trình Đào Tạo Được Công Nhận</span>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-[#FF6A00] dark:text-blue-300 whitespace-nowrap shrink-0">
                {filteredDegrees.length} chương trình
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              So sánh mức học phí, thời hạn nộp hồ sơ và điều kiện xét tuyển học thuật
            </p>
          </div>

          {/* Reset Filters Link */}
          {(searchKeyword || selectedLevel !== 'ALL' || selectedSubject !== 'ALL' || selectedTuition !== 'ALL') && (
            <button
              onClick={handleResetFilters}
              className="text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline flex items-center gap-1 self-start md:self-auto cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>

        {/* Filter Controls Grid */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* 1. Search Keyword */}
          <div className="relative lg:col-span-1">
            <input
              type="text"
              placeholder="Tìm theo tên trường, ngành..."
              value={searchKeyword}
              onChange={(e) => {
                setSearchKeyword(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#FF6A00]"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          {/* 2. Level Filter */}
          <div>
            <select
              value={selectedLevel}
              onChange={(e) => {
                setSelectedLevel(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="ALL">Bậc bằng cấp: Tất cả</option>
              <option value="Bachelor's Degree">Bằng Cử nhân (Bachelor's)</option>
              <option value="Master's Degree">Bằng Thạc sĩ (Master's)</option>
            </select>
          </div>

          {/* 3. Subject Filter */}
          <div>
            <select
              value={selectedSubject}
              onChange={(e) => {
                setSelectedSubject(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="ALL">Lĩnh vực: Tất cả</option>
              <option value="Business & MBA">Business & MBA</option>
              <option value="Computer Science & IT">Computer Science & IT</option>
              <option value="Data Science & AI">Data Science & AI</option>
              <option value="Public Health & Medicine">Public Health & Medicine</option>
            </select>
          </div>

          {/* 4. Tuition Filter */}
          <div>
            <select
              value={selectedTuition}
              onChange={(e) => {
                setSelectedTuition(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="ALL">Học phí: Mọi mức giá</option>
              <option value="UNDER_20K">Dưới $20,000 USD</option>
              <option value="20K_30K">$20,000 - $30,000 USD</option>
              <option value="ABOVE_30K">Trên $30,000 USD</option>
            </select>
          </div>

          {/* 5. Duration Filter */}
          <div>
            <select
              value={selectedDuration}
              onChange={(e) => {
                setSelectedDuration(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
            >
              <option value="ALL">Thời lượng: Tất cả</option>
              <option value="SHORT">12 - 24 Tháng (Tăng tốc)</option>
              <option value="LONG">Trên 24 Tháng (Chuẩn ĐH)</option>
            </select>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 3. UNIVERSITY DEGREE CARDS GRID                                          */}
        {/* ========================================================================= */}
        {currentDegrees.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <Building2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
              Không tìm thấy chương trình cấp bằng phù hợp
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Vui lòng thử chọn lại bậc bằng cấp, mức học phí hoặc bấm đặt lại toàn bộ bộ lọc.
            </p>
            <button
              onClick={handleResetFilters}
              className="mt-4 px-4 py-2 rounded-xl bg-[#FF6A00] text-white text-xs font-bold"
            >
              Đặt Lại Bộ Lọc
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {currentDegrees.map((deg) => (
              <div
                key={deg.id}
                className="group relative flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 hover:-translate-y-1"
              >
                {/* Degree Card Top Image / Banner */}
                <div className="relative h-40 overflow-hidden bg-slate-900">
                  <img
                    src={deg.bannerImage}
                    alt={deg.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />

                  {/* University Badge on Card */}
                  <div className="absolute top-3 left-3 flex items-center gap-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-2.5 py-1 rounded-lg shadow-md border border-white/20">
                    <img
                      src={deg.logo}
                      alt={deg.university}
                      className="w-5 h-5 rounded-sm object-cover"
                    />
                    <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                      {deg.universityShort}
                    </span>
                  </div>

                  {/* Level Pill */}
                  <div className="absolute top-3 right-3 bg-[#FF6A00] text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-md">
                    {deg.level}
                  </div>

                  {/* Admission Badge at bottom of image */}
                  <div className="absolute bottom-2 left-3 right-3 flex items-center gap-1.5 text-[10px] text-amber-300 font-semibold truncate drop-shadow">
                    <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>{deg.admissionType}</span>
                  </div>
                </div>

                {/* Degree Body Details */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                      {deg.university}
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#FF6A00] dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                      {deg.title}
                    </h3>

                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span>Thời lượng: <strong>{deg.durationDisplay}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>Học phí: <strong className="text-emerald-600 dark:text-emerald-400">{deg.tuitionDisplay}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Deadline & CTA */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>Hạn nộp: {deg.deadline}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setInfoForm((prev) => ({ ...prev, degreeInterest: deg.title }));
                          setInfoModalOpen(true);
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Nhận Tài Liệu & Tư Vấn</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-6">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Trang Trước
            </button>
            {Array.from({ length: totalPages }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentPage(idx + 1)}
                className={`w-9 h-9 rounded-xl text-xs font-bold transition ${currentPage === idx + 1
                    ? 'bg-[#FF6A00] text-white shadow-md'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
              >
                {idx + 1}
              </button>
            ))}
            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Trang Sau
            </button>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 4. DUYỆT THEO CẤP ĐỘ CHƯƠNG TRÌNH (BROWSE BY DEGREE LEVEL)                 */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-6">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Duyệt theo cấp độ chương trình đào tạo
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Bachelor's Degrees */}
          <div
            onClick={() => {
              setSelectedLevel("Bachelor's Degree");
              const el = document.getElementById('degrees-catalog-grid');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-blue-500 shadow-sm hover:shadow-lg transition cursor-pointer space-y-3 group"
          >
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400 w-fit">
              <GraduationCap className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-[#FF6A00] transition">
              Bachelor's Degrees (Bằng Cử Nhân)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Bắt đầu hành trình đại học hoặc hoàn thành tấm bằng cử nhân còn dang dở với chính sách
              chuyển đổi tới 90 tín chỉ đã học từ trước.
            </p>
            <div className="text-xs font-bold text-[#FF6A00] dark:text-blue-400 flex items-center gap-1">
              <span>Xem các chương trình Cử nhân</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Card 2: Master's Degrees */}
          <div
            onClick={() => {
              setSelectedLevel("Master's Degree");
              const el = document.getElementById('degrees-catalog-grid');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-purple-500 shadow-sm hover:shadow-lg transition cursor-pointer space-y-3 group"
          >
            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 w-fit">
              <Award className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-purple-600 transition">
              Master's Degrees (Bằng Thạc Sĩ)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Nâng tầm vị thế lãnh đạo với bằng Thạc sĩ Quản trị Kinh doanh (MBA), Khoa học Dữ liệu và
              Khoa học Máy tính từ các trường đại học Top 50 thế giới.
            </p>
            <div className="text-xs font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1">
              <span>Xem các chương trình Thạc sĩ</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>

          {/* Card 3: Performance-based Admission */}
          <div
            onClick={() => {
              setSelectedSubject('Data Science & AI');
              const el = document.getElementById('degrees-catalog-grid');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-emerald-500 shadow-sm hover:shadow-lg transition cursor-pointer space-y-3 group"
          >
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 w-fit">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 transition">
              Tuyển Sinh Theo Năng Lực (No GRE/GMAT)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Nhận học không cần hồ sơ xét duyệt phức tạp. Vượt qua 3 học phần đầu với kết quả tốt để
              được trường chính thức cấp mã số sinh viên chính quy.
            </p>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <span>Khám phá tuyển sinh năng lực</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 5. LIVE WEBINARS & UPCOMING INFORMATION SESSIONS                         */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2">
              <Video className="w-6 h-6 text-red-500" />
              <span>Hội thảo trực tuyến & Lưu trữ sự kiện</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Tự động phân loại sự kiện sắp diễn ra và bản ghi đã kết thúc theo thời gian thực
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {webinars.map((wb) => {
            const isRegistered = Boolean(wb.is_registered);
            const isBusy = rsvpLoadingId === wb.id;
            return (
              <div
                key={wb.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${wb.type === 'live'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                    >
                      {wb.tag}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {wb.seatsLeft || (wb.registered_count !== undefined ? `${wb.registered_count} đã đăng ký` : wb.views)}
                    </span>
                  </div>

                  <div className="text-xs text-[#FF6A00] dark:text-blue-400 font-bold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{wb.date}</span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {wb.title}
                  </h3>

                  <p className="text-xs text-slate-500">
                    Diễn giả: <strong>{wb.speaker}</strong> ({wb.university})
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isRegistered || isBusy}
                  onClick={() => handleWebinarRsvp(wb)}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${isRegistered
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-default'
                      : 'bg-[#FF6A00] hover:bg-[#EA580C] text-white shadow-xs cursor-pointer disabled:opacity-60'
                    }`}
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang giữ chỗ...</span>
                    </>
                  ) : isRegistered ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đã đăng ký giữ chỗ (RSVP)</span>
                    </>
                  ) : wb.type === 'live' ? (
                    <>
                      <Video className="w-3.5 h-3.5" />
                      <span>Đăng ký giữ chỗ (RSVP)</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Đăng ký nhận link Video</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* User Submitted Inquiries History */}
        {isAuthenticated && inquiries.length > 0 && (
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF6A00]" />
                <span>Hồ sơ tư vấn bằng cấp bạn đã gửi ({inquiries.length})</span>
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {inquiries.slice(0, 6).map((inq) => (
                <div
                  key={inq.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-white truncate">
                      {inq.program_title || inq.program_id}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {inq.university ? `${inq.university} • ` : ''}
                      {inq.created_at ? new Date(inq.created_at).toLocaleDateString('vi-VN') : ''}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
                    {inq.status || 'SUBMITTED'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 6. LỢI ÍCH & CAM KẾT VÀNG TỪ NỀN TẢNG NEXALEARN DEGREES                     */}
      {/* ========================================================================= */}
      <section className="p-8 sm:p-12 rounded-3xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Vì sao hàng ngàn chuyên gia chọn học bằng đại học trên NexaLearn?
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Mô hình giáo dục đại học đổi mới toàn diện, phá vỡ rào cản chi phí và địa lý
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Benefit 1 */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-xs">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950 text-[#FF6A00] w-fit">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Nhận học không cần thủ tục phức tạp
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Các chương trình tuyển sinh theo năng lực mở cửa cho mọi ứng viên. Chỉ cần hoàn thành tốt
              các môn mở đầu là bạn được cấp quyền học chính quy.
            </p>
          </div>

          {/* Benefit 2 */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-xs">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 w-fit">
              <DollarSign className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Học phí hợp lý, thanh toán linh hoạt
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Học phí chỉ bằng 1/3 so với du học trực tiếp. Thanh toán theo từng môn học khi đăng ký,
              không lo gánh nặng tài chính một lần.
            </p>
          </div>

          {/* Benefit 3 */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-xs">
            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600 w-fit">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Chất lượng từ đại học đỉnh cao
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Được giảng dạy bởi các giáo sư hàng đầu thế giới. Bằng tốt nghiệp do chính trường đại học
              đối tác trao tặng với giá trị công nhận toàn cầu.
            </p>
          </div>

          {/* Benefit 4 */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-xs">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 w-fit">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Thiết kế tối ưu cho người đi làm
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Học mọi lúc, mọi nơi trên máy tính hoặc điện thoại. Bài giảng video và tài liệu có sẵn
              24/7, dễ dàng cân đối công việc và gia đình.
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 7. VIDEO SHOWCASE & ALUMNI TESTIMONIALS                                  */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-6">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Lắng nghe chia sẻ từ cựu sinh viên trực tuyến
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS_DATA.map((t, idx) => (
            <div
              key={idx}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-amber-400">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed italic">
                  "{t.quote}"
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                <img
                  src={t.avatar}
                  alt={t.author}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-blue-500/20"
                />
                <div className="text-left">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t.author}</div>
                  <div className="text-[11px] text-slate-500">{t.role}</div>
                  <div className="text-[10px] font-semibold text-[#FF6A00] dark:text-blue-400">
                    {t.program}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 8. LEARN FROM EXPERT FACULTY                                             */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Học tập cùng đội ngũ giáo sư đẳng cấp quốc tế
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Các chuyên gia nghiên cứu và giảng viên đầu ngành trực tiếp dẫn dắt các môn học chuyên sâu
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {FACULTY_DATA.map((fac, idx) => (
            <div
              key={idx}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm text-center space-y-3"
            >
              <img
                src={fac.avatar}
                alt={fac.name}
                className="w-20 h-20 rounded-full object-cover mx-auto ring-4 ring-blue-500/20"
              />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{fac.name}</h3>
                <div className="text-[11px] font-semibold text-slate-500">{fac.title}</div>
                <div className="text-[10px] font-bold text-[#FF6A00] dark:text-blue-400 mt-0.5">
                  {fac.university}
                </div>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{fac.bio}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 9. FAQ ACCORDION SECTION                                                 */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-6 max-w-4xl mx-auto">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
            Câu Hỏi Thường Gặp Về Chương Trình Cấp Bằng Trực Tuyến
          </h2>
          <p className="text-xs text-slate-500">
            Giải đáp mọi băn khoăn về tính pháp lý, giá trị văn bằng và thời gian đào tạo
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_DATA.map((faq, idx) => {
            const isExpanded = !!expandedFaq[idx];
            return (
              <div
                key={idx}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs transition"
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(idx)}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 font-bold text-sm text-slate-900 dark:text-slate-100 hover:text-[#FF6A00] transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-blue-500 shrink-0" />
                    <span>{faq.question}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800/60 pt-3">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 10. MODAL GỬI THÔNG TIN CHƯƠNG TRÌNH QUA EMAIL                            */}
      {/* ========================================================================= */}
      {infoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in"
          onClick={() => setInfoModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-2xl space-y-5 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-[#FF6A00]">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Nhận Cẩm Nang Tuyển Sinh & Học Bổng
                  </h3>
                  <p className="text-xs text-slate-500">
                    Nội dung tham khảo về chương trình đào tạo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInfoSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Họ và tên của bạn *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Nhập họ và tên của bạn"
                  value={infoForm.name}
                  onChange={(e) => setInfoForm({ ...infoForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Địa chỉ Email nhận tài liệu *
                </label>
                <input
                  type="email"
                  required
                  placeholder="Nhập email của bạn"
                  value={infoForm.email}
                  onChange={(e) => setInfoForm({ ...infoForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Số điện thoại / Zalo tư vấn
                  </label>
                  <input
                    type="tel"
                    placeholder="Nhập số điện thoại liên hệ"
                    value={infoForm.phone}
                    onChange={(e) => setInfoForm({ ...infoForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Trình độ học vấn hiện tại
                  </label>
                  <select
                    value={infoForm.educationLevel}
                    onChange={(e) => setInfoForm({ ...infoForm, educationLevel: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
                  >
                    <option value="THPT / Cao đẳng">THPT / Cao đẳng</option>
                    <option value="Đại học / Cử nhân">Đại học / Cử nhân</option>
                    <option value="Thạc sĩ / Tiến sĩ">Thạc sĩ / Tiến sĩ</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Chương trình bằng cấp bạn quan tâm nhất
                </label>
                <select
                  value={infoForm.degreeInterest}
                  onChange={(e) => setInfoForm({ ...infoForm, degreeInterest: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00] cursor-pointer"
                >
                  {DEGREE_PROGRAMS.map((p) => (
                    <option key={p.id} value={p.title}>
                      {p.title} ({p.universityShort})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ghi chú thêm (tùy chọn)
                </label>
                <textarea
                  rows={2}
                  placeholder="Câu hỏi về học bổng, tín chỉ chuyển tiếp..."
                  value={infoForm.notes}
                  onChange={(e) => setInfoForm({ ...infoForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingInquiry}
                  className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
                >
                  {submittingInquiry ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{submittingInquiry ? 'Đang gửi...' : 'Gửi yêu cầu tư vấn'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

