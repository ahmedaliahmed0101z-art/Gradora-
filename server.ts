import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, count, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  aiMessages,
  paymentRequests,
  plans,
  platformSettings,
  studentTasks,
  subscriptions,
  usageLogs,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  ensureUserHasFreeSubscription,
  resolveUserActiveSubscription,
} from './src/db/users.ts';
import { type AuthRequest, requireAdmin, requireAuth } from './src/middleware/auth.ts';
import {
  GeminiServiceError,
  generateAiWorkPlan,
  runStudentAssistantChat,
  verifyBankReceiptWithGemini,
} from './src/server/gemini.ts';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
} from './src/server/passwordAuth.ts';
import { runAcademicStudyTool, type StudyToolKey } from './src/server/studyEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));

function parseFeatures(jsonStr: string): string[] {
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function serializePlan(plan: typeof plans.$inferSelect) {
  return {
    id: plan.id,
    slug: plan.slug,
    nameAr: plan.nameAr,
    nameEn: plan.nameEn,
    tagline: plan.tagline,
    priceLyd: plan.priceLyd,
    billingPeriodAr: plan.billingPeriodAr,
    features: parseFeatures(plan.featuresJson),
    dailyQuota: plan.dailyQuota,
    isActive: plan.isActive,
    sortOrder: plan.sortOrder,
    updatedAt: plan.updatedAt,
  };
}

function serializeUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    university: u.university,
    major: u.major,
    academicYear: u.academicYear,
    phone: u.phone,
    role: u.role,
    authProvider: u.authProvider,
    hasPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt,
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Public: Email & Password Registration
app.post('/api/auth/register', async (req, res) => {
  try {
    await ensureSeeded();
    const {
      fullName,
      email,
      password,
      university,
      major,
      academicYear,
      phone,
    } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' });
    }

    if (
      typeof email !== 'string' ||
      !EMAIL_REGEX.test(email.trim().toLowerCase()) ||
      email.trim().length > 160
    ) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }

    if (
      typeof password !== 'string' ||
      password.length < 6 ||
      password.length > 128
    ) {
      return res
        .status(400)
        .json({ error: 'كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      return res.status(409).json({
        error:
          'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول بكلمة المرور أو المتابعة عبر حساب Google.',
      });
    }

    const passwordHash = await hashPassword(password);
    const uid = `local_${crypto.randomUUID()}`;
    const sanitizeText = (val: unknown, maxLen: number) =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        fullName: sanitizeText(fullName, 120),
        university: sanitizeText(university, 140),
        major: sanitizeText(major, 140),
        academicYear: sanitizeText(academicYear, 60),
        phone: sanitizeText(phone, 30),
        role: 'student',
        authProvider: 'email',
        passwordHash,
      })
      .returning();

    await ensureUserHasFreeSubscription(created.id);

    const token = createSessionToken({
      id: created.id,
      uid: created.uid,
      email: created.email,
    });

    res.status(201).json({
      token,
      user: serializeUser(created),
    });
  } catch (error) {
    console.error('POST /api/auth/register error:', error);
    res.status(500).json({ error: 'تعذر إنشاء الحساب حالياً. حاول مجدداً.' });
  }
});

// Public: Email & Password Login
app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureSeeded();
    const { email, password } = req.body ?? {};

    if (
      typeof email !== 'string' ||
      !EMAIL_REGEX.test(email.trim().toLowerCase()) ||
      typeof password !== 'string' ||
      password.length < 6
    ) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور بشكل صحيح.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!found || !found.passwordHash) {
      return res.status(401).json({
        error:
          'البريد الإلكتروني أو كلمة المرور غير صحيحة. إذا كنت قد سجلت عبر Google، استخدم زر المتابعة عبر Google.',
      });
    }

    const valid = await verifyPassword(password, found.passwordHash);
    if (!valid) {
      return res
        .status(401)
        .json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
    }

    await ensureUserHasFreeSubscription(found.id);

    const token = createSessionToken({
      id: found.id,
      uid: found.uid,
      email: found.email,
    });

    res.json({
      token,
      user: serializeUser(found),
    });
  } catch (error) {
    console.error('POST /api/auth/login error:', error);
    res.status(500).json({ error: 'تعذر تسجيل الدخول حالياً.' });
  }
});

// Authenticated: Set or Change Password
app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { currentPassword, newPassword } = req.body ?? {};

    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 6 ||
      newPassword.length > 128
    ) {
      return res
        .status(400)
        .json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
    }

    if (user.passwordHash) {
      if (typeof currentPassword !== 'string' || !currentPassword) {
        return res
          .status(400)
          .json({ error: 'يرجى إدخال كلمة المرور الحالية أولاً.' });
      }
      const matches = await verifyPassword(currentPassword, user.passwordHash);
      if (!matches) {
        return res
          .status(401)
          .json({ error: 'كلمة المرور الحالية غير صحيحة.' });
      }
    }

    const nextHash = await hashPassword(newPassword);
    const nextProvider =
      user.authProvider === 'google' ? 'google+email' : user.authProvider;

    await db
      .update(users)
      .set({
        passwordHash: nextHash,
        authProvider: nextProvider,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    res.json({ message: 'تم تحديث كلمة المرور بنجاح.' });
  } catch (error) {
    console.error('POST /api/auth/change-password error:', error);
    res.status(500).json({ error: 'تعذر تحديث كلمة المرور.' });
  }
});

// Public: Plans
app.get('/api/plans', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(asc(plans.sortOrder));
    res.json({ plans: rows.map(serializePlan) });
  } catch (error) {
    console.error('GET /api/plans error:', error);
    res.status(500).json({ error: 'تعذر تحميل الباقات المتاحة حالياً.' });
  }
});

