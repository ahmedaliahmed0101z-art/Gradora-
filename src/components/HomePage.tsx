import { ArrowLeft, BookOpen, Check, FileText, GraduationCap, Layers } from 'lucide-react';
import { useState } from 'react';
import type { Plan, UserProfile, ViewKey } from '../types/gradora.ts';

interface HomePageProps {
  plans: Plan[];
  plansLoading: boolean;
  user: UserProfile | null;
  onNavigate: (view: ViewKey, sectionId?: string) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onSelectPlanForCheckout: (planSlug: string) => void;
}

function ImageWithFallback({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0B4F35] to-[#0B110E] p-8 text-center text-white ${className}`}
      >
        <GraduationCap className="mb-3 h-10 w-10 text-white/80" />
        <p className="font-display text-lg font-bold">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function HomePage({
  plans,
  plansLoading,
  user,
  onNavigate,
  onOpenAuth,
  onSelectPlanForCheckout,
}: HomePageProps) {
  return (
    <div className="bg-[#F7F9F8] text-[#0B110E]">
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pt-10 pb-12 sm:px-6 lg:px-8 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Right Column in RTL: Proposition & Actions */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2E8E4] bg-white p-7 sm:p-10 lg:col-span-6">
            <div>
              <p className="mb-4 text-xs font-semibold tracking-wide text-[#0B4F35]">
                Gradora · بيئة الدراسة والبحث الجامعي
              </p>
              <h1
                className="font-display font-extrabold leading-[1.2] tracking-tight text-[#0B110E]"
                style={{
                  fontSize: 'clamp(2rem, 3.6vw, 3.25rem)',
                  textWrap: 'balance',
                }}
              >
                منصة تعليمية عربية ذكية لمرافقة طلاب الجامعات في كل مقرر وبحث.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#45534B]">
                تجمع Gradora بين مساعد ذكاء اصطناعي مجاني للإجابة عن أسئلتك،
                وتلخيص المحاضرات العلمية، وتنظيم المهام والأعمال الدراسية،
                وإعداد خطط الأبحاث الجامعية باللغة العربية.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#EDF1EE]">
              {user ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B4F35] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083D28] whitespace-nowrap shrink-0"
                  >
                    <span>الانتقال إلى لوحة الطالب</span>
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('plus')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#0B110E] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B110E] transition-colors hover:bg-[#F2F6F4] whitespace-nowrap shrink-0"
                  >
                    ترقية الاشتراك PLUS
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B4F35] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083D28] whitespace-nowrap shrink-0"
                  >
                    <span>إنشاء حساب طالب</span>
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#0B110E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E2A24] whitespace-nowrap shrink-0"
                  >
                    تسجيل الدخول
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('plus')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#D4DDD7] bg-white px-5 py-2.5 text-sm font-semibold text-[#0B4F35] transition-colors hover:bg-[#ECF5F0] whitespace-nowrap shrink-0"
                  >
                    باقات PLUS
                  </button>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C6B62]">
                <span>باقة مجانية للبدء</span>
                <span aria-hidden="true">·</span>
                <span>تفعيل عبر التحويل المصرفي المحلي</span>
                <span aria-hidden="true">·</span>
                <span>حفظ مستمر لسجل الدراسة</span>
              </div>
            </div>
          </div>

          {/* Left Column in RTL: Hero Visual */}
          <div className="overflow-hidden rounded-2xl border border-[#E2E8E4] bg-[#0B110E] lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full">
              <ImageWithFallback
                src="/src/assets/images/hero_gradora_study_1796508654756.jpg"
                alt="قاعة دراسة وبحث جامعي حديثة باللون الأخضر الداكن"
                fallbackTitle="Gradora — بيئة البحث الجامعي"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B110E]/85 via-[#0B110E]/20 to-transparent" />
              <div className="absolute right-6 bottom-6 left-6 text-white">
                <p className="text-xs font-medium text-[#A7D7C0]">
                  مصممة لطلاب الجامعات والباحثين في العالم العربي
                </p>
                <p className="mt-1 font-display text-lg font-bold sm:text-xl">
                  من محاضرات الفصل الأول إلى مناقشة مشروع التخرج
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Capability Summary Strip */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              num: '01.',
              title: 'اسأل المساعد الذكي',
              desc: 'محادثة مباشرة لشرح المفاهيم الجامعية والإجابة عن أسئلة المقررات فوراً.',
            },
            {
              num: '02.',
              title: 'تلخيص المحاضرات',
              desc: 'تحويل نصوص المحاضرات الطويلة إلى نقاط مركزة ومصطلحات مراجعة.',
            },
            {
              num: '03.',
              title: 'إدارة الأعمال والمهام',
              desc: 'تنظيم التكاليف ومواعيد الاختبارات مع بناء جدول تنفيذ بالذكاء الاصطناعي.',
            },
            {
              num: '04.',
              title: 'البحث العلمي والمراجع',
              desc: 'بناء مخططات الأبحاث وتنسيق المصادر بأنظمة APA وMLA وChicago.',
            },
          ].map((item) => (
            <div
              key={item.num}
              className="rounded-xl border border-[#E2E8E4] bg-white p-5"
            >
              <span className="font-mono text-xs font-semibold text-[#0B4F35] tabular-nums">
                {item.num}
              </span>
              <h2 className="mt-2 font-display text-base font-bold text-[#0B110E]">
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#526058]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Services Section */}
      <section
        id="services"
        className="border-y border-[#E2E8E4] bg-white py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#0B4F35]">
              الخدمات الأكاديمية
            </p>
            <h2
              className="mt-2 font-display text-2xl font-extrabold text-[#0B110E] sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              أدوات عملية منظمة لدورة الطالب الجامعي كاملة
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#526058]">
              كل أداة داخل مساحة الطالب مرتبطة بسجل محفوظ في حسابك، حتى تعود
              إلى ملخصاتك ومخططات أبحاثك قبل الامتحان أو عند لقاء المشرف.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Marquee Research Card */}
            <div className="overflow-hidden rounded-2xl border border-[#E2E8E4] bg-[#F7F9F8] lg:col-span-7">
              <div className="grid h-full grid-cols-1 sm:grid-cols-2">
                <div className="flex flex-col justify-between p-7">
                  <div>
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B4F35] text-white">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 font-display text-xl font-bold text-[#0B110E]">
                      إعداد الأبحاث ومشاريع التخرج
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#45534B]">
                      أدخل موضوع البحث والتخصص واختر المنهجية المناسبة لتحصل على
                      هيكل فصول متكامل مع صياغة الإشكالية وتنسيق المراجع بأكثر من
                      معيار علمي.
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-[#E2E8E4] text-xs font-medium text-[#0B4F35]">
                    متاح ضمن باقات Plus و Research Pro
                  </div>
                </div>
                <div className="min-h-[240px]">
                  <ImageWithFallback
                    src="/src/assets/images/tool_academic_research_1796508655136.jpg"
                    alt="دفتر ومخططات بحث علمي جامعي"
                    fallbackTitle="مخطط البحث العلمي"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Study & Exam Prep Card */}
            <div className="overflow-hidden rounded-2xl border border-[#E2E8E4] bg-[#0B110E] text-white lg:col-span-5">
              <div className="h-48 overflow-hidden">
                <ImageWithFallback
                  src="/src/assets/images/tool_exam_prep_1796508655696.jpg"
                  alt="مكتب مراجعة الاختبارات الجامعية"
                  fallbackTitle="الاستعداد للاختبارات"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-7">
                <div className="flex items-center gap-2.5 text-[#A7D7C0]">
                  <Layers className="h-4 w-4" />
                  <span className="text-xs font-semibold">
                    المراجعة السريعة
                  </span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold">
                  تلخيص المحاضرات وأسئلة الاختبارات
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#D0DBD4]">
                  حوّل صفحات المحاضرات إلى نقاط مراجعة مركزة وأسئلة ذاتية تحفظ في
                  أرشيفك الشخصي لمتابعة التقدم اليومي.
                </p>
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() =>
                      user ? onNavigate('dashboard') : onOpenAuth('register')
                    }
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0B4F35] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#106B48]"
                  >
                    <span>{user ? 'افتح أدوات الدراسة' : 'جرّب المنصة مجاناً'}</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Plans & Pricing Section */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#0B4F35]">
              الباقات والاشتراكات
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-[#0B110E] sm:text-3xl">
              اختر الباقة المناسبة لمرحلتك الجامعية
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#526058]">
              ابدأ مجاناً أو قم بالترقية عبر التحويل المصرفي المحلي مع تفعيل فوري
              لمدة 30 يوماً فور مراجعة الإيصال من الإدارة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plus')}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#0B4F35] bg-white px-5 py-2 text-xs font-bold text-[#0B4F35] transition-colors hover:bg-[#ECF5F0] whitespace-nowrap shrink-0"
          >
            فتح صفحة اشتراكات PLUS
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {plansLoading
            ? [1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-2xl border border-[#E2E8E4] bg-white p-7"
                />
              ))
            : plans.map((plan) => {
                const isFeatured = plan.slug === 'plus';
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-2xl border p-7 ${
                      isFeatured
                        ? 'border-[#0B4F35] bg-[#0B110E] text-white'
                        : 'border-[#E2E8E4] bg-white text-[#0B110E]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-xl font-extrabold">
                          {plan.nameAr}
                        </h3>
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            isFeatured ? 'text-[#A7D7C0]' : 'text-[#5C6B62]'
                          }`}
                        >
                          {plan.dailyQuota} جلسة / يوم
                        </span>
                      </div>
                      <p
                        className={`mt-2 text-sm leading-relaxed ${
                          isFeatured ? 'text-[#C8D5CD]' : 'text-[#526058]'
                        }`}
                      >
                        {plan.tagline}
                      </p>

                      <div className="mt-6 flex items-baseline gap-2 border-b border-current/10 pb-6">
                        <span className="font-display text-4xl font-extrabold tabular-nums">
                          {plan.priceLyd === 0 ? 'مجاني' : plan.priceLyd}
                        </span>
                        {plan.priceLyd > 0 && (
                          <span
                            className={`text-sm font-medium ${
                              isFeatured ? 'text-[#C8D5CD]' : 'text-[#526058]'
                            }`}
                          >
                            دينار ليبي / {plan.billingPeriodAr}
                          </span>
                        )}
                      </div>

                      <ul className="mt-6 space-y-3 text-sm">
                        {plan.features.map((feature, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isFeatured ? 'text-[#5EEAD4]' : 'text-[#0B4F35]'
                              }`}
                            />
                            <span
                              className={
                                isFeatured ? 'text-[#E5EFE9]' : 'text-[#2A352F]'
                              }
                            >
                              {feature}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-8">
                      {plan.priceLyd === 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            user
                              ? onNavigate('dashboard')
                              : onOpenAuth('register')
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-[#F7F9F8] px-4 py-2.5 text-sm font-semibold text-[#0B110E] transition-colors hover:bg-[#ECF5F0]"
                        >
                          {user ? 'استخدام الباقة المجانية' : 'ابدأ مجاناً الآن'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectPlanForCheckout(plan.slug)}
                          className={`min-h-[44px] w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                            isFeatured
                              ? 'bg-[#0B4F35] text-white hover:bg-[#106B48]'
                              : 'bg-[#0B110E] text-white hover:bg-[#1E2A24]'
                          }`}
                        >
                          الاشتراك عبر التحويل المصرفي
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2E8E4] bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-[#0B4F35]" />
            <div>
              <span className="font-display text-base font-bold text-[#0B110E]">
                Gradora
              </span>
              <span className="mx-2 text-[#CBD5CE]">·</span>
              <span className="text-xs text-[#5C6B62]">
                منصة تعليمية عربية لطلاب الجامعات والبحث العلمي
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#526058]">
            <button
              type="button"
              onClick={() => onNavigate('plus')}
              className="hover:text-[#0B4F35]"
            >
              الاشتراكات والباقات
            </button>
            <button
              type="button"
              onClick={() =>
                user ? onNavigate('dashboard') : onOpenAuth('login')
              }
              className="hover:text-[#0B4F35]"
            >
              {user ? 'لوحة الطالب' : 'تسجيل الدخول'}
            </button>
            <span className="text-[#8A9890]">
              © {new Date().getFullYear()} Gradora
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
