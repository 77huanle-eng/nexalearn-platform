import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Camera,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Smartphone,
  Trash2,
  FileText,
  AlertTriangle,
  Lock,
  ArrowRight,
  ShieldCheck,
  Check,
  Upload,
  CreditCard,
  Building2,
  Plus,
  Copy,
  KeyRound,
  QrCode,
  Loader2,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { authApi, paymentApi } from '../api/endpoints';
import { parseFastAPIError } from '../api/axiosClient';
import { realtimeClient } from '../api/streamClient';

// =========================================================================
// COMPACT ISO/IEC 18004 QR CODE MATRIX GENERATOR (BYTE MODE, EC LEVEL M)
// =========================================================================
const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    QR_GF_EXP[i] = QR_GF_EXP[i - 255];
  }
})();

function qrGfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsGenPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = QR_GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function qrRsEncode(data, ecCount) {
  const gen = qrRsGenPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j += 1) {
      res[j] ^= qrGfMul(gen[j + 1], factor);
    }
  }
  return res;
}

// EC Level M specs for Versions 1..10: [dataCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCoords]
const QR_M_SPECS = [
  null,
  [16, 10, 1, 16, 0, 0, []],
  [28, 16, 1, 28, 0, 0, [6, 18]],
  [44, 26, 1, 44, 0, 0, [6, 22]],
  [64, 18, 2, 32, 0, 0, [6, 26]],
  [86, 24, 2, 43, 0, 0, [6, 30]],
  [108, 16, 4, 27, 0, 0, [6, 34]],
  [124, 18, 4, 31, 0, 0, [6, 22, 38]],
  [154, 22, 2, 38, 2, 39, [6, 24, 42]],
  [182, 22, 3, 36, 2, 37, [6, 26, 46]],
  [216, 26, 4, 43, 1, 44, [6, 28, 50]],
];

function buildQrMatrix(text) {
  if (!text) return null;
  const bytes = new TextEncoder().encode(String(text));
  let version = 1;
  while (version <= 10) {
    const capBits = QR_M_SPECS[version][0] * 8;
    const headerBits = 4 + (version >= 10 ? 16 : 8);
    if (headerBits + bytes.length * 8 <= capBits) break;
    version += 1;
  }
  if (version > 10) return null;

  const [totalDataCw, ecPerBlock, g1Count, g1Len, g2Count, g2Len, alignCoords] = QR_M_SPECS[version];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (let i = 0; i < bytes.length; i += 1) pushBits(bytes[i], 8);
  const maxBits = totalDataCw * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const dataCw = new Uint8Array(totalDataCw);
  for (let i = 0; i < totalDataCw; i += 1) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i * 8 + j];
    dataCw[i] = b;
  }

  const blocks = [];
  const ecs = [];
  let offset = 0;
  for (let i = 0; i < g1Count + g2Count; i += 1) {
    const len = i < g1Count ? g1Len : g2Len;
    const slice = dataCw.slice(offset, offset + len);
    offset += len;
    blocks.push(slice);
    ecs.push(qrRsEncode(slice, ecPerBlock));
  }

  const finalCw = [];
  const maxDataLen = Math.max(g1Len, g2Len);
  for (let col = 0; col < maxDataLen; col += 1) {
    for (let b = 0; b < blocks.length; b += 1) {
      if (col < blocks[b].length) finalCw.push(blocks[b][col]);
    }
  }
  for (let col = 0; col < ecPerBlock; col += 1) {
    for (let b = 0; b < ecs.length; b += 1) {
      finalCw.push(ecs[b][col]);
    }
  }

  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Int8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunc(r0 + dr, c0 + dc, dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 ? dark : false);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  setFunc(size - 8, 8, true);

  for (const r of alignCoords) {
    for (const c of alignCoords) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r + dr, c + dc, dist === 2 || dist === 0);
        }
      }
    }
  }

  // Reserve format & version areas
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    isFunc[8][size - 1 - i] = 1;
    isFunc[size - 1 - i][8] = 1;
  }
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vBits = (version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const allBits = [];
  for (const cw of finalCw) {
    for (let b = 7; b >= 0; b -= 1) allBits.push((cw >>> b) & 1);
  }
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunc[r][c] && bitIdx < allBits.length) {
          const dark = allBits[bitIdx] ^ ((r + c) % 2 === 0 ? 1 : 0);
          grid[r][c] = dark;
          bitIdx += 1;
        }
      }
    }
  }

  // Format info for EC=M (00), Mask=0 (000) -> 0x5412 after BCH + mask 0x5412
  const data = (0b00 << 3) | 0; // 0
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if ((rem >>> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  const fmtBits = ((data << 10) | rem) ^ 0x5412;
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, ((fmtBits >>> i) & 1) === 1);
  setFunc(8, 7, ((fmtBits >>> 6) & 1) === 1);
  setFunc(8, 8, ((fmtBits >>> 7) & 1) === 1);
  setFunc(7, 8, ((fmtBits >>> 8) & 1) === 1);
  for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, ((fmtBits >>> i) & 1) === 1);
  for (let i = 0; i < 8; i += 1) setFunc(size - 1 - i, 8, ((fmtBits >>> i) & 1) === 1);
  for (let i = 8; i < 15; i += 1) setFunc(8, size - 15 + i, ((fmtBits >>> i) & 1) === 1);

  return grid;
}

