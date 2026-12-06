import type { NextFunction, Request, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { type DbUser, getOrCreateUser } from '../db/users.ts';
import {
  isLocalSessionToken,
  verifySessionToken,
} from '../server/passwordAuth.ts';

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res
      .status(401)
      .json({ error: 'يرجى تسجيل الدخول للوصول إلى هذه الصفحة.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res
      .status(401)
      .json({ error: 'رمز التحقق غير صالح أو مفقود.' });
  }

  if (isLocalSessionToken(token)) {
    const payload = verifySessionToken(token);
    if (!payload) {
      return res
        .status(401)
        .json({ error: 'انتهت جلسة الدخول. يرجى تسجيل الدخول مجدداً.' });
    }

    try {
      const [dbUser] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, payload.sub), eq(users.uid, payload.uid)))
        .limit(1);

      if (!dbUser) {
        return res
          .status(401)
          .json({ error: 'الحساب غير موجود. يرجى تسجيل الدخول مجدداً.' });
      }

      req.dbUser = dbUser;
      return next();
    } catch (error) {
      console.error('Local token DB lookup failed:', error);
      return res
        .status(500)
        .json({ error: 'تعذر التحقق من جلسة الدخول حالياً.' });
    }
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res
        .status(401)
        .json({ error: 'الحساب لا يحتوي على بريد إلكتروني موثق.' });
    }

    const dbUser = await getOrCreateUser({
      uid: decoded.uid,
      email: decoded.email,
      displayName: typeof decoded.name === 'string' ? decoded.name : undefined,
      emailVerified: Boolean(decoded.email_verified),
    });

    req.firebaseUser = decoded;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    return res
      .status(401)
      .json({ error: 'انتهت جلسة الدخول أو تعذر التحقق منها. أعد تسجيل الدخول.' });
  }
}

export function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    return res
      .status(403)
      .json({ error: 'غير مصرح لك بالوصول إلى لوحة إدارة المنصة.' });
  }
  next();
}
