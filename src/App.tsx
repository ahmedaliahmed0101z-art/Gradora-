import { onAuthStateChanged } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthView } from './components/AuthView.tsx';
import { HomePage } from './components/HomePage.tsx';
import { Navbar } from './components/Navbar.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { SubscriptionsView } from './components/SubscriptionsView.tsx';
import { apiFetch } from './lib/api.ts';
import { hasMemoryAuthToken } from './lib/authSession.ts';
import { auth, logoutAccount } from './lib/firebase.ts';
import type {
  BankSettings,
  MePayload,
  Plan,
  ViewKey,
} from './types/gradora.ts';

export default function App() {
  const [view, setView] = useState<ViewKey>('home');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [checkoutPlanSlug, setCheckoutPlanSlug] = useState<string>('plus');

  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [bankSettings, setBankSettings] = useState<BankSettings | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [me, setMe] = useState<MePayload | null>(null);
  const [meLoading, setMeLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [plansRes, bankRes] = await Promise.all([
        apiFetch<{ plans: Plan[] }>('/api/plans'),
        apiFetch<BankSettings>('/api/settings/bank'),
      ]);
      setPlans(plansRes.plans);
      setBankSettings(bankRes);
    } catch (err) {
      console.error('Failed loading public data:', err);
    } finally {
      setPlansLoading(false);
    }
  }, []);

  const loadMe = useCallback(async () => {
    if (!auth.currentUser && !hasMemoryAuthToken()) {
      setMe(null);
      return;
    }
    setMeLoading(true);
    setGlobalError(null);
    try {
      const data = await apiFetch<MePayload>('/api/me', { requireAuth: true });
      setMe(data);
    } catch (err) {
      console.error('Failed loading profile:', err);
      setGlobalError(
        err instanceof Error ? err.message : 'تعذر تحميل بيانات الحساب.'
      );
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setAuthReady(true);
      if (firebaseUser) {
        void loadMe();
      } else if (!hasMemoryAuthToken()) {
        setMe(null);
        setView((prev) =>
          prev === 'dashboard' || prev === 'profile' || prev === 'admin'
            ? 'home'
            : prev
        );
      }
    });
    return () => unsubscribe();
  }, [loadMe]);

  const handleNavigate = (nextView: ViewKey, sectionId?: string) => {
    setView(nextView);
    if (nextView === 'home' && sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({
          behavior: 'smooth',
        });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenAuth = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectPlanForCheckout = (planSlug: string) => {
    setCheckoutPlanSlug(planSlug);
    setView('plus');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    await logoutAccount();
    setMe(null);
    setView('home');
  };

  const user = me?.user ?? null;

  return (
    <div className="min-h-screen bg-[#F7F9F8] text-[#0B110E]">
      <Navbar
        currentView={view}
        onNavigate={handleNavigate}
        user={user}
        onOpenAuth={handleOpenAuth}
        onLogout={() => void handleLogout()}
      />

      {globalError && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
            {globalError}
          </div>
        </div>
      )}

      <main>
        {view === 'home' && (
          <HomePage
            plans={plans}
            plansLoading={plansLoading}
            user={user}
            onNavigate={handleNavigate}
            onOpenAuth={handleOpenAuth}
            onSelectPlanForCheckout={handleSelectPlanForCheckout}
          />
        )}

        {view === 'auth' && (
          <AuthView
            initialMode={authMode}
            onSuccess={() => {
              void loadMe();
              setView('dashboard');
            }}
            onBackHome={() => setView('home')}
          />
        )}

        {view === 'plus' && (
          <SubscriptionsView
            plans={plans}
            bankSettings={bankSettings}
            user={user}
            currentPlanSlug={me?.activeSubscription?.plan.slug}
            initialPlanSlug={checkoutPlanSlug}
            onOpenAuth={handleOpenAuth}
            onRefreshMe={loadMe}
            onNavigate={handleNavigate}
          />
        )}

        {(view === 'dashboard' || view === 'profile') && (
          <>
            {!authReady || meLoading ? (
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="h-52 animate-pulse rounded-2xl border border-[#E2E8E4] bg-white" />
              </div>
            ) : me ? (
              <StudentDashboard
                me={me}
                initialTab={view === 'profile' ? 'profile' : 'tools'}
                onRefreshMe={loadMe}
                onNavigate={handleNavigate}
                onLogout={() => void handleLogout()}
              />
            ) : (
              <AuthView
                initialMode="login"
                onSuccess={() => {
                  void loadMe();
                  setView('dashboard');
                }}
                onBackHome={() => setView('home')}
              />
            )}
          </>
        )}

        {view === 'admin' && (
          <>
            {!authReady || meLoading ? (
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="h-52 animate-pulse rounded-2xl border border-[#E2E8E4] bg-white" />
              </div>
            ) : me?.user.role === 'admin' ? (
              <AdminDashboard
                plans={plans}
                bankSettings={bankSettings}
                onRefreshPublicData={loadPublicData}
                onRefreshMe={loadMe}
              />
            ) : (
              <div className="mx-auto max-w-xl px-4 py-16 text-center">
                <div className="rounded-2xl border border-[#E2E8E4] bg-white p-8">
                  <h1 className="font-display text-xl font-bold text-[#0B110E]">
                    غير مصرح بالوصول
                  </h1>
                  <p className="mt-2 text-sm text-[#526058]">
                    هذه الصفحة مخصصة لمدير المنصة فقط ويتم التحقق من الصلاحيات
                    عبر الخادم.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('home')}
                    className="mt-6 min-h-[42px] rounded-lg bg-[#0B4F35] px-5 py-2 text-xs font-bold text-white"
                  >
                    العودة إلى الرئيسية
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