// Public: Bank Transfer Details
app.get('/api/settings/bank', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(platformSettings);
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    res.json({
      bankName: map.bank_name ?? '',
      accountHolder: map.bank_account_holder ?? '',
      accountNumber: map.bank_account_number ?? '',
      iban: map.bank_iban ?? '',
      notes: map.bank_notes ?? '',
    });
  } catch (error) {
    console.error('GET /api/settings/bank error:', error);
    res.status(500).json({ error: 'تعذر تحميل بيانات الحساب المصرفي.' });
  }
});

// Authenticated: Student Profile, Active Plan, Quota & History
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const active = await resolveUserActiveSubscription(user.id);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [{ todayCount }] = await db
      .select({ todayCount: count() })
      .from(usageLogs)
      .where(
        and(eq(usageLogs.userId, user.id), gte(usageLogs.createdAt, startOfDay))
      );

    const recentLogs = await db
      .select()
      .from(usageLogs)
      .where(eq(usageLogs.userId, user.id))
      .orderBy(desc(usageLogs.createdAt))
      .limit(20);

    const subHistory = await db
      .select({
        id: subscriptions.id,
        status: subscriptions.status,
        startsAt: subscriptions.startsAt,
        endsAt: subscriptions.endsAt,
        createdAt: subscriptions.createdAt,
        planSlug: plans.slug,
        planNameAr: plans.nameAr,
        priceLyd: plans.priceLyd,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(eq(subscriptions.userId, user.id))
      .orderBy(desc(subscriptions.createdAt));

    const myPayments = await db
      .select({
        id: paymentRequests.id,
        amountLyd: paymentRequests.amountLyd,
        durationDays: paymentRequests.durationDays,
        transactionReference: paymentRequests.transactionReference,
        bankName: paymentRequests.bankName,
        receiptImageData: paymentRequests.receiptImageData,
        notes: paymentRequests.notes,
        status: paymentRequests.status,
        adminNote: paymentRequests.adminNote,
        verificationSummary: paymentRequests.verificationSummary,
        reviewedAt: paymentRequests.reviewedAt,
        createdAt: paymentRequests.createdAt,
        planSlug: plans.slug,
        planNameAr: plans.nameAr,
      })
      .from(paymentRequests)
      .innerJoin(plans, eq(paymentRequests.planId, plans.id))
      .where(eq(paymentRequests.userId, user.id))
      .orderBy(desc(paymentRequests.createdAt));

    const myTasks = await db
      .select()
      .from(studentTasks)
      .where(eq(studentTasks.userId, user.id))
      .orderBy(desc(studentTasks.createdAt));

    const chatHistory = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.userId, user.id))
      .orderBy(asc(aiMessages.createdAt))
      .limit(50);

    res.json({
      user: serializeUser(user),
      activeSubscription: active
        ? {
            id: active.subscription.id,
            status: active.subscription.status,
            startsAt: active.subscription.startsAt,
            endsAt: active.subscription.endsAt,
            plan: serializePlan(active.plan),
          }
        : null,
      todayUsageCount: Number(todayCount),
      recentUsageLogs: recentLogs,
      subscriptionHistory: subHistory,
      paymentRequests: myPayments,
      tasks: myTasks,
      aiMessages: chatHistory,
    });
  } catch (error) {
    console.error('GET /api/me error:', error);
    res.status(500).json({ error: 'تعذر تحميل بيانات الحساب.' });
  }
});

// Authenticated: Update Student Profile
app.patch('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { fullName, university, major, academicYear, phone } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' });
    }

    const sanitizeText = (val: unknown, maxLen: number) =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

    const [updated] = await db
      .update(users)
      .set({
        fullName: sanitizeText(fullName, 120),
        university: sanitizeText(university, 140),
        major: sanitizeText(major, 140),
        academicYear: sanitizeText(academicYear, 60),
        phone: sanitizeText(phone, 30),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    res.json({
      user: serializeUser(updated),
    });
  } catch (error) {
    console.error('PATCH /api/me/profile error:', error);
    res.status(500).json({ error: 'تعذر حفظ بيانات الملف الشخصي.' });
  }
});

// Authenticated: Run Study Tool & Log Usage
app.post('/api/tools/run', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { toolKey, title, content, secondaryField, style } = req.body ?? {};

    const validTools: StudyToolKey[] = [
      'lecture_summary',
      'research_outline',
      'exam_quiz',
      'citation_formatter',
    ];
    if (!validTools.includes(toolKey)) {
      return res.status(400).json({ error: 'الأداة الدراسية المطلوبة غير صالحة.' });
    }
    if (typeof title !== 'string' || title.trim().length < 2) {
      return res.status(400).json({ error: 'يرجى كتابة عنوان واضح للجلسة.' });
    }
    if (typeof content !== 'string' || content.trim().length < 5) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال النص أو الموضوع المطلوب معالجته.' });
    }

    const active = await resolveUserActiveSubscription(user.id);
    const planSlug = active?.plan.slug ?? 'free';
    const dailyQuota = active?.plan.dailyQuota ?? 5;

    if (toolKey === 'research_outline' && planSlug === 'free') {
      return res.status(403).json({
        error:
          'أداة مخطط البحث العلمي متاحة في باقة Plus أو Research Pro. يمكنك الترقية عبر زر PLUS.',
      });
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [{ todayCount }] = await db
      .select({ todayCount: count() })
      .from(usageLogs)
      .where(
        and(eq(usageLogs.userId, user.id), gte(usageLogs.createdAt, startOfDay))
      );

    if (Number(todayCount) >= dailyQuota) {
      return res.status(429).json({
        error: `وصلت إلى الحد اليومي لباقتك (${dailyQuota} جلسات). يمكنك الترقية للحصول على رصيد يومي أكبر.`,
      });
    }

    const result = await runAcademicStudyTool({
      toolKey,
      title: title.slice(0, 200),
      content: content.slice(0, 8000),
      secondaryField:
        typeof secondaryField === 'string' ? secondaryField.slice(0, 200) : '',
      style: typeof style === 'string' ? style.slice(0, 80) : '',
    });

    const [created] = await db
      .insert(usageLogs)
      .values({
        userId: user.id,
        toolKey,
        title: result.title,
        inputExcerpt: result.inputExcerpt,
        outputContent: result.outputContent,
      })
      .returning();

    res.status(201).json({
      log: created,
      todayUsageCount: Number(todayCount) + 1,
    });
  } catch (error) {
    console.error('POST /api/tools/run error:', error);
    if (error instanceof GeminiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    res.status(500).json({ error: 'تعذر تشغيل الأداة الدراسية حالياً.' });
  }
});