function QrSvg({ value, size = 168 }) {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  if (!matrix) return null;
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      className="bg-white rounded-xl border border-slate-200 shadow-xs"
      aria-label="Mã QR 2FA TOTP"
    >
      <rect x="0" y="0" width={total} height={total} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        Array.from(row).map((cell, c) =>
          cell ? <rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width="1" height="1" fill="#0F172A" /> : null
        )
      )}
    </svg>
  );
}

export default function AccountSettingsPage() {
  const navigate = useNavigate();
  const {
    user,
    updateUser,
    updatePreferences,
    fetchNotifications,
    theme,
    toggleTheme,
    addToast,
    logout,
    currentLanguage,
    setLanguage: setStoreLanguage,
    savedPaymentMethods = [],
    walletBalance = 0,
    addPaymentMethod,
    removePaymentMethod,
    setDefaultPaymentMethod,
  } = useAppStore();

  // Personal Info State
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'Asia/Ho_Chi_Minh');
  const [language, setLanguage] = useState(currentLanguage || 'vi');
  const [savingInfo, setSavingInfo] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Display & Sound Settings
  const [soundEnabled, setSoundEnabled] = useState(
    user?.sound_enabled !== undefined && user?.sound_enabled !== null ? Boolean(user.sound_enabled) : true
  );

  // Security & 2FA TOTP State
  const [isNameVerified, setIsNameVerified] = useState(true);
  const [totpEnabled, setTotpEnabled] = useState(Boolean(user?.totp_enabled));
  const [twoFaLoading, setTwoFaLoading] = useState(false);
  const [twoFaSetupData, setTwoFaSetupData] = useState(null); // { secret, otpauth_url }
  const [twoFaCode, setTwoFaCode] = useState('');
  const [showDisable2Fa, setShowDisable2Fa] = useState(false);
  const [disable2FaPassword, setDisable2FaPassword] = useState('');
  const [disable2FaCode, setDisable2FaCode] = useState('');
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Linked Accounts
  const [linkedAccounts, setLinkedAccounts] = useState({
    google: false,
    apple: false,
    facebook: false,
    ...(user?.linked_accounts_json && typeof user.linked_accounts_json === 'object'
      ? user.linked_accounts_json
      : {}),
  });

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setEmail(user.email || '');
      setAvatarPreview(user.avatar_url || '');
      if (user.timezone) setTimezone(user.timezone);
      if (user.sound_enabled !== undefined && user.sound_enabled !== null) {
        setSoundEnabled(Boolean(user.sound_enabled));
      }
      if (user.linked_accounts_json && typeof user.linked_accounts_json === 'object') {
        setLinkedAccounts({
          google: false,
          apple: false,
          facebook: false,
          ...user.linked_accounts_json,
        });
      }
      setTotpEnabled(Boolean(user.totp_enabled));
    }
  }, [user]);

  useEffect(() => {
    if (currentLanguage) setLanguage(currentLanguage);
  }, [currentLanguage]);

  useEffect(() => {
    const unsub = realtimeClient.on('PROFILE_UPDATED', (payload) => {
      const nextAvatar = payload?.avatar_url || payload?.data?.avatar_url;
      if (nextAvatar) {
        setAvatarPreview(nextAvatar);
      }
    });
    return () => unsub?.();
  }, []);

  // Modals
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || '');
  const [avatarImgError, setAvatarImgError] = useState(false);

  useEffect(() => {
    setAvatarImgError(false);
  }, [avatarPreview]);

  // Handle Photo Upload (POST /api/v1/auth/avatar)
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      addToast({
        type: 'error',
        title: 'Tệp quá lớn',
        message: 'Kích thước ảnh tối đa là 5MB (JPG, PNG hoặc WEBP).',
        duration: 3500,
      });
      return;
    }

    setUploadingPhoto(true);
    try {
      const res = await authApi.uploadAvatar(file);
      if (res?.avatar_url) {
        setAvatarPreview(res.avatar_url);
        updateUser({ avatar_url: res.avatar_url });
        addToast({
          type: 'success',
          title: 'Cập nhật ảnh thành công',
          message: 'Ảnh hồ sơ mới đã được tải lên máy chủ và lưu vào tài khoản.',
          duration: 3000,
        });
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Tải ảnh thất bại',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Save Personal Info & Timezone (PUT /api/v1/auth/me & PUT /api/v1/auth/preferences)
  const handleSavePersonalInfo = async (e) => {
    e.preventDefault();
    setSavingInfo(true);
    try {
      const [updated] = await Promise.all([
        authApi.updateProfile({
          full_name: fullName.trim(),
          email: email.trim(),
          avatar_url: avatarPreview || user?.avatar_url || undefined,
        }),
        updatePreferences({ timezone }),
      ]);
      updateUser({
        ...(updated && typeof updated === 'object' ? updated : { full_name: fullName.trim(), email: email.trim() }),
        timezone,
      });
      addToast({
        type: 'success',
        title: 'Đã lưu thay đổi',
        message: 'Thông tin cá nhân và múi giờ học tập đã được cập nhật vào cơ sở dữ liệu.',
        duration: 3000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Lưu thông tin thất bại',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setSavingInfo(false);
    }
  };

  // Change Password (POST /api/v1/auth/change-password)
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin',
        message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.',
      });
      return;
    }
    if (newPassword.length < 12) {
      addToast({
        type: 'warning',
        title: 'Mật khẩu quá ngắn',
        message: 'Mật khẩu mới phải có ít nhất 12 ký tự.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      addToast({
        type: 'warning',
        title: 'Mật khẩu không khớp',
        message: 'Xác nhận mật khẩu mới chưa trùng khớp.',
      });
      return;
    }

    setChangingPassword(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      addToast({
        type: 'success',
        title: 'Đổi mật khẩu thành công',
        message: 'Mật khẩu tài khoản đã được cập nhật an toàn.',
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Đổi mật khẩu thất bại',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setChangingPassword(false);
    }
  };

  // Linked Account (OAuth 2.0 real redirect when configured, or persisted link via /auth/oauth/{provider}/dev-connect)
  const toggleLinkAccount = async (provider) => {
    const isCurrentlyLinked = Boolean(linkedAccounts[provider]);
    if (!isCurrentlyLinked) {
      try {
        const startRes = await authApi.startOAuth(provider, 'link');
        if (startRes?.mode === 'oauth2' && startRes?.auth_url) {
          window.location.href = startRes.auth_url;
          return;
        }
        if (user?.email) {
          await authApi.devConnectOAuth(provider, {
            email: user.email,
            full_name: user.full_name || undefined,
            mode: 'link',
          });
          const nextLinked = {
            ...linkedAccounts,
            [provider]: true,
            [`${provider}_email`]: user.email,
          };
          setLinkedAccounts(nextLinked);
          const freshUser = await authApi.getCurrentUser().catch(() => null);
          if (freshUser) updateUser(freshUser);
          addToast({
            type: 'success',
            title: `Đã liên kết ${provider.toUpperCase()}`,
            message: `Tài khoản ${user.email} đã được kết nối an toàn với ${provider.toUpperCase()}.`,
            duration: 3500,
          });
          return;
        }
      } catch (err) {
        addToast({
          type: 'error',
          title: 'Không thể kết nối OAuth',
          message: parseFastAPIError(err),
          duration: 3500,
        });
        return;
      }
    }

    const nextLinked = {
      ...linkedAccounts,
      [provider]: false,
    };
    setLinkedAccounts(nextLinked);
    try {
      await updatePreferences({ linked_accounts_json: nextLinked });
      addToast({
        type: 'info',
        title: `Đã hủy liên kết ${provider.toUpperCase()}`,
        message: 'Trạng thái tài khoản liên kết đã được lưu vào hồ sơ máy chủ.',
        duration: 3000,
      });
    } catch (err) {
      setLinkedAccounts(linkedAccounts);
      addToast({
        type: 'error',
        title: 'Không thể cập nhật liên kết',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    }
  };

  // Toggle Sound Effect Preference (Persisted via PUT /api/v1/auth/preferences)
  const handleToggleSound = async () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    try {
      await updatePreferences({ sound_enabled: nextVal });
      addToast({
        type: 'info',
        title: 'Đã cập nhật âm thanh',
        message: nextVal ? 'Đã bật hiệu ứng âm thanh chúc mừng.' : 'Đã tắt hiệu ứng âm thanh.',
        duration: 2000,
      });
    } catch (err) {
      setSoundEnabled(!nextVal);
      addToast({
        type: 'error',
        title: 'Lưu tùy chọn âm thanh thất bại',
        message: parseFastAPIError(err),
        duration: 3000,
      });
    }
  };

  // 2FA TOTP Setup, Enable & Disable
  const handleStartSetup2FA = async () => {
    setTwoFaLoading(true);
    try {
      const res = await authApi.setup2FA();
      setTwoFaSetupData({
        secret: res.secret,
        otpauth_url: res.otpauth_url,
      });
      setTwoFaCode('');
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể khởi tạo 2FA',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleEnable2FA = async (e) => {
    e.preventDefault();
    const clean = twoFaCode.replace(/\s+/g, '');
    if (clean.length < 6) {
      addToast({
        type: 'warning',
        title: 'Mã xác thực chưa đủ 6 số',
        message: 'Vui lòng nhập mã TOTP 6 chữ số từ ứng dụng Authenticator.',
      });
      return;
    }
    setTwoFaLoading(true);
    try {
      await authApi.enable2FA({ code: clean, secret: twoFaSetupData?.secret });
      setTotpEnabled(true);
      updateUser({ totp_enabled: true });
      setTwoFaSetupData(null);
      setTwoFaCode('');
      await fetchNotifications?.();
      addToast({
        type: 'success',
        title: 'Đã bật bảo mật 2 lớp (2FA)',
        message: 'Tài khoản của bạn đã được bảo vệ bằng mã TOTP.',
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Xác thực 2FA thất bại',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleDisable2FA = async (e) => {
    e.preventDefault();
    if (!disable2FaPassword.trim() && !disable2FaCode.trim()) {
      addToast({
        type: 'warning',
        title: 'Thiếu thông tin xác minh',
        message: 'Nhập mật khẩu hoặc mã 2FA hiện tại để tắt 2FA.',
      });
      return;
    }
    setTwoFaLoading(true);
    try {
      await authApi.disable2FA({
        ...(disable2FaPassword.trim() ? { password: disable2FaPassword } : {}),
        ...(disable2FaCode.trim() ? { code: disable2FaCode.trim() } : {}),
      });
      setTotpEnabled(false);
      updateUser({ totp_enabled: false });
      setShowDisable2Fa(false);
      setDisable2FaPassword('');
      setDisable2FaCode('');
      await fetchNotifications?.();
      addToast({
        type: 'info',
        title: 'Đã tắt xác thực 2FA',
        message: 'Bảo mật 2 lớp đã được gỡ khỏi tài khoản.',
        duration: 3000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể tắt 2FA',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setTwoFaLoading(false);
    }
  };

  // Export Real User Data JSON from Backend
  const handleExportData = async () => {
    try {
      const [me, ordersRes] = await Promise.all([
        authApi.getCurrentUser(),
        paymentApi.listOrders(50).catch(() => ({ data: [] })),
      ]);
      const exportPayload = {
        exported_at: new Date().toISOString(),
        account: me,
        orders: ordersRes?.data || [],
      };
      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nexalearn-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      addToast({
        type: 'success',
        title: 'Đã xuất dữ liệu JSON',
        message: 'Bản sao dữ liệu tài khoản và đơn hàng từ máy chủ đã được tải xuống.',
        duration: 3500,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Xuất dữ liệu thất bại',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    }
  };

  // Logout from all devices (POST /api/v1/auth/logout-all)
  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      const res = await authApi.logoutAll();
      await fetchNotifications?.();
      addToast({
        type: 'success',
        title: 'Đã đăng xuất khỏi tất cả thiết bị khác',
        message: res?.message || 'Yêu cầu thu hồi toàn bộ phiên đăng nhập khác đã được ghi nhận và thực thi.',
        duration: 4000,
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Không thể đăng xuất toàn bộ thiết bị',
        message: parseFastAPIError(err),
        duration: 3500,
      });
    } finally {
      setLoggingOutAll(false);
    }
  };

  // Permanent Delete Account
  const handleDeleteAccount = () => {
    setIsDeleteModalOpen(false);
    setDeleteConfirmationText('');
    addToast({
      type: 'info',
      title: 'Yêu cầu xóa tài khoản cần xác nhận quản trị viên',
      message: 'API tự xóa tài khoản chưa được mở trực tiếp. Vui lòng liên hệ quản trị viên hệ thống.',
      duration: 4000,
    });
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 transition-colors">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

        {/* =========================================================================
            HEADER TRANG CÀI ĐẶT
            ========================================================================= */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Cài đặt tài khoản
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Quản lý thông tin cá nhân, ảnh hồ sơ, tùy chọn bảo mật và tài khoản liên kết.
          </p>
        </div>

        {/* =========================================================================
            1. THÔNG TIN CÁ NHÂN & ẢNH HỒ SƠ
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-6">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <User className="w-5 h-5 text-[#FF6A00]" />
            <span>Thông tin cá nhân & Ảnh hồ sơ</span>
          </h2>

          {/* Khối Ảnh Hồ Sơ (Max 1MB, JPG/PNG) */}
          <div className="flex flex-col sm:flex-row items-center gap-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
            <div className="relative group">
              {avatarPreview && !avatarImgError ? (
                <img
                  src={avatarPreview}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgError(true)}
                  className="w-20 h-20 rounded-full object-cover ring-4 ring-[#FF6A00]/20"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#FF6A00] to-orange-600 text-white font-black text-2xl flex items-center justify-center shadow-md select-none">
                  {(fullName?.trim()?.charAt(0) || user?.email?.charAt(0) || 'U').toUpperCase()}
                </div>
              )}
              <label
                htmlFor="avatar-upload"
                className="absolute inset-0 rounded-full bg-black/40 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
              >
                <Camera className="w-5 h-5" />
                <span className="text-[9px] font-bold mt-0.5">Thay ảnh</span>
              </label>
            </div>

            <div className="space-y-1 text-center sm:text-left flex-1">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Ảnh hồ sơ của bạn</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cho phép tệp JPG hoặc PNG. Dung lượng tối đa: 1MB.
              </p>
              <div className="pt-2">
                <input
                  type="file"
                  id="avatar-upload"
                  accept="image/png, image/jpeg"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <label
                  htmlFor="avatar-upload"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#FF6A00] dark:text-blue-400 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-900 transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Tải ảnh mới lên</span>
                </label>
              </div>
            </div>
          </div>

          {/* Form Thông Tin Cá Nhân */}
          <form onSubmit={handleSavePersonalInfo} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Họ và tên
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Địa chỉ Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                  required
                />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span>{user?.email_verified ? 'Email đã xác thực' : 'Email chưa xác thực'}</span>
                  {!user?.email_verified && (
                    <button type="button" className="underline" disabled={email !== user?.email}
                      onClick={async () => {
                        try {
                          const result = await authApi.requestEmailVerification();
                          addToast({ type: 'success', title: result.message });
                        } catch (err) {
                          addToast({ type: 'error', title: 'Chưa gửi được email', message: parseFastAPIError(err) });
                        }
                      }}
                    >Gửi liên kết xác thực</button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Múi giờ học tập
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  <option value="Asia/Ho_Chi_Minh">Giờ Đông Dương (GMT+7 - TP. Hồ Chí Minh / Hà Nội)</option>
                  <option value="Asia/Tokyo">Giờ Chuẩn Nhật Bản (GMT+9 - Tokyo)</option>
                  <option value="America/New_York">Giờ Miền Đông Hoa Kỳ (GMT-5 - New York)</option>
                  <option value="Europe/London">Giờ London (GMT+0 - United Kingdom)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Ngôn ngữ giao diện
                </label>
                <select
                  value={language}
                  onChange={(e) => { setLanguage(e.target.value); if (setStoreLanguage) setStoreLanguage(e.target.value); }}
                  className="w-full px-4 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                >
                  <option value="vi">Tiếng Việt (Toàn hệ thống)</option>
                </select>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white bg-[#FF6A00] hover:bg-[#EA580C] transition shadow-xs cursor-pointer"
              >
                Lưu thay đổi thông tin
              </button>
            </div>
          </form>
        </section>

        {/* =========================================================================
            2. GIAO DIỆN & ÂM THANH (DISPLAY & SOUND)
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Moon className="w-5 h-5 text-purple-600" />
            <span>Giao diện & Âm thanh trải nghiệm</span>
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
            {/* Chế độ Sáng / Tối */}
            <div className="py-3 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {theme === 'dark' ? <Moon className="w-4 h-4 text-purple-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
                  <span>Chế độ giao diện ban đêm (Dark Mode)</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Bảo vệ mắt khi học tập vào ban đêm với nền Slate-900 sang trọng.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${theme === 'dark' ? 'bg-[#FF6A00]' : 'bg-slate-300'
                  }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${theme === 'dark' ? 'translate-x-7' : 'translate-x-1'
                    }`}
                />
              </button>
            </div>

            {/* Âm thanh hoàn thành bài học */}
            <div className="py-3 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                  <span>Hiệu ứng âm thanh khi hoàn thành bài học</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Phát âm thanh chúc mừng ngắn khi nộp bài thi đạt chuẩn hoặc hoàn tất video.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleSound}
                className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${soundEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
              >
                <div
                  className={`w-4 h-4 rounded-full bg-white transition-transform absolute top-1 ${soundEnabled ? 'translate-x-7' : 'translate-x-1'
                    }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* =========================================================================
            3. BẢO MẬT & XÁC THỰC HAI YẾU TỐ (2FA)
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Bảo mật tài khoản & Xác minh danh tính</span>
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
            {/* Xác minh tên cấp bằng */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <span>Xác minh tên (Name Verification)</span>
                  {user?.identity_verification_status === 'VERIFIED' ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Đã xác minh CCCD/Hộ chiếu
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Chưa xác minh CCCD/Hộ chiếu
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tên hiển thị trên chứng chỉ: <strong>{fullName}</strong>.{' '}
                  {user?.identity_verification_status === 'VERIFIED'
                    ? 'Hồ sơ danh tính đã được xác nhận từ hệ thống.'
                    : 'Chức năng đối chiếu CCCD/Hộ chiếu chưa được hỗ trợ trong phiên bản đồ án; tên chứng chỉ dùng theo hồ sơ tài khoản.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  addToast({
                    type: user?.identity_verification_status === 'VERIFIED' ? 'info' : 'warning',
                    title: 'Xác minh danh tính',
                    message:
                      user?.identity_verification_status === 'VERIFIED'
                        ? 'Hồ sơ tên của bạn đã được xác nhận trên máy chủ.'
                        : 'Tính năng xác minh CCCD/Hộ chiếu hiện chưa hỗ trợ trong phiên bản đồ án.',
                    duration: 3500,
                  });
                }}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer self-start sm:self-auto"
              >
                {user?.identity_verification_status === 'VERIFIED' ? 'Yêu cầu cập nhật tên' : 'Trạng thái xác minh'}
              </button>
            </div>

            {/* Đổi mật khẩu tài khoản */}
            <form onSubmit={handleChangePassword} className="py-4 space-y-3">
              <div>
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#FF6A00]" />
                  <span>Đổi mật khẩu đăng nhập</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cập nhật mật khẩu mới trực tiếp trên hệ thống xác thực NexaLearn.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (ít nhất 12 ký tự)"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-[#FF6A00] hover:opacity-90 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {changingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>

            {/* Xác thực 2 yếu tố (2FA TOTP) */}
            <div className="py-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Xác thực hai yếu tố (2FA TOTP)</span>
                    {totpEnabled ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Đang bật (TOTP)
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Chưa kích hoạt
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Bảo vệ tài khoản bằng mã OTP 6 chữ số (Google Authenticator, Authy, 1Password).
                  </p>
                </div>

                {totpEnabled ? (
                  <button
                    type="button"
                    onClick={() => setShowDisable2Fa((prev) => !prev)}
                    className="px-4 py-2 rounded-xl text-xs font-bold border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer self-start sm:self-auto"
                  >
                    {showDisable2Fa ? 'Đóng' : 'Tắt xác thực 2FA'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartSetup2FA}
                    disabled={twoFaLoading}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#FF6A00] hover:bg-[#EA580C] text-white shadow-xs transition cursor-pointer self-start sm:self-auto flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {twoFaLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
                    <span>{twoFaSetupData ? 'Tạo lại mã QR' : 'Thiết lập 2FA ngay'}</span>
                  </button>
                )}
              </div>

              {/* 2FA Setup QR & Verification Form */}
              {!totpEnabled && twoFaSetupData && (
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-5 items-center">
                  <div className="flex flex-col items-center gap-2">
                    <QrSvg value={twoFaSetupData.otpauth_url} size={168} />
                    <span className="text-[10px] text-slate-500 font-medium">
                      Quét bằng Google Authenticator
                    </span>
                  </div>

                  <form onSubmit={handleEnable2FA} className="space-y-3">
                    <div>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Hoặc nhập mã bí mật thủ công:
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-[#FF6A00] select-all">
                          {twoFaSetupData.secret}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(twoFaSetupData.secret);
                            addToast({
                              type: 'success',
                              title: 'Đã sao chép khóa 2FA',
                              message: 'Secret key đã được sao chép vào bộ nhớ tạm.',
                              duration: 2000,
                            });
                          }}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-600 dark:text-slate-300 cursor-pointer"
                          title="Sao chép secret key"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Nhập mã 6 chữ số để kích hoạt 2FA *
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 max-w-[200px]">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            placeholder="123456"
                            value={twoFaCode}
                            onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tracking-[0.25em] focus:outline-none focus:ring-2 focus:ring-[#FF6A00]"
                          />
                          <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                        <button
                          type="submit"
                          disabled={twoFaLoading || twoFaCode.length < 6}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          {twoFaLoading ? 'Đang xác minh...' : 'Xác nhận & Bật 2FA'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* Disable 2FA Verification Form */}
              {totpEnabled && showDisable2Fa && (
                <form
                  onSubmit={handleDisable2FA}
                  className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 space-y-3"
                >
                  <div className="text-xs font-bold text-rose-700 dark:text-rose-300">
                    Xác minh mật khẩu hoặc mã 2FA hiện tại để tắt bảo mật hai yếu tố:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="password"
                      placeholder="Mật khẩu tài khoản"
                      value={disable2FaPassword}
                      onChange={(e) => setDisable2FaPassword(e.target.value)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Hoặc mã OTP 6 chữ số"
                      value={disable2FaCode}
                      onChange={(e) => setDisable2FaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDisable2Fa(false)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={twoFaLoading}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {twoFaLoading ? 'Đang xử lý...' : 'Xác nhận tắt 2FA'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Đăng xuất khỏi tất cả các thiết bị */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  Đăng xuất khỏi tất cả các thiết bị khác
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hủy bỏ mọi phiên làm việc đang duy trì trên các máy tính, điện thoại hoặc máy tính bảng khác.
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogoutAllDevices}
                disabled={loggingOutAll}
                className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition cursor-pointer self-start sm:self-auto disabled:opacity-50"
              >
                {loggingOutAll ? 'Đang xử lý...' : 'Đăng xuất tất cả thiết bị'}
              </button>
            </div>
          </div>
        </section>

        {/* =========================================================================
            4. TÀI KHOẢN LIÊN KẾT (LINKED ACCOUNTS)
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-indigo-600" />
            <span>Tài khoản liên kết đăng nhập một chạm</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cho phép bạn đăng nhập nhanh chóng bằng các tài khoản mạng xã hội và dịch vụ công nghệ.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            {/* Google */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white">Google</span>
                {linkedAccounts.google ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {linkedAccounts.google ? 'Đã liên kết an toàn' : 'Chưa kết nối'}
              </p>
              <button
                type="button"
                onClick={() => toggleLinkAccount('google')}
                className="text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline text-left cursor-pointer"
              >
                {linkedAccounts.google ? 'Hủy liên kết' : 'Kết nối ngay'}
              </button>
            </div>

            {/* Apple */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white">Apple ID</span>
                {linkedAccounts.apple ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {linkedAccounts.apple ? 'Đã liên kết an toàn' : 'Chưa kết nối'}
              </p>
              <button
                type="button"
                onClick={() => toggleLinkAccount('apple')}
                className="text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline text-left cursor-pointer"
              >
                {linkedAccounts.apple ? 'Hủy liên kết' : 'Kết nối ngay'}
              </button>
            </div>

            {/* Facebook */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 dark:text-white">Facebook</span>
                {linkedAccounts.facebook ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {linkedAccounts.facebook ? 'Đã liên kết an toàn' : 'Chưa kết nối'}
              </p>
              <button
                type="button"
                onClick={() => toggleLinkAccount('facebook')}
                className="text-xs font-bold text-[#FF6A00] dark:text-blue-400 hover:underline text-left cursor-pointer"
              >
                {linkedAccounts.facebook ? 'Hủy liên kết' : 'Kết nối ngay'}
              </button>
            </div>
          </div>
        </section>

        {/* =========================================================================
            5. VÍ HỌC VIÊN & PHƯƠNG THỨC THANH TOÁN
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#FF6A00]" />
                <span>Ví Học Viên & Tài Khoản Ngân Hàng Thụ Hưởng</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Quản lý số dư nạp/rút tiền học phí và liên kết tài khoản ngân hàng nhận tiền.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#FF6A00] hover:bg-[#EA580C] transition shadow-xs cursor-pointer self-start sm:self-auto"
            >
              <span>Vào Ví & Quản lý trong Hồ sơ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Wallet summary card */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border border-orange-200 dark:border-orange-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Số dư ví học viên khả dụng</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">
                {walletBalance.toLocaleString('vi-VN')} <span className="text-base font-bold text-[#FF6A00]">₫</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
                className="px-3.5 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Nạp tiền vào ví
              </button>
              <button
                type="button"
                onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                Rút tiền về ngân hàng
              </button>
            </div>
          </div>

          {savedPaymentMethods.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 text-center space-y-3">
              <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                ⚠️ Bạn chưa liên kết tài khoản ngân hàng thụ hưởng nào trong hồ sơ. Khi thanh toán khóa học hoặc rút tiền, vui lòng liên kết tài khoản trước.
              </p>
              <button
                type="button"
                onClick={() => navigate('/profile', { state: { tab: 'payment_methods' } })}
                className="px-4 py-2 rounded-xl bg-[#FF6A00] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Liên kết tài khoản trong Hồ sơ cá nhân</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {savedPaymentMethods.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-950 text-[#FF6A00]">
                      {m.type === 'vietqr' ? <Building2 className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{m.title || m.bank}</span>
                        {m.isDefault && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {m.accountNumber ? `STK: ${m.accountNumber}` : m.cardNumber}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePaymentMethod(m.id)}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 transition cursor-pointer"
                    title="Gỡ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* =========================================================================
            6. BÁO CÁO DỮ LIỆU & XÓA TÀI KHOẢN (DATA & ACCOUNT DELETION)
            ========================================================================= */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-slate-600" />
            <span>Quyền riêng tư dữ liệu & Xóa tài khoản</span>
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
            {/* Gửi báo cáo dữ liệu cá nhân qua email */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  Yêu cầu báo cáo dữ liệu cá nhân
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tải về bản sao toàn bộ lịch sử điểm số, chứng chỉ, thời gian xem video và dữ liệu tài khoản.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportData}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer self-start sm:self-auto"
              >
                Tải xuống JSON
              </button>
            </div>

            {/* Xóa tài khoản vĩnh viễn */}
            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-rose-600">
                  Xóa vĩnh viễn tài khoản NexaLearn
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Thao tác này sẽ xóa toàn bộ tiến trình học tập, chứng chỉ và không thể khôi phục lại.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition cursor-pointer self-start sm:self-auto"
              >
                Xóa tài khoản...
              </button>
            </div>
          </div>
        </section>

      </div>

      {/* =========================================================================
          MODAL: XÁC NHẬN XÓA TÀI KHOẢN VĨNH VIỄN
          ========================================================================= */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-rose-300 dark:border-rose-900 max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Bạn có chắc chắn muốn xóa tài khoản?
              </h3>
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                Hành động này không thể hoàn tác. Toàn bộ chứng chỉ NexaLearn và lịch sử học tập của bạn sẽ bị hủy vĩnh viễn.
              </p>
            </div>

            <div className="text-left space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Để xác nhận, vui lòng gõ <strong>XÓA TÀI KHOẢN</strong> vào ô bên dưới:
              </label>
              <input
                type="text"
                value={deleteConfirmationText}
                onChange={(e) => setDeleteConfirmationText(e.target.value)}
                placeholder="XÓA TÀI KHOẢN"
                className="w-full px-4 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-xs"
              >
                Xác nhận xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

