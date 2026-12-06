import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { UserProfile, ViewKey } from '../types/gradora.ts';

interface NavbarProps {
  currentView: ViewKey;
  onNavigate: (view: ViewKey, sectionId?: string) => void;
  user: UserProfile | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
}

export function Navbar({
  currentView,
  onNavigate,
  user,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (view: ViewKey, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8E4] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B4F35]"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#0B4F35" />
            <path
              d="M9 11.5L16 8L23 11.5V18.5C23 21.5 19.8 23.8 16 25C12.2 23.8 9 21.5 9 18.5V11.5Z"
              stroke="white"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M16 13.5V20.5M12.5 17H19.5"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display text-xl font-extrabold tracking-tight text-[#0B110E] whitespace-nowrap shrink-0">
            Gradora
          </span>
        </button>

        {/* Zone 2: Concise Single-Line Nav Links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden items-center gap-6 text-sm font-medium text-[#3A4740] md:flex"
        >
          <button
            type="button"
            onClick={() => go('home')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0B4F35] ${
              currentView === 'home' ? 'font-semibold text-[#0B4F35]' : ''
            }`}
          >
            الرئيسية
          </button>
          <button
            type="button"
            onClick={() => go('home', 'services')}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#0B4F35]"
          >
            الخدمات
          </button>
          <button
            type="button"
            onClick={() => go('plus')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0B4F35] ${
              currentView === 'plus' ? 'font-semibold text-[#0B4F35]' : ''
            }`}
          >
            الباقات
          </button>
          {user && (
            <button
              type="button"
              onClick={() => go('dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0B4F35] ${
                currentView === 'dashboard' || currentView === 'profile'
                  ? 'font-semibold text-[#0B4F35]'
                  : ''
              }`}
            >
              لوحة الطالب
            </button>
          )}
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => go('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#0B4F35] ${
                currentView === 'admin' ? 'font-semibold text-[#0B4F35]' : ''
              }`}
            >
              لوحة الإدارة
            </button>
          )}
        </nav>

        {/* Zone 3: Prominent PLUS Button & Primary Account Action */}
        <div className="hidden items-center gap-3 shrink-0 md:flex">
          <button
            type="button"
            onClick={() => go('plus')}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0B4F35] px-4 py-2 text-xs font-bold tracking-wide text-white transition-colors hover:bg-[#083D28] whitespace-nowrap shrink-0"
          >
            PLUS
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => go('dashboard')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#D4DDD7] bg-white px-4 py-2 text-xs font-semibold text-[#0B110E] transition-colors hover:bg-[#F2F6F4] whitespace-nowrap shrink-0"
            >
              حسابي
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0B110E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E2A24] whitespace-nowrap shrink-0"
            >
              تسجيل الدخول
            </button>
          )}
        </div>

        {/* Mobile Actions */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => go('plus')}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#0B4F35] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            PLUS
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8E4] text-[#0B110E]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E2E8E4] bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => go('home')}
              className="min-h-[44px] rounded-lg px-3 text-right text-sm font-medium text-[#0B110E] hover:bg-[#F2F6F4]"
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => go('home', 'services')}
              className="min-h-[44px] rounded-lg px-3 text-right text-sm font-medium text-[#0B110E] hover:bg-[#F2F6F4]"
            >
              الخدمات
            </button>
            <button
              type="button"
              onClick={() => go('plus')}
              className="min-h-[44px] rounded-lg px-3 text-right text-sm font-medium text-[#0B110E] hover:bg-[#F2F6F4]"
            >
              الباقات والاشتراكات (PLUS)
            </button>
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => go('dashboard')}
                  className="min-h-[44px] rounded-lg px-3 text-right text-sm font-medium text-[#0B4F35] hover:bg-[#F2F6F4]"
                >
                  لوحة الطالب
                </button>
                <button
                  type="button"
                  onClick={() => go('profile')}
                  className="min-h-[44px] rounded-lg px-3 text-right text-sm font-medium text-[#0B110E] hover:bg-[#F2F6F4]"
                >
                  الملف الشخصي
                </button>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => go('admin')}
                    className="min-h-[44px] rounded-lg px-3 text-right text-sm font-semibold text-[#0B4F35] hover:bg-[#F2F6F4]"
                  >
                    لوحة الإدارة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="min-h-[44px] rounded-lg border border-[#E2E8E4] px-3 text-right text-sm font-medium text-[#B91C1C]"
                >
                  تسجيل الخروج
                </button>
              </>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('login');
                  }}
                  className="min-h-[44px] rounded-lg bg-[#0B110E] px-4 text-sm font-semibold text-white"
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('register');
                  }}
                  className="min-h-[44px] rounded-lg border border-[#0B4F35] px-4 text-sm font-semibold text-[#0B4F35]"
                >
                  إنشاء حساب
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