// Authenticated: Delete Own Study Log
app.delete('/api/tools/history/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرف السجل غير صالح.' });
    }

    const deleted = await db
      .delete(usageLogs)
      .where(and(eq(usageLogs.id, id), eq(usageLogs.userId, user.id)))
      .returning({ id: usageLogs.id });

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'السجل غير موجود أو لا يخص حسابك.' });
    }

    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/tools/history/:id error:', error);
    res.status(500).json({ error: 'تعذر حذف السجل.' });
  }
});

// ==================== AI ASSISTANT CHAT & TASK MANAGEMENT ====================

app.get('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const messages = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.userId, user.id))
      .orderBy(asc(aiMessages.createdAt))
      .limit(60);

    res.json({ messages });
  } catch (error) {
    console.error('GET /api/ai/chat error:', error);
    res.status(500).json({ error: 'تعذر تحميل سجل المحادثة.' });
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { message } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length < 2) {
      return res
        .status(400)
        .json({ error: 'يرجى كتابة سؤالك أو طلبك للمساعد الذكي.' });
    }

    const active = await resolveUserActiveSubscription(user.id);
    const dailyQuota = active?.plan.dailyQuota ?? 5;

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [{ todayCount }] = await db
      .select({ todayCount: count() })
      .from(usageLogs)
      .where(
        and(eq(usageLogs.userId, user.id), gte(usageLogs.createdAt, startOfDay))
      );

    if (Number(todayCount) >= dailyQuota) {
      return res.status(429).json({
        error: `وصلت إلى الحد اليومي لباقتك (${dailyQuota} جلسات). يمكنك الترقية عبر زر PLUS لزيادة الرصيد اليومي.`,
      });
    }

    const { reply, tasksMutated } = await runStudentAssistantChat({
      user,
      message,
    });

    await db.insert(usageLogs).values({
      userId: user.id,
      toolKey: 'ai_chat',
      title: message.trim().slice(0, 80),
      inputExcerpt: message.trim().slice(0, 160),
      outputContent: reply,
    });

    const messages = await db
      .select()
      .from(aiMessages)
      .where(eq(aiMessages.userId, user.id))
      .orderBy(asc(aiMessages.createdAt))
      .limit(60);

    const tasks = tasksMutated
      ? await db
          .select()
          .from(studentTasks)
          .where(eq(studentTasks.userId, user.id))
          .orderBy(desc(studentTasks.createdAt))
      : undefined;

    res.status(201).json({
      reply,
      tasksMutated,
      messages,
      tasks,
      todayUsageCount: Number(todayCount) + 1,
    });
  } catch (error) {
    console.error('POST /api/ai/chat error:', error);
    if (error instanceof GeminiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    res.status(500).json({ error: 'تعذر إرسال الرسالة إلى المساعد الذكي.' });
  }
});

app.delete('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    await db.delete(aiMessages).where(eq(aiMessages.userId, user.id));
    res.json({ cleared: true });
  } catch (error) {
    console.error('DELETE /api/ai/chat error:', error);
    res.status(500).json({ error: 'تعذر مسح سجل المحادثة.' });
  }
});

app.get('/api/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select()
      .from(studentTasks)
      .where(eq(studentTasks.userId, user.id))
      .orderBy(desc(studentTasks.createdAt));
    res.json({ tasks: rows });
  } catch (error) {
    console.error('GET /api/tasks error:', error);
    res.status(500).json({ error: 'تعذر تحميل قائمة الأعمال.' });
  }
});

app.post('/api/tasks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { title, courseName, dueDate, priority, notes } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 2) {
      return res.status(400).json({ error: 'يرجى إدخال عنوان المهمة.' });
    }
    const cleanPriority = ['high', 'medium', 'low'].includes(String(priority))
      ? String(priority)
      : 'medium';

    const [created] = await db
      .insert(studentTasks)
      .values({
        userId: user.id,
        title: title.trim().slice(0, 180),
        courseName:
          typeof courseName === 'string' ? courseName.trim().slice(0, 120) : '',
        dueDate: typeof dueDate === 'string' ? dueDate.trim().slice(0, 60) : '',
        priority: cleanPriority,
        status: 'todo',
        notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
      })
      .returning();

    res.status(201).json({ task: created });
  } catch (error) {
    console.error('POST /api/tasks error:', error);
    res.status(500).json({ error: 'تعذر إضافة المهمة.' });
  }
});

