import {
  Building2,
  Check,
  Clock,
  Copy,
  FileCheck2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiFetch, formatArabicDate } from '../lib/api.ts';
import type {
  BankSettings,
  Plan,
  UserProfile,
  ViewKey,
} from '../types/gradora.ts';

interface SubscriptionsViewProps {
  plans: Plan[];
  bankSettings: BankSettings | null;
  user: UserProfile | null;
  currentPlanSlug?: string;
  initialPlanSlug?: string;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshMe: () => Promise<void>;
  onNavigate: (view: ViewKey) => void;
}

export function SubscriptionsView({
  plans,
  bankSettings,
  user,
  currentPlanSlug,
  initialPlanSlug,
  onOpenAuth,
  onRefreshMe,
  onNavigate,
}: SubscriptionsViewProps) {
  const paidPlans = plans.filter((p) => p.priceLyd > 0);
  const defaultSlug =
    initialPlanSlug && paidPlans.some((p) => p.slug === initialPlanSlug)
      ? initialPlanSlug
      : paidPlans[0]?.slug ?? 'plus';

  const [selectedSlug, setSelectedSlug] = useState(defaultSlug);
  const selectedPlan =
    paidPlans.find((p) => p.slug === selectedSlug) ?? paidPlans[0];

  const [monthsCount, setMonthsCount] = useState<number>(1);
  const [amountLyd, setAmountLyd] = useState<string>(
    selectedPlan ? String(selectedPlan.priceLyd) : '15'
  );
  const [transactionReference, setTransactionReference] = useState('');
  const [bankName, setBankName] = useState(
    bankSettings?.bankName || 'مصرف الجمهورية'
  );
  const [notes, setNotes] = useState('');
  const [receiptData, setReceiptData] = useState<string>('');
  const [receiptName, setReceiptName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    autoApproved: boolean;
    durationDays?: number;
    endsAt?: string | null;
    activatedPlanName?: string;
    amountLyd?: number;
    reason?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (initialPlanSlug && paidPlans.some((p) => p.slug === initialPlanSlug)) {
      setSelectedSlug(initialPlanSlug);
    }
  }, [initialPlanSlug, plans]);

  useEffect(() => {
    if (selectedPlan) {
      setAmountLyd(String(selectedPlan.priceLyd * monthsCount));
    }
  }, [selectedSlug, monthsCount, selectedPlan?.priceLyd]);

  const handleCopy = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setErrorMsg('يرجى رفع صورة إيصال صالحة بصيغة PNG أو JPG أو WEBP.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('حجم الصورة يتجاوز الحد الأقصى المسموح (2 ميجابايت).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptData(reader.result);
        setReceiptName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      onOpenAuth('login');
      return;
    }

    if (!receiptData) {
      setErrorMsg('يرجى رفع صورة إيصال التحويل المصرفي قبل الإرسال.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch<{
        autoApproved: boolean;
        durationDays?: number;
        endsAt?: string | null;
        activatedPlan?: Plan;
        reason?: string;
        paymentRequest?: { amountLyd: number; planNameAr: string };
      }>('/api/payments', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          planSlug: selectedSlug,
          monthsCount,
          amountLyd: Number(amountLyd),
          transactionReference,
          bankName,
          receiptImageData: receiptData,
          notes,
        }),
      });
      setSubmitResult({
        autoApproved: Boolean(response.autoApproved),
        durationDays: response.durationDays,
        endsAt: response.endsAt,
        activatedPlanName:
          response.activatedPlan?.nameAr ??
          response.paymentRequest?.planNameAr ??
          selectedPlan?.nameAr,
        amountLyd: response.paymentRequest?.amountLyd ?? Number(amountLyd),
        reason: response.reason,
      });
      setTransactionReference('');
      setNotes('');
      setReceiptData('');
      setReceiptName('');
      await onRefreshMe();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر إرسال طلب الدفع المصرفي.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="max-w-2xl">
        <p className="text-xs font-bold tracking-wide text-[#0B4F35]">
          GRADORA PLUS · الباقات والاشتراكات
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-[#0B110E] sm:text-4xl">
          ترقية الحساب والاشتراك الشهري
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-[#526058]">
          اختر الباقة والمدة المطلوبة، وحوّل المبلغ إلى حساب{' '}
          <span className="font-bold text-[#0B110E]">
            {bankSettings?.accountHolder || 'علي أحمد الساعدي محمد'}
          </span>{' '}
          ثم ارفع صورة الإيصال. يقوم النظام بفحص الإيصال تلقائياً، وعند التحقق من
          تحويل 15 أو 25 د.ل (أو مضاعفاتها لعدة أشهر) تُفعّل الباقة وتُفتح
          صلاحياتها لك فوراً حسب المدة المدفوعة.
        </p>
      </div>

      {/* Plans Grid */}
      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = currentPlanSlug === plan.slug;
          const isSelectedForCheckout =
            plan.priceLyd > 0 && selectedSlug === plan.slug;

          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 transition-colors ${
                isSelectedForCheckout
                  ? 'border-[#0B4F35] bg-[#0B110E] text-white'
                  : 'border-[#E2E8E4] bg-white text-[#0B110E]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-extrabold">
                    {plan.nameAr}
                  </h2>
                  {isCurrent && (
                    <span
                      className={`text-xs font-bold ${
                        isSelectedForCheckout
                          ? 'text-[#5EEAD4]'
                          : 'text-[#0B4F35]'
                      }`}
                    >
                      باقتك الحالية
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1.5 text-sm ${
                    isSelectedForCheckout ? 'text-[#C8D5CD]' : 'text-[#526058]'
                  }`}
                >
                  {plan.tagline}
                </p>

                <div className="mt-5 flex items-baseline gap-2 border-b border-current/10 pb-5">
                  <span className="font-display text-3xl font-extrabold tabular-nums">
                    {plan.priceLyd === 0 ? 'مجاني' : plan.priceLyd}
                  </span>
                  {plan.priceLyd > 0 && (
                    <span
                      className={`text-xs font-medium ${
                        isSelectedForCheckout
                          ? 'text-[#C8D5CD]'
                          : 'text-[#526058]'
                      }`}
                    >
                      دينار ليبي / {plan.billingPeriodAr}
                    </span>
                  )}
                </div>

                <ul className="mt-5 space-y-2.5 text-sm">
                  {plan.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <Check
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isSelectedForCheckout
                            ? 'text-[#5EEAD4]'
                            : 'text-[#0B4F35]'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                {plan.priceLyd === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      user ? onNavigate('dashboard') : onOpenAuth('register')
                    }
                    className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] bg-[#F7F9F8] px-4 py-2 text-xs font-bold text-[#0B110E] hover:bg-[#ECF5F0]"
                  >
                    {user ? 'العودة إلى لوحة الطالب' : 'إنشاء حساب مجاني'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSlug(plan.slug);
                      setSubmitResult(null);
                      document
                        .getElementById('bank-transfer-section')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`min-h-[42px] w-full rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                      isSelectedForCheckout
                        ? 'bg-[#0B4F35] text-white hover:bg-[#106B48]'
                        : 'bg-[#0B110E] text-white hover:bg-[#1E2A24]'
                    }`}
                  >
                    {isSelectedForCheckout
                      ? 'الباقة المختارة للتحويل'
                      : `اختيار ${plan.nameAr}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Manual Bank Transfer Section */}
      <section
        id="bank-transfer-section"
        className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        {/* Bank Account Details */}
        <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6 sm:p-8 lg:col-span-5">
          <div className="flex items-center gap-2.5 text-[#0B4F35]">
            <Building2 className="h-5 w-5" />
            <h2 className="font-display text-lg font-extrabold text-[#0B110E]">
              بيانات الحساب المصرفي للتحويل
            </h2>
          </div>
          <p className="mt-2 text-sm text-[#526058]">
            قم بتحويل قيمة الباقة المختارة إلى الحساب المصرفي التالي ثم ارفع
            صورة الإيصال في النموذج المقابل.
          </p>

          <dl className="mt-6 space-y-4 border-t border-[#EDF1EE] pt-5 text-sm">
            <div>
              <dt className="text-xs text-[#5C6B62]">المصرف</dt>
              <dd className="mt-0.5 font-semibold text-[#0B110E]">
                {bankSettings?.bankName || 'مصرف الجمهورية — فرع الجامعة'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#5C6B62]">اسم صاحب الحساب</dt>
              <dd className="mt-0.5 font-semibold text-[#0B110E]">
                {bankSettings?.accountHolder || 'علي أحمد الساعدي محمد'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-3.5">
              <div className="min-w-0">
                <dt className="text-xs text-[#5C6B62]">رقم الحساب</dt>
                <dd
                  dir="ltr"
                  className="mt-0.5 truncate text-right font-mono text-sm font-bold text-[#0B110E] tabular-nums"
                >
                  {bankSettings?.accountNumber || '078201000105064'}
                </dd>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'acc',
                    bankSettings?.accountNumber || '078201000105064'
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4DDD7] bg-white px-3 text-xs font-semibold text-[#0B4F35] shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedField === 'acc' ? 'نُسخ' : 'نسخ'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-3.5">
              <div className="min-w-0">
                <dt className="text-xs text-[#5C6B62]">رقم الآيبان (IBAN)</dt>
                <dd
                  dir="ltr"
                  className="mt-0.5 truncate text-right font-mono text-xs font-bold text-[#0B110E] tabular-nums"
                >
                  {bankSettings?.iban || 'LY02002078078201000105064'}
                </dd>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'iban',
                    bankSettings?.iban || 'LY02002078078201000105064'
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D4DDD7] bg-white px-3 text-xs font-semibold text-[#0B4F35] shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedField === 'iban' ? 'نُسخ' : 'نسخ'}</span>
              </button>
            </div>
          </dl>

          {bankSettings?.notes && (
            <p className="mt-5 rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4 text-xs leading-relaxed text-[#45534B]">
              {bankSettings.notes}
            </p>
          )}
        </div>

        {/* Payment Request Submission Form */}
        <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6 sm:p-8 lg:col-span-7">
          <h2 className="font-display text-lg font-extrabold text-[#0B110E]">
            إرسال طلب تأكيد التحويل المصرفي
          </h2>

          {!user ? (
            <div className="mt-6 rounded-xl border border-[#D4DDD7] bg-[#F7F9F8] p-6">
              <p className="text-sm font-semibold text-[#0B110E]">
                سجّل الدخول أو أنشئ حساباً أولاً لإرسال إيصال الدفع وربطه
                بحسابك.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="min-h-[42px] rounded-lg bg-[#0B4F35] px-5 py-2 text-xs font-bold text-white hover:bg-[#083D28]"
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="min-h-[42px] rounded-lg border border-[#0B110E] bg-white px-5 py-2 text-xs font-bold text-[#0B110E] hover:bg-[#F2F6F4]"
                >
                  إنشاء حساب جديد
                </button>
              </div>
            </div>
          ) : submitResult ? (
            submitResult.autoApproved ? (
              <div className="mt-6 rounded-xl border border-[#86EFAC] bg-[#ECFDF5] p-6">
                <div className="flex items-center gap-2.5 text-[#065F46]">
                  <Sparkles className="h-5 w-5 shrink-0" />
                  <h3 className="font-display text-base font-extrabold">
                    تم التحقق من الإيصال وتفعيل باقة {submitResult.activatedPlanName} فوراً
                  </h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#065F46]">
                  تم رصد التحويل المصرفي بمبلغ{' '}
                  <span className="font-mono font-bold tabular-nums">
                    {submitResult.amountLyd} د.ل
                  </span>{' '}
                  وتم تفعيل اشتراكك بنجاح لمدة{' '}
                  <span className="font-mono font-bold tabular-nums">
                    {submitResult.durationDays ?? 30} يوماً
                  </span>
                  {submitResult.endsAt
                    ? ` (ساري حتى ${formatArabicDate(submitResult.endsAt)}).`
                    : '.'}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="min-h-[42px] rounded-lg bg-[#0B4F35] px-5 py-2 text-xs font-bold text-white hover:bg-[#083D28]"
                  >
                    الانتقال لاستخدام الباقة الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmitResult(null)}
                    className="min-h-[42px] rounded-lg border border-[#0B4F35] bg-white px-4 py-2 text-xs font-bold text-[#0B4F35]"
                  >
                    تمديد أو إرسال إيصال إضافي
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-6">
                <div className="flex items-center gap-2.5 text-[#92400E]">
                  <Clock className="h-5 w-5 shrink-0" />
                  <h3 className="font-display text-base font-bold">
                    تم استلام الإيصال — بانتظار المراجعة اليدوية
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#92400E]">
                  {submitResult.reason ||
                    'تعذر مطابقة كامل تفاصيل التحويل تلقائياً، لذا أُرسل الإيصال إلى لوحة الإدارة للمراجعة وتفعيل اشتراكك فور التأكيد.'}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="min-h-[42px] rounded-lg bg-[#0B110E] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E2A24]"
                  >
                    متابعة حالة الطلب في لوحة الطالب
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmitResult(null)}
                    className="min-h-[42px] rounded-lg border border-[#92400E] bg-white px-4 py-2 text-xs font-bold text-[#92400E]"
                  >
                    إرسال طلب آخر
                  </button>
                </div>
              </div>
            )
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
                >
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    الباقة المطلوبة
                  </label>
                  <select
                    value={selectedSlug}
                    onChange={(e) => setSelectedSlug(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm font-semibold text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  >
                    {paidPlans.map((p) => (
                      <option key={p.id} value={p.slug}>
                        {p.nameAr} — {p.priceLyd} د.ل شهرياً
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    مدة الاشتراك
                  </label>
                  <select
                    value={monthsCount}
                    onChange={(e) => setMonthsCount(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm font-semibold text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  >
                    <option value={1}>شهر واحد (30 يوماً)</option>
                    <option value={2}>شهران (60 يوماً)</option>
                    <option value={3}>3 أشهر (90 يوماً)</option>
                    <option value={6}>6 أشهر (180 يوماً)</option>
                    <option value={12}>سنة كاملة (360 يوماً)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    المبلغ المحوّل (دينار ليبي)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={amountLyd}
                    onChange={(e) => setAmountLyd(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 font-mono text-sm text-[#0B110E] tabular-nums focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    رقم العملية المصرفية / المرجع
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={transactionReference}
                    onChange={(e) => setTransactionReference(e.target.value)}
                    placeholder="TXN-8942104"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left font-mono text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    المصرف المحوّل منه
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="مثال: مصرف الجمهورية / التجاري الوطني"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                  صورة إيصال التحويل (PNG / JPG / WEBP — بحد أقصى 2 ميجابايت)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#B7C4BC] bg-[#F7F9F8] p-5 text-center transition-colors hover:border-[#0B4F35] hover:bg-[#ECF5F0]">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  {receiptData ? (
                    <div className="flex flex-col items-center gap-2">
                      <FileCheck2 className="h-6 w-6 text-[#0B4F35]" />
                      <span className="text-xs font-semibold text-[#0B4F35]">
                        تم إرفاق الإيصال: {receiptName}
                      </span>
                      <img
                        src={receiptData}
                        alt="معاينة إيصال التحويل"
                        className="mt-2 max-h-40 rounded-lg border border-[#E2E8E4] object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-[#526058]">
                      <Upload className="h-5 w-5 text-[#0B4F35]" />
                      <span className="text-xs font-semibold text-[#0B110E]">
                        اضغط لاختيار صورة الإيصال من جهازك
                      </span>
                      <span className="text-[11px] text-[#5C6B62]">
                        تأكد من وضوح رقم العملية والمبلغ وتاريخ التحويل
                      </span>
                    </div>
                  )}
                </label>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                  ملاحظات إضافية (اختياري)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أي تفاصيل إضافية تساعد الإدارة في المراجعة..."
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-lg bg-[#0B4F35] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#083D28] disabled:opacity-60"
              >
                {submitting
                  ? 'جاري فحص الإيصال وتفعيل الباقة...'
                  : 'تأكيد الإيصال وتفعيل الباقة'}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
