import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { quizApi } from '../api/endpoints';

export default function CertificateVerificationPage() {
  const { code } = useParams();
  const [certificate, setCertificate] = useState(null);
  const [status, setStatus] = useState('loading');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    quizApi.verifyCertificate(code).then((record) => {
      if (!active) return;
      setCertificate(record);
      setStatus('valid');
    }).catch((err) => {
      if (active) setStatus(err.response?.status === 404 ? 'missing' : 'error');
    });
    return () => { active = false; };
  }, [code, attempt]);

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900 sm:p-8">
      <h1 className="mb-4 text-xl font-bold">Xác thực chứng chỉ NexaLearn</h1>
      {status === 'loading' && <p role="status">Đang kiểm tra mã chứng chỉ…</p>}
      {status === 'missing' && <p role="alert">Không tìm thấy chứng chỉ có mã này.</p>}
      {status === 'error' && (
        <div role="alert">
          <p>Chưa kết nối được máy chủ xác thực.</p>
          <button className="mt-2 underline" onClick={() => retry(attempt + 1)}>Thử lại</button>
        </div>
      )}
      {status === 'valid' && (
        <dl className="space-y-3">
          <div><dt className="font-semibold">Mã chứng chỉ</dt><dd>{certificate.code}</dd></div>
          <div><dt className="font-semibold">Học viên</dt><dd>{certificate.student_name}</dd></div>
          <div><dt className="font-semibold">Khóa học</dt><dd>{certificate.course_title}</dd></div>
          <div><dt className="font-semibold">Ngày cấp</dt><dd>{new Date(certificate.issued_at).toLocaleDateString('vi-VN')}</dd></div>
        </dl>
      )}
      <Link to="/catalog" className="mt-5 inline-block text-orange-700 underline dark:text-orange-300">Danh mục khóa học</Link>
    </section>
  );
}