app.patch('/api/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرف المهمة غير صالح.' });
    }

    const { status, priority, title, courseName, dueDate, notes } =
      req.body ?? {};
    const updates: Record<string, unknown> = { updatedAt: new Date() };

    if (typeof status === 'string' && ['todo', 'in_progress', 'done'].includes(status)) {
      updates.status = status;
    }
    if (typeof priority === 'string' && ['high', 'medium', 'low'].includes(priority)) {
      updates.priority = priority;
    }
    if (typeof title === 'string' && title.trim().length >= 2) {
      updates.title = title.trim().slice(0, 180);
    }
    if (typeof courseName === 'string') {
      updates.courseName = courseName.trim().slice(0, 120);
    }
    if (typeof dueDate === 'string') {
      updates.dueDate = dueDate.trim().slice(0, 60);
    }
    if (typeof notes === 'string') {
      updates.notes = notes.trim().slice(0, 400);
    }

    const [updated] = await db
      .update(studentTasks)
      .set(updates)
      .where(and(eq(studentTasks.id, id), eq(studentTasks.userId, user.id)))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'المهمة غير موجودة.' });
    }

    res.json({ task: updated });
  } catch (error) {
    console.error('PATCH /api/tasks/:id error:', error);
    res.status(500).json({ error: 'تعذر تحديث المهمة.' });
  }
});

app.delete('/api/tasks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'معرف المهمة غير صالح.' });
    }

    const deleted = await db
      .delete(studentTasks)
      .where(and(eq(studentTasks.id, id), eq(studentTasks.userId, user.id)))
      .returning({ id: studentTasks.id });

    if (deleted.length === 0) {
      return res.status(404).json({ error: 'المهمة غير موجودة.' });
    }

    res.json({ deletedId: id });
  } catch (error) {
    console.error('DELETE /api/tasks/:id error:', error);
    res.status(500).json({ error: 'تعذر حذف المهمة.' });
  }
});

app.post('/api/tasks/plan', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const tasks = await db
      .select()
      .from(studentTasks)
      .where(eq(studentTasks.userId, user.id))
      .orderBy(desc(studentTasks.createdAt));

    const activeTasks = tasks.filter((t) => t.status !== 'done');
    if (activeTasks.length === 0) {
      return res.status(400).json({
        error: 'أضف مهمة واحدة غير مكتملة على الأقل لتوليد خطة العمل.',
      });
    }

    const active = await resolveUserActiveSubscription(user.id);
    const dailyQuota = active?.plan.dailyQuota ?? 5;
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [{ todayCount }] = await db
      .select({ todayCount: count() })
      .from(usageLogs)
      .where(
        and(eq(usageLogs.userId, user.id), gte(usageLogs.createdAt, startOfDay))
      );

    if (Number(todayCount) >= dailyQuota) {
      return res.status(429).json({
        error: `وصلت إلى الحد اليومي لباقتك (${dailyQuota} جلسات).`,
      });
    }

    const planText = await generateAiWorkPlan({ user, tasks: activeTasks });

    await db.insert(usageLogs).values({
      userId: user.id,
      toolKey: 'work_plan',
      title: `خطة عمل (${activeTasks.length} مهام)`,
      inputExcerpt: activeTasks.map((t) => t.title).join(' · ').slice(0, 160),
      outputContent: planText,
    });

    res.json({ plan: planText, todayUsageCount: Number(todayCount) + 1 });
  } catch (error) {
    console.error('POST /api/tasks/plan error:', error);
    if (error instanceof GeminiServiceError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    res.status(500).json({ error: 'تعذر تنظيم خطة الأعمال بالذكاء الاصطناعي.' });
  }
});

