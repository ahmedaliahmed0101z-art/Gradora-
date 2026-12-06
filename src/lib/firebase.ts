import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { setMemoryAuthToken } from './authSession.ts';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export async function loginWithGoogle() {
  setMemoryAuthToken(null);
  return signInWithPopup(auth, googleAuthProvider);
}

export async function registerWithEmail(
  email: string,
  password: string,
  fullName: string
) {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.token !== 'string') {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'تعذر إنشاء الحساب بالبريد الإلكتروني.'
    );
  }
  await signOut(auth).catch(() => {});
  setMemoryAuthToken(data.token);
  return data;
}

export async function loginWithEmail(email: string, password: string) {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email.trim(),
      password,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data?.token !== 'string') {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'تعذر تسجيل الدخول بالبريد الإلكتروني وكلمة المرور.'
    );
  }
  await signOut(auth).catch(() => {});
  setMemoryAuthToken(data.token);
  return data;
}

export async function requestPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function logoutAccount() {
  setMemoryAuthToken(null);
  return signOut(auth);
}

export function translateFirebaseError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو استعادة كلمة المرور.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً. يجب أن تكون 6 أحرف على الأقل.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'auth/too-many-requests':
      return 'تم تنفيذ محاولات كثيرة. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    case 'auth/operation-not-allowed':
      return 'استعادة كلمة المرور عبر البريد التلقائي تتطلب تفعيل مزود البريد في Firebase، أو يمكنك تسجيل الدخول بحسابك وتغيير كلمة المرور من الصفحة الشخصية، أو التواصل مع إدارة المنصة.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'حدث خطأ أثناء المصادقة. يرجى المحاولة مجدداً.';
  }
}
