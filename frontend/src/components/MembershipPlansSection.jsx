import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crown,
  Sparkles,
  Check,
  Zap,
  Layers,
  ArrowRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { paymentApi } from '../api/endpoints';
import { useAppStore } from '../store/useAppStore';

export default function MembershipPlansSection({
  title = 'Gói Hội Viên VIP & Combo Tiết Kiệm',
  subtitle,
  onAfterSelect,
}) {
  const navigate = useNavigate();
  const { user, isAuthenticated, openAuthModal, addToast, addToCart } = useAppStore();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    paymentApi
      .getPlans()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.plans) ? res.plans : [];
        setPlans(list);
      })
      .catch(() => {
        if (active) setPlans([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isVipActive = Boolean(user?.is_vip);
  const vipExpiresLabel = user?.vip_expires_at
    ? new Date(user.vip_expires_at).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '';

  const handleSelectPlan = (plan) => {
    if (!isAuthenticated) {
      openAuthModal('signup');
      addToast({
        type: 'info',
        title: 'Đăng nhập để đăng ký gói',
        message: `Vui lòng đăng nhập hoặc tạo tài khoản để kích hoạt "${plan.name}".`,
        duration: 3500,
      });
      return;
    }

    const checkoutPlanItem = {
      id: plan.code,
      title: plan.name,
      partner: 'NexaLearn All-Access',
      price: plan.price,
      amount: plan.price,
      original_price: plan.original_price,
      is_plan: true,
      kind: plan.kind,
      duration_days: plan.duration_days,
      bonus_tokens: plan.bonus_tokens,
      course_count: plan.course_count,
    };

    addToCart?.(checkoutPlanItem);
    onAfterSelect?.(plan);
    navigate('/checkout', {
      state: {
        course: checkoutPlanItem,
      },
    });
  };

  const maxDiscountPct = plans.reduce((best, plan) => {
    const pct =
      plan.discount_percent ??
      (plan.original_price > plan.price
        ? Math.round(((plan.original_price - plan.price) / plan.original_price) * 100)
        : 0);
    return Math.max(best, pct || 0);
  }, 0);
  const resolvedSubtitle =
    subtitle ||
    (maxDiscountPct > 0
      ? `Mở khóa toàn bộ danh mục khóa học theo tháng/năm hoặc sở hữu Combo với mức tiết kiệm tới ${maxDiscountPct}% theo giá khóa học hiện hành.`
      : 'Mở khóa toàn bộ danh mục khóa học theo tháng/năm hoặc chọn Combo khóa học phù hợp.');

  if (!loading && plans.length === 0) {
    return null;
  }

  return (
    <section
      id="membership-plans-showcase"
      className="rounded-3xl border border-amber-200/80 dark:border-amber-900/50 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/60 dark:from-slate-900 dark:via-[#11192E] dark:to-slate-900 p-5 sm:p-8 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40">
            <Crown className="w-3.5 h-3.5 text-amber-500" />
            <span>VIP All-in-One &amp; Combo Trọn Bộ</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            {resolvedSubtitle}
          </p>
        </div>

        {isVipActive ? (
          <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <div>
              <div>Đang kích hoạt: {user?.vip_plan_name || 'Hội viên VIP'}</div>
              {vipExpiresLabel && (
                <div className="text-[11px] opacity-85 font-medium">
                  Hiệu lực đến {vipExpiresLabel} • Mở khóa toàn bộ khóa học
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
            <Zap className="w-4 h-4 text-[#FF6A00]" />
            <span>Kích hoạt tự động trong 3 giây qua Ví &amp; VietQR SePay</span>
          </div>
        )}
      </div>

      {/* Plan Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-72 rounded-2xl bg-white/70 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {plans.map((plan) => {
            const isHighlighted = plan.id === 'VIP_YEARLY';
            const isSubscription = plan.kind === 'SUBSCRIPTION';
            const discountPct =
              plan.discount_percent ?? (plan.original_price > plan.price
                ? Math.round(((plan.original_price - plan.price) / plan.original_price) * 100)
                : 0);

            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 flex flex-col justify-between transition-all duration-300 relative overflow-hidden ${
                  isHighlighted
                    ? 'bg-gradient-to-b from-[#0E172E] to-[#172547] text-white border-2 border-[#FF6A00] shadow-xl shadow-orange-500/15'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-xs hover:shadow-lg hover:border-orange-300 dark:hover:border-orange-700'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Top Badge Row */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                        isSubscription
                          ? isHighlighted
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      }`}
                    >
                      {isSubscription ? (
                        <>
                          <Crown className="w-3 h-3" />
                          <span>Hội viên VIP</span>
                        </>
                      ) : (
                        <>
                          <Layers className="w-3 h-3" />
                          <span>Combo {plan.course_count || ''} khóa</span>
                        </>
                      )}
                    </span>

                    {plan.badge && (
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                          isHighlighted
                            ? 'bg-[#FF6A00] text-white'
                            : 'bg-orange-100 dark:bg-orange-950/80 text-[#FF6A00] dark:text-orange-400'
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  {/* Title & Tagline */}
                  <div>
                    <h3 className="text-base font-extrabold leading-snug">{plan.name}</h3>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        isHighlighted ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {plan.tagline}
                    </p>
                  </div>

                  {/* Pricing */}
                  <div className="pt-1 pb-2 border-b border-current/10">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span
                        className={`text-2xl font-black ${
                          isHighlighted ? 'text-[#FF9D1E]' : 'text-[#FF6A00]'
                        }`}
                      >
                        {Number(plan.price || 0).toLocaleString('vi-VN')} ₫
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isHighlighted ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {plan.duration_days === 30
                          ? '/ tháng'
                          : plan.duration_days === 365
                            ? '/ năm'
                            : '/ trọn đời'}
                      </span>
                    </div>
                    {plan.original_price > plan.price && (
                      <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                        <span
                          className={`line-through ${
                            isHighlighted ? 'text-slate-400' : 'text-slate-400'
                          }`}
                        >
                          {Number(plan.original_price).toLocaleString('vi-VN')} ₫
                        </span>
                        {discountPct > 0 && (
                          <span className="font-bold text-emerald-500">-{discountPct}%</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Features List */}
                  <ul className="space-y-2 text-xs">
                    {(plan.features || []).map((feat, fIdx) => (
                      <li key={fIdx} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5 stroke-[2.5]" />
                        <span
                          className={
                            isHighlighted ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA Button */}
                <div className="pt-5 mt-2">
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${
                      isHighlighted
                        ? 'bg-[#FF6A00] hover:bg-[#EA580C] text-white shadow-lg shadow-orange-500/30'
                        : isSubscription
                          ? 'bg-slate-900 hover:bg-slate-800 dark:bg-[#FF6A00] dark:hover:bg-[#EA580C] text-white'
                          : 'bg-orange-50 hover:bg-[#FF6A00] text-[#FF6A00] hover:text-white dark:bg-orange-950/60 dark:hover:bg-[#FF6A00] dark:text-orange-300 dark:hover:text-white border border-orange-200 dark:border-orange-800'
                    }`}
                  >
                    {isSubscription ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isVipActive ? 'Gia hạn / Nâng cấp VIP' : 'Đăng ký VIP Ngay'}</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Mua Combo Tiết Kiệm</span>
                      </>
                    )}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