// Authenticated: Submit Bank Transfer Payment Request with Automatic Receipt Verification
app.post('/api/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const {
      planSlug,
      monthsCount,
      amountLyd,
      transactionReference,
      bankName,
      receiptImageData,
      notes,
    } = req.body ?? {};

    if (typeof planSlug !== 'string' || !planSlug.trim()) {
      return res.status(400).json({ error: 'يرجى اختيار الباقة المطلوبة.' });
    }

    const activePaidPlans = await db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(desc(plans.priceLyd));

    const paidOnlyPlans = activePaidPlans.filter((p) => p.priceLyd > 0);
    const targetPlan = paidOnlyPlans.find((p) => p.slug === planSlug.trim());

    if (!targetPlan) {
      return res
        .status(400)
        .json({ error: 'الباقة المختارة غير متاحة للدفع المصرفي.' });
    }

    const requestedMonths =
      Number.isInteger(Number(monthsCount)) &&
      Number(monthsCount) >= 1 &&
      Number(monthsCount) <= 24
        ? Number(monthsCount)
        : 1;

    const parsedAmount = Number(amountLyd);
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال مبلغ التحويل بشكل صحيح (رقم صحيح موجب).' });
    }

    if (
      typeof transactionReference !== 'string' ||
      transactionReference.trim().length < 3
    ) {
      return res
        .status(400)
        .json({ error: 'يرجى إدخال رقم العملية المصرفية.' });
    }

    const cleanTxRef = transactionReference.trim().slice(0, 100);

    if (typeof receiptImageData !== 'string') {
      return res.status(400).json({ error: 'يرجى رفع صورة إيصال التحويل.' });
    }

    const validImagePrefix = /^data:image\/(png|jpeg|jpg|webp);base64,/i;
    if (!validImagePrefix.test(receiptImageData)) {
      return res.status(400).json({
        error: 'صيغة الإيصال غير مدعومة. يرجى رفع صورة بصيغة PNG أو JPG أو WEBP.',
      });
    }

    if (receiptImageData.length > 2_800_000) {
      return res.status(400).json({
        error: 'حجم صورة الإيصال كبير جداً. الحد الأقصى المسموح هو 2 ميجابايت.',
      });
    }

    // Prevent replay of an already-approved transaction reference
    const existingApprovedRef = await db
      .select({ id: paymentRequests.id })
      .from(paymentRequests)
      .where(
        and(
          eq(paymentRequests.transactionReference, cleanTxRef),
          eq(paymentRequests.status, 'approved')
        )
      )
      .limit(1);

    if (existingApprovedRef.length > 0) {
      return res.status(409).json({
        error: 'رقم العملية المصرفية هذا تم استخدامه مسبقاً لتفعيل اشتراك.',
      });
    }

    const settingsRows = await db.select().from(platformSettings);
    const settingsMap: Record<string, string> = {};
    for (const row of settingsRows) {
      settingsMap[row.key] = row.value;
    }

    const expectedAccountHolder =
      settingsMap.bank_account_holder || 'علي أحمد الساعدي محمد';
    const expectedAccountNumber =
      settingsMap.bank_account_number || '078201000105064';
    const expectedIban =
      settingsMap.bank_iban || 'LY02002078078201000105064';

    const cleanBankName =
      typeof bankName === 'string' && bankName.trim()
        ? bankName.trim().slice(0, 120)
        : 'مصرف الجمهورية';
    const cleanNotes =
      typeof notes === 'string' ? notes.trim().slice(0, 400) : '';

    // Run multimodal AI verification on the receipt image
    let verification: Awaited<ReturnType<typeof verifyBankReceiptWithGemini>> | null =
      null;
    let verificationFallbackReason = '';

    try {
      verification = await verifyBankReceiptWithGemini({
        receiptDataUrl: receiptImageData,
        expectedAccountHolder,
        expectedAccountNumber,
        expectedIban,
      });
    } catch (verifyErr) {
      console.error('Automatic receipt verification failed:', verifyErr);
      verificationFallbackReason =
        verifyErr instanceof Error
          ? verifyErr.message
          : 'تعذر الفحص الآلي للإيصال حالياً.';
    }

    // If Gemini extracted a transaction reference, verify it wasn't already approved
    const detectedRef = verification?.detectedTransactionReference?.trim();
    if (detectedRef && detectedRef.length >= 3) {
      const dupDetected = await db
        .select({ id: paymentRequests.id })
        .from(paymentRequests)
        .where(
          and(
            eq(paymentRequests.transactionReference, detectedRef),
            eq(paymentRequests.status, 'approved')
          )
        )
        .limit(1);

      if (dupDetected.length > 0) {
        return res.status(409).json({
          error: 'هذا الإيصال يحمل رقم عملية مستخدم مسبقاً لتفعيل اشتراك.',
        });
      }
    }

    // Match verified receipt amount to paid plan & duration (months * 30 days)
    let matchedPlan: (typeof paidOnlyPlans)[number] | null = null;
    let matchedMonths = 0;
    let verifiedAmount = 0;

    if (verification?.isValidReceipt && verification.recipientMatches) {
      verifiedAmount = Math.round(verification.detectedAmountLyd);
      if (
        verifiedAmount >= targetPlan.priceLyd &&
        verifiedAmount % targetPlan.priceLyd === 0
      ) {
        matchedPlan = targetPlan;
        matchedMonths = verifiedAmount / targetPlan.priceLyd;
      } else {
        for (const candidate of paidOnlyPlans) {
          if (
            verifiedAmount >= candidate.priceLyd &&
            verifiedAmount % candidate.priceLyd === 0
          ) {
            matchedPlan = candidate;
            matchedMonths = verifiedAmount / candidate.priceLyd;
            break;
          }
        }
      }
    }

    if (matchedPlan && matchedMonths >= 1 && matchedMonths <= 24) {
      const durationDays = matchedMonths * 30;
      const now = new Date();
      const finalRef = detectedRef && detectedRef.length >= 3 ? detectedRef : cleanTxRef;
      const autoSummary = verification!.reasonArabic;
      const autoNote = `تم التحقق الآلي من التحويل (${verifiedAmount} د.ل) إلى حساب ${expectedAccountHolder} وتفعيل باقة ${matchedPlan.nameAr} لمدة ${durationDays} يوماً.`;

      const activated = await db.transaction(async (tx) => {
        const [currentActive] = await tx
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.userId, user.id),
              eq(subscriptions.status, 'active')
            )
          )
          .orderBy(desc(subscriptions.createdAt))
          .limit(1);

        const baseDate =
          currentActive &&
          currentActive.planId === matchedPlan!.id &&
          currentActive.endsAt &&
          currentActive.endsAt > now
            ? currentActive.endsAt
            : now;

        const endsAt = new Date(
          baseDate.getTime() + durationDays * 24 * 60 * 60 * 1000
        );

        const [createdPayment] = await tx
          .insert(paymentRequests)
          .values({
            userId: user.id,
            planId: matchedPlan!.id,
            amountLyd: verifiedAmount,
            durationDays,
            transactionReference: finalRef.slice(0, 100),
            bankName: cleanBankName,
            receiptImageData,
            notes: cleanNotes,
            status: 'approved',
            adminNote: autoNote,
            verificationSummary: autoSummary,
            reviewedAt: now,
          })
          .returning();

        await tx
          .update(subscriptions)
          .set({ status: 'cancelled', updatedAt: now })
          .where(
            and(
              eq(subscriptions.userId, user.id),
              eq(subscriptions.status, 'active')
            )
          );

        const [newSub] = await tx
          .insert(subscriptions)
          .values({
            userId: user.id,
            planId: matchedPlan!.id,
            status: 'active',
            startsAt: now,
            endsAt,
          })
          .returning();

        return { createdPayment, newSub, endsAt };
      });

      return res.status(201).json({
        autoApproved: true,
        durationDays,
        endsAt: activated.endsAt,
        activatedPlan: serializePlan(matchedPlan),
        paymentRequest: {
          ...activated.createdPayment,
          planSlug: matchedPlan.slug,
          planNameAr: matchedPlan.nameAr,
        },
      });
    }

    // Hold for manual Admin review if automatic verification did not fully match
    const requestedDays = requestedMonths * 30;
    const holdReason = verification
      ? verification.reasonArabic ||
        'لم يتطابق المستلم أو المبلغ مع الباقة تلقائياً — بانتظار مراجعة الإدارة.'
      : verificationFallbackReason || 'بانتظار المراجعة اليدوية من الإدارة.';

    const [created] = await db
      .insert(paymentRequests)
      .values({
        userId: user.id,
        planId: targetPlan.id,
        amountLyd: parsedAmount,
        durationDays: requestedDays,
        transactionReference: cleanTxRef,
        bankName: cleanBankName,
        receiptImageData,
        notes: cleanNotes,
        status: 'pending',
        verificationSummary: holdReason,
        adminNote: `قيد المراجعة اليدوية: ${holdReason}`,
      })
      .returning();

    res.status(201).json({
      autoApproved: false,
      reason: holdReason,
      paymentRequest: {
        ...created,
        planSlug: targetPlan.slug,
        planNameAr: targetPlan.nameAr,
      },
    });
  } catch (error) {
    console.error('POST /api/payments error:', error);
    res.status(500).json({ error: 'تعذر إرسال طلب الدفع المصرفي.' });
  }
});

