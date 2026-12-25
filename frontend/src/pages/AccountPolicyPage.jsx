import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axiosClient, { parseFastAPIError } from '../api/axiosClient';
import { useAppStore } from '../store/useAppStore';

export default function AccountPolicyPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => location.hash.slice(1));
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');

  const confirmEmail = async () => {
    setSending(true);
    try {
      await axiosClient.post('/auth/email/verification/confirm', { token });
      navigate('/verify-email', { replace: true });
      useAppStore.getState().initAuth();
      setMessage('Địa chỉ email đã được xác thực.');
    } catch (error) {
      setMessage(parseFastAPIError(error));
    } finally {
      setSending(false);
    }
  };

  const verifying = location.pathname === '/verify-email';
  const privacy = location.pathname === '/privacy';
  return (
    <section className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
      <h1 className="text-2xl font-semibold">
        {verifying ? 'Xác thực email' : privacy ? 'Chính sách bảo mật' : 'Điều khoản sử dụng'}
      </h1>
      {verifying ? (
        <>
          {token && !message && <p>Xác nhận địa chỉ email đã đăng ký cho tài khoản NexaLearn.</p>}
          {!token && <p>Vào phần cài đặt để yêu cầu liên kết gửi đến email đã đăng ký.</p>}
          {token && location.hash && (
            <button type="button" disabled={sending} onClick={confirmEmail}
              className="rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
              {sending ? 'Đang xác thực…' : 'Xác thực email'}
            </button>
          )}
          {message && <p role="status">{message}</p>}
          <Link className="underline" to="/settings">Cài đặt tài khoản</Link>
        </>
      ) : privacy ? (
        <>
          <p>NexaLearn lưu thông tin tài khoản, ghi danh, tiến độ, lượt thi và chứng chỉ để vận hành hệ thống học tập.</p>
          <p>Trình duyệt lưu phiên đăng nhập và một số tùy chọn giao diện. Đăng xuất khi dùng thiết bị chung. Bạn có thể đổi mật khẩu hoặc đăng xuất mọi thiết bị trong cài đặt.</p>
          <p>Camera xem thử trong bài kiểm tra chỉ hiển thị trên thiết bị. Khi sử dụng công cụ AI, câu hỏi và ngữ cảnh bài học có thể được gửi đến dịch vụ xử lý được cấu hình cho ứng dụng.</p>
          <p>Trang xác thực công khai hiển thị tên học viên, tên khóa học và ngày cấp khi có mã chứng chỉ. Hãy dùng <Link to="/help-center" className="underline">Trung tâm hỗ trợ</Link> nếu cần trao đổi về dữ liệu tài khoản.</p>
        </>
      ) : (
        <>
          <p>NexaLearn là hệ thống học tập phục vụ đồ án. Chứng chỉ NexaLearn ghi nhận việc hoàn thành khóa học trên hệ thống.</p>
          <p>Giữ bí mật thông tin đăng nhập, sử dụng học liệu đúng giấy phép ghi trên khóa học và tự hoàn thành các bài đánh giá.</p>
          <p>Kiểm tra nội dung và tổng tiền trước khi xác nhận mua khóa học. Nếu có sai lệch, hãy lưu mã đơn hàng và dùng <Link to="/help-center" className="underline">Trung tâm hỗ trợ</Link>.</p>
        </>
      )}
    </section>
  );
}
