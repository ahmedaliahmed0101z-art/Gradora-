import {
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  FileSearch,
  HelpCircle,
  LogOut,
  Quote,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatArabicDate } from '../lib/api.ts';
import type { MePayload, UsageLogItem, ViewKey } from '../types/gradora.ts';
import { AiAssistantPanel } from './AiAssistantPanel.tsx';

interface StudentDashboardProps {
  me: MePayload;
  initialTab?: 'assistant' | 'tools' | 'history' | 'profile';
  onRefreshMe: () => Promise<void>;
  onNavigate: (view: ViewKey) => void;
  onLogout: () => void;
}

type ToolKey =
  | 'lecture_summary'
  | 'research_outline'
  | 'exam_quiz'
  | 'citation_formatter';

const TOOLS: Array<{
  key: ToolKey;
  label: string;
  desc: string;
  titleLabel: string;
  titlePlaceholder: string;
  secondaryLabel: string;
  secondaryPlaceholder: string;
  contentLabel: string;
  contentPlaceholder: string;
  styleLabel?: string;
  styleOptions?: string[];
  icon: typeof BookOpen;
}> = [
  {
    key: 'lecture_summary',
    label: 'ملخص المحاضرات',
    desc: 'استخلاص النقاط الجوهرية والمصطلحات من نصوص المحاضرات.',
    titleLabel: 'عنوان المحاضرة',
    titlePlaceholder: 'مثال: مقدمة في الاقتصاد الكلي — الفصل الثالث',
    secondaryLabel: 'المقرر / الكلية (اختياري)',
    secondaryPlaceholder: 'مثال: مبادئ الاقتصاد — كلية الاقتصاد',
    contentLabel: 'نص المحاضرة أو الملاحظات',
    contentPlaceholder:
      'الصق نص المحاضرة أو الملاحظات هنا لتنظيمها في نقاط ومصطلحات مراجعة...',
    icon: BookOpen,
  },
  {
    key: 'research_outline',
    label: 'مخطط البحث العلمي',
    desc: 'توليد هيكل بحثي أكاديمي متكامل بالإشكالية والفصول.',
    titleLabel: 'عنوان أو موضوع البحث',
    titlePlaceholder: 'مثال: أثر التحول الرقمي على جودة التعليم الجامعي في ليبيا',
    secondaryLabel: 'التخصص الأكاديمي',
    secondaryPlaceholder: 'مثال: تقنية المعلومات / إدارة الأعمال',
    styleLabel: 'المنهجية العلمية',
    styleOptions: [
      'المنهج الوصفي التحليلي',
      'المنهج التجريبي',
      'منهج دراسة الحالة',
      'المنهج المقارن',
    ],
    contentLabel: 'ملخص فكرة البحث أو الإشكالية المبدئية',
    contentPlaceholder:
      'اكتب وصفاً مختصراً لمشكلة البحث وأهم المحاور التي ترغب في معالجتها...',
    icon: FileSearch,
  },
  {
    key: 'exam_quiz',
    label: 'أسئلة المراجعة',
    desc: 'تحويل فقرات المنهج إلى أسئلة اختبار ذاتي مع إرشادات الإجابة.',
    titleLabel: 'اسم المادة أو الوحدة الدراسية',
    titlePlaceholder: 'مثال: علم وظائف الأعضاء — الجهاز العصبي',
    secondaryLabel: 'المقرر (اختياري)',
    secondaryPlaceholder: 'مثال: السنة الثانية طب بشري',
    contentLabel: 'المادة العلمية المراد تحويلها إلى أسئلة',
    contentPlaceholder:
      'أدخل الفقرات أو المفاهيم الأساسية من المحاضرة لإنشاء أسئلة مراجعة...',
    icon: HelpCircle,
  },
  {
    key: 'citation_formatter',
    label: 'منسّق المراجع',
    desc: 'تنسيق المصادر الأكاديمية فوراً بأنظمة APA وMLA وChicago.',
    titleLabel: 'عنوان الكتاب أو الورقة البحثية',
    titlePlaceholder: 'مثال: مناهج البحث العلمي وتطبيقاتها في الدراسات الإنسانية',
    secondaryLabel: 'اسم المؤلف',
    secondaryPlaceholder: 'مثال: د. محمد عبدالرحمن الصاوي',
    styleLabel: 'سنة النشر',
    styleOptions: ['2026', '2025', '2024', '2023', '2022', '2021', '2020'],
    contentLabel: 'دار النشر أو اسم المجلة العلمية',
    contentPlaceholder: 'مثال: دار الفكر الجامعي — المجلة الليبية للعلوم',
    icon: Quote,
  },
];