// Authenticated: Get Own Payment Requests
app.get('/api/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: paymentRequests.id,
        amountLyd: paymentRequests.amountLyd,
        durationDays: paymentRequests.durationDays,
        transactionReference: paymentRequests.transactionReference,
        bankName: paymentRequests.bankName,
        receiptImageData: paymentRequests.receiptImageData,
        notes: paymentRequests.notes,
        status: paymentRequests.status,
        adminNote: paymentRequests.adminNote,
        verificationSummary: paymentRequests.verificationSummary,
        reviewedAt: paymentRequests.reviewedAt,
        createdAt: paymentRequests.createdAt,
        planSlug: plans.slug,
        planNameAr: plans.nameAr,
      })
      .from(paymentRequests)
      .innerJoin(plans, eq(paymentRequests.planId, plans.id))
      .where(eq(paymentRequests.userId, user.id))
      .orderBy(desc(paymentRequests.createdAt));

    res.json({ paymentRequests: rows });
  } catch (error) {
    console.error('GET /api/payments error:', error);
    res.status(500).json({ error: 'تعذر تحميل سجل المدفوعات.' });
  }
});

// ==================== ADMIN ROUTES (STRICT SERVER-SIDE ROLE CHECK) ====================

app.get('/api/admin/stats', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeeded();
    const now = new Date();

    const [{ totalStudents }] = await db
      .select({ totalStudents: count() })
      .from(users);

    const [{ pendingPayments }] = await db
      .select({ pendingPayments: count() })
      .from(paymentRequests)
      .where(eq(paymentRequests.status, 'pending'));

    const [{ approvedRevenue }] = await db
      .select({
        approvedRevenue: sql<number>`COALESCE(SUM(${paymentRequests.amountLyd}), 0)`,
      })
      .from(paymentRequests)
      .where(eq(paymentRequests.status, 'approved'));

    const [{ totalSessions }] = await db
      .select({ totalSessions: count() })
      .from(usageLogs);

    const activePaidSubs = await db
      .select({
        id: subscriptions.id,
        endsAt: subscriptions.endsAt,
        planSlug: plans.slug,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(eq(subscriptions.status, 'active'));

    const activePaidCount = activePaidSubs.filter(
      (s) => s.planSlug !== 'free' && (!s.endsAt || s.endsAt > now)
    ).length;

    const allPlans = await db.select().from(plans).orderBy(asc(plans.sortOrder));

    res.json({
      stats: {
        totalStudents: Number(totalStudents),
        activePaidSubscriptions: activePaidCount,
        pendingPayments: Number(pendingPayments),
        approvedRevenueLyd: Number(approvedRevenue),
        totalToolSessions: Number(totalSessions),
      },
      plans: allPlans.map(serializePlan),
    });
  } catch (error) {
    console.error('GET /api/admin/stats error:', error);
    res.status(500).json({ error: 'تعذر تحميل إحصائيات المنصة.' });
  }
});

app.get('/api/admin/students', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const allUsers = await db
      .select()
      .from(users)
      .orderBy(desc(users.createdAt));

    const results = await Promise.all(
      allUsers.map(async (student) => {
        const active = await resolveUserActiveSubscription(student.id);
        const [{ sessionCount }] = await db
          .select({ sessionCount: count() })
          .from(usageLogs)
          .where(eq(usageLogs.userId, student.id));

        return {
          id: student.id,
          email: student.email,
          fullName: student.fullName,
          university: student.university,
          major: student.major,
          academicYear: student.academicYear,
          phone: student.phone,
          role: student.role,
          createdAt: student.createdAt,
          sessionCount: Number(sessionCount),
          activePlan: active ? serializePlan(active.plan) : null,
          subscriptionEndsAt: active?.subscription.endsAt ?? null,
          subscriptionStatus: active?.subscription.status ?? 'active',
        };
      })
    );

    res.json({ students: results });
  } catch (error) {
    console.error('GET /api/admin/students error:', error);
    res.status(500).json({ error: 'تعذر تحميل قائمة الطلاب.' });
  }
});

