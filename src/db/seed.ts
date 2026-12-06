import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { plans, platformSettings } from './schema.ts';

let seeded = false;
let seedPromise: Promise<void> | null = null;

export const DEFAULT_PLANS = [
  {
    slug: 'free',
    nameAr: 'Free',
    nameEn: 'Free',
    tagline: 'بداية مجانية لتنظيم المقررات وتلخيص المحاضرات الأساسية',
    priceLyd: 0,
    billingPeriodAr: 'مجاناً',
    featuresJson: JSON.stringify([
      '5 جلسات دراسة يومياً',
      'ملخص المحاضرات الأساسي',
      'منسّق المراجع الأكاديمية (APA)',
      'حفظ سجل الجلسات في حسابك',
    ]),
    dailyQuota: 5,
    isActive: true,
    sortOrder: 1,
  },
  {
    slug: 'plus',
    nameAr: 'Plus',
    nameEn: 'Plus',
    tagline: 'للطلاب المنتظمين في المقررات والاختبارات الفصلية',
    priceLyd: 15,
    billingPeriodAr: 'شهرياً',
    featuresJson: JSON.stringify([
      '50 جلسة دراسة يومياً',
      'ملخصات منظمة للمحاضرات والمقررات',
      'مولّد أسئلة المراجعة والاختبارات',
      'منسّق المراجع (APA / MLA / Chicago)',
      'أولوية مراجعة طلبات التفعيل المصرفي',
    ]),
    dailyQuota: 50,
    isActive: true,
    sortOrder: 2,
  },
  {
    slug: 'research-pro',
    nameAr: 'Research Pro',
    nameEn: 'Research Pro',
    tagline: 'لباحثي التخرج والدراسات العليا ومشاريع البحث العلمي',
    priceLyd: 25,
    billingPeriodAr: 'شهرياً',
    featuresJson: JSON.stringify([
      '200 جلسة بحث ودراسة يومياً',
      'مخطط الأبحاث العلمية المتكامل',
      'صياغة الإشكالية والفرضيات ومنهجية البحث',
      'توليد أسئلة مراجعة ومناقشة رسائل التخرج',
      'تنسيق شامل للمراجع وتصدير المخرجات',
    ]),
    dailyQuota: 200,
    isActive: true,
    sortOrder: 3,
  },
];

export const DEFAULT_BANK_SETTINGS = [
  { key: 'bank_name', value: 'مصرف الجمهورية — فرع الجامعة' },
  { key: 'bank_account_holder', value: 'علي أحمد الساعدي محمد' },
  { key: 'bank_account_number', value: '078201000105064' },
  { key: 'bank_iban', value: 'LY02002078078201000105064' },
  {
    key: 'bank_notes',
    value:
      'يرجى كتابة بريدك الإلكتروني المسجل في خانة الملاحظات عند التحويل، ثم رفع صورة واضحة لإيصال الدفع ليتم التفعيل لمدة 30 يوماً بعد المراجعة.',
  },
];

async function runSeed(): Promise<void> {
  try {
    const [{ totalPlans }] = await db
      .select({ totalPlans: count() })
      .from(plans);

    if (Number(totalPlans) === 0) {
      for (const plan of DEFAULT_PLANS) {
        await db.insert(plans).values(plan).onConflictDoNothing();
      }
    }

    for (const setting of DEFAULT_BANK_SETTINGS) {
      await db.insert(platformSettings).values(setting).onConflictDoNothing();
    }

    seeded = true;
  } catch (error) {
    console.error('Database seed error:', error);
    throw new Error('تعذر تهيئة البيانات الأساسية للمنصة.', { cause: error });
  }
}

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (!seedPromise) {
    seedPromise = runSeed().finally(() => {
      seedPromise = null;
    });
  }
  await seedPromise;
}
