import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Copy,
  Check,
  CreditCard,
  Building2,
  Wallet,
  Plus,
  Trash2,
  AlertTriangle,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck,
  Eye,
  Terminal,
  Clock,
  Zap,
  Cpu,
  Lock,
  Layers,
  TrendingUp,
  FileCheck,
  X,
  Smartphone,
  RefreshCw,
  Camera,
  Upload,
  Link,
} from 'lucide-react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { authApi, paymentApi, quizApi } from '../api/endpoints';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';

const PRESET_AVATARS = [
  {
    id: 'f1',
    name: 'Nữ Chuyên Viên AI',
    role: 'AI Specialist',
    url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'f2',
    name: 'Nữ Kỹ Sư Phần Mềm',
    role: 'AI Engineer',
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'f3',
    name: 'Nữ Nghiên Cứu Mật Mã',
    role: 'PQC Researcher',
    url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'f4',
    name: 'Nữ Lập Trình Viên',
    role: 'Fullstack Dev',
    url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'm1',
    name: 'Nam Kỹ Sư Phần Mềm',
    role: 'Software Eng',
    url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'm2',
    name: 'Nam Chuyên Gia AI',
    role: 'Machine Learning',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'm3',
    name: 'Nam Sinh Viên Khoa Học Máy Tính',
    role: 'CS Student',
    url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
  },
  {
    id: 'm4',
    name: 'Nam Kỹ Sư Cloud & DevOps',
    role: 'Cloud Architect',
    url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&auto=format&fit=crop&q=80',
  },
];