app.post(
  '/api/admin/students/:id/subscription',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ error: 'معرف الطالب غير صالح.' });
      }

      const { action, planSlug } = req.body ?? {};
      const adminUser = req.dbUser!;

      const [student] = await db
        .select()
        .from(users)
        .where(eq(users.id, studentId))
        .limit(1);

      if (!student) {
        return res.status(404).json({ error: 'الطالب غير موجود.' });
      }

      if (action === 'suspend') {
        await db.transaction(async (tx) => {
          await tx
            .update(subscriptions)
            .set({ status: 'suspended', updatedAt: new Date() })
            .where(
              and(
                eq(subscriptions.userId, studentId),
                eq(subscriptions.status, 'active')
              )
            );

          const [freePlan] = await tx
            .select()
            .from(plans)
            .where(eq(plans.slug, 'free'))
            .limit(1);

          if (freePlan) {
            await tx.insert(subscriptions).values({
              userId: studentId,
              planId: freePlan.id,
              status: 'active',
              startsAt: new Date(),
              endsAt: null,
              activatedByUserId: adminUser.id,
            });
          }
        });

        return res.json({ message: 'تم إيقاف الاشتراك المدفوع وإعادة الحساب للباقة المجانية.' });
      }

      if (action === 'activate') {
        if (typeof planSlug !== 'string') {
          return res.status(400).json({ error: 'يرجى تحديد الباقة للتفعيل.' });
        }
        const [targetPlan] = await db
          .select()
          .from(plans)
          .where(eq(plans.slug, planSlug))
          .limit(1);

        if (!targetPlan) {
          return res.status(404).json({ error: 'الباقة المطلوبة غير موجودة.' });
        }

        const now = new Date();
        const endsAt =
          targetPlan.priceLyd > 0
            ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
            : null;

        await db.transaction(async (tx) => {
          await tx
            .update(subscriptions)
            .set({ status: 'cancelled', updatedAt: now })
            .where(
              and(
                eq(subscriptions.userId, studentId),
                eq(subscriptions.status, 'active')
              )
            );

          await tx.insert(subscriptions).values({
            userId: studentId,
            planId: targetPlan.id,
            status: 'active',
            startsAt: now,
            endsAt,
            activatedByUserId: adminUser.id,
          });
        });

        return res.json({
          message: `تم تفعيل باقة ${targetPlan.nameAr} للطالب بنجاح.`,
        });
      }

      return res.status(400).json({ error: 'الإجراء المطلوب غير مدعوم.' });
    } catch (error) {
      console.error('POST /api/admin/students/:id/subscription error:', error);
      res.status(500).json({ error: 'تعذر تحديث اشتراك الطالب.' });
    }
  }
);

app.get('/api/admin/payments', requireAuth, requireAdmin, async (req, res) => {
  try {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status : 'all';

    const whereClause =
      statusFilter === 'pending' ||
      statusFilter === 'approved' ||
      statusFilter === 'rejected'
        ? eq(paymentRequests.status, statusFilter)
        : undefined;

    const rows = await db
      .select({
        id: paymentRequests.id,
        userId: paymentRequests.userId,
        amountLyd: paymentRequests.amountLyd,
        durationDays: paymentRequests.durationDays,
        transactionReference: paymentRequests.transactionReference,
        bankName: paymentRequests.bankName,
        receiptImageData: paymentRequests.receiptImageData,
        notes: paymentRequests.notes,
        status: paymentRequests.status,
        adminNote: paymentRequests.adminNote,
        verificationSummary: paymentRequests.verificationSummary,
        reviewedAt: paymentRequests.reviewedAt,
        createdAt: paymentRequests.createdAt,
        planSlug: plans.slug,
        planNameAr: plans.nameAr,
        planPriceLyd: plans.priceLyd,
        studentName: users.fullName,
        studentEmail: users.email,
        studentUniversity: users.university,
        studentPhone: users.phone,
      })
      .from(paymentRequests)
      .innerJoin(plans, eq(paymentRequests.planId, plans.id))
      .innerJoin(users, eq(paymentRequests.userId, users.id))
      .where(whereClause)
      .orderBy(desc(paymentRequests.createdAt));

    res.json({ paymentRequests: rows });
  } catch (error) {
    console.error('GET /api/admin/payments error:', error);
    res.status(500).json({ error: 'تعذر تحميل طلبات التحويل المصرفي.' });
  }
});

app.post(
  '/api/admin/payments/:id/approve',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const paymentId = Number(req.params.id);
      if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({ error: 'معرف الطلب غير صالح.' });
      }
      const adminUser = req.dbUser!;
      const adminNote =
        typeof req.body?.adminNote === 'string'
          ? req.body.adminNote.trim().slice(0, 300)
          : 'تم التحقق من إيصال التحويل المصرفي وتفعيل الاشتراك لمدة 30 يوماً.';

      const result = await db.transaction(async (tx) => {
        const [request] = await tx
          .select()
          .from(paymentRequests)
          .where(eq(paymentRequests.id, paymentId))
          .limit(1);

        if (!request) {
          return { error: 'طلب الدفع غير موجود.', status: 404 as const };
        }
        if (request.status !== 'pending') {
          return {
            error: 'تمت مراجعة هذا الطلب مسبقاً ولا يمكن إعادة قبوله.',
            status: 409 as const,
          };
        }

        const now = new Date();
        const durationDays =
          request.durationDays && request.durationDays > 0
            ? request.durationDays
            : 30;
        const endsAt = new Date(
          now.getTime() + durationDays * 24 * 60 * 60 * 1000
        );

        await tx
          .update(paymentRequests)
          .set({
            status: 'approved',
            adminNote,
            reviewedByUserId: adminUser.id,
            reviewedAt: now,
          })
          .where(eq(paymentRequests.id, paymentId));

        await tx
          .update(subscriptions)
          .set({ status: 'cancelled', updatedAt: now })
          .where(
            and(
              eq(subscriptions.userId, request.userId),
              eq(subscriptions.status, 'active')
            )
          );

        const [newSub] = await tx
          .insert(subscriptions)
          .values({
            userId: request.userId,
            planId: request.planId,
            status: 'active',
            startsAt: now,
            endsAt,
            activatedByUserId: adminUser.id,
          })
          .returning();

        return { status: 200 as const, subscription: newSub, durationDays };
      });

      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }

      res.json({
        message: `تم قبول الدفع وتفعيل الاشتراك لمدة ${result.durationDays} يوماً.`,
        subscription: result.subscription,
      });
    } catch (error) {
      console.error('POST /api/admin/payments/:id/approve error:', error);
      res.status(500).json({ error: 'تعذر قبول طلب الدفع.' });
    }
  }
);

