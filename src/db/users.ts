import { and, desc, eq, lt, isNotNull } from 'drizzle-orm';
import { db } from './index.ts';
import { ensureSeeded } from './seed.ts';
import { plans, subscriptions, users } from './schema.ts';

const OWNER_ADMIN_EMAILS = new Set(
  [
    'ahmedaliahmed.0101z@gmail.com',
    process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? '',
  ].filter(Boolean)
);

export type DbUser = typeof users.$inferSelect;

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  emailVerified?: boolean;
}): Promise<DbUser> {
  await ensureSeeded();

  const normalizedEmail = params.email.trim().toLowerCase();
  const isVerifiedAdminEmail =
    Boolean(params.emailVerified) && OWNER_ADMIN_EMAILS.has(normalizedEmail);

  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existingByUid.length > 0) {
      const current = existingByUid[0];
      const shouldPromote = isVerifiedAdminEmail && current.role !== 'admin';
      const needsName =
        !current.fullName && params.displayName && params.displayName.trim();

      if (shouldPromote || needsName || current.email !== normalizedEmail) {
        const [updated] = await db
          .update(users)
          .set({
            email: normalizedEmail,
            ...(shouldPromote ? { role: 'admin' } : {}),
            ...(needsName ? { fullName: params.displayName!.trim() } : {}),
            updatedAt: new Date(),
          })
          .where(eq(users.id, current.id))
          .returning();
        return updated;
      }
      return current;
    }

    if (params.emailVerified) {
      const existingByEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      if (existingByEmail.length > 0) {
        const current = existingByEmail[0];
        const shouldPromote = isVerifiedAdminEmail && current.role !== 'admin';
        const [updated] = await db
          .update(users)
          .set({
            uid: params.uid,
            authProvider: current.passwordHash ? 'google+email' : 'google',
            ...(shouldPromote ? { role: 'admin' } : {}),
            ...(!current.fullName && params.displayName?.trim()
              ? { fullName: params.displayName.trim() }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(users.id, current.id))
          .returning();
        await ensureUserHasFreeSubscription(updated.id);
        return updated;
      }
    }

    const fallbackName =
      params.displayName?.trim() ||
      normalizedEmail.split('@')[0] ||
      'طالب جامعي';

    const [inserted] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        fullName: fallbackName,
        role: isVerifiedAdminEmail ? 'admin' : 'student',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          ...(isVerifiedAdminEmail ? { role: 'admin' } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    await ensureUserHasFreeSubscription(inserted.id);
    return inserted;
  } catch (error) {
    console.error('getOrCreateUser failed:', error);
    throw new Error('تعذر مزامنة بيانات الحساب مع قاعدة البيانات.', {
      cause: error,
    });
  }
}

export async function ensureUserHasFreeSubscription(userId: number) {
  await ensureSeeded();
  const [freePlan] = await db
    .select()
    .from(plans)
    .where(eq(plans.slug, 'free'))
    .limit(1);

  if (!freePlan) return null;

  const existing = await db
    .select()
    .from(subscriptions)
    .where(
      and(eq(subscriptions.userId, userId), eq(subscriptions.status, 'active'))
    )
    .limit(1);

  if (existing.length > 0) return existing[0];

  const [created] = await db
    .insert(subscriptions)
    .values({
      userId,
      planId: freePlan.id,
      status: 'active',
      startsAt: new Date(),
      endsAt: null,
    })
    .returning();

  return created;
}

export async function resolveUserActiveSubscription(userId: number) {
  await ensureSeeded();
  const now = new Date();

  try {
    // Expire any paid subscriptions whose endsAt timestamp has passed
    await db
      .update(subscriptions)
      .set({ status: 'expired', updatedAt: now })
      .where(
        and(
          eq(subscriptions.userId, userId),
          eq(subscriptions.status, 'active'),
          isNotNull(subscriptions.endsAt),
          lt(subscriptions.endsAt, now)
        )
      );

    const activeRows = await db
      .select({
        subscription: subscriptions,
        plan: plans,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(
        and(
          eq(subscriptions.userId, userId),
          eq(subscriptions.status, 'active')
        )
      )
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    if (activeRows.length > 0) {
      return activeRows[0];
    }

    await ensureUserHasFreeSubscription(userId);

    const fallbackRows = await db
      .select({
        subscription: subscriptions,
        plan: plans,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(
        and(
          eq(subscriptions.userId, userId),
          eq(subscriptions.status, 'active')
        )
      )
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    return fallbackRows[0] ?? null;
  } catch (error) {
    console.error('resolveUserActiveSubscription failed:', error);
    throw new Error('تعذر جلب حالة الاشتراك الحالية.', { cause: error });
  }
}