export default function StudentProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    addToast,
    updateUser,
    savedPaymentMethods = [],
    addPaymentMethod,
    removePaymentMethod,
    setDefaultPaymentMethod,
    enrolledCourses = [],
    fetchEnrolledCourses,
    walletBalance = 0,
    walletTransactions = [],
    fetchWalletTransactions,
    withdrawMoney,
    aiTokens = 0,
    buyTokensWithWallet,
    activityStreak = 0,
    learningStreakDays = 0,
    weekStudyHours = 0,
    fetchActivityStreak,
  } = useAppStore();

  const queryTab = new URLSearchParams(location.search).get('tab');
  const [activeTab, setActiveTab] = useState(location.state?.tab || queryTab || 'overview'); // 'overview' | 'courses' | 'certificates' | 'analytics' | 'edit' | 'payment_methods'

  useEffect(() => {
    const target = location.state?.tab || new URLSearchParams(location.search).get('tab');
    if (target) {
      setActiveTab(target);
    }
  }, [location.state?.tab, location.search]);

  // Ví Học Viên: Nạp & Rút Tiền State
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(500000);
  const [depositMemo, setDepositMemo] = useState(() => `NAP${Math.floor(100000 + Math.random() * 900000)}`);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedWithdrawBankId, setSelectedWithdrawBankId] = useState('');
  const [isCheckingDeposit, setIsCheckingDeposit] = useState(false);
  const [depositPaidSuccess, setDepositPaidSuccess] = useState(false);
  const [depositOrderInfo, setDepositOrderInfo] = useState(null);

  // Đăng ký đơn hàng nạp tiền VietQR và tự động lắng nghe giao dịch từ Ngân hàng (Napas 24/7 qua SePay)
  useEffect(() => {
    if (!isDepositModalOpen || depositPaidSuccess || !depositMemo) return;

    setDepositOrderInfo(null);
    // Đăng ký đơn hàng nạp ví lên backend để chuẩn bị nhận webhook SePay
    axiosClient
      .post('/payment/create-order', {
        order_code: depositMemo,
        course_id: 'WALLET_TOPUP',
        course_title: 'Nạp tiền Ví Học Viên VietQR Napas 24/7',
        amount: Number(depositAmount) || 50000,
        user_email: user?.email || '',
        user_name: user?.full_name || '',
      })
      .then((res) => {
        const data = res?.data?.data || res?.data;
        if (data) setDepositOrderInfo(data);
      })
      .catch((err) => console.warn('[Deposit Order] Init:', err.message));

    // Polling định kỳ mỗi 3 giây kiểm tra trạng thái thanh toán từ SePay API & Webhook
    const pollInterval = setInterval(async () => {
      try {
        const res = await axiosClient.get(`/payment/check-status?order_code=${depositMemo}`);
        if (res.data?.status === 'PAID') {
          clearInterval(pollInterval);
          setDepositPaidSuccess(true);
          const paidAmt = Number(res.data.amount) || Number(depositAmount);
          fetchWalletTransactions?.();
          fetchProfile();
          addToast({
            type: 'success',
            title: '🎉 Ngân hàng đã xác nhận thanh toán!',
            message: `Hệ thống đã nhận được tiền từ Napas 24/7 và cộng +${paidAmt.toLocaleString('vi-VN')} ₫ vào ví học viên.`,
            duration: 5000,
          });
          setTimeout(() => {
            setIsDepositModalOpen(false);
            setDepositPaidSuccess(false);
          }, 2000);
        }
      } catch (e) {
        // Silent poll
      }
    }, 8000);

    return () => clearInterval(pollInterval);
  }, [isDepositModalOpen, depositPaidSuccess, depositMemo, depositAmount]);

  // Người dùng bấm "Tôi đã thanh toán":
  // Thoát ngay giao diện modal và tiến hành xác nhận với SePay trong background.
  // Nếu SePay xác nhận thành công thì tự động cộng tiền cho học viên.
  const handleUserDeclaredTransfer = () => {
    const currentMemo = depositMemo;
    const currentAmt = depositAmount;

    // 1. Đóng modal ngay lập tức
    setIsDepositModalOpen(false);
    setDepositPaidSuccess(false);

    addToast({
      type: 'info',
      title: 'Đang xác thực giao dịch...',
      message: 'Hệ thống đang kiểm tra vui lòng chờ xác nhận...',
      duration: 5000,
    });

    // 2. Chạy xác thực ngầm với SePay & Ngân hàng
    let attempts = 0;
    const maxAttempts = 15; // 15 lần * 2.5s = ~37 giây
    let isCredited = false;

    if (backgroundVerifyTimerRef.current) {
      clearInterval(backgroundVerifyTimerRef.current);
      backgroundVerifyTimerRef.current = null;
    }

    backgroundVerifyTimerRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const res = await axiosClient.get(`/payment/check-status?order_code=${currentMemo}`);
        if (res.data?.status === 'PAID') {
          if (backgroundVerifyTimerRef.current) {
            clearInterval(backgroundVerifyTimerRef.current);
            backgroundVerifyTimerRef.current = null;
          }
          if (!isCredited) {
            isCredited = true;
            const paidAmt = Number(res.data.amount) || Number(currentAmt);
            fetchWalletTransactions?.();
            fetchProfile();
            addToast({
              type: 'success',
              title: '🎉 Nạp tiền thành công!',
              message: `SePay đã xác nhận thành công giao dịch! Đã cộng +${paidAmt.toLocaleString('vi-VN')} ₫ vào ví học viên.`,
              duration: 6000,
            });
          }
          return;
        }
      } catch (err) {
        console.warn('[SePay Verification] Background check:', err);
      }

      if (attempts >= maxAttempts) {
        if (backgroundVerifyTimerRef.current) {
          clearInterval(backgroundVerifyTimerRef.current);
          backgroundVerifyTimerRef.current = null;
        }
        if (!isCredited) {
          addToast({
            type: 'info',
            title: 'Đang kiểm tra giao dịch',
            message: 'Hệ thống đang kiểm tra vui lòng chờ xác nhận...',
            duration: 6000,
          });
        }
      }
    }, 2500);
  };

  // Confirmation Modals State:
  const [tokenConfirmModal, setTokenConfirmModal] = useState({
    isOpen: false,
    vndAmount: 0,
    tokens: 0,
  });
  const [deleteBankConfirmModal, setDeleteBankConfirmModal] = useState({
    isOpen: false,
    bank: null,
  });
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);

  // Payment Methods Modal & Form State
  const [isAddPaymentModalOpen, setIsAddPaymentModalOpen] = useState(false);
  const [newPaymentType, setNewPaymentType] = useState('vietqr'); // 'vietqr' | 'card' | 'wallet'
  const [newBank, setNewBank] = useState('VPBank');
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [newAccountName, setNewAccountName] = useState(user?.full_name || '');
  const [newCardNumber, setNewCardNumber] = useState('');
  const [newCardholderName, setNewCardholderName] = useState(user?.full_name || '');
  const [newCardExpiry, setNewCardExpiry] = useState('');
  const [newCardCvv, setNewCardCvv] = useState('');
  const [newWalletProvider, setNewWalletProvider] = useState('Momo');
  const [newWalletPhone, setNewWalletPhone] = useState('');
  const [newIsDefault, setNewIsDefault] = useState(true);

  const [profileData, setProfileData] = useState(null);
  const [backendOrders, setBackendOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  // Modal xem chi tiết chứng chỉ
  const [selectedCert, setSelectedCert] = useState(null);

  // Avatar Modal State & Handlers
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [customAvatarUrl, setCustomAvatarUrl] = useState('');
  const [avatarTab, setAvatarTab] = useState('preset'); // 'preset' | 'upload' | 'url'
  const [avatarImgError, setAvatarImgError] = useState(false);
  const fileInputRef = useRef(null);
  const backgroundVerifyTimerRef = useRef(null);

  useEffect(() => {
    setAvatarImgError(false);
  }, [profileData?.avatar_url, user?.avatar_url]);

  useEffect(() => {
    return () => {
      if (backgroundVerifyTimerRef.current) {
        clearInterval(backgroundVerifyTimerRef.current);
        backgroundVerifyTimerRef.current = null;
      }
    };
  }, []);

  // Form state cho Tab 5 (Online Learner MOOC Profile - không điền data mẫu, để học viên tự nhập)
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    learner_id: '',
    headline: '',
    learning_track: '',
    organization: '',
    experience_level: '',
    phone: '',
    zalo_phone: '',
    backup_email: '',
    address: '',
    github: '',
    linkedin: '',
    portfolio: '',
    notify_zalo: false,
    notify_email: true,
    notify_exam_schedule: true,
  });

  // State cho học viên tự thêm / xóa Kỹ năng & Dự án (lưu thật vào MySQL qua PUT /auth/me)
  const [newSkillInput, setNewSkillInput] = useState('');
  const [savingSkills, setSavingSkills] = useState(false);
  const [isAddingProject, setIsAddingProject] = useState(false);
  const [savingProjects, setSavingProjects] = useState(false);
  const [projectForm, setProjectForm] = useState({
    title: '',
    role: '',
    description: '',
    tech: '',
    github: '',
    demo: '',
  });

  const handleAddSkill = async (e) => {
    e?.preventDefault();
    const skill = newSkillInput.trim();
    if (!skill) return;
    const currentSkills = Array.isArray(profileData?.skills)
      ? profileData.skills
      : Array.isArray(user?.skills)
        ? user.skills
        : [];
    if (currentSkills.some((s) => s.toLowerCase() === skill.toLowerCase())) {
      addToast({ type: 'info', title: 'Kỹ năng đã tồn tại', message: `"${skill}" đã có trong hồ sơ của bạn.`, duration: 2500 });
      return;
    }
    const updatedSkills = [...currentSkills, skill];
    setSavingSkills(true);
    try {
      const updated = await authApi.updateProfile({ skills: updatedSkills });
      if (updated) {
        setProfileData(updated);
        updateUser(updated);
      }
      setNewSkillInput('');
      addToast({ type: 'success', title: 'Đã thêm kỹ năng', message: `Đã lưu "${skill}" vào hồ sơ cá nhân.`, duration: 2500 });
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể lưu kỹ năng', message: parseFastAPIError(err), duration: 3500 });
    } finally {
      setSavingSkills(false);
    }
  };

  const handleRemoveSkill = async (skillToRemove) => {
    const currentSkills = Array.isArray(profileData?.skills)
      ? profileData.skills
      : Array.isArray(user?.skills)
        ? user.skills
        : [];
    const updatedSkills = currentSkills.filter((s) => s !== skillToRemove);
    setSavingSkills(true);
    try {
      const updated = await authApi.updateProfile({ skills: updatedSkills });
      if (updated) {
        setProfileData(updated);
        updateUser(updated);
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể xóa kỹ năng', message: parseFastAPIError(err), duration: 3500 });
    } finally {
      setSavingSkills(false);
    }
  };

  const handleAddProject = async (e) => {
    e?.preventDefault();
    if (!projectForm.title.trim()) {
      addToast({ type: 'error', title: 'Thiếu tên dự án', message: 'Vui lòng nhập tên dự án / đồ án.', duration: 2500 });
      return;
    }
    const currentProjects = Array.isArray(profileData?.projects)
      ? profileData.projects
      : Array.isArray(user?.projects)
        ? user.projects
        : [];
    const newProj = {
      id: `proj-${Date.now()}`,
      title: projectForm.title.trim(),
      role: projectForm.role.trim() || 'Thành viên',
      description: projectForm.description.trim(),
      tech: projectForm.tech
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      github: projectForm.github.trim() || '',
      demo: projectForm.demo.trim() || '',
    };
    const updatedProjects = [newProj, ...currentProjects];
    setSavingProjects(true);
    try {
      const updated = await authApi.updateProfile({ projects: updatedProjects });
      if (updated) {
        setProfileData(updated);
        updateUser(updated);
      }
      setProjectForm({ title: '', role: '', description: '', tech: '', github: '', demo: '' });
      setIsAddingProject(false);
      addToast({ type: 'success', title: 'Đã thêm dự án', message: `Đã lưu "${newProj.title}" vào hồ sơ của bạn.`, duration: 3000 });
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể lưu dự án', message: parseFastAPIError(err), duration: 3500 });
    } finally {
      setSavingProjects(false);
    }
  };

  const handleRemoveProject = async (projId) => {
    const currentProjects = Array.isArray(profileData?.projects)
      ? profileData.projects
      : Array.isArray(user?.projects)
        ? user.projects
        : [];
    const updatedProjects = currentProjects.filter((pr) => pr.id !== projId);
    setSavingProjects(true);
    try {
      const updated = await authApi.updateProfile({ projects: updatedProjects });
      if (updated) {
        setProfileData(updated);
        updateUser(updated);
      }
      addToast({ type: 'info', title: 'Đã xóa dự án', message: 'Hồ sơ dự án đã được cập nhật.', duration: 2500 });
    } catch (err) {
      addToast({ type: 'error', title: 'Không thể xóa dự án', message: parseFastAPIError(err), duration: 3500 });
    } finally {
      setSavingProjects(false);
    }
  };

  // Tải dữ liệu hồ sơ từ API Backend GET /api/v1/auth/me & lịch sử đơn hàng GET /api/v1/payment/orders
  const fetchProfile = async () => {
    setLoading(true);
    try {
      const [data, ordersRes] = await Promise.all([
        authApi.getCurrentUser(),
        paymentApi.listOrders(20).catch(() => null),
      ]);
      if (ordersRes?.data) {
        setBackendOrders(ordersRes.data);
      }
      if (data) {
        setProfileData(data);
        updateUser(data);
        setFormData({
          full_name: data.full_name || '',
          email: data.email || '',
          learner_id: data.learner_id || '',
          headline: data.headline || '',
          learning_track: data.learning_track || '',
          organization: data.organization || '',
          experience_level: data.experience_level || '',
          phone: data.phone || '',
          zalo_phone: data.zalo_phone || data.phone || '',
          backup_email: data.backup_email || '',
          address: data.address || '',
          github: data.github || '',
          linkedin: data.linkedin || '',
          portfolio: data.portfolio || '',
          notify_zalo: data.notify_zalo !== undefined ? data.notify_zalo : false,
          notify_email: data.notify_email !== undefined ? data.notify_email : true,
          notify_exam_schedule:
            data.notify_exam_schedule !== undefined ? data.notify_exam_schedule : true,
        });
      }
    } catch (err) {
      console.error('Lỗi khi tải hồ sơ:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCertificate = async (cert) => {
    if (!cert?.id) return;
    try {
      await quizApi.downloadCertificatePdf(cert.id);
      addToast({
        type: 'success',
        title: 'Đã tải xuống chứng chỉ',
        message: `Chứng chỉ ${cert.code || cert.title || `#${cert.id}`} đã được tải về máy.`,
        duration: 3000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể tải chứng chỉ PDF',
        message: err?.response?.data?.detail || 'Chứng chỉ chưa sẵn sàng hoặc không tồn tại trên máy chủ.',
        duration: 3500,
      });
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchWalletTransactions?.();
    fetchEnrolledCourses?.();
    fetchActivityStreak?.();
  }, []);

  // Lắng nghe sự kiện realtime (SePay webhook, nạp/rút ví, cấp chứng chỉ, cập nhật streak)
  useEffect(() => {
    const unsubWallet = realtimeClient.on('WALLET_UPDATED', () => {
      fetchWalletTransactions?.();
      fetchProfile();
    });

    const unsubOrderPaid = realtimeClient.on('ORDER_PAID', (payload) => {
      const paidCode = payload?.order_code || payload?.orderCode;
      if (isDepositModalOpen && paidCode && depositMemo && paidCode === depositMemo) {
        setDepositPaidSuccess(true);
        setTimeout(() => {
          setIsDepositModalOpen(false);
          setDepositPaidSuccess(false);
        }, 1500);
      }
      fetchWalletTransactions?.();
      fetchEnrolledCourses?.();
      fetchProfile();
    });

    const unsubCert = realtimeClient.on('CERTIFICATE_ISSUED', () => {
      fetchProfile();
    });

    const unsubProfile = realtimeClient.on('PROFILE_UPDATED', (payload) => {
      const nextAvatar = payload?.avatar_url || payload?.data?.avatar_url;
      if (nextAvatar) {
        setProfileData((prev) => ({ ...prev, avatar_url: nextAvatar }));
      }
      fetchProfile();
    });

    const unsubStreak = realtimeClient.on('STREAK_UPDATED', () => {
      fetchActivityStreak?.();
      fetchProfile();
    });

    const unsubEnrollment = realtimeClient.on('ENROLLMENT_UPDATED', () => {
      fetchEnrolledCourses?.();
      fetchProfile();
    });

    const unsubLessonDone = realtimeClient.on('LESSON_COMPLETED', () => {
      fetchEnrolledCourses?.();
      fetchActivityStreak?.();
      fetchProfile();
    });

    const unsubQuiz = realtimeClient.on('QUIZ_SUBMITTED', () => {
      fetchEnrolledCourses?.();
      fetchProfile();
    });

    return () => {
      unsubWallet();
      unsubOrderPaid();
      unsubCert();
      unsubProfile();
      unsubStreak();
      unsubEnrollment();
      unsubLessonDone();
      unsubQuiz();
    };
  }, [isDepositModalOpen, depositMemo]);

  // Xử lý thêm phương thức thanh toán mới vào Hồ sơ cá nhân
  const handleAddNewPaymentMethod = (e) => {
    e.preventDefault();
    if (newPaymentType === 'vietqr') {
      if (!newBank || !newAccountNumber || !newAccountName) {
        addToast({
          type: 'warning',
          title: 'Thiếu thông tin',
          message: 'Vui lòng điền đủ thông tin ngân hàng và số tài khoản.',
        });
        return;
      }
      addPaymentMethod({
        type: 'vietqr',
        bank: newBank,
        bankBin: newBank === 'VPBank' ? '970432' : '970436',
        accountNumber: newAccountNumber.trim(),
        accountName: newAccountName.trim().toUpperCase(),
        title: `${newBank} (VietQR 24/7)`,
        isDefault: newIsDefault,
      });
    } else if (newPaymentType === 'card') {
      if (!newCardNumber || !newCardholderName) {
        addToast({
          type: 'warning',
          title: 'Thiếu thông tin',
          message: 'Vui lòng nhập số thẻ và tên chủ thẻ.',
        });
        return;
      }
      const cleanNum = newCardNumber.replace(/\s/g, '');
      const last4 = cleanNum.slice(-4) || '4242';
      addPaymentMethod({
        type: 'card',
        brand: cleanNum.startsWith('4') ? 'Visa' : 'Mastercard',
        cardNumber: `•••• •••• •••• ${last4}`,
        cardholderName: newCardholderName.trim().toUpperCase(),
        expiry: newCardExpiry || '12/28',
        title: `Thẻ ${cleanNum.startsWith('4') ? 'Visa' : 'Mastercard'} (•••• ${last4})`,
        isDefault: newIsDefault,
      });
    } else {
      addPaymentMethod({
        type: 'wallet',
        provider: newWalletProvider,
        phone: newWalletPhone,
        title: `Ví ${newWalletProvider} (${newWalletPhone})`,
        isDefault: newIsDefault,
      });
    }
    setIsAddPaymentModalOpen(false);
  };

  // Xử lý sao chép Clipboard với phản hồi trực quan
  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    addToast({
      type: 'success',
      title: 'Đã sao chép vào bộ nhớ tạm',
      message: text,
      duration: 2000,
    });
    setTimeout(() => {
      setCopiedField(null);
    }, 2000);
  };

  // Xử lý upload ảnh đại diện từ file máy tính
  const handleAvatarFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast({
        type: 'error',
        title: 'File không hợp lệ',
        message: 'Vui lòng chọn file hình ảnh (PNG, JPG, WEBP, GIF).',
        duration: 3000,
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      addToast({
        type: 'error',
        title: 'Dung lượng quá lớn',
        message: 'Kích thước ảnh tối đa cho phép là 5MB.',
        duration: 3000,
      });
      return;
    }

    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await authApi.uploadAvatar(fd);
      if (res && res.avatar_url) {
        setProfileData((prev) => ({ ...prev, avatar_url: res.avatar_url }));
        updateUser({ avatar_url: res.avatar_url });
        addToast({
          type: 'success',
          title: 'Đổi ảnh đại diện thành công',
          message: 'Ảnh đại diện mới đã được tải lên và lưu vào hồ sơ cá nhân.',
          duration: 3000,
        });
        setAvatarModalOpen(false);
      }
    } catch (err) {
      console.error('Lỗi tải ảnh:', err);
      addToast({
        type: 'error',
        title: 'Tải ảnh thất bại',
        message: 'Không thể tải ảnh lên máy chủ. Vui lòng thử lại.',
        duration: 3000,
      });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Xử lý chọn ảnh từ bộ sưu tập Avatar AI có sẵn
  const handleSelectPresetAvatar = async (url) => {
    setUploadingAvatar(true);
    try {
      const res = await authApi.updateProfile({ avatar_url: url });
      if (res) {
        const nextUrl = res.avatar_url || url;
        setProfileData((prev) => ({ ...prev, avatar_url: nextUrl }));
        updateUser({ avatar_url: nextUrl });
        addToast({
          type: 'success',
          title: 'Đã cập nhật ảnh đại diện',
          message: 'Avatar cá nhân mới đã được áp dụng toàn hệ thống.',
          duration: 2500,
        });
        setAvatarModalOpen(false);
      }
    } catch (err) {
      console.error('Lỗi cập nhật avatar:', err);
      addToast({
        type: 'error',
        title: 'Cập nhật thất bại',
        message: 'Không thể áp dụng avatar. Vui lòng thử lại.',
        duration: 3000,
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  // Xử lý áp dụng URL tùy chọn
  const handleApplyCustomUrl = async (e) => {
    e.preventDefault();
    const raw = (customAvatarUrl || '').trim();
    if (!raw) return;
    let finalUrl = raw;
    if (
      !raw.startsWith('http://') &&
      !raw.startsWith('https://') &&
      !raw.startsWith('data:image/') &&
      !raw.startsWith('/')
    ) {
      finalUrl = `https://${raw}`;
    }
    await handleSelectPresetAvatar(finalUrl);
    setCustomAvatarUrl('');
  };

  // Xử lý Lưu biểu mẫu cập nhật hồ sơ (PUT /api/v1/auth/me)
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formData,
        avatar_url: profileData?.avatar_url || user?.avatar_url || undefined,
      };
      const updated = await authApi.updateProfile(payload);
      if (updated) {
        setProfileData(updated);
        updateUser(updated);
        addToast({
          type: 'success',
          title: 'Cập nhật thành công',
          message: 'Thông tin hồ sơ và tùy chọn thông báo đã được lưu an toàn vào cơ sở dữ liệu.',
          duration: 3000,
        });
        setActiveTab('overview');
      }
    } catch (err) {
      console.error('Lỗi lưu hồ sơ:', err);
      addToast({
        type: 'error',
        title: 'Cập nhật thất bại',
        message: 'Không thể kết nối máy chủ để lưu thay đổi. Vui lòng thử lại.',
        duration: 3500,
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !profileData) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <RefreshCw className="w-10 h-10 text-[#FF6A00] animate-spin" />
        <p className="text-sm font-semibold text-slate-500 animate-pulse">
          Đang tải dữ liệu hồ sơ học viên chuẩn NexaLearn Enterprise...
        </p>
      </div>
    );
  }

  const p = profileData || {};
  const studentProfile = p.student_profile || user?.student_profile || {};
  const realCourses = (p.enrolled_courses && p.enrolled_courses.length > 0 ? p.enrolled_courses : enrolledCourses) || [];
  const totalCoursesCount = realCourses.length;
  const completedCoursesCount = realCourses.filter(
    (c) => c.status === 'Đã Hoàn Thành' || Number(c.progress_percent ?? c.progress ?? 0) >= 100
  ).length;
  const inProgressCoursesCount = Math.max(0, totalCoursesCount - completedCoursesCount);
  const realCertificates = p.certificates || user?.certificates || [];
  const certificatesCount = realCertificates.length;
  const realSkillScore =
    Number(p.skill_score ?? studentProfile.skill_score ?? user?.skill_score ?? 0) || 0;
  const rawStreak =
    p.learning_streak ??
    studentProfile.learning_streak ??
    (typeof activityStreak === 'object' ? activityStreak?.current_streak : activityStreak) ??
    learningStreakDays ??
    user?.learning_streak ??
    0;
  const realStreakDays = Number(rawStreak) || 0;
  const realHoursLearned =
    Number(
      p.total_hours_learned ??
      studentProfile.total_hours_learned ??
      user?.total_hours_learned ??
      weekStudyHours ??
      realCourses.reduce((sum, c) => sum + Number(c.hours_learned || 0), 0)
    ) || 0;
  const realTotalHours = realHoursLearned;

  const initialLetter = (
    (p.full_name || p.username || user?.full_name || user?.email || 'U').trim().charAt(0) || 'U'
  ).toUpperCase();

  return (
    <div className="space-y-6 pb-16">
      {/* ========================================================================= */}
      {/* 1. HERO HEADER PROFILE BANNER (CONTRAST GRADIENT & SHADOW-XL)            */}
      {/* ========================================================================= */}
      <div
        className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 border border-slate-800 text-white p-4 sm:p-8 shadow-xl"
        style={{ background: 'linear-gradient(135deg, #0f172a 0%, #172554 50%, #1e1b4b 100%)' }}
      >
        {/* Background glow effects */}
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Avatar & Basic Identity */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 text-center sm:text-left">
            <div
              className="relative group cursor-pointer"
              onClick={() => setAvatarModalOpen(true)}
              title="Nhấn để thay đổi ảnh đại diện cá nhân"
            >
              {p.avatar_url && !avatarImgError ? (
                <img
                  src={p.avatar_url}
                  alt={p.full_name || 'Học viên'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgError(true)}
                  className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl object-cover ring-4 ring-blue-500/40 shadow-2xl transition-all group-hover:brightness-75"
                />
              ) : (
                <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br from-[#FF6A00] to-orange-600 text-white font-black text-2xl sm:text-4xl flex items-center justify-center ring-4 ring-blue-500/40 shadow-2xl group-hover:brightness-95 transition-all select-none">
                  {initialLetter}
                </div>
              )}
              <div className="absolute inset-0 rounded-2xl bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity duration-200 text-white">
                <Camera className="w-5 h-5 sm:w-6 sm:h-6 text-white mb-1 drop-shadow" />
                <span className="text-[10px] sm:text-[11px] font-bold drop-shadow">Đổi Avatar</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAvatarModalOpen(true);
                }}
                className="absolute -top-1.5 -left-1.5 sm:-top-2 sm:-left-2 p-1.5 rounded-full bg-[#FF6A00] hover:bg-blue-600 text-white shadow-lg ring-2 ring-slate-900 transition flex items-center justify-center cursor-pointer"
                title="Thay đổi ảnh đại diện"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <span
                className="absolute -bottom-1.5 -right-1.5 sm:-bottom-2 sm:-right-2 bg-emerald-500 text-white text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full ring-2 ring-slate-900 flex items-center gap-1 shadow-md"
                title="Tài khoản đang hoạt động"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                ONLINE
              </span>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight drop-shadow-sm">
                  {p.full_name || p.username || 'Học viên'}
                </h1>
                {Number(p.skill_score || 0) >= 85 && (p.enrolled_courses?.length || 0) > 0 && (
                  <span className="bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Sparkles className="w-3 h-3 fill-amber-300 text-amber-300" />
                    Học Viên Ưu Tú (Top 5%)
                  </span>
                )}
                {p.experience_level && (
                  <span className="bg-blue-500/20 text-blue-300 border border-blue-400/40 text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {p.experience_level}
                  </span>
                )}
              </div>

              {p.headline ? (
                <p className="text-sm text-blue-200 font-semibold">{p.headline}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className="text-xs text-slate-400 hover:text-blue-300 italic transition cursor-pointer"
                >
                  + Thêm chức danh / giới thiệu ngắn của bạn
                </button>
              )}

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-xs text-slate-300">
                <span className="flex items-center gap-1.5 font-mono text-purple-300 bg-purple-950/80 border border-purple-700/60 px-2.5 py-0.5 rounded-lg shadow-xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
                  Mã HV: <strong className="text-white font-mono">{p.learner_id || '—'}</strong>
                </span>
                {p.learning_track && (
                  <>
                    <span className="text-slate-500">•</span>
                    <span className="flex items-center gap-1.5 text-slate-200">
                      <Layers className="w-3.5 h-3.5 text-blue-400" />
                      Lộ trình: <strong className="text-white">{p.learning_track}</strong>
                    </span>
                  </>
                )}
                {p.organization && (
                  <>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-300">
                      🏢 {p.organization}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Quick Action Buttons & Zalo CTA */}
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-800">
            {/* Direct Zalo Messaging Button */}
            {(p.zalo_phone || p.phone) && (
              <a
                href={`https://zalo.me/${p.zalo_phone || p.phone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md hover:shadow-blue-500/25 cursor-pointer"
                title="Mở ứng dụng hoặc trang Zalo để liên hệ trực tiếp"
              >
                <Smartphone className="w-4 h-4 text-white" />
                <span>Nhắn Zalo Ngay</span>
                <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded font-mono">
                  {p.zalo_phone || p.phone}
                </span>
              </a>
            )}

            {/* Quick Change Avatar CTA (White high-contrast card button) */}
            <button
              type="button"
              onClick={() => setAvatarModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 shadow-sm transition cursor-pointer"
              title="Đổi ảnh đại diện cá nhân từ máy tính hoặc bộ sưu tập AI"
            >
              <Camera className="w-3.5 h-3.5 text-[#FF6A00]" />
              <span>Đổi Avatar</span>
            </button>

            {/* Quick Edit Profile CTA */}
            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-600/60 shadow-sm transition cursor-pointer"
              title="Chuyển sang Tab chỉnh sửa hồ sơ & thông báo"
            >
              <User className="w-3.5 h-3.5 text-blue-400" />
              <span>Sửa Hồ Sơ</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. 4 THẺ THỐNG KÊ KPI NĂNG LỰC HỌC VIÊN (NEXALEARN EDTECH STANDARD)          */}
      {/* ========================================================================= */}
      <div className="flex sm:grid overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none gap-3 sm:gap-4 no-scrollbar pb-2 sm:pb-0 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Khóa Học Đang Học */}
        <div className="w-[230px] shrink-0 snap-start sm:w-auto sm:shrink bg-white dark:bg-slate-800/90 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Khóa Học Đang Học
            </span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {totalCoursesCount} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Khóa học</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>{completedCoursesCount} Hoàn thành • {inProgressCoursesCount} Đang học</span>
          </div>
        </div>

        {/* Card 2: Chứng chỉ hoàn thành */}
        <div className="w-[230px] shrink-0 snap-start sm:w-auto sm:shrink bg-white dark:bg-slate-800/90 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Chứng chỉ hoàn thành
            </span>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {certificatesCount} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Văn bằng</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Do NexaLearn ghi nhận</span>
          </div>
        </div>

        {/* Card 3: Điểm Năng Lực (Skill Score) */}
        <div className="w-[230px] shrink-0 snap-start sm:w-auto sm:shrink bg-white dark:bg-slate-800/90 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Điểm Năng Lực (Skill Score)
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {realSkillScore.toFixed(1)}%
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{realSkillScore > 0 ? 'Đánh giá theo Quiz & Lab thực tế' : 'Chưa có dữ liệu Quiz'}</span>
          </div>
        </div>

        {/* Card 4: Chuỗi Ngày Học Liên Tiếp (Learning Streak) */}
        <div className="w-[230px] shrink-0 snap-start sm:w-auto sm:shrink bg-white dark:bg-slate-800/90 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-700 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Chuỗi Học Liên Tiếp (Streak)
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {realStreakDays} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Ngày</span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span>🔥 {realHoursLearned.toFixed(1)} Giờ Học Tích Lũy</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. NAVIGATION TABS (5 DEEP MANAGEMENT TABS)                              */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'overview', label: '1. Tổng Quan & Liên Hệ', icon: UserCheck },
          { id: 'courses', label: '2. Khóa Học Theo Học', icon: BookOpen },
          { id: 'certificates', label: '3. Chứng chỉ đã cấp', icon: Award },
          { id: 'analytics', label: '4. Biểu Đồ Năng Lực AI', icon: TrendingUp },
          { id: 'edit', label: '5. Sửa Hồ Sơ & Thông Báo', icon: Save },
          { id: 'payment_methods', label: '6. Ví Học Viên & Nạp / Rút Tiền', icon: Wallet },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${isActive
                  ? 'bg-[#FF6A00] text-white shadow-md shadow-[#FF6A00]/25'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: TỔNG QUAN, HỌC VẤN & LIÊN HỆ CHI TIẾT                             */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Identity & Academic Details */}
            <div className="lg:col-span-2 space-y-6">
              {/* Thẻ Hồ Sơ Học Viên & Lộ Trình Kỹ Năng Trực Tuyến */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        Hồ Sơ Học Viên Trực Tuyến & Lộ Trình Chuyên Môn
                      </h2>
                      <p className="text-xs text-slate-500">
                        Thông tin định danh người học và theo dõi kỹ năng chuẩn NexaLearn Platform
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400">
                    E-Learning Pro
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Họ và tên học viên
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {p.full_name || p.username || 'Chưa cập nhật'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Mã Học Viên Trực Tuyến (Learner ID)
                    </span>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-mono font-bold text-[#FF6A00] dark:text-blue-400">
                        {p.learner_id || '—'}
                      </span>
                      {p.learner_id && (
                        <button
                          onClick={() => handleCopy(p.learner_id, 'learner_id')}
                          className="p-1 rounded text-slate-400 hover:text-blue-600 transition cursor-pointer"
                          title="Sao chép mã học viên"
                        >
                          {copiedField === 'learner_id' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Chức danh / Nghề nghiệp hiện tại
                    </span>
                    <span className={`text-sm font-bold ${p.headline ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 italic font-normal'}`}>
                      {p.headline || 'Chưa cập nhật'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Lộ trình kỹ năng chuyên sâu
                    </span>
                    <span className={`text-sm font-bold ${p.learning_track ? 'text-[#FF6A00] dark:text-blue-400' : 'text-slate-400 italic font-normal'}`}>
                      {p.learning_track || 'Chưa chọn lộ trình'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Đơn vị công tác / Tổ chức
                    </span>
                    <span className={`text-sm font-bold ${p.organization ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 italic font-normal'}`}>
                      {p.organization || 'Chưa cập nhật'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                      Trình độ kinh nghiệm
                    </span>
                    <span className={`text-sm font-bold ${p.experience_level ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 italic font-normal'}`}>
                      {p.experience_level || 'Chưa cập nhật'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Kỹ Năng & Công Nghệ Chủ Đạo (Học viên tự thêm / xóa) */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Kỹ Năng & Ngăn Xếp Công Nghệ (Technical Stack)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tự thêm các kỹ năng và công nghệ bạn đang học hoặc thành thạo
                    </p>
                  </div>
                </div>

                {(p.skills || []).length > 0 ? (
                  <div className="flex flex-wrap gap-2 mt-4">
                    {(p.skills || []).map((skill, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold border border-slate-200/60 dark:border-slate-700/60"
                      >
                        <Sparkles className="w-3 h-3 text-[#FF6A00] dark:text-blue-400" />
                        <span>{skill}</span>
                        <button
                          type="button"
                          disabled={savingSkills}
                          onClick={() => handleRemoveSkill(skill)}
                          className="ml-0.5 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                          title="Xóa kỹ năng"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic mt-4">
                    Chưa có kỹ năng nào. Nhập kỹ năng bên dưới để tự thêm vào hồ sơ của bạn.
                  </p>
                )}

                <form onSubmit={handleAddSkill} className="flex items-center gap-2 mt-4">
                  <input
                    type="text"
                    value={newSkillInput}
                    onChange={(e) => setNewSkillInput(e.target.value)}
                    placeholder="Ví dụ: Python, React, FastAPI, Docker..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:ring-2 focus:ring-[#FF6A00] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingSkills || !newSkillInput.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm kỹ năng</span>
                  </button>
                </form>
              </div>

              {/* Danh sách Dự Án Nổi Bật (Học viên tự thêm / xóa) */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                      <Terminal className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        Đồ Án & Dự Án Cá Nhân
                      </h2>
                      <p className="text-xs text-slate-500">
                        Tự bổ sung các đồ án, sản phẩm hoặc kho mã nguồn bạn đã thực hiện
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-bold text-slate-500">
                      {p.projects?.length || 0} Dự Án
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAddingProject((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAddingProject ? 'Đóng' : 'Thêm dự án'}</span>
                    </button>
                  </div>
                </div>

                {isAddingProject && (
                  <form
                    onSubmit={handleAddProject}
                    className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Tên đồ án / dự án *"
                        value={projectForm.title}
                        onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                      <input
                        type="text"
                        placeholder="Vai trò (vd: Full-Stack Developer)"
                        value={projectForm.role}
                        onChange={(e) => setProjectForm({ ...projectForm, role: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Mô tả ngắn gọn về sản phẩm & kết quả đạt được..."
                      value={projectForm.description}
                      onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    />
                    <input
                      type="text"
                      placeholder="Công nghệ sử dụng (cách nhau dấu phẩy, vd: React, FastAPI, MySQL)"
                      value={projectForm.tech}
                      onChange={(e) => setProjectForm({ ...projectForm, tech: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="url"
                        placeholder="Link GitHub (tùy chọn)"
                        value={projectForm.github}
                        onChange={(e) => setProjectForm({ ...projectForm, github: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                      <input
                        type="url"
                        placeholder="Link Demo trực tiếp (tùy chọn)"
                        value={projectForm.demo}
                        onChange={(e) => setProjectForm({ ...projectForm, demo: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAddingProject(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={savingProjects}
                        className="px-4 py-1.5 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                      >
                        {savingProjects ? 'Đang lưu...' : 'Lưu dự án'}
                      </button>
                    </div>
                  </form>
                )}

                {(p.projects || []).length > 0 ? (
                  <div className="space-y-4 mt-5">
                    {(p.projects || []).map((proj) => (
                      <div
                        key={proj.id}
                        className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-800 transition"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {proj.title}
                          </h3>
                          <div className="flex items-center gap-2">
                            {proj.role && (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 w-fit">
                                {proj.role}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={savingProjects}
                              onClick={() => handleRemoveProject(proj.id)}
                              className="p-1 rounded text-slate-400 hover:text-rose-500 transition cursor-pointer"
                              title="Xóa dự án"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {proj.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                            {proj.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/80">
                          <div className="flex flex-wrap gap-1.5">
                            {(proj.tech || []).map((t, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {t}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center gap-2">
                            {proj.github && (
                              <a
                                href={proj.github}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:text-[#FF6A00]"
                              >
                                <ExternalLink className="w-3 h-3" />
                                GitHub
                              </a>
                            )}
                            {proj.demo && (
                              <a
                                href={proj.demo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF6A00] hover:underline"
                              >
                                <Zap className="w-3 h-3" />
                                Trực Tiếp
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic mt-4">
                    Chưa có dự án nào. Bấm nút &ldquo;Thêm dự án&rdquo; ở góc trên để tự bổ sung vào hồ sơ của bạn.
                  </p>
                )}
              </div>
            </div>

            {/* Right Col: Contact & Social Card */}
            <div className="space-y-6">
              {/* Khối Liên Hệ, Zalo, Email & Địa Chỉ */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
                <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Liên Hệ & Mạng Xã Hội
                    </h2>
                    <p className="text-xs text-slate-500">Kênh kết nối chính thức của học viên</p>
                  </div>
                </div>

                {/* Zalo Info Card */}
                <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                      <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Số Điện Thoại / Zalo</span>
                    </div>
                    {(p.zalo_phone || p.phone) ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        Zalo OA Đã Kết Nối
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        Chưa kết nối
                      </span>
                    )}
                  </div>

                  <div className={`text-base font-mono font-bold ${(p.zalo_phone || p.phone) ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 italic font-sans text-sm font-normal'}`}>
                    {p.zalo_phone || p.phone || 'Chưa cập nhật'}
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {(p.zalo_phone || p.phone)
                      ? 'Đã liên kết Zalo Official Account để nhận tự động lịch học, cảnh báo thi và kết quả bài tập.'
                      : 'Cập nhật số điện thoại trong phần Sửa Hồ Sơ để liên kết Zalo.'}
                  </p>

                  {(p.zalo_phone || p.phone) && (
                    <a
                      href={`https://zalo.me/${p.zalo_phone || p.phone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Nhắn Zalo Ngay</span>
                    </a>
                  )}
                </div>

                {/* Email Section with Quick Copy */}
                <div className="space-y-3">
                  {/* Email Chính Thức */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Email Tài Khoản Học Viên (Chính Thức)
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate max-w-[190px]">
                        {p.email || 'Chưa cập nhật email'}
                      </span>
                      {p.email && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleCopy(p.email, 'email')}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 transition cursor-pointer"
                            title="Sao chép email"
                          >
                            {copiedField === 'email' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={`mailto:${p.email}`}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 transition"
                            title="Gửi thư"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Email Dự Phòng */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      Email Dự Phòng / Cá Nhân
                    </span>
                    <div className="flex items-center justify-between mt-1">
                      <span className={`text-xs truncate max-w-[190px] ${p.backup_email ? 'font-medium text-slate-900 dark:text-slate-100' : 'text-slate-400 italic'}`}>
                        {p.backup_email || 'Chưa cập nhật'}
                      </span>
                      {p.backup_email && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleCopy(p.backup_email, 'backup_email')}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 transition cursor-pointer"
                            title="Sao chép email"
                          >
                            {copiedField === 'backup_email' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <a
                            href={`mailto:${p.backup_email}`}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 transition"
                            title="Gửi thư"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Address / Location Section */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300 block">
                        Khu vực / Địa điểm:
                      </span>
                      <span className={`leading-relaxed ${p.address ? 'text-slate-500' : 'text-slate-400 italic'}`}>
                        {p.address || 'Chưa cập nhật'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Professional Social Links (Chỉ hiện khi học viên tự thêm) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase block">
                    Liên Kết Chuyên Môn
                  </span>

                  {(p.github || p.linkedin || p.portfolio) ? (
                    <div className="space-y-1.5">
                      {p.github && (
                        <a
                          href={p.github}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        >
                          <span className="flex items-center gap-2">
                            <Terminal className="w-4 h-4 text-slate-900 dark:text-white" />
                            GitHub Repository
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      )}

                      {p.linkedin && (
                        <a
                          href={p.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        >
                          <span className="flex items-center gap-2">
                            <Globe className="w-4 h-4 text-[#FF6A00]" />
                            LinkedIn Network
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      )}

                      {p.portfolio && (
                        <a
                          href={p.portfolio}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                        >
                          <span className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            Trang Portfolio Cá Nhân
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic space-y-2">
                      <p>Chưa thêm liên kết GitHub, LinkedIn hoặc Portfolio.</p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('edit')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold not-italic text-[#FF6A00] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Tự thêm trong Sửa Hồ Sơ</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: KHÓA HỌC ĐANG THEO HỌC (COURSES & PROGRESS)                        */}
      {/* ========================================================================= */}
      {activeTab === 'courses' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Lộ Trình & Tiến Độ Khóa Học Đang Theo Học
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Theo dõi thời lượng, bài giảng hoàn thành và làm bài thi kết thúc môn
                </p>
              </div>
              <button
                onClick={() => navigate('/')}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-300 transition"
              >
                + Khám Phá Thêm Khóa Học
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
              {realCourses.map((course) => (
                <div
                  key={course.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col justify-between"
                >
                  <div>
                    {/* Course Header Banner */}
                    <div className="relative h-36 overflow-hidden">
                      <img
                        src={course.thumbnail}
                        alt={course.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-linear-to-t from-slate-900/90 via-slate-900/30 to-transparent" />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase bg-blue-600 text-white shadow-md">
                          {course.category}
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <h3 className="text-sm font-bold line-clamp-1">{course.title}</h3>
                        <p className="text-[11px] text-slate-300 mt-0.5">
                          Giảng viên: {course.instructor}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar & Metrics */}
                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-600 dark:text-slate-400">Tiến độ bài học:</span>
                        <span className="text-[#FF6A00] dark:text-blue-400">
                          {course.progress_percent}% ({course.completed_lessons}/{course.total_lessons} bài)
                        </span>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${course.progress_percent === 100
                              ? 'bg-emerald-500'
                              : 'bg-linear-to-r from-blue-600 to-indigo-600'
                            }`}
                          style={{ width: `${course.progress_percent}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          Đã học {course.hours_learned} / {course.total_hours} giờ
                        </span>
                        <span
                          className={`font-semibold ${course.status === 'Đã Hoàn Thành'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                            }`}
                        >
                          {course.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="p-4 pt-0 border-t border-slate-100 dark:border-slate-800/80 mt-2 flex items-center gap-2">
                    {course.progress_percent === 100 ? (
                      <button
                        onClick={() => setActiveTab('certificates')}
                        className="flex-1 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Award className="w-4 h-4" />
                        <span>Xem chứng chỉ</span>
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() =>
                            navigate(
                              course.learn_url ||
                              (course.first_lesson_id
                                ? `/learn/${course.first_lesson_id}`
                                : `/courses/${course.id}`)
                            )
                          }
                          className="flex-1 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
                        >
                          <BookOpen className="w-4 h-4" />
                          <span>Vào Học Tiếp →</span>
                        </button>

                        {course.quiz_url && (
                          <button
                            onClick={() => navigate(course.quiz_url)}
                            className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                            title="Làm bài kiểm tra đánh giá năng lực"
                          >
                            <FileCheck className="w-4 h-4" />
                            <span>Thi</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: KHO CHỨNG CHỈ HOÀN THÀNH KHÓA HỌC                                  */}
      {/* ========================================================================= */}
      {activeTab === 'certificates' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Chứng chỉ hoàn thành trên NexaLearn
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tra cứu chứng chỉ theo mã xác thực trên NexaLearn.
                  </p>
                </div>
              </div>

              {/* Direct PDF Download Action using actual user certificate ID */}
              {realCertificates.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handleDownloadCertificate(realCertificates[0])}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải Chứng Chỉ Mới Nhất (PDF)</span>
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-400">
                  Chưa có chứng chỉ nào được cấp
                </span>
              )}
            </div>

            {/* Certificates Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
              {realCertificates.map((cert) => (
                <div
                  key={cert.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-linear-to-b from-white to-slate-50/50 dark:from-slate-900 dark:to-slate-950 p-5 flex flex-col justify-between hover:shadow-xl hover:border-purple-300 dark:hover:border-purple-800 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${cert.badge_color === 'purple'
                            ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                            : cert.badge_color === 'blue'
                              ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                              : cert.badge_color === 'amber'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          }`}
                      >
                        {cert.category_label}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-400">
                        {cert.code}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {cert.title}
                    </h3>

                    <div className="space-y-1.5 text-xs text-slate-500">
                      <p className="flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-blue-500" />
                        <span>Đơn vị cấp: <strong className="text-slate-700 dark:text-slate-300">{cert.issuer}</strong></span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>Ngày cấp: {cert.issued_at} • Xếp loại: <strong className="text-emerald-600 dark:text-emerald-400">{cert.grade}</strong></span>
                      </p>
                    </div>

                    {/* Quantum Security Signature Hash */}
                    <div className="p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-[10px] space-y-1">
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-semibold">
                        <span className="flex items-center gap-1">
                          <Lock className="w-3 h-3 text-purple-500" />
                          Chứng chỉ hoàn thành
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ VERIFIED</span>
                      </div>
                      <div className="font-mono text-slate-400 truncate">
                        SHA256: {cert.hash_sha256}
                      </div>
                    </div>
                  </div>

                  {/* Actions: View Detail Modal & Download PDF */}
                  <div className="flex items-center gap-2 pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => setSelectedCert(cert)}
                      className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Xem Văn Bằng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadCertificate(cert)}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                      title="Tải văn bằng PDF chính thức"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải PDF</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: BIỂU ĐỒ NĂNG LỰC AI (RADAR & AREA CHARTS)                         */}
      {/* ========================================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Radar Chart 6 Trục Kỹ Năng */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Bản Đồ Năng Lực AI 6 Trục (Competency Radar)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Đo lường năng lực chuẩn hóa theo khung kỹ năng kỹ sư AI 2026
                    </p>
                  </div>
                </div>

                <div className="h-72 w-full mt-4 flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="75%" data={p.radar_skills || []}>
                      <PolarGrid stroke="#94a3b8" strokeDasharray="3 3" opacity={0.3} />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                      />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#94a3b8" opacity={0.4} />
                      <Radar
                        name="Điểm Năng Lực"
                        dataKey="score"
                        stroke="#FF6A00"
                        fill="#FF6A00"
                        fillOpacity={0.4}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                {(p.radar_skills || []).slice(0, 3).map((item, idx) => (
                  <div key={item.subject || idx} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                    <span className="text-[10px] text-slate-400 block font-semibold truncate">{item.subject}</span>
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{Number(item.score || 0)} / 100</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Chart 2: Area Chart Nhịp Độ Học Tập (Learning Rhythm) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Nhịp Độ & Thời Lượng Học Tập 7 Tuần
                    </h2>
                    <p className="text-xs text-slate-500">
                      Số giờ học và số lượng bài Lab/Quiz hoàn thành qua từng tuần
                    </p>
                  </div>
                </div>

                <div className="h-72 w-full mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={p.learning_rhythm || []}>
                      <defs>
                        <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FF6A00" stopOpacity={0.8} />
                          <stop offset="95%" stopColor="#FF6A00" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="colorLabs" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.8} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '0.75rem',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="hours"
                        name="Số Giờ Học"
                        stroke="#FF6A00"
                        fillOpacity={1}
                        fill="url(#colorHours)"
                      />
                      <Area
                        type="monotone"
                        dataKey="labs"
                        name="Số Bài Lab Hoàn Thành"
                        stroke="#10B981"
                        fillOpacity={1}
                        fill="url(#colorLabs)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 text-xs text-slate-600 dark:text-slate-300 mt-4 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FF6A00] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 dark:text-slate-100 block">
                    Đánh giá từ AI Mentor:
                  </strong>
                  Nhịp độ học tập tăng trưởng liên tục 4 tuần gần đây. Điểm mạnh lớn nhất nằm ở khả năng xây dựng Agent và Mật mã PQC. Đề xuất hoàn thành đồ án tốt nghiệp trong tháng tới.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: CHỈNH SỬA HỒ SƠ & TÙY CHỌN THÔNG BÁO (ZALO/EMAIL)                 */}
      {/* ========================================================================= */}
      {activeTab === 'edit' && (
        <form onSubmit={handleSaveProfile} className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Cập Nhật Hồ Sơ Học Viên Trực Tuyến (Online Learner Profile)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Thay đổi thông tin hồ sơ nghề nghiệp và lộ trình kỹ năng trên nền tảng NexaLearn
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-[#FF6A00]/25 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Đang Lưu...' : 'Lưu Thay Đổi'}</span>
              </button>
            </div>

            {/* Avatar Management Card in Tab 5 */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                <div
                  className="relative group cursor-pointer"
                  onClick={() => setAvatarModalOpen(true)}
                  title="Nhấn để đổi ảnh đại diện cá nhân"
                >
                  {p.avatar_url && !avatarImgError ? (
                    <img
                      src={p.avatar_url}
                      alt="Current Avatar"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgError(true)}
                      className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl object-cover ring-4 ring-[#FF6A00]/20 shadow-md group-hover:brightness-75 transition-all"
                    />
                  ) : (
                    <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#FF6A00] to-orange-600 text-white font-black text-2xl flex items-center justify-center ring-4 ring-[#FF6A00]/20 shadow-md select-none">
                      {initialLetter}
                    </div>
                  )}
                  <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                    <Camera className="w-5 h-5 drop-shadow" />
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-center sm:justify-start gap-1.5">
                    <span>Ảnh Đại Diện Cá Nhân</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                      Hiển thị toàn hệ thống
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-md">
                    Hỗ trợ tải lên file ảnh từ máy tính (PNG, JPG, WEBP) hoặc chọn ngay từ bộ sưu tập Avatar AI chất lượng cao.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {/* Hidden File Input */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleAvatarFileUpload}
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-bold transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>{uploadingAvatar ? 'Đang Tải...' : 'Tải Ảnh Từ Máy Tính'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAvatarModalOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Kho Avatar AI Có Sẵn</span>
                </button>
              </div>
            </div>

            {/* Input Groups */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Họ và Tên *
                </label>
                <input
                  type="text"
                  required
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Mã Học Viên Trực Tuyến
                  </label>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    Tự động cấp bởi NexaLearn
                  </span>
                </div>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={formData.learner_id || p.learner_id || ''}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-xs font-mono font-bold text-slate-500 dark:text-slate-400 cursor-not-allowed outline-none select-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Chức Danh / Nghề Nghiệp Hiện Tại
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Sinh viên CNTT, Lập trình viên..."
                  value={formData.headline}
                  onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Lộ Trình Kỹ Năng Đang Theo Đuổi
                </label>
                <select
                  value={formData.learning_track}
                  onChange={(e) => setFormData({ ...formData, learning_track: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none cursor-pointer"
                >
                  <option value="">-- Chọn lộ trình kỹ năng --</option>
                  <option value="AI & Multi-Agent Systems">AI & Multi-Agent Systems</option>
                  <option value="Full-Stack Software Engineering">Full-Stack Software Engineering</option>
                  <option value="Post-Quantum Cybersecurity">Post-Quantum Cybersecurity</option>
                  <option value="Data Science & MLOps">Data Science & MLOps</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Đơn Vị Công Tác / Trường Học
                </label>
                <input
                  type="text"
                  placeholder="Trường đại học, công ty hoặc tự do"
                  value={formData.organization}
                  onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Trình Độ Kinh Nghiệm
                </label>
                <select
                  value={formData.experience_level}
                  onChange={(e) => setFormData({ ...formData, experience_level: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none cursor-pointer"
                >
                  <option value="">-- Chọn trình độ kinh nghiệm --</option>
                  <option value="Beginner">Beginner (Mới bắt đầu / Nhập môn)</option>
                  <option value="Intermediate">Intermediate (Trung cấp / Đã có nền tảng)</option>
                  <option value="Advanced">Advanced (Nâng cao / Chuyên sâu)</option>
                  <option value="Senior/Lead">Senior / Tech Lead (Chuyên gia đầu ngành)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Số Điện Thoại
                </label>
                <input
                  type="tel"
                  placeholder="Nhập số điện thoại của bạn"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Số Zalo Nhận Thông Báo *
                </label>
                <input
                  type="tel"
                  required
                  value={formData.zalo_phone}
                  onChange={(e) => setFormData({ ...formData, zalo_phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Dự Phòng
                </label>
                <input
                  type="email"
                  placeholder="email.backup@example.com"
                  value={formData.backup_email}
                  onChange={(e) => setFormData({ ...formData, backup_email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Khu Vực / Thành Phố Hiện Tại (Location)
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: TP. Hồ Chí Minh, Việt Nam"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  GitHub Profile URL
                </label>
                <input
                  type="url"
                  placeholder="https://github.com/username"
                  value={formData.github}
                  onChange={(e) => setFormData({ ...formData, github: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  LinkedIn URL
                </label>
                <input
                  type="url"
                  placeholder="https://linkedin.com/in/username"
                  value={formData.linkedin}
                  onChange={(e) => setFormData({ ...formData, linkedin: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Portfolio Website
                </label>
                <input
                  type="url"
                  placeholder="https://myportfolio.dev"
                  value={formData.portfolio}
                  onChange={(e) => setFormData({ ...formData, portfolio: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                />
              </div>
            </div>

            {/* Notification Toggles Section */}
            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-500" />
                Tùy Chọn Thông Báo Tự Động (Zalo OA & Email)
              </h3>

              <div className="space-y-3">
                {/* Switch 1: Zalo Notifications */}
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 cursor-pointer">
                  <div className="space-y-0.5 pr-4">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Nhận thông báo lịch thi & hạn nộp bài qua Zalo Official Account
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Gửi tin nhắn Zalo tự động trước 24 giờ diễn ra bài kiểm tra hoặc hạn nộp đồ án.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.notify_zalo}
                    onChange={(e) => setFormData({ ...formData, notify_zalo: e.target.checked })}
                    className="w-4 h-4 rounded text-[#FF6A00] focus:ring-[#FF6A00] cursor-pointer"
                  />
                </label>

                {/* Switch 2: Email Notifications */}
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 cursor-pointer">
                  <div className="space-y-0.5 pr-4">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Nhận báo cáo tiến độ và lời khen thành tích hàng tuần qua Email
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Tổng hợp số giờ học tập, điểm bài tập và gợi ý bài giảng từ AI Mentor.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.notify_email}
                    onChange={(e) => setFormData({ ...formData, notify_email: e.target.checked })}
                    className="w-4 h-4 rounded text-[#FF6A00] focus:ring-[#FF6A00] cursor-pointer"
                  />
                </label>

                {/* Switch 3: Mentor Intervention Alerts */}
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 cursor-pointer">
                  <div className="space-y-0.5 pr-4">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Cảnh báo can thiệp AI Mentor khi tiến độ học tập bị chậm
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Kích hoạt quy trình can thiệp hỗ trợ tự động qua n8n workflow.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.notify_exam_schedule}
                    onChange={(e) =>
                      setFormData({ ...formData, notify_exam_schedule: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-[#FF6A00] focus:ring-[#FF6A00] cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Bottom Submit CTA */}
            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-lg shadow-[#FF6A00]/25 disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Đang Lưu Dữ Liệu...' : 'Lưu Thay Đổi Hồ Sơ'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: VÍ HỌC VIÊN & NẠP / RÚT TIỀN (VIETQR NAPAS 24/7)                    */}
      {/* ========================================================================= */}
      {activeTab === 'payment_methods' && (
        <div className="space-y-6 animate-fade-in">
          {/* 1. THẺ VÍ ĐIỆN TỬ HỌC VIÊN CAO CẤP */}
          <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white border border-slate-700/80 shadow-xl">
            {/* Ambient Background Aura */}
            <div className="absolute -top-16 -right-16 w-56 h-56 bg-orange-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -left-16 w-56 h-56 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="p-2.5 rounded-2xl bg-white/10 backdrop-blur-md text-[#FF6A00] border border-white/10">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-orange-400">
                      Ví Học Viên NexaLearn
                    </span>
                    <span className="text-slate-400 text-xs ml-2">• Napas 24/7</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-300 font-medium">Số dư khả dụng:</div>
                  <div className="text-3xl sm:text-4xl lg:text-5xl font-black font-mono tracking-tight text-white flex items-baseline gap-2 mt-0.5">
                    <span>{walletBalance.toLocaleString('vi-VN')}</span>
                    <span className="text-xl sm:text-2xl text-[#FF6A00] font-black">₫</span>
                  </div>
                </div>

                <p className="text-xs text-slate-300">
                  Chủ ví: <strong className="text-white">{user?.full_name || p?.full_name || 'Chủ tài khoản'}</strong> • Dùng thanh toán khóa học hoặc rút về tài khoản ngân hàng bất cứ lúc nào.
                </p>
              </div>

              {/* 2 Nút Hành Động Lớn: Nạp Tiền & Rút Tiền */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDepositMemo(`NAP${Math.floor(100000 + Math.random() * 900000)}`);
                    setIsDepositModalOpen(true);
                  }}
                  className="px-6 py-3.5 rounded-2xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition shadow-lg shadow-orange-500/30 cursor-pointer active:scale-98"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span>Nạp tiền vào ví</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWithdrawAmount('');
                    const firstBank = savedPaymentMethods.find((m) => m.type === 'vietqr') || savedPaymentMethods[0];
                    setSelectedWithdrawBankId(firstBank?.id || '');
                    setIsWithdrawModalOpen(true);
                  }}
                  className="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer active:scale-98"
                >
                  <Download className="w-4 h-4" />
                  <span>Rút tiền về ngân hàng</span>
                </button>
              </div>
            </div>
          </div>

          {/* 1B. SỐ DƯ TOKEN AI (DÀNH CHO CÁC KHÓA HỌC DÙNG AI & TRỪ THEO VÍ HỌC VIÊN) */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 p-6 sm:p-8 text-white shadow-xl border border-purple-800/40">
            <div className="absolute -top-16 -right-16 w-48 h-48 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="p-2.5 rounded-2xl bg-purple-500/20 backdrop-blur-md text-purple-400 border border-purple-500/30">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-purple-400">
                      Số Dư AI Token
                    </span>
                    <span className="text-slate-400 text-xs ml-2">• Dành riêng cho khóa học AI</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-300 font-medium">Token khả dụng:</div>
                  <div className="text-3xl sm:text-4xl font-black font-mono tracking-tight text-white flex items-baseline gap-2 mt-0.5">
                    <span>{aiTokens.toLocaleString()}</span>
                    <span className="text-base sm:text-lg text-purple-400 font-bold">Tokens</span>
                    <span className="text-xs text-slate-400 font-normal ml-2">
                      (~{(aiTokens * 100).toLocaleString('vi-VN')} ₫)
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                  Được sử dụng khi tương tác với Trợ giảng AI Coach, phân tích code và phản biện học thuật. Khi hết Token, hệ thống sẽ <strong>tự động trừ theo số dư ví học viên</strong> (1 Token = 100 ₫).
                </p>
              </div>

              {/* Quick Token conversion buttons */}
              <div className="flex flex-col gap-2">
                <span className="text-[11px] text-purple-300 font-bold uppercase tracking-wider">
                  Quy đổi Token từ số dư ví:
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTokenConfirmModal({ isOpen: true, vndAmount: 50000, tokens: 500 })}
                    className="px-3.5 py-2 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-white border border-purple-400/40 text-xs font-bold transition cursor-pointer"
                  >
                    +500 Tokens (50k)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTokenConfirmModal({ isOpen: true, vndAmount: 100000, tokens: 1000 })}
                    className="px-3.5 py-2 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-white border border-purple-400/40 text-xs font-bold transition cursor-pointer"
                  >
                    +1.000 Tokens (100k)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTokenConfirmModal({ isOpen: true, vndAmount: 200000, tokens: 2000 })}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold transition shadow-md shadow-purple-600/30 cursor-pointer"
                  >
                    +2.000 Tokens (200k)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 2. TÀI KHOẢN NGÂN HÀNG THỤ HƯỞNG (NHẬN TIỀN RÚT & NẠP) */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00] dark:text-orange-400">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Tài Khoản Ngân Hàng Thụ Hưởng ({savedPaymentMethods.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dùng để nhận tiền rút từ ví về, hoặc liên kết thanh toán khóa học.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddPaymentModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm tài khoản ngân hàng</span>
              </button>
            </div>

            {savedPaymentMethods.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-center space-y-4 max-w-lg mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-orange-50 dark:bg-orange-950/60 border border-orange-200 dark:border-orange-900/60 flex items-center justify-center text-[#FF6A00] mx-auto">
                  <CreditCard className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Chưa có tài khoản ngân hàng nào
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Học viên vui lòng liên kết tài khoản ngân hàng để có thể nhận tiền rút từ ví hoặc thanh toán khóa học.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAddPaymentModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-sm cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Liên kết tài khoản ngân hàng ngay</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedPaymentMethods.map((m) => {
                  const isVietQR = m.type === 'vietqr';
                  const isCard = m.type === 'card';
                  const isWallet = m.type === 'wallet';

                  return (
                    <div
                      key={m.id}
                      className={`relative p-5 rounded-2xl border transition-all ${m.isDefault
                          ? 'border-[#FF6A00] bg-orange-50/40 dark:bg-orange-950/20 ring-2 ring-[#FF6A00]/20 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-3 rounded-xl ${isVietQR
                                ? 'bg-orange-100 dark:bg-orange-900/40 text-[#FF6A00]'
                                : isCard
                                  ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600'
                                  : 'bg-purple-100 dark:bg-purple-900/40 text-purple-600'
                              }`}
                          >
                            {isVietQR && <Building2 className="w-5 h-5" />}
                            {isCard && <CreditCard className="w-5 h-5" />}
                            {isWallet && <Wallet className="w-5 h-5" />}
                          </div>

                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                                {m.title || (isVietQR ? m.bank : isCard ? m.brand : m.provider)}
                              </h4>
                              {m.isDefault && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  Mặc định nhận tiền
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 tracking-wider">
                              {isVietQR && `STK: ${m.accountNumber}`}
                              {isCard && m.cardNumber}
                              {isWallet && `SĐT: ${m.phone}`}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Chủ tài khoản: <strong>{m.accountName || m.cardholderName || user?.full_name || 'Học viên'}</strong>
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDeleteBankConfirmModal({ isOpen: true, bank: m })}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition cursor-pointer"
                          title="Gỡ tài khoản này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-[11px] text-slate-400">
                          {isVietQR && 'Chuyển khoản VietQR 24/7'}
                          {isCard && 'Thẻ thanh toán quốc tế'}
                          {isWallet && 'Ví điện tử liên kết'}
                        </span>

                        {!m.isDefault ? (
                          <button
                            type="button"
                            onClick={() => setDefaultPaymentMethod(m.id)}
                            className="text-xs font-bold text-[#FF6A00] hover:underline cursor-pointer"
                          >
                            Đặt làm mặc định nhận tiền
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>Tài khoản chính</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. LỊCH SỬ BIẾN ĐỘNG SỐ DƯ (NẠP / RÚT / THANH TOÁN) */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#FF6A00]" />
                <span>Lịch Sử Giao Dịch & Đơn Hàng ({backendOrders.length + walletTransactions.length})</span>
              </h3>
            </div>

            {backendOrders.length > 0 && (
              <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Đơn hàng đã ghi nhận trên máy chủ (Database)
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {backendOrders.map((order) => (
                    <div key={order.id || order.order_code} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                          {order.course_title || `Đơn hàng ${order.order_code}`}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          Mã: {order.order_code} • {order.created_at ? new Date(order.created_at).toLocaleString('vi-VN') : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-black text-xs sm:text-sm text-slate-900 dark:text-white">
                          {Number(order.amount || 0).toLocaleString('vi-VN')} ₫
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${order.status === 'PAID'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            }`}
                        >
                          {order.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {walletTransactions.length === 0 && backendOrders.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Chưa có giao dịch biến động số dư nào.
              </div>
            ) : walletTransactions.length === 0 ? null : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {walletTransactions.map((tx) => {
                  const txType = String(tx.tx_type || tx.type || '').toUpperCase();
                  const isDeposit = txType === 'DEPOSIT' || txType === 'TOPUP' || txType === 'REFUND';
                  const isWithdraw = txType === 'WITHDRAW';
                  const txAmount = Number(tx.amount_vnd ?? tx.amount ?? 0);
                  const txDate = tx.created_at || tx.createdAt;
                  const tokensDelta = Number(tx.tokens_delta || 0);
                  return (
                    <div key={tx.id || tx.reference_code} className="py-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-2.5 rounded-xl ${isDeposit
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600'
                              : isWithdraw
                                ? 'bg-blue-100 dark:bg-blue-950 text-blue-600'
                                : 'bg-orange-100 dark:bg-orange-950 text-[#FF6A00]'
                            }`}
                        >
                          {isDeposit && <Zap className="w-4 h-4 fill-current" />}
                          {isWithdraw && <Download className="w-4 h-4" />}
                          {!isDeposit && !isWithdraw && <BookOpen className="w-4 h-4" />}
                        </div>
                        <div>
                          <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                            {tx.description || txType}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {txDate ? new Date(txDate).toLocaleString('vi-VN') : ''}
                            {tx.reference_code ? ` • ${tx.reference_code}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`font-mono font-black text-xs sm:text-sm ${isDeposit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                            }`}
                        >
                          {isDeposit ? `+${Math.abs(txAmount).toLocaleString('vi-VN')} ₫` : `-${Math.abs(txAmount).toLocaleString('vi-VN')} ₫`}
                        </div>
                        {tokensDelta !== 0 && (
                          <div className="text-[10px] font-mono font-bold text-purple-600 dark:text-purple-400">
                            {tokensDelta > 0 ? `+${tokensDelta.toLocaleString()} Tokens` : `${tokensDelta.toLocaleString()} Tokens`}
                          </div>
                        )}
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                          {tx.status || 'Thành công'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. MODAL XEM CHI TIẾT VĂN BẰNG CHỨNG CHỈ                                  */}
      {/* ========================================================================= */}
      {selectedCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-2xl overflow-hidden">
            {/* Certificate Header Banner */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  {selectedCert.category_label}
                </span>
              </div>
              <button
                onClick={() => setSelectedCert(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Certificate Body Visual */}
            <div className="my-6 p-6 rounded-2xl bg-linear-to-b from-amber-50/50 via-white to-amber-50/20 dark:from-slate-800/40 dark:via-slate-900 dark:to-slate-800/20 border-2 border-amber-200/60 dark:border-amber-900/40 text-center space-y-4">
              <div className="text-[11px] font-bold text-[#FF6A00] dark:text-blue-400 uppercase tracking-widest">
                HỆ THỐNG ĐÀO TẠO CÔNG NGHỆ THẾ HỆ MỚI NEXALEARN
              </div>

              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
                CHỨNG CHỈ HOÀN THÀNH XUẤT SẮC
              </h3>

              <div className="text-xs text-slate-500">Chứng nhận học viên:</div>
              <div className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400 uppercase tracking-wide">
                {p.full_name || p.username || 'Học viên'}
              </div>

              <div className="text-xs text-slate-500">Đã hoàn thành toàn diện khóa học:</div>
              <div className="text-sm font-bold text-[#FF6A00] dark:text-blue-400">
                « {selectedCert.course_title || selectedCert.title} »
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-3 text-xs text-slate-500 border-t border-slate-200/60 dark:border-slate-800">
                <span>Mã Học Viên: <strong className="font-mono text-slate-800 dark:text-slate-200">{p.learner_id || '—'}</strong></span>
                <span>Mã Chứng Chỉ: <strong className="font-mono text-slate-800 dark:text-slate-200">{selectedCert.code}</strong></span>
                <span>Ngày cấp: {selectedCert.issued_at}</span>
                <span>Xếp loại: <strong className="text-emerald-600">{selectedCert.grade}</strong></span>
              </div>

              {selectedCert.code && (
                <a className="inline-block text-sm underline" href={`/verify/${encodeURIComponent(selectedCert.code)}`}>
                  Xác thực chứng chỉ NexaLearn
                </a>
              )}

            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedCert(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Đóng
              </button>

              <button
                type="button"
                onClick={() => handleDownloadCertificate(selectedCert)}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-md shadow-blue-500/20 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Tải File PDF Thật</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MODAL THAY ĐỔI ẢNH ĐẠI DIỆN CÁ NHÂN (AVATAR CHANGER)                   */}
      {/* ========================================================================= */}
      {avatarModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Thay Đổi Ảnh Đại Diện Cá Nhân
                  </h3>
                  <p className="text-xs text-slate-500">
                    Chọn cách cập nhật avatar hiển thị trên toàn hệ thống
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAvatarModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Subtabs */}
            <div className="flex items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-xs font-bold">
              <button
                type="button"
                onClick={() => setAvatarTab('preset')}
                className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${avatarTab === 'preset'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Kho Avatar AI (8 Mẫu)</span>
              </button>

              <button
                type="button"
                onClick={() => setAvatarTab('upload')}
                className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${avatarTab === 'upload'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Tải Từ Máy Tính</span>
              </button>

              <button
                type="button"
                onClick={() => setAvatarTab('url')}
                className={`flex-1 py-2 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer ${avatarTab === 'url'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <Link className="w-3.5 h-3.5" />
                <span>Nhập URL Ảnh</span>
              </button>
            </div>

            {/* Subtab 1: Preset Avatars Gallery */}
            {avatarTab === 'preset' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Nhấn vào bất kỳ ảnh mẫu bên dưới để áp dụng trực tiếp:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-72 overflow-y-auto pr-1">
                  {PRESET_AVATARS.map((av) => {
                    const isSelected = p.avatar_url === av.url;
                    return (
                      <div
                        key={av.id}
                        onClick={() => handleSelectPresetAvatar(av.url)}
                        className={`group relative rounded-2xl overflow-hidden border-2 cursor-pointer transition-all hover:scale-102 hover:shadow-lg ${isSelected
                            ? 'border-[#FF6A00] ring-2 ring-[#FF6A00]/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                          }`}
                      >
                        <img
                          src={av.url}
                          alt={av.name}
                          className="w-full h-24 object-cover"
                        />
                        <div className="p-2 bg-white dark:bg-slate-900 text-center">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                            {av.name}
                          </div>
                          <div className="text-[9px] text-slate-400 truncate">
                            {av.role}
                          </div>
                        </div>
                        {isSelected && (
                          <div className="absolute top-2 right-2 bg-[#FF6A00] text-white p-1 rounded-full shadow-md">
                            <Check className="w-3 h-3" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subtab 2: Upload File From Device */}
            {avatarTab === 'upload' && (
              <div className="space-y-4 text-center">
                <label className="flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#FF6A00] bg-slate-50 dark:bg-slate-800/30 cursor-pointer transition">
                  <div className="p-4 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#FF6A00] dark:text-blue-400 mb-3">
                    <Upload className="w-8 h-8" />
                  </div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Bấm để chọn file ảnh hoặc kéo thả vào đây
                  </span>
                  <span className="text-xs text-slate-500 mt-1">
                    Định dạng hỗ trợ: PNG, JPG, JPEG, WEBP (Tối đa 5MB)
                  </span>
                  <input
                    type="file"
                    onChange={handleAvatarFileUpload}
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                    className="hidden"
                  />
                </label>

                {uploadingAvatar && (
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#FF6A00]">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Đang tải ảnh lên máy chủ...</span>
                  </div>
                )}
              </div>
            )}

            {/* Subtab 3: Custom URL */}
            {avatarTab === 'url' && (
              <form onSubmit={handleApplyCustomUrl} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Đường Dẫn Ảnh Trực Tiếp (Image URL)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="https://example.com/my-photo.jpg hoặc dán ảnh..."
                    value={customAvatarUrl}
                    onChange={(e) => setCustomAvatarUrl(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium focus:ring-2 focus:ring-[#FF6A00] outline-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    Dán URL ảnh đại diện bất kỳ từ internet (Unsplash, Facebook, GitHub, Imgur...) hoặc chuỗi ảnh Base64.
                  </p>
                </div>

                {customAvatarUrl.trim() && (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    <img
                      src={customAvatarUrl}
                      alt="Preview"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        e.currentTarget.style.display = 'block';
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-12 h-12 rounded-xl object-cover"
                    />
                    <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                      Xem trước ảnh đại diện
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={uploadingAvatar || !customAvatarUrl.trim()}
                    className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingAvatar ? 'Đang Lưu...' : 'Áp Dụng Avatar'}
                  </button>
                </div>
              </form>
            )}

            {/* Modal Footer */}
            <div className="pt-2 flex justify-end border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL THÊM PHƯƠNG THỨC THANH TOÁN MỚI VÀO HỒ SƠ                      */}
      {/* ========================================================================= */}
      {isAddPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-[#FF6A00] dark:text-orange-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Tích hợp phương thức thanh toán
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Liên kết vào hồ sơ cá nhân để sử dụng khi thanh toán khóa học
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddPaymentModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Loại phương thức: VietQR | Thẻ | Ví */}
            <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
              <button
                type="button"
                onClick={() => setNewPaymentType('vietqr')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${newPaymentType === 'vietqr'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                  }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>VietQR</span>
              </button>
              <button
                type="button"
                onClick={() => setNewPaymentType('card')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${newPaymentType === 'card'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                  }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Thẻ Quốc tế</span>
              </button>
              <button
                type="button"
                onClick={() => setNewPaymentType('wallet')}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${newPaymentType === 'wallet'
                    ? 'bg-white dark:bg-slate-900 text-[#FF6A00] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                  }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Ví điện tử</span>
              </button>
            </div>

            <form onSubmit={handleAddNewPaymentMethod} className="space-y-4">
              {newPaymentType === 'vietqr' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Ngân hàng thụ hưởng
                    </label>
                    <select
                      value={newBank}
                      onChange={(e) => setNewBank(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    >
                      <option value="VPBank">VPBank - Ngân hàng TMCP Việt Nam Thịnh Vượng (Khuyên dùng)</option>
                      <option value="Vietcombank">Vietcombank - Ngoại Thương Việt Nam</option>
                      <option value="ShinhanBank">Shinhan Bank - Ngân hàng TNHH MTV Shinhan Việt Nam</option>
                      <option value="MBBank">MB Bank - Ngân hàng Quân Đội</option>
                      <option value="Techcombank">Techcombank - Kỹ Thương Việt Nam</option>
                      <option value="ACB">ACB - Á Châu</option>
                      <option value="BIDV">BIDV - Đầu tư và Phát triển Việt Nam</option>
                      <option value="VietinBank">VietinBank - Công Thương Việt Nam</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Số tài khoản ngân hàng
                    </label>
                    <input
                      type="text"
                      value={newAccountNumber}
                      onChange={(e) => setNewAccountNumber(e.target.value)}
                      placeholder="Nhập số tài khoản ngân hàng"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Tên chủ tài khoản (Viết hoa không dấu)
                    </label>
                    <input
                      type="text"
                      value={newAccountName}
                      onChange={(e) => setNewAccountName(e.target.value)}
                      placeholder="Nhập tên chủ tài khoản"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      required
                    />
                  </div>
                </>
              )}

              {newPaymentType === 'card' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Số thẻ thanh toán (Visa / Mastercard)
                    </label>
                    <input
                      type="text"
                      value={newCardNumber}
                      onChange={(e) => setNewCardNumber(e.target.value)}
                      placeholder="4242 4242 4242 4242"
                      maxLength={19}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Tên in trên thẻ
                    </label>
                    <input
                      type="text"
                      value={newCardholderName}
                      onChange={(e) => setNewCardholderName(e.target.value)}
                      placeholder="Nhập tên chủ tài khoản"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white uppercase focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Hạn dùng (MM/YY)
                      </label>
                      <input
                        type="text"
                        value={newCardExpiry}
                        onChange={(e) => setNewCardExpiry(e.target.value)}
                        placeholder="12/28"
                        maxLength={5}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Mã CVC
                      </label>
                      <input
                        type="password"
                        value={newCardCvv}
                        onChange={(e) => setNewCardCvv(e.target.value)}
                        placeholder="123"
                        maxLength={4}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono text-center focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      />
                    </div>
                  </div>
                </>
              )}

              {newPaymentType === 'wallet' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Loại ví điện tử
                    </label>
                    <select
                      value={newWalletProvider}
                      onChange={(e) => setNewWalletProvider(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                    >
                      <option value="Momo">Ví điện tử MoMo</option>
                      <option value="ZaloPay">Ví ZaloPay</option>
                      <option value="ViettelMoney">Viettel Money</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Số điện thoại ví
                    </label>
                    <input
                      type="tel"
                      value={newWalletPhone}
                      onChange={(e) => setNewWalletPhone(e.target.value)}
                      placeholder="0987654321"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                      required
                    />
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="newIsDefault"
                  checked={newIsDefault}
                  onChange={(e) => setNewIsDefault(e.target.checked)}
                  className="w-4 h-4 rounded text-[#FF6A00] focus:ring-[#FF6A00]"
                />
                <label htmlFor="newIsDefault" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  Đặt làm phương thức thanh toán mặc định
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddPaymentModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Lưu Phương Thức
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL NẠP TIỀN VÀO VÍ HỌC VIÊN (VIETQR NAPAS 24/7)                    */}
      {/* ========================================================================= */}
      {isDepositModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <Zap className="w-5 h-5 fill-current" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Nạp Tiền Vào Ví Học Viên
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Quét mã VietQR Napas 24/7 tự động cộng số dư vào ví
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDepositModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chọn số tiền nạp */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Chọn số tiền nạp:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[200000, 500000, 1000000, 2000000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepositAmount(amt)}
                    className={`py-2 px-1 rounded-xl text-xs font-bold border transition cursor-pointer ${depositAmount === amt
                        ? 'border-[#FF6A00] bg-orange-50 dark:bg-orange-950/40 text-[#FF6A00]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                      }`}
                  >
                    {amt >= 1000000 ? `${amt / 1000000} triệu` : `${amt / 1000}k`}
                  </button>
                ))}
              </div>

              <div className="relative mt-2">
                <input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  placeholder="Nhập số tiền khác (VNĐ)"
                  min={10000}
                  step={10000}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  VNĐ
                </span>
              </div>
            </div>

            {/* VietQR Khung Chuyển Khoản Nạp Tiền */}
            {depositOrderInfo?.qr_url && depositOrderInfo?.account_number ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
                <div className="p-2 bg-white rounded-xl shadow-xs border border-slate-200 shrink-0 text-center">
                  <img
                    src={depositOrderInfo.qr_url}
                    alt="VietQR Nạp tiền"
                    className="w-32 h-32 object-contain mx-auto"
                  />
                  <span className="text-[10px] font-mono text-slate-500 font-bold block mt-1">
                    {depositMemo}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs flex-1">
                  <div className="flex justify-between pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">Ngân hàng:</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {depositOrderInfo.bank_gateway || 'Ngân hàng thụ hưởng'} (Napas 24/7)
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">STK thụ hưởng:</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {depositOrderInfo.account_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(depositOrderInfo.account_number, 'STK nạp tiền')}
                        className="p-1 hover:text-[#FF6A00] text-slate-400 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">Chủ tài khoản:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {depositOrderInfo.account_name || 'Chưa cấu hình'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-1 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-slate-500">Nội dung (Bắt buộc):</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono font-black text-[#FF6A00]">{depositMemo}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(depositMemo, 'Nội dung nạp')}
                        className="p-1 hover:text-[#FF6A00] text-slate-400 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                Chưa nhận được thông tin tài khoản thụ hưởng VietQR từ máy chủ. Vui lòng kiểm tra cấu hình cổng nạp tiền hoặc kết nối mạng.
              </div>
            )}

            {/* Lắng nghe biến động số dư thực tế từ Ngân hàng qua Napas 24/7 & SePay */}
            <div
              className={`p-3.5 rounded-2xl border transition-all ${depositPaidSuccess
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-slate-700 dark:text-slate-300'
                }`}
            >
              {depositPaidSuccess ? (
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-xs">
                    ✓
                  </div>
                  <div className="text-xs">
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400 text-sm block">
                      Ngân hàng đã xác nhận thanh toán thành công!
                    </span>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      Đã cộng +{depositAmount.toLocaleString('vi-VN')} ₫ vào số dư ví của bạn. Đang tự động đóng...
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start sm:items-center gap-3">
                  <div className="relative flex h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
                  </div>
                  <div className="text-xs flex-1">
                    <span className="font-bold text-slate-900 dark:text-emerald-300 block">
                      Hệ thống đang tự động lắng nghe giao dịch từ Ngân hàng (Napas 24/7)...
                    </span>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Vui lòng mở ứng dụng ngân hàng và chuyển khoản đúng số tiền kèm nội dung{' '}
                      <strong className="text-[#FF6A00] font-mono font-bold">{depositMemo}</strong>. Tiền sẽ vào ví tự động ngay khi giao dịch hoàn tất.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setIsDepositModalOpen(false);
                  setDepositPaidSuccess(false);
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleUserDeclaredTransfer}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white text-xs font-bold transition shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Tôi đã thanh toán</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL RÚT TIỀN TỪ VÍ VỀ NGÂN HÀNG HỌC VIÊN                           */}
      {/* ========================================================================= */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Rút Tiền Về Ngân Hàng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Giải ngân số dư ví về tài khoản ngân hàng thụ hưởng của bạn
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thẻ số dư ví hiện có */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-slate-500 font-medium">Số dư khả dụng hiện có:</span>
                <div className="text-xl font-black font-mono text-[#FF6A00] mt-0.5">
                  {walletBalance.toLocaleString('vi-VN')} ₫
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawAmount(String(walletBalance))}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Rút toàn bộ số dư
              </button>
            </div>

            {/* Nhập số tiền rút */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Số tiền cần rút (VNĐ):
              </label>
              <div className="relative">
                <input
                  type="number"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={`Tối đa: ${walletBalance.toLocaleString('vi-VN')} ₫`}
                  max={walletBalance}
                  min={10000}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                  required
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  VNĐ
                </span>
              </div>
            </div>

            {/* Chọn tài khoản ngân hàng nhận tiền */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tài khoản ngân hàng thụ hưởng nhận tiền:
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsWithdrawModalOpen(false);
                    setIsAddPaymentModalOpen(true);
                  }}
                  className="text-xs font-bold text-[#FF6A00] hover:underline cursor-pointer"
                >
                  + Thêm tài khoản mới
                </button>
              </div>

              {savedPaymentMethods.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-800 dark:text-amber-300 text-center space-y-2">
                  <p>⚠️ Bạn chưa liên kết tài khoản ngân hàng nào để nhận tiền rút.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsWithdrawModalOpen(false);
                      setIsAddPaymentModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#FF6A00] text-white text-xs font-bold cursor-pointer"
                  >
                    Thêm tài khoản ngân hàng ngay
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {savedPaymentMethods.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setSelectedWithdrawBankId(m.id)}
                      className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between ${selectedWithdrawBankId === m.id
                          ? 'border-[#FF6A00] bg-orange-50/50 dark:bg-orange-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                        }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Building2 className="w-4 h-4 text-[#FF6A00]" />
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {m.title || m.bank} - STK: {m.accountNumber || m.cardNumber}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Chủ tài khoản: {m.accountName || m.cardholderName || user?.full_name}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedWithdrawBankId === m.id
                            ? 'border-[#FF6A00] bg-[#FF6A00] text-white'
                            : 'border-slate-300 dark:border-slate-600'
                          }`}
                      >
                        {selectedWithdrawBankId === m.id && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!withdrawAmount || Number(withdrawAmount) <= 0 || Number(withdrawAmount) > walletBalance}
                onClick={() => setWithdrawConfirmOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Tiếp tục rút tiền</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL XÁC NHẬN YÊU CẦU RÚT TIỀN VỀ NGÂN HÀNG (2 BƯỚC AN TOÀN)          */}
      {/* ========================================================================= */}
      {withdrawConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Xác nhận yêu cầu rút tiền
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kiểm tra thông tin giao dịch giải ngân về ngân hàng
                </p>
              </div>
            </div>

            {/* Chi tiết lệnh rút */}
            {(() => {
              const targetBank = savedPaymentMethods.find((m) => m.id === selectedWithdrawBankId) || savedPaymentMethods[0];
              const numWithdraw = Number(withdrawAmount) || 0;
              const remainingBal = walletBalance - numWithdraw;

              return (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Số tiền muốn rút:</span>
                      <span className="text-base font-black text-blue-600 dark:text-blue-400 font-mono">
                        {numWithdraw.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Ngân hàng thụ hưởng:</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {targetBank?.title || targetBank?.bank || '---'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Số tài khoản / Thẻ:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {targetBank?.accountNumber || targetBank?.cardNumber || '---'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Người thụ hưởng:</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {targetBank?.accountName || targetBank?.cardholderName || user?.full_name || 'Học viên'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Phí giao dịch:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        0 ₫ (Miễn phí Napas 24/7)
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                      <span className="text-slate-700 dark:text-slate-300 font-bold">Số dư sau khi rút:</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {remainingBal.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Bạn có chắc chắn muốn thực hiện yêu cầu giải ngân số tiền <strong>{numWithdraw.toLocaleString('vi-VN')} ₫</strong> về tài khoản ngân hàng trên không?
                  </p>

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setWithdrawConfirmOpen(false)}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Quay lại chỉnh sửa
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await withdrawMoney({
                            amount: numWithdraw,
                            bank_name: targetBank?.bank || targetBank?.title || 'Ngân hàng thụ hưởng',
                            account_number:
                              targetBank?.accountNumber || targetBank?.cardNumber || targetBank?.phone || '00000000',
                          });
                          setWithdrawConfirmOpen(false);
                          setIsWithdrawModalOpen(false);
                          setWithdrawAmount('');
                          await fetchProfile();
                        } catch {
                          // Toast handled by store action
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition shadow-md shadow-blue-500/25 cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>Xác nhận thực hiện yêu cầu</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODAL XÁC NHẬN YÊU CẦU QUY ĐỔI AI TOKEN TỪ SỐ DƯ VÍ                    */}
      {/* ========================================================================= */}
      {tokenConfirmModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-purple-100 dark:bg-purple-950/80 text-purple-600 dark:text-purple-400">
                  <Sparkles className="w-5 h-5 fill-purple-600/20" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                    Xác nhận yêu cầu quy đổi AI Token
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Quy đổi số dư Ví học viên thành Token tương tác cùng Trợ giảng AI
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTokenConfirmModal({ isOpen: false, vndAmount: 0, tokens: 0 })}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chi tiết giao dịch quy đổi */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Số lượng Token nhận được:</span>
                <span className="text-base sm:text-lg font-black text-purple-600 dark:text-purple-400 font-mono flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>+{tokenConfirmModal.tokens.toLocaleString()} Tokens</span>
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Số tiền trích từ ví:</span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white font-mono">
                  {tokenConfirmModal.vndAmount.toLocaleString('vi-VN')} ₫
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">Tỷ giá áp dụng:</span>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  1 Token = 100 ₫
                </span>
              </div>

              <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Số dư ví hiện tại:</span>
                <span className="text-sm font-black font-mono text-[#FF6A00]">
                  {walletBalance.toLocaleString('vi-VN')} ₫
                </span>
              </div>
            </div>

            {/* Đánh giá số dư: Đủ vs Không Đủ */}
            {walletBalance >= tokenConfirmModal.vndAmount ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Số dư khả dụng đủ điều kiện quy đổi</span>
                  </span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                    Còn lại: {(walletBalance - tokenConfirmModal.vndAmount).toLocaleString('vi-VN')} ₫
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400/90 leading-relaxed">
                  Khi bạn bấm <strong>Xác nhận</strong>, hệ thống sẽ khấu trừ số tiền tương ứng từ Ví học viên và nạp ngay +{tokenConfirmModal.tokens.toLocaleString()} Tokens vào tài khoản để bạn sử dụng cùng Trợ giảng AI Coach.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Số dư ví hiện tại không đủ để thực hiện yêu cầu!
                    </div>
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                      Ví học viên của bạn hiện có <strong>{walletBalance.toLocaleString('vi-VN')} ₫</strong>, cần thêm{' '}
                      <strong className="text-rose-600 dark:text-rose-400 font-mono underline">
                        {(tokenConfirmModal.vndAmount - walletBalance).toLocaleString('vi-VN')} ₫
                      </strong>{' '}
                      để quy đổi gói Token này.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Nút hành động */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTokenConfirmModal({ isOpen: false, vndAmount: 0, tokens: 0 })}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Hủy bỏ
              </button>

              {walletBalance >= tokenConfirmModal.vndAmount ? (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await buyTokensWithWallet(tokenConfirmModal.tokens);
                      setTokenConfirmModal({ isOpen: false, vndAmount: 0, tokens: 0 });
                      await fetchProfile();
                    } catch {
                      // Toast handled by store action
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-extrabold transition shadow-md shadow-purple-600/30 cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Xác nhận thực hiện yêu cầu (+{tokenConfirmModal.tokens.toLocaleString()} Tokens)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const diff = tokenConfirmModal.vndAmount - walletBalance;
                    const roundDeposit = diff > 50000 ? Math.ceil(diff / 50000) * 50000 : 50000;
                    setDepositAmount(roundDeposit);
                    setDepositMemo(`NAP${Math.floor(100000 + Math.random() * 900000)}`);
                    setTokenConfirmModal({ isOpen: false, vndAmount: 0, tokens: 0 });
                    setIsDepositModalOpen(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-extrabold transition shadow-md shadow-orange-500/25 cursor-pointer flex items-center gap-1.5"
                >
                  <Zap className="w-4 h-4 fill-current" />
                  <span>Nạp thêm tiền vào ví ngay ({(tokenConfirmModal.vndAmount - walletBalance).toLocaleString('vi-VN')} ₫)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 10. MODAL XÁC NHẬN GỠ TÀI KHOẢN NGÂN HÀNG THỤ HƯỞNG                        */}
      {/* ========================================================================= */}
      {deleteBankConfirmModal.isOpen && deleteBankConfirmModal.bank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-2xl overflow-hidden space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Xác nhận gỡ tài khoản ngân hàng
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Thao tác này sẽ gỡ tài khoản khỏi danh sách thụ hưởng
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Ngân hàng:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {deleteBankConfirmModal.bank.title || deleteBankConfirmModal.bank.bank}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Số tài khoản / Thẻ:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {deleteBankConfirmModal.bank.accountNumber || deleteBankConfirmModal.bank.cardNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Chủ tài khoản:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {deleteBankConfirmModal.bank.accountName || deleteBankConfirmModal.bank.cardholderName || user?.full_name || 'Học viên'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Bạn có chắc chắn muốn thực hiện yêu cầu gỡ tài khoản này không? Bạn sẽ không thể giải ngân số dư ví về tài khoản này cho đến khi liên kết lại.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeleteBankConfirmModal({ isOpen: false, bank: null })}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  removePaymentMethod(deleteBankConfirmModal.bank.id);
                  setDeleteBankConfirmModal({ isOpen: false, bank: null });
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác nhận thực hiện gỡ bỏ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