function StatusLabel({ status }: { status: 'pending' | 'approved' | 'rejected' | string }) {
  if (status === 'approved' || status === 'active') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F35]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{status === 'active' ? 'نشط' : 'مقبول'}</span>
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>قيد المراجعة</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      <span>
        {status === 'rejected'
          ? 'مرفوض'
          : status === 'suspended'
            ? 'موقوف'
            : status === 'expired'
              ? 'منتهي'
              : 'ملغى'}
      </span>
    </span>
  );
}

export function StudentDashboard({
  me,
  initialTab = 'assistant',
  onRefreshMe,
  onNavigate,
  onLogout,
}: StudentDashboardProps) {
  const [activeTab, setActiveTab] = useState<
    'assistant' | 'tools' | 'history' | 'profile'
  >(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Study Tool State
  const [selectedTool, setSelectedTool] = useState<ToolKey>('lecture_summary');
  const [toolTitle, setToolTitle] = useState('');
  const [toolSecondary, setToolSecondary] = useState('');
  const [toolStyle, setToolStyle] = useState('');
  const [toolContent, setToolContent] = useState('');
  const [runningTool, setRunningTool] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [activeOutput, setActiveOutput] = useState<UsageLogItem | null>(
    me.recentUsageLogs[0] ?? null
  );
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Profile Form State
  const [fullName, setFullName] = useState(me.user.fullName);
  const [university, setUniversity] = useState(me.user.university);
  const [major, setMajor] = useState(me.user.major);
  const [academicYear, setAcademicYear] = useState(me.user.academicYear);
  const [phone, setPhone] = useState(me.user.phone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Receipt Preview Modal
  const [previewReceipt, setPreviewReceipt] = useState<{
    image: string;
    ref: string;
    plan: string;
  } | null>(null);

  useEffect(() => {
    setFullName(me.user.fullName);
    setUniversity(me.user.university);
    setMajor(me.user.major);
    setAcademicYear(me.user.academicYear);
    setPhone(me.user.phone);
  }, [me.user]);

  const activePlan = me.activeSubscription?.plan;
  const planSlug = activePlan?.slug ?? 'free';
  const dailyQuota = activePlan?.dailyQuota ?? 5;
  const currentToolDef = TOOLS.find((t) => t.key === selectedTool) ?? TOOLS[0];
  const isResearchLocked =
    selectedTool === 'research_outline' && planSlug === 'free';

  const handleRunTool = async (e: FormEvent) => {
    e.preventDefault();
    setToolError(null);
    setRunningTool(true);
    try {
      const res = await apiFetch<{ log: UsageLogItem }>('/api/tools/run', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          toolKey: selectedTool,
          title: toolTitle,
          content: toolContent,
          secondaryField: toolSecondary,
          style: toolStyle || currentToolDef.styleOptions?.[0] || '',
        }),
      });
      setActiveOutput(res.log);
      setToolTitle('');
      setToolContent('');
      await onRefreshMe();
    } catch (err) {
      setToolError(
        err instanceof Error ? err.message : 'تعذر تشغيل الأداة الدراسية.'
      );
    } finally {
      setRunningTool(false);
    }
  };

  const handleDeleteLog = async (id: number) => {
    try {
      await apiFetch(`/api/tools/history/${id}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      if (activeOutput?.id === id) {
        setActiveOutput(null);
      }
      await onRefreshMe();
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'تعذر حذف السجل.');
    }
  };

  const handleCopyOutput = async (log: UsageLogItem) => {
    try {
      await navigator.clipboard.writeText(log.outputContent);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await apiFetch('/api/me/profile', {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({
          fullName,
          university,
          major,
          academicYear,
          phone,
        }),
      });
      await onRefreshMe();
      setProfileMsg({
        type: 'ok',
        text: 'تم حفظ بيانات ملفك الجامعي في قاعدة البيانات بنجاح.',
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر حفظ بيانات الملف الشخصي.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 6) {
      setPasswordMsg({
        type: 'err',
        text: 'كلمة المرور الجديدة يجب أن تتكون من 6 أحرف على الأقل.',
      });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordMsg({
        type: 'err',
        text: 'كلمتا المرور الجديدتان غير متطابقتين.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      await onRefreshMe();
      setPasswordMsg({
        type: 'ok',
        text: res.message || 'تم تحديث كلمة المرور بنجاح.',
      });
    } catch (err) {
      setPasswordMsg({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر تحديث كلمة المرور.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Top Student Welcome & Subscription Summary */}
      <section className="rounded-2xl border border-[#E2E8E4] bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold text-[#0B4F35]">
              لوحة الطالب · {me.user.university || 'الحساب الجامعي'}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold text-[#0B110E] sm:text-3xl">
              مرحباً، {me.user.fullName || me.user.email}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#526058]">
              <span dir="ltr">{me.user.email}</span>
              {me.user.major && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{me.user.major}</span>
                </>
              )}
              {me.user.academicYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{me.user.academicYear}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('plus')}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0B4F35] px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#083D28] whitespace-nowrap shrink-0"
            >
              ترقية الباقة PLUS
            </button>
            {me.user.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0B110E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E2A24] whitespace-nowrap shrink-0"
              >
                لوحة الإدارة
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#D4DDD7] bg-white px-4 py-2 text-xs font-semibold text-[#3A4740] transition-colors hover:bg-[#F2F6F4] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-7 grid grid-cols-1 gap-4 border-t border-[#EDF1EE] pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4">
            <p className="text-xs text-[#5C6B62]">الباقة الحالية</p>
            <p className="mt-1 font-display text-xl font-extrabold text-[#0B4F35]">
              {activePlan?.nameAr ?? 'Free'}
            </p>
            <p className="mt-0.5 text-xs text-[#526058]">
              {activePlan?.priceLyd
                ? `${activePlan.priceLyd} دينار ليبي / شهرياً`
                : 'مجاناً'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4">
            <p className="text-xs text-[#5C6B62]">تاريخ انتهاء الاشتراك</p>
            <p className="mt-1 font-mono text-base font-bold text-[#0B110E] tabular-nums">
              {me.activeSubscription?.endsAt
                ? formatArabicDate(me.activeSubscription.endsAt)
                : 'مفتوح (مجاني)'}
            </p>
            <p className="mt-0.5 text-xs text-[#526058]">
              {me.activeSubscription?.endsAt
                ? 'ساري وفق المدة المدفوعة'
                : 'متاح الترقية في أي وقت'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4">
            <p className="text-xs text-[#5C6B62]">استخدام الأدوات اليوم</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-[#0B110E] tabular-nums">
              {me.todayUsageCount} / {dailyQuota}
            </p>
            <p className="mt-0.5 text-xs text-[#526058]">
              جلسات متبقية اليوم: {Math.max(0, dailyQuota - me.todayUsageCount)}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8E4] bg-[#F7F9F8] p-4">
            <p className="text-xs text-[#5C6B62]">طلبات التحويل المصرفي</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-[#0B110E] tabular-nums">
              {me.paymentRequests.length}
            </p>
            <p className="mt-0.5 text-xs text-[#526058]">
              قيد المراجعة:{' '}
              {me.paymentRequests.filter((p) => p.status === 'pending').length}
            </p>
          </div>
        </div>
      </section>

      {/* Workspace Navigation Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-[#E2E8E4] pb-4">
        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'assistant'
              ? 'bg-[#0B4F35] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <Bot className="h-4 w-4" />
          <span>المساعد الذكي وإدارة الأعمال</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tools')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'tools'
              ? 'bg-[#0B110E] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          <span>أدوات التلخيص والبحث</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'history'
              ? 'bg-[#0B110E] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>سجل الاشتراكات والمدفوعات</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'profile'
              ? 'bg-[#0B110E] text-white'
              : 'border border-[#E2E8E4] bg-white text-[#3A4740] hover:bg-[#F2F6F4]'
          }`}
        >
          <User className="h-4 w-4" />
          <span>الصفحة الشخصية</span>
        </button>
      </div>

      {/* Tab 0: Free AI Assistant Chat & Work Manager */}
      {activeTab === 'assistant' && (
        <AiAssistantPanel
          initialMessages={me.aiMessages ?? []}
          initialTasks={me.tasks ?? []}
          onRefreshMe={onRefreshMe}
        />
      )}

      {/* Tab 1: Study & Scientific Research Tools */}
      {activeTab === 'tools' && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left/Right Tool Runner */}
          <div className="space-y-5 lg:col-span-7">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {TOOLS.map((tool) => {
                const Icon = tool.icon;
                const isSelected = selectedTool === tool.key;
                return (
                  <button
                    key={tool.key}
                    type="button"
                    onClick={() => {
                      setSelectedTool(tool.key);
                      setToolError(null);
                      setToolStyle(tool.styleOptions?.[0] ?? '');
                    }}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-right transition-colors ${
                      isSelected
                        ? 'border-[#0B4F35] bg-[#0B4F35] text-white'
                        : 'border-[#E2E8E4] bg-white text-[#0B110E] hover:bg-[#F2F6F4]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="mt-2 text-xs font-bold leading-snug">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
              <h2 className="font-display text-lg font-bold text-[#0B110E]">
                {currentToolDef.label}
              </h2>
              <p className="mt-1 text-sm text-[#526058]">
                {currentToolDef.desc}
              </p>

              {isResearchLocked && (
                <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#D4DDD7] bg-[#ECF5F0] p-4 sm:flex-row sm:items-center">
                  <p className="text-xs font-medium leading-relaxed text-[#083D28]">
                    أداة مخطط البحث العلمي مخصصة لباقات Plus و Research Pro.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('plus')}
                    className="min-h-[38px] rounded-lg bg-[#0B4F35] px-4 py-1.5 text-xs font-bold text-white whitespace-nowrap shrink-0 hover:bg-[#083D28]"
                  >
                    ترقية عبر PLUS
                  </button>
                </div>
              )}

              {toolError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
                >
                  {toolError}
                </div>
              )}

              <form onSubmit={handleRunTool} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    {currentToolDef.titleLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={toolTitle}
                    onChange={(e) => setToolTitle(e.target.value)}
                    placeholder={currentToolDef.titlePlaceholder}
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                      {currentToolDef.secondaryLabel}
                    </label>
                    <input
                      type="text"
                      value={toolSecondary}
                      onChange={(e) => setToolSecondary(e.target.value)}
                      placeholder={currentToolDef.secondaryPlaceholder}
                      className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                    />
                  </div>

                  {currentToolDef.styleLabel && currentToolDef.styleOptions && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                        {currentToolDef.styleLabel}
                      </label>
                      <select
                        value={toolStyle || currentToolDef.styleOptions[0]}
                        onChange={(e) => setToolStyle(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                      >
                        {currentToolDef.styleOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                    {currentToolDef.contentLabel}
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={toolContent}
                    onChange={(e) => setToolContent(e.target.value)}
                    placeholder={currentToolDef.contentPlaceholder}
                    className="w-full rounded-lg border border-[#D4DDD7] bg-white p-3.5 text-sm leading-relaxed text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={runningTool || isResearchLocked}
                  className="min-h-[44px] w-full rounded-lg bg-[#0B4F35] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083D28] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {runningTool ? 'جاري المعالجة والحفظ...' : 'توليد وحفظ النتيجة'}
                </button>
              </form>
            </div>
          </div>

          {/* Output & Saved Sessions */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
              <div className="flex items-center justify-between gap-2 border-b border-[#EDF1EE] pb-3.5">
                <h3 className="font-display text-base font-bold text-[#0B110E]">
                  المخرج المنظم
                </h3>
                {activeOutput && (
                  <button
                    type="button"
                    onClick={() => handleCopyOutput(activeOutput)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4DDD7] px-3 text-xs font-semibold text-[#0B4F35] hover:bg-[#ECF5F0]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {copiedId === activeOutput.id ? 'تم النسخ' : 'نسخ النص'}
                    </span>
                  </button>
                )}
              </div>

              {activeOutput ? (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-[#5C6B62]">
                    <span>{activeOutput.title}</span>
                    <span className="tabular-nums">
                      {formatArabicDate(activeOutput.createdAt)}
                    </span>
                  </div>
                  <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#EDF1EE] bg-[#F7F9F8] p-4 font-sans text-sm leading-relaxed text-[#0B110E]">
                    {activeOutput.outputContent}
                  </pre>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-[#5C6B62]">
                  اختر أداة من اليمين وأدخل نص المحاضرة أو البحث لتظهر النتيجة
                  المنظمة هنا.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
              <h3 className="font-display text-base font-bold text-[#0B110E]">
                الجلسات المحفوظة ({me.recentUsageLogs.length})
              </h3>
              {me.recentUsageLogs.length === 0 ? (
                <p className="mt-4 text-sm text-[#5C6B62]">
                  لم تحفظ أي جلسة دراسة بعد.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#EDF1EE]">
                  {me.recentUsageLogs.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveOutput(item)}
                        className="min-w-0 flex-1 text-right hover:text-[#0B4F35]"
                      >
                        <p className="truncate text-sm font-semibold text-[#0B110E]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5C6B62] tabular-nums">
                          {item.toolKey === 'ai_chat'
                            ? 'المساعد الذكي'
                            : item.toolKey === 'work_plan'
                              ? 'خطة العمل الذكية'
                              : (TOOLS.find((t) => t.key === item.toolKey)
                                  ?.label ?? item.toolKey)}{' '}
                          · {formatArabicDate(item.createdAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(item.id)}
                        aria-label="حذف الجلسة"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#6B7A71] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Subscription & Payment History */}
      {activeTab === 'history' && (
        <div className="mt-6 space-y-6">
          {/* Payment Requests Table */}
          <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B110E]">
                  سجل طلبات التحويل المصرفي
                </h2>
                <p className="mt-0.5 text-xs text-[#5C6B62]">
                  يُفعّل الاشتراك فوراً بعد التحقق الآلي من إيصال التحويل، أو فور
                  موافقة الإدارة، حسب المدة المدفوعة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('plus')}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0B4F35] px-4 py-2 text-xs font-bold text-white hover:bg-[#083D28] whitespace-nowrap shrink-0"
              >
                طلب ترقية جديد
              </button>
            </div>

            {me.paymentRequests.length === 0 ? (
              <div className="mt-6 rounded-xl border border-[#EDF1EE] bg-[#F7F9F8] p-8 text-center">
                <p className="text-sm font-medium text-[#2A352F]">
                  لا توجد طلبات دفع مسجلة حتى الآن.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('plus')}
                  className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#0B4F35] px-4 py-2 text-xs font-bold text-[#0B4F35] hover:bg-[#ECF5F0]"
                >
                  استعراض باقات PLUS
                </button>
              </div>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[740px] text-right text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8E4] text-xs text-[#5C6B62]">
                      <th className="py-3 font-semibold">الباقة</th>
                      <th className="py-3 font-semibold">المبلغ والمدة</th>
                      <th className="py-3 font-semibold">رقم العملية</th>
                      <th className="py-3 font-semibold">الحالة</th>
                      <th className="py-3 font-semibold">التاريخ</th>
                      <th className="py-3 font-semibold">ملاحظة النظام / الإدارة</th>
                      <th className="py-3 font-semibold">الإيصال</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {me.paymentRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-[#F7F9F8]">
                        <td className="py-3.5 font-semibold text-[#0B110E]">
                          {req.planNameAr}
                        </td>
                        <td className="py-3.5 font-mono tabular-nums text-[#0B110E]">
                          {req.amountLyd} د.ل · {req.durationDays ?? 30} يوماً
                        </td>
                        <td
                          dir="ltr"
                          className="py-3.5 text-right font-mono text-xs tabular-nums text-[#3A4740]"
                        >
                          {req.transactionReference}
                        </td>
                        <td className="py-3.5">
                          <StatusLabel status={req.status} />
                        </td>
                        <td className="py-3.5 text-xs text-[#5C6B62] tabular-nums">
                          {formatArabicDate(req.createdAt)}
                        </td>
                        <td className="max-w-[200px] truncate py-3.5 text-xs text-[#526058]">
                          {req.adminNote || '—'}
                        </td>
                        <td className="py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewReceipt({
                                image: req.receiptImageData,
                                ref: req.transactionReference,
                                plan: req.planNameAr,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4F35] hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>عرض</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Subscriptions Timeline Table */}
          <div className="rounded-2xl border border-[#E2E8E4] bg-white p-6">
            <h2 className="font-display text-lg font-bold text-[#0B110E]">
              سجل الاشتراكات
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-right text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8E4] text-xs text-[#5C6B62]">
                    <th className="py-3 font-semibold">الباقة</th>
                    <th className="py-3 font-semibold">الحالة</th>
                    <th className="py-3 font-semibold">تاريخ البدء</th>
                    <th className="py-3 font-semibold">تاريخ الانتهاء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {me.subscriptionHistory.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-3.5 font-semibold text-[#0B110E]">
                        {sub.planNameAr}
                      </td>
                      <td className="py-3.5">
                        <StatusLabel status={sub.status} />
                      </td>
                      <td className="py-3.5 text-xs text-[#526058] tabular-nums">
                        {formatArabicDate(sub.startsAt)}
                      </td>
                      <td className="py-3.5 text-xs text-[#526058] tabular-nums">
                        {sub.endsAt
                          ? formatArabicDate(sub.endsAt)
                          : 'غير محدد (مجاني)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Student Personal Profile */}
      {activeTab === 'profile' && (
        <div className="mt-6 max-w-2xl rounded-2xl border border-[#E2E8E4] bg-white p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-[#0B110E]">
            الصفحة الشخصية للطالب
          </h2>
          <p className="mt-1 text-sm text-[#526058]">
            حدّث بياناتك الجامعية لتظهر في ملفك الشخصي وطلبات الاشتراك.
          </p>

          {profileMsg && (
            <div
              className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
                profileMsg.type === 'ok'
                  ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              {profileMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#2A352F]">
                البريد الإلكتروني (موثق)
              </label>
              <input
                type="email"
                disabled
                dir="ltr"
                value={me.user.email}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8E4] bg-[#F7F9F8] px-3.5 text-left text-sm text-[#5C6B62]"
              />
            </div>

            <div>
              <label
                htmlFor="prof-name"
                className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
              >
                الاسم الكامل
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="prof-uni"
                  className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                >
                  الجامعة
                </label>
                <input
                  id="prof-uni"
                  type="text"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder="مثال: جامعة طرابلس / جامعة بنغازي"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-major"
                  className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                >
                  الكلية / التخصص
                </label>
                <input
                  id="prof-major"
                  type="text"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  placeholder="مثال: الهندسة الكهربائية"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="prof-year"
                  className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                >
                  السنة / المرحلة الدراسية
                </label>
                <select
                  id="prof-year"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                >
                  <option value="">اختر المرحلة الدراسية</option>
                  <option value="السنة الأولى">السنة الأولى</option>
                  <option value="السنة الثانية">السنة الثانية</option>
                  <option value="السنة الثالثة">السنة الثالثة</option>
                  <option value="السنة الرابعة">السنة الرابعة</option>
                  <option value="سنة التخرج">سنة التخرج</option>
                  <option value="دراسات عليا / ماجستير">
                    دراسات عليا / ماجستير
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="prof-phone"
                  className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                >
                  رقم الهاتف (للتواصل عند مراجعة التحويل)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="091XXXXXXX"
                  className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left font-mono text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[44px] rounded-lg bg-[#0B4F35] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083D28] disabled:opacity-60"
              >
                {savingProfile ? 'جاري الحفظ...' : 'حفظ التغييرات'}
              </button>
            </div>
          </form>

          {/* Account Password Management */}
          <div className="mt-8 border-t border-[#EDF1EE] pt-7">
            <h3 className="font-display text-lg font-bold text-[#0B110E]">
              {me.user.hasPassword
                ? 'تغيير كلمة المرور'
                : 'تعيين كلمة مرور للدخول المباشر'}
            </h3>
            <p className="mt-1 text-xs text-[#526058]">
              {me.user.hasPassword
                ? 'يمكنك تحديث كلمة المرور الخاصة بحسابك في أي وقت.'
                : 'سجلت عبر Google؛ يمكنك إضافة كلمة مرور لتتمكن أيضاً من الدخول بالبريد الإلكتروني.'}
            </p>

            {passwordMsg && (
              <div
                className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                  passwordMsg.type === 'ok'
                    ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#065F46]'
                    : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {passwordMsg.text}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="mt-4 space-y-3.5">
              {me.user.hasPassword && (
                <div>
                  <label
                    htmlFor="prof-cur-pass"
                    className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                  >
                    كلمة المرور الحالية
                  </label>
                  <input
                    id="prof-cur-pass"
                    type="password"
                    required
                    dir="ltr"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prof-new-pass"
                    className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                  >
                    كلمة المرور الجديدة
                  </label>
                  <input
                    id="prof-new-pass"
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-conf-pass"
                    className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                  >
                    تأكيد كلمة المرور الجديدة
                  </label>
                  <input
                    id="prof-conf-pass"
                    type="password"
                    required
                    minLength={6}
                    dir="ltr"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[42px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left text-sm text-[#0B110E] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="min-h-[42px] rounded-lg border border-[#0B4F35] bg-white px-5 py-2 text-xs font-bold text-[#0B4F35] transition-colors hover:bg-[#ECF5F0] disabled:opacity-60"
              >
                {savingPassword ? 'جاري التحديث...' : 'حفظ كلمة المرور'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {previewReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B110E]/70 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E2E8E4] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#EDF1EE] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B110E]">
                  إيصال التحويل — {previewReceipt.plan}
                </h3>
                <p className="font-mono text-xs text-[#5C6B62] tabular-nums">
                  رقم العملية: {previewReceipt.ref}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                aria-label="إغلاق"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8E4] text-[#0B110E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8E4] bg-[#F7F9F8]">
              <img
                src={previewReceipt.image}
                alt={`إيصال التحويل رقم ${previewReceipt.ref}`}
                className="max-h-[60vh] w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
