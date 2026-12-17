import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Globe,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { Logo } from '../brand/Logo';
import { useApp } from '../../context/AppContext';
import { CommandPalette } from '../common/CommandPalette';
import { PWAInstallButton } from '../common/PWAInstallButton';

export function TopNav() {
  const {
    user,
    progress,
    settings,
    dict,
    nudges,
    isOffline,
    isTeacherOrAdmin,
    isAdmin,
    toggleLocale,
    toggleTheme,
    setAuthModalOpen,
    authBusy,
    saveProgress,
    markNudgeRead,
  } = useApp();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const isEn = settings.locale === 'en';
  const isDark = settings.theme === 'dark';
  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setNotifOpen(false);
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notifications = progress?.notifications || [];
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const unreadNudges = nudges.filter((n) => !n.read).length;
  const totalUnread = unreadNotifs + unreadNudges;

  const markAllRead = () => {
    if (progress) {
      saveProgress(
        (prev) => ({
          ...prev,
          notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
        }),
        false,
      );
    }
    nudges.filter((n) => !n.read).forEach((n) => void markNudgeRead(n.id));
  };

  const primaryLinks = user
    ? [
        { to: '/dashboard', label: dict.nav.dashboard },
        { to: '/my-course', label: dict.nav.myCourse },
        { to: '/assignments', label: dict.nav.assignments },
        { to: '/mistakes', label: dict.nav.mistakes },
        { to: '/tracks', label: dict.nav.learn },
        { to: '/icpc', label: dict.nav.icpc },
        { to: '/resources', label: dict.nav.resources },
      ]
    : [
        { to: '/#how-it-works', label: dict.nav.howItWorks },
        { to: '/tracks', label: dict.nav.learn },
        { to: '/arena', label: dict.nav.arena },
        { to: '/playground', label: dict.nav.playground },
        { to: '/icpc', label: dict.nav.icpc },
        { to: '/resources', label: dict.nav.resources },
        { to: '/leaderboard', label: dict.nav.leaderboard },
      ];

  const moreLinks = [
    ...(user
      ? [
          { to: '/arena', label: dict.nav.arena },
          { to: '/playground', label: dict.nav.playground },
          { to: '/review', label: dict.nav.review },
          { to: '/leaderboard', label: dict.nav.leaderboard },
          { to: '/join', label: dict.nav.joinClass },
          {
            to: isTeacherOrAdmin ? '/teach' : '/teacher-apply',
            label: isTeacherOrAdmin ? dict.nav.teach : dict.nav.teacherApply,
          },
          ...(isAdmin ? [{ to: '/admin', label: dict.nav.admin }] : []),
        ]
      : [{ to: '/review', label: dict.nav.review }]),
    { to: '/privacy', label: dict.nav.privacy },
  ];

  const mobileLinks = [
    ...primaryLinks,
    ...moreLinks,
    ...(user ? [{ to: '/profile', label: dict.nav.profile }] : []),
    { to: '/settings', label: dict.nav.settings },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--hc-border)] hc-glass">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Brand lockup */}
          <Link
            to={user ? '/dashboard' : '/'}
            className="whitespace-nowrap shrink-0 rounded-xl focus-visible:outline-[var(--hc-cyan)]"
            aria-label={dict.brand.name}
          >
            <Logo variant="full" size={34} locale={settings.locale} />
          </Link>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            className="hidden lg:flex items-center gap-0.5 text-xs xl:text-sm font-semibold text-[var(--hc-muted)]"
            aria-label={isEn ? 'Main navigation' : 'التنقل الرئيسي'}
          >
            {primaryLinks.map((item) =>
              item.to.startsWith('/#') ? (
                <a
                  key={item.to}
                  href={item.to}
                  className="px-2.5 py-1.5 rounded-xl hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]/70 transition-colors whitespace-nowrap shrink-0"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative px-2.5 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                    isActive(item.to)
                      ? 'text-[var(--hc-cyan)] font-bold'
                      : 'hover:text-[var(--hc-text)]'
                  }`}
                >
                  {isActive(item.to) && (
                    <motion.span
                      layoutId="hc-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] -z-10"
                    />
                  )}
                  {item.label}
                </Link>
              ),
            )}

            {/* Compact More Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]/70 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{isEn ? 'More' : 'المزيد'}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    onMouseLeave={() => setMoreOpen(false)}
                    className="absolute start-0 mt-2 w-48 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-2xl p-1.5 space-y-0.5 z-50"
                  >
                    {moreLinks.map((m) => (
                      <Link
                        key={m.to}
                        to={m.to}
                        onClick={() => setMoreOpen(false)}
                        className={`block px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                          isActive(m.to)
                            ? 'bg-cyan-500/12 text-[var(--hc-cyan)]'
                            : 'text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
                        }`}
                      >
                        {m.label}
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          {/* Zone 3: Quick jump, sync badge, notifications, PWA install, theme & locale toggles, primary CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isOffline && (
              <span
                title={isEn ? 'Offline cache active' : 'وضع عدم الاتصال'}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold whitespace-nowrap"
              >
                <WifiOff className="w-3 h-3" />
                <span>{isEn ? 'Offline' : 'محلي'}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label={dict.nav.openCommand}
              title="Ctrl+K"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--hc-border)] text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline font-mono text-[10px]">Ctrl+K</span>
            </button>

            <PWAInstallButton compact />

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label={isEn ? 'Notifications' : 'الإشعارات'}
                  className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors"
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  {totalUnread > 0 && (
                    <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)] text-[10px] font-black flex items-center justify-center tabular-nums">
                      {totalUnread}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute end-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-2xl p-3 space-y-2 z-50"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-[var(--hc-border)]">
                        <span className="text-xs font-extrabold text-[var(--hc-text)]">
                          {isEn ? 'Notifications' : 'الإشعارات'}
                        </span>
                        {totalUnread > 0 && (
                          <button
                            type="button"
                            onClick={markAllRead}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--hc-cyan)] hover:underline"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Mark all read' : 'قراءة الكل'}</span>
                          </button>
                        )}
                      </div>
                      <div className="max-h-64 overflow-y-auto space-y-2">
                        {nudges.map((ndg) => (
                          <button
                            key={ndg.id}
                            type="button"
                            onClick={() => void markNudgeRead(ndg.id)}
                            className={`w-full text-start rounded-xl p-2.5 text-xs space-y-0.5 ${
                              ndg.read
                                ? 'bg-[var(--hc-surface-2)]/40 text-[var(--hc-muted)]'
                                : 'bg-amber-500/12 border border-amber-500/30 text-[var(--hc-text)]'
                            }`}
                          >
                            <p className="text-[10px] font-extrabold text-amber-600 dark:text-amber-300">
                              {ndg.teacherName} · {ndg.className}
                            </p>
                            <p className="font-bold">{ndg.title}</p>
                            <p className="text-[11px] opacity-90">{ndg.body}</p>
                          </button>
                        ))}
                        {notifications.length === 0 && nudges.length === 0 ? (
                          <p className="text-xs text-[var(--hc-muted)] py-3 text-center">
                            {isEn ? 'No notifications yet.' : 'لا توجد إشعارات حالياً.'}
                          </p>
                        ) : (
                          [...notifications].reverse().map((n) => (
                            <div
                              key={n.id}
                              className={`rounded-xl p-2.5 text-xs space-y-0.5 ${
                                n.read
                                  ? 'bg-[var(--hc-surface-2)]/40 text-[var(--hc-muted)]'
                                  : 'bg-cyan-500/10 border border-cyan-500/25 text-[var(--hc-text)]'
                              }`}
                            >
                              <p className="font-bold">{n.title}</p>
                              <p className="text-[11px] opacity-90">{n.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {user && (
              <Link
                to="/profile"
                aria-label={dict.nav.profile}
                title={dict.nav.profile}
                className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors ${
                  isActive('/profile')
                    ? 'border-[var(--hc-cyan)] text-[var(--hc-cyan)] bg-cyan-500/10'
                    : 'border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </Link>
            )}

            <Link
              to="/settings"
              aria-label={dict.nav.settings}
              title={dict.nav.settings}
              className={`hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors ${
                isActive('/settings')
                  ? 'border-[var(--hc-cyan)] text-[var(--hc-cyan)] bg-cyan-500/10'
                  : 'border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
              }`}
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </Link>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={toggleTheme}
              aria-label={
                isDark
                  ? isEn
                    ? 'Switch to light mode'
                    : 'التبديل إلى الوضع النهاري'
                  : isEn
                    ? 'Switch to dark mode'
                    : 'التبديل إلى الوضع الليلي'
              }
              title={isDark ? dict.nav.themeLight : dict.nav.themeDark}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={isDark ? 'sun' : 'moon'}
                  initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-flex"
                >
                  {isDark ? (
                    <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  )}
                </motion.span>
              </AnimatePresence>
            </motion.button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={isEn ? 'Switch language to Arabic' : 'تغيير اللغة إلى الإنجليزية'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{settings.locale === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {user ? (
              <Link
                to="/map"
                className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-xl text-xs font-bold hc-gradient-bg shadow-sm hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                {dict.nav.continueLearning}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                disabled={authBusy}
                className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-xl text-xs font-bold hc-gradient-bg shadow-sm hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {dict.nav.signIn}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[var(--hc-border)] text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)] transition-colors"
              aria-label={
                mobileMenuOpen
                  ? isEn
                    ? 'Close menu'
                    : 'إغلاق القائمة'
                  : isEn
                    ? 'Open menu'
                    : 'فتح القائمة'
              }
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="lg:hidden overflow-hidden border-t border-[var(--hc-border)] bg-[var(--hc-surface)]"
            >
              <div className="px-4 py-4 grid grid-cols-2 gap-2">
                {mobileLinks.map((item) =>
                  item.to.startsWith('/#') ? (
                    <a
                      key={item.to}
                      href={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className="px-3 py-2.5 rounded-xl text-xs font-semibold text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                        isActive(item.to)
                          ? 'bg-[var(--hc-surface-2)] text-[var(--hc-cyan)] font-bold'
                          : 'text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ),
                )}
                <div className="col-span-2 pt-2">
                  {user ? (
                    <Link
                      to="/map"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block w-full text-center px-4 py-3 rounded-xl text-sm font-bold hc-gradient-bg"
                    >
                      {dict.nav.continueLearning}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setAuthModalOpen(true);
                      }}
                      disabled={authBusy}
                      className="w-full px-4 py-3 rounded-xl text-sm font-bold hc-gradient-bg"
                    >
                      {dict.nav.signIn}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </>
  );
}