app.post(
  '/api/admin/payments/:id/reject',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    try {
      const paymentId = Number(req.params.id);
      if (!Number.isInteger(paymentId) || paymentId <= 0) {
        return res.status(400).json({ error: 'معرف الطلب غير صالح.' });
      }
      const adminUser = req.dbUser!;
      const adminNote =
        typeof req.body?.adminNote === 'string' && req.body.adminNote.trim()
          ? req.body.adminNote.trim().slice(0, 300)
          : 'تعذر مطابقة رقم العملية أو وضوح إيصال التحويل. يرجى المراجعة وإعادة المحاولة.';

      const [existing] = await db
        .select()
        .from(paymentRequests)
        .where(eq(paymentRequests.id, paymentId))
        .limit(1);

      if (!existing) {
        return res.status(404).json({ error: 'طلب الدفع غير موجود.' });
      }
      if (existing.status !== 'pending') {
        return res
          .status(409)
          .json({ error: 'تمت مراجعة هذا الطلب مسبقاً.' });
      }

      await db
        .update(paymentRequests)
        .set({
          status: 'rejected',
          adminNote,
          reviewedByUserId: adminUser.id,
          reviewedAt: new Date(),
        })
        .where(eq(paymentRequests.id, paymentId));

      res.json({ message: 'تم رفض طلب الدفع وإشعار الطالب بالملاحظة.' });
    } catch (error) {
      console.error('POST /api/admin/payments/:id/reject error:', error);
      res.status(500).json({ error: 'تعذر رفض طلب الدفع.' });
    }
  }
);

app.patch('/api/admin/plans/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const planId = Number(req.params.id);
    if (!Number.isInteger(planId) || planId <= 0) {
      return res.status(400).json({ error: 'معرف الباقة غير صالح.' });
    }

    const { nameAr, tagline, priceLyd, dailyQuota, features, isActive } =
      req.body ?? {};

    const parsedPrice = Number(priceLyd);
    const parsedQuota = Number(dailyQuota);

    if (typeof nameAr !== 'string' || !nameAr.trim()) {
      return res.status(400).json({ error: 'يرجى إدخال اسم الباقة.' });
    }
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
      return res.status(400).json({ error: 'السعر يجب أن يكون رقماً صحيحاً غير سالب.' });
    }
    if (!Number.isInteger(parsedQuota) || parsedQuota <= 0) {
      return res.status(400).json({ error: 'الحد اليومي يجب أن يكون أكبر من صفر.' });
    }

    const featuresArray = Array.isArray(features)
      ? features.map((f) => String(f).trim()).filter(Boolean)
      : [];

    const [updated] = await db
      .update(plans)
      .set({
        nameAr: nameAr.trim().slice(0, 80),
        tagline:
          typeof tagline === 'string' ? tagline.trim().slice(0, 220) : '',
        priceLyd: parsedPrice,
        dailyQuota: parsedQuota,
        featuresJson: JSON.stringify(featuresArray),
        isActive: typeof isActive === 'boolean' ? isActive : true,
        updatedAt: new Date(),
      })
      .where(eq(plans.id, planId))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'الباقة غير موجودة.' });
    }

    res.json({ plan: serializePlan(updated) });
  } catch (error) {
    console.error('PATCH /api/admin/plans/:id error:', error);
    res.status(500).json({ error: 'تعذر تحديث بيانات الباقة.' });
  }
});

app.patch(
  '/api/admin/settings/bank',
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const { bankName, accountHolder, accountNumber, iban, notes } =
        req.body ?? {};

      const updates: Array<{ key: string; value: string }> = [
        { key: 'bank_name', value: String(bankName ?? '').trim().slice(0, 140) },
        {
          key: 'bank_account_holder',
          value: String(accountHolder ?? '').trim().slice(0, 140),
        },
        {
          key: 'bank_account_number',
          value: String(accountNumber ?? '').trim().slice(0, 80),
        },
        { key: 'bank_iban', value: String(iban ?? '').trim().slice(0, 80) },
        { key: 'bank_notes', value: String(notes ?? '').trim().slice(0, 400) },
      ];

      for (const item of updates) {
        await db
          .insert(platformSettings)
          .values({ key: item.key, value: item.value })
          .onConflictDoUpdate({
            target: platformSettings.key,
            set: { value: item.value, updatedAt: new Date() },
          });
      }

      res.json({ message: 'تم تحديث بيانات الحساب المصرفي بنجاح.' });
    } catch (error) {
      console.error('PATCH /api/admin/settings/bank error:', error);
      res.status(500).json({ error: 'تعذر تحديث بيانات الحساب المصرفي.' });
    }
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gradora server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
