import { getMemoryAuthToken } from './authSession.ts';
import { auth } from './firebase.ts';

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { requireAuth?: boolean } = {}
): Promise<T> {
  const { requireAuth = false, headers, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };

  const currentUser = auth.currentUser;
  const memoryAuthToken = getMemoryAuthToken();
  if (currentUser) {
    const token = await currentUser.getIdToken();
    finalHeaders.Authorization = `Bearer ${token}`;
  } else if (memoryAuthToken) {
    finalHeaders.Authorization = `Bearer ${memoryAuthToken}`;
  } else if (requireAuth) {
    throw new Error('يرجى تسجيل الدخول أولاً.');
  }

  const response = await fetch(url, {
    ...rest,
    headers: finalHeaders,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'تعذر إتمام الطلب. يرجى المحاولة مرة أخرى.'
    );
  }

  return data as T;
}

export function formatArabicDate(iso: string | null | undefined): string {
  if (!iso) return 'غير محدد';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'غير محدد';
  return new Intl.DateTimeFormat('ar-LY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
