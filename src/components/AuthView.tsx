import { ArrowRight, Eye, EyeOff, KeyRound, Mail, UserCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  requestPasswordReset,
  translateFirebaseError,
} from '../lib/firebase.ts';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  onSuccess: () => void;
  onBackHome: () => void;
}

export function AuthView({
  initialMode,
  onSuccess,
  onBackHome,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [initialMode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني الجامعي أو الشخصي.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        await requestPasswordReset(email);
        setSuccessMsg(
          'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني. تفقد صندوق الوارد أو الرسائل غير المرغوب فيها.'
        );
        return;
      }

      if (password.length < 6) {
        setErrorMsg('كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.');
        return;
      }

      if (mode === 'register') {
        if (fullName.trim().length < 2) {
          setErrorMsg('يرجى إدخال اسمك الكامل.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('كلمتا المرور غير متطابقتين.');
          return;
        }
        await registerWithEmail(email, password, fullName);
        onSuccess();
      } else {
        await loginWithEmail(email, password);
        onSuccess();
      }
    } catch (err) {
      setErrorMsg(translateFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      onSuccess();
    } catch (err) {
      setErrorMsg(translateFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:py-16">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#526058] hover:text-[#0B4F35]"
      >
        <ArrowRight className="h-4 w-4" />
        <span>العودة إلى الرئيسية</span>
      </button>

      <div className="rounded-2xl border border-[#E2E8E4] bg-white p-7 sm:p-9">
        <div className="flex items-center justify-between gap-4 border-b border-[#EDF1EE] pb-5">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B110E]">
              {mode === 'login' && 'تسجيل الدخول إلى Gradora'}
              {mode === 'register' && 'إنشاء حساب طالب جديد'}
              {mode === 'reset' && 'استعادة كلمة المرور'}
            </h1>
            <p className="mt-1 text-sm text-[#5C6B62]">
              {mode === 'login' &&
                'ادخل إلى لوحة الطالب وأدواتك الدراسية وسجل اشتراكك.'}
              {mode === 'register' &&
                'أنشئ حسابك مجاناً وابدأ بتنظيم محاضراتك وأبحاثك.'}
              {mode === 'reset' &&
                'أدخل بريدك المسجل لإرسال رابط إعادة تعيين كلمة المرور.'}
            </p>
          </div>
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECF5F0] text-[#0B4F35] sm:flex">
            {mode === 'reset' ? (
              <KeyRound className="h-5 w-5" />
            ) : (
              <UserCheck className="h-5 w-5" />
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-6 grid grid-cols-3 gap-1 rounded-xl bg-[#F2F6F4] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-[#0B110E] shadow-xs'
                : 'text-[#526058] hover:text-[#0B110E]'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-[#0B110E] shadow-xs'
                : 'text-[#526058] hover:text-[#0B110E]'
            }`}
          >
            حساب جديد
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reset');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
              mode === 'reset'
                ? 'bg-white text-[#0B110E] shadow-xs'
                : 'text-[#526058] hover:text-[#0B110E]'
            }`}
          >
            نسيت كلمة المرور
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-sm text-[#065F46]"
          >
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-fullname"
                className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
              >
                الاسم الكامل
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: أحمد علي محمد"
                className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-sm text-[#0B110E] placeholder:text-[#8A9890] focus:border-[#0B4F35] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
            >
              البريد الإلكتروني
            </label>
            <input
              id="auth-email"
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu.ly"
              className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left text-sm text-[#0B110E] placeholder:text-[#8A9890] focus:border-[#0B4F35] focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                >
                  كلمة المرور (6 أحرف على الأقل)
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white pr-3.5 pl-10 text-left text-sm text-[#0B110E] placeholder:text-[#8A9890] focus:border-[#0B4F35] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute top-1/2 left-2.5 -translate-y-1/2 text-[#5C6B62] hover:text-[#0B110E]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-[#2A352F]"
                  >
                    تأكيد كلمة المرور
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[44px] w-full rounded-lg border border-[#D4DDD7] bg-white px-3.5 text-left text-sm text-[#0B110E] placeholder:text-[#8A9890] focus:border-[#0B4F35] focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-[#0B4F35] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#083D28] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? 'جاري المعالجة...'
              : mode === 'login'
                ? 'تسجيل الدخول'
                : mode === 'register'
                  ? 'إنشاء الحساب'
                  : 'إرسال رابط الاستعادة'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E2E8E4]" />
          <span className="text-xs font-medium text-[#5C6B62]">أو</span>
          <div className="h-px flex-1 bg-[#E2E8E4]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-[#D4DDD7] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B110E] transition-colors hover:bg-[#F2F6F4] disabled:opacity-60"
        >
          <Mail className="h-4 w-4 text-[#0B4F35]" />
          <span>المتابعة السريعة عبر حساب Google</span>
        </button>
      </div>
    </section>
  );
}
