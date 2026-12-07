import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  Film,
  LayoutDashboard,
  Menu,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAppStore } from '../stores/useAppStore';
import { DisclaimerBanner } from '../components/ui/DisclaimerBanner';
import {
  BotanicalCorner,
  LotusPilatesLogo,
  WellnessStudioStrip,
} from '../components/ui/WellnessMotifs';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t, settings, toggleDarkMode, setLanguage, activeRater, toasts, dismissToast } =
    useAppStore();

  const navItems = [
    { to: '/', label: t.nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/participants', label: t.nav.participants, icon: Users },
    { to: '/sessions', label: t.nav.sessions, icon: Video },
    { to: '/analysis', label: t.nav.analysis, icon: Film },
    { to: '/scoring', label: t.nav.scoring, icon: ClipboardCheck },
    { to: '/corrections', label: t.nav.corrections, icon: Sparkles },
    { to: '/statistics', label: t.nav.statistics, icon: BarChart3 },
    { to: '/live', label: t.nav.live, icon: Activity },
    { to: '/reports', label: t.nav.reports, icon: FileText },
    { to: '/settings', label: t.nav.settings, icon: Settings },
    { to: '/about', label: t.nav.about, icon: BookOpen },
  ];

  const renderLinks = () => (
    <nav className="relative flex-1 space-y-1 px-3 py-4" aria-label="Navigasi Utama">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-sage-500 to-brand-500 text-white shadow-sm shadow-sage-200 dark:shadow-none'
                  : 'text-slate-700 hover:bg-blush-50 hover:text-blush-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print relative hidden w-64 shrink-0 flex-col overflow-hidden border-r border-blush-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 lg:flex">
        <BotanicalCorner
          position="bottom-left"
          className="absolute -bottom-4 -left-4 h-28 w-40 opacity-40"
        />
        <div className="border-b border-blush-100 bg-gradient-to-br from-blush-50/70 via-white to-sage-50/70 px-5 py-4 dark:border-slate-800 dark:from-slate-900 dark:to-slate-900">
          <div className="flex items-center gap-3">
            <LotusPilatesLogo className="h-10 w-10 shrink-0" />
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900 dark:text-slate-100">
                {t.app.title}
              </p>
              <p className="text-xs font-medium text-blush-700 dark:text-blush-300">
                {t.app.subtitle}
              </p>
            </div>
          </div>
        </div>
        {renderLinks()}
        <div className="relative border-t border-blush-100 bg-sage-50/50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <p>
            Penilai aktif:{' '}
            <strong className="text-sage-800 dark:text-sage-300">
              {activeRater ? `${activeRater.code} (${activeRater.name ?? 'Penilai'})` : 'R1'}
            </strong>
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-72 flex-col bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-blush-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <LotusPilatesLogo className="h-8 w-8" />
                <span className="text-sm font-bold">{t.app.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-blush-50 dark:hover:bg-slate-800"
                aria-label={t.common.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderLinks()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-blush-200/70 bg-white/85 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-blush-50 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-xs font-medium text-sage-700 dark:text-sage-300">
                {t.app.researchTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(settings.language === 'id' ? 'en' : 'id')}
              className="rounded-xl border border-blush-200 bg-blush-50/70 px-2.5 py-1.5 text-xs font-semibold text-blush-800 hover:bg-blush-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title={t.common.language}
            >
              {settings.language === 'id' ? 'ID' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl border border-sage-200 bg-sage-50/70 p-1.5 text-sage-800 hover:bg-sage-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              aria-label={settings.darkMode ? t.common.lightMode : t.common.darkMode}
              title={settings.darkMode ? t.common.lightMode : t.common.darkMode}
            >
              {settings.darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-4 sm:p-6">
          <WellnessStudioStrip />
          <DisclaimerBanner />
          {children}
        </main>
      </div>

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
                toast.type === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100'
                  : toast.type === 'success'
                    ? 'border-sage-300 bg-sage-50 text-sage-900 dark:border-sage-800 dark:bg-sage-950 dark:text-sage-100'
                    : toast.type === 'warning'
                      ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100'
                      : 'border-blush-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-xs opacity-70 hover:opacity-100"
                aria-label={t.common.close}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
