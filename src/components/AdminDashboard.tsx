import {
  CheckCircle2,
  Clock,
  Eye,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatArabicDate } from '../lib/api.ts';
import type {
  AdminPaymentItem,
  AdminStats,
  AdminStudentItem,
  BankSettings,
  Plan,
} from '../types/gradora.ts';

interface AdminDashboardProps {
  plans: Plan[];
  bankSettings: BankSettings | null;
  onRefreshPublicData: () => Promise<void>;
  onRefreshMe: () => Promise<void>;
}

function PaymentStatusText({ status }: { status: string }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F35]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>مقبول</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>مرفوض</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>قيد المراجعة</span>
    </span>
  );
}

export function AdminDashboard({
  plans: initialPlans,
  bankSettings,
  onRefreshPublicData,
  onRefreshMe,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<'payments' | 'students' | 'plans'>('payments');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [adminPlans, setAdminPlans] = useState<Plan[]>(initialPlans);
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [students, setStudents] = useState<AdminStudentItem[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  // Receipt Review Modal
  const [reviewingPayment, setReviewingPayment] =
    useState<AdminPaymentItem | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);

  // Student Manual Plan Activation
  const [selectedPlanByStudent, setSelectedPlanByStudent] = useState<
    Record<number, string>
  >({});

  // Bank Settings Editor
  const [bankForm, setBankForm] = useState<BankSettings>({
    bankName: bankSettings?.bankName ?? '',
    accountHolder: bankSettings?.accountHolder ?? '',
    accountNumber: bankSettings?.accountNumber ?? '',
    iban: bankSettings?.iban ?? '',
    notes: bankSettings?.notes ?? '',
  });

  // Plan Editor Drafts
  const [planDrafts, setPlanDrafts] = useState<
    Record<
      number,
      {
        nameAr: string;
        tagline: string;
        priceLyd: number;
        dailyQuota: number;
        featuresText: string;
        isActive: boolean;
      }
    >
  >({});

  const loadAdminData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [statsRes, paymentsRes, studentsRes] = await Promise.all([
        apiFetch<{ stats: AdminStats; plans: Plan[] }>('/api/admin/stats', {
          requireAuth: true,
        }),
        apiFetch<{ paymentRequests: AdminPaymentItem[] }>(
          '/api/admin/payments',
          { requireAuth: true }
        ),
        apiFetch<{ students: AdminStudentItem[] }>('/api/admin/students', {
          requireAuth: true,
        }),
      ]);

      setStats(statsRes.stats);
      setAdminPlans(statsRes.plans);
      setPayments(paymentsRes.paymentRequests);
      setStudents(studentsRes.students);

      const drafts: typeof planDrafts = {};
      for (const p of statsRes.plans) {
        drafts[p.id] = {
          nameAr: p.nameAr,
          tagline: p.tagline,
          priceLyd: p.priceLyd,
          dailyQuota: p.dailyQuota,
          featuresText: p.features.join('\n'),
          isActive: p.isActive,
        };
      }
      setPlanDrafts(drafts);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل بيانات لوحة الإدارة.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
  }, []);

  useEffect(() => {
    if (bankSettings) {
      setBankForm(bankSettings);
    }
  }, [bankSettings]);

  const handlePaymentDecision = async (
    paymentId: number,
    decision: 'approve' | 'reject'
  ) => {
    setProcessingId(paymentId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/admin/payments/${paymentId}/${decision}`,
        {
          method: 'POST',
          requireAuth: true,
          body: JSON.stringify({ adminNote }),
        }
      );
      setNoticeMsg(res.message);
      setReviewingPayment(null);
      setAdminNote('');
      await Promise.all([loadAdminData(), onRefreshMe()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تنفيذ القرار على طلب الدفع.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleStudentSubscriptionAction = async (
    studentId: number,
    action: 'activate' | 'suspend',
    planSlug?: string
  ) => {
    setProcessingId(studentId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/admin/students/${studentId}/subscription`,
        {
          method: 'POST',
          requireAuth: true,
          body: JSON.stringify({ action, planSlug }),
        }
      );
      setNoticeMsg(res.message);
      await Promise.all([loadAdminData(), onRefreshMe()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تعديل اشتراك الطالب.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleSavePlan = async (planId: number, e: FormEvent) => {
    e.preventDefault();
    const draft = planDrafts[planId];
    if (!draft) return;

    setProcessingId(planId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await apiFetch(`/api/admin/plans/${planId}`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({
          nameAr: draft.nameAr,
          tagline: draft.tagline,
          priceLyd: Number(draft.priceLyd),
          dailyQuota: Number(draft.dailyQuota),
          features: draft.featuresText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          isActive: draft.isActive,
        }),
      });
      setNoticeMsg(`تم تحديث بيانات باقة ${draft.nameAr} وحفظها في قاعدة البيانات.`);
      await Promise.all([loadAdminData(), onRefreshPublicData(), onRefreshMe()]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات الباقة.'
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveBankSettings = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/settings/bank', {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify(bankForm),
      });
      setNoticeMsg(res.message);
      await onRefreshPublicData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ بيانات الحساب المصرفي.'
      );
    }
  };

  const filteredPayments = payments.filter((p) =>
    paymentFilter === 'all' ? true : p.status === paymentFilter
  );

  const filteredStudents = students.filter((s) => {
    if (!studentSearch.trim()) return true;
    const q = studentSearch.trim().toLowerCase();
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.university.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Admin Header */}
      <div className="rounded-2xl border border-[#E2E8E4] bg-[#0B110E] p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-[#5EEAD4]">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-xs font-bold">
                لوحة الإدارة المحمية · صلاحيات المدير
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold sm:text-3xl">
              إدارة منصة Gradora
            </h1>
            <p className="mt-1 text-sm text-[#C8D5CD]">
              مراجعة إيصالات التحويل المصرفي، تفعيل وإيقاف الاشتراكات، وإدارة
              الباقات والأسعار.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="min-h-[40px] rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 whitespace-nowrap shrink-0"
          >
            تحديث البيانات
          </button>
        </div>

        {/* Platform Stats */}
        <div className="mt-7 grid grid-cols-2 gap-4 border-t border-white/10 pt-6 lg:grid-cols-5">
          <div>
            <p className="text-xs text-[#A7B8AE]">إجمالي الطلاب</p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
              {stats?.totalStudents ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A7B8AE]">الاشتراكات المدفوعة النشطة</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#5EEAD4] tabular-nums">
              {stats?.activePaidSubscriptions ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A7B8AE]">طلبات قيد المراجعة</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#FCD34D] tabular-nums">
              {stats?.pendingPayments ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A7B8AE]">الإيرادات المعتمدة</p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
              {stats ? `${stats.approvedRevenueLyd} د.ل` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A7B8AE]">جلسات الدراسة المسجلة</p>
            <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
              {stats?.totalToolSessions ?? '—'}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div
          role="status"
          className="mt-5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#065F46]"
        >
          {noticeMsg}
        </div>
      )}

      {/* Admin Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-[#E2E8E4] pb-4">
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            tab === 'payments'
              ? 'bg-[#0B4F35] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>طلبات الاشتراك والتحويل ({payments.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('students')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            tab === 'students'
              ? 'bg-[#0B4F35] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>الطلاب والاشتراكات ({students.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('plans')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            tab === 'plans'
              ? 'bg-[#0B4F35] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>الباقات والأسعار والمصرف</span>
        </button>
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl border border-[#E2E8E4] bg-white"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Tab 1: Payment Requests */}
          {tab === 'payments' && (
            <div className="mt-6 rounded-2xl border border-[#E2E8E4] bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h2 className="font-display text-lg font-bold text-[#0B110E]">
                  مراجعة طلبات الدفع المصرفي
                </h2>
                <div className="flex items-center gap-1 rounded-lg bg-[#F2F6F4] p-1">
                  {(
                    [
                      { key: 'all', label: 'الكل' },
                      { key: 'pending', label: 'قيد المراجعة' },
                      { key: 'approved', label: 'مقبول' },
                      { key: 'rejected', label: 'مرفوض' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setPaymentFilter(f.key)}
                      className={`min-h-[36px] rounded-md px-3 text-xs font-semibold transition-colors ${
                        paymentFilter === f.key
                          ? 'bg-white text-[#0B110E] shadow-xs'
                          : 'text-[#526058] hover:text-[#0B110E]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#5C6B62]">
                  لا توجد طلبات دفع ضمن هذا التصنيف حالياً.
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[780px] text-right text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8E4] text-xs text-[#5C6B62]">
                        <th className="py-3 font-semibold">الطالب</th>
                        <th className="py-3 font-semibold">الباقة</th>
                        <th className="py-3 font-semibold">المبلغ</th>
                        <th className="py-3 font-semibold">رقم العملية</th>
                        <th className="py-3 font-semibold">الحالة</th>
                        <th className="py-3 font-semibold">التاريخ</th>
                        <th className="py-3 font-semibold">الإجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF1EE]">
                      {filteredPayments.map((req) => (
                        <tr key={req.id} className="hover:bg-[#F7F9F8]">
                          <td className="py-3.5">
                            <p className="font-semibold text-[#0B110E]">
                              {req.studentName || 'طالب'}
                            </p>
                            <p dir="ltr" className="text-right text-xs text-[#5C6B62]">
                              {req.studentEmail}
                            </p>
                          </td>
                          <td className="py-3.5 font-semibold text-[#0B4F35]">
                            {req.planNameAr}
                          </td>
                          <td className="py-3.5 font-mono tabular-nums">
                            {req.amountLyd} د.ل · {req.durationDays ?? 30} يوماً
                          </td>
                          <td
                            dir="ltr"
                            className="py-3.5 text-right font-mono text-xs tabular-nums"
                          >
                            {req.transactionReference}
                          </td>
                          <td className="py-3.5">
                            <PaymentStatusText status={req.status} />
                          </td>
                          <td className="py-3.5 text-xs text-[#5C6B62] tabular-nums">
                            {formatArabicDate(req.createdAt)}
                          </td>
                          <td className="py-3.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingPayment(req);
                                setAdminNote(req.adminNote || '');
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0B4F35] bg-white px-3 text-xs font-bold text-[#0B4F35] hover:bg-[#ECF5F0]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>مراجعة الإيصال</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Students & Subscriptions */}
          {tab === 'students' && (
            <div className="mt-6 rounded-2xl border border-[#E2E8E4] bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h2 className="font-display text-lg font-bold text-[#0B110E]">
                  إدارة حسابات الطلاب والاشتراكات
                </h2>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-[#5C6B62]" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="ابحث بالاسم، البريد، أو الجامعة..."
                    className="min-h-[40px] w-full rounded-lg border border-[#D4DDD7] bg-[#F7F9F8] pr-9 pl-3 text-xs text-[#0B110E] focus:border-[#0B4F35] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[820px] text-right text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8E4] text-xs text-[#5C6B62]">
                      <th className="py-3 font-semibold">الطالب</th>
                      <th className="py-3 font-semibold">الجامعة والتخصص</th>
                      <th className="py-3 font-semibold">الباقة الحالية</th>
                      <th className="py-3 font-semibold">انتهاء الاشتراك</th>
                      <th className="py-3 font-semibold">الجلسات</th>
                      <th className="py-3 font-semibold">إدارة الاشتراك</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {filteredStudents.map((st) => {
                      const chosenSlug =
                        selectedPlanByStudent[st.id] ??
                        st.activePlan?.slug ??
                        'plus';
                      return (
                        <tr key={st.id} className="hover:bg-[#F7F9F8]">
                          <td className="py-3.5">
                            <p className="font-semibold text-[#0B110E]">
                              {st.fullName || '—'}{' '}
                              {st.role === 'admin' && (
                                <span className="text-xs font-bold text-[#0B4F35]">
                                  · مدير
                                </span>
                              )}
                            </p>
                            <p dir="ltr" className="text-right text-xs text-[#5C6B62]">
                              {st.email}
                            </p>
                          </td>
                          <td className="py-3.5 text-xs text-[#3A4740]">
                            <p>{st.university || 'غير محدد'}</p>
                            <p className="text-[#5C6B62]">{st.major || ''}</p>
                          </td>
                          <td className="py-3.5 font-semibold text-[#0B4F35]">
                            {st.activePlan?.nameAr ?? 'Free'}
                          </td>
                          <td className="py-3.5 font-mono text-xs text-[#526058] tabular-nums">
                            {st.subscriptionEndsAt
                              ? formatArabicDate(st.subscriptionEndsAt)
                              : 'مجاني'}
                          </td>
                          <td className="py-3.5 font-mono text-xs tabular-nums">
                            {st.sessionCount}
                          </td>
                          <td className="py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={chosenSlug}
                                onChange={(e) =>
                                  setSelectedPlanByStudent((prev) => ({
                                    ...prev,
                                    [st.id]: e.target.value,
                                  }))
                                }
                                className="min-h-[36px] rounded-lg border border-[#D4DDD7] bg-white px-2.5 text-xs text-[#0B110E]"
                              >
                                {adminPlans.map((p) => (
                                  <option key={p.id} value={p.slug}>
                                    {p.nameAr}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={processingId === st.id}
                                onClick={() =>
                                  handleStudentSubscriptionAction(
                                    st.id,
                                    'activate',
                                    chosenSlug
                                  )
                                }
                                className="min-h-[36px] rounded-lg bg-[#0B4F35] px-3 text-xs font-semibold text-white hover:bg-[#083D28] disabled:opacity-50"
                              >
                                تفعيل
                              </button>
                              {st.activePlan && st.activePlan.slug !== 'free' && (
                                <button
                                  type="button"
                                  disabled={processingId === st.id}
                                  onClick={() =>
                                    handleStudentSubscriptionAction(
                                      st.id,
                                      'suspend'
                                    )
                                  }
                                  className="min-h-[36px] rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
                                >
                                  إيقاف
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Plans & Bank Settings */}
          {tab === 'plans' && (
            <div className="mt-6 space-y-8">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {adminPlans.map((plan) => {
                  const draft = planDrafts[plan.id];
                  if (!draft) return null;
                  return (
                    <form
                      key={plan.id}
                      onSubmit={(e) => handleSavePlan(plan.id, e)}
                      className="rounded-2xl border border-[#E2E8E4] bg-white p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-[#EDF1EE] pb-3">
                        <h3 className="font-display text-base font-bold text-[#0B110E]">
                          تعديل باقة: {plan.slug}
                        </h3>
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#2A352F]">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [plan.id]: {
                                  ...draft,
                                  isActive: e.target.checked,
                                },
                              }))
                            }
                            className="h-4 w-4 accent-[#0B4F35]"
                          />
                          <span>مفعلة</span>
                        </label>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                          اسم الباقة
                        </label>
                        <input
                          type="text"
                          required
                          value={draft.nameAr}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [plan.id]: { ...draft, nameAr: e.target.value },
                            }))
                          }
                          className="min-h-[40px] w-full rounded-lg border border-[#D4DDD7] px-3 text-sm"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                          الوصف المختصر
                        </label>
                        <input
                          type="text"
                          value={draft.tagline}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [plan.id]: { ...draft, tagline: e.target.value },
                            }))
                          }
                          className="min-h-[40px] w-full rounded-lg border border-[#D4DDD7] px-3 text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                            السعر (د.ل)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={draft.priceLyd}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [plan.id]: {
                                  ...draft,
                                  priceLyd: Number(e.target.value),
                                },
                              }))
                            }
                            className="min-h-[40px] w-full rounded-lg border border-[#D4DDD7] px-3 font-mono text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                            الجلسات اليومية
                          </label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={draft.dailyQuota}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [plan.id]: {
                                  ...draft,
                                  dailyQuota: Number(e.target.value),
                                },
                              }))
                            }
                            className="min-h-[40px] w-full rounded-lg border border-[#D4DDD7] px-3 font-mono text-sm tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                          المزايا (سطر لكل ميزة)
                        </label>
                        <textarea
                          rows={4}
                          value={draft.featuresText}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [plan.id]: {
                                ...draft,
                                featuresText: e.target.value,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-[#D4DDD7] p-3 text-xs leading-relaxed"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={processingId === plan.id}
                        className="min-h-[42px] w-full rounded-lg bg-[#0B4F35] px-4 py-2 text-xs font-bold text-white hover:bg-[#083D28] disabled:opacity-50"
                      >
                        {processingId === plan.id
                          ? 'جاري الحفظ...'
                          : 'حفظ تعديلات الباقة'}
                      </button>
                    </form>
                  );
                })}
              </div>

              {/* Bank Settings Form */}
              <form
                onSubmit={handleSaveBankSettings}
                className="max-w-3xl rounded-2xl border border-[#E2E8E4] bg-white p-6 sm:p-8 space-y-4"
              >
                <h3 className="font-display text-lg font-bold text-[#0B110E]">
                  إعدادات الحساب المصرفي للتحويلات
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                      اسم المصرف والفرع
                    </label>
                    <input
                      type="text"
                      required
                      value={bankForm.bankName}
                      onChange={(e) =>
                        setBankForm((p) => ({ ...p, bankName: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                      اسم صاحب الحساب
                    </label>
                    <input
                      type="text"
                      required
                      value={bankForm.accountHolder}
                      onChange={(e) =>
                        setBankForm((p) => ({
                          ...p,
                          accountHolder: e.target.value,
                        }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] px-3.5 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                      رقم الحساب
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={bankForm.accountNumber}
                      onChange={(e) =>
                        setBankForm((p) => ({
                          ...p,
                          accountNumber: e.target.value,
                        }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] px-3.5 text-left font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                      رقم الآيبان (IBAN)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={bankForm.iban}
                      onChange={(e) =>
                        setBankForm((p) => ({ ...p, iban: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] px-3.5 text-left font-mono text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2A352F]">
                    تعليمات التحويل للطلاب
                  </label>
                  <textarea
                    rows={2}
                    value={bankForm.notes}
                    onChange={(e) =>
                      setBankForm((p) => ({ ...p, notes: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[#D4DDD7] p-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#0B110E] px-6 py-2 text-xs font-bold text-white hover:bg-[#1E2A24]"
                >
                  حفظ بيانات المصرف
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* Receipt Review Modal */}
      {reviewingPayment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B110E]/75 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2E8E4] bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#EDF1EE] pb-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#0B110E]">
                  مراجعة إيصال التحويل المصرفي
                </h3>
                <p className="mt-1 text-xs text-[#526058]">
                  {reviewingPayment.studentName} ·{' '}
                  <span dir="ltr">{reviewingPayment.studentEmail}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingPayment(null)}
                aria-label="إغلاق"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8E4] text-[#0B110E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4 text-xs sm:grid-cols-4">
              <div>
                <span className="text-[#5C6B62]">الباقة</span>
                <p className="mt-0.5 font-bold text-[#0B4F35]">
                  {reviewingPayment.planNameAr}
                </p>
              </div>
              <div>
                <span className="text-[#5C6B62]">المبلغ والمدة</span>
                <p className="mt-0.5 font-mono font-bold tabular-nums">
                  {reviewingPayment.amountLyd} د.ل ·{' '}
                  {reviewingPayment.durationDays ?? 30} يوماً
                </p>
              </div>
              <div>
                <span className="text-[#5C6B62]">رقم العملية</span>
                <p dir="ltr" className="mt-0.5 text-right font-mono font-bold">
                  {reviewingPayment.transactionReference}
                </p>
              </div>
              <div>
                <span className="text-[#5C6B62]">الحالة الحالية</span>
                <div className="mt-0.5">
                  <PaymentStatusText status={reviewingPayment.status} />
                </div>
              </div>
            </div>

            {reviewingPayment.verificationSummary && (
              <div className="mt-3 rounded-xl border border-[#D4DDD7] bg-[#F7F9F8] px-4 py-2.5 text-xs text-[#2A352F]">
                <span className="font-bold text-[#0B4F35]">
                  نتيجة الفحص الآلي للإيصال:{' '}
                </span>
                {reviewingPayment.verificationSummary}
              </div>
            )}

            {reviewingPayment.notes && (
              <p className="mt-3 text-xs text-[#45534B]">
                ملاحظة الطالب: {reviewingPayment.notes}
              </p>
            )}

            <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8E4] bg-[#F7F9F8]">
              <img
                src={reviewingPayment.receiptImageData}
                alt={`إيصال ${reviewingPayment.transactionReference}`}
                className="max-h-80 w-full object-contain"
              />
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                ملاحظة الإدارة (تظهر للطالب)
              </label>
              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={`مثال: تم تأكيد التحويل وتفعيل الباقة لمدة ${reviewingPayment.durationDays ?? 30} يوماً`}
                className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] px-3.5 text-sm"
              />
            </div>

            {reviewingPayment.status === 'pending' ? (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={processingId === reviewingPayment.id}
                  onClick={() =>
                    handlePaymentDecision(reviewingPayment.id, 'approve')
                  }
                  className="min-h-[44px] flex-1 rounded-lg bg-[#0B4F35] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#083D28] disabled:opacity-50"
                >
                  قبول الدفع وتفعيل {reviewingPayment.durationDays ?? 30} يوماً
                </button>
                <button
                  type="button"
                  disabled={processingId === reviewingPayment.id}
                  onClick={() =>
                    handlePaymentDecision(reviewingPayment.id, 'reject')
                  }
                  className="min-h-[44px] rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-5 py-2.5 text-sm font-bold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-50"
                >
                  رفض الطلب
                </button>
              </div>
            ) : (
              <p className="mt-4 text-xs text-[#5C6B62]">
                تمت مراجعة هذا الطلب مسبقاً بتاريخ{' '}
                {formatArabicDate(reviewingPayment.reviewedAt)}.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
