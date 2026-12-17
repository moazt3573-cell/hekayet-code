import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { KeyRound, Mail, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Logo } from '../brand/Logo';

type AuthTab = 'signin' | 'signup' | 'reset';

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    authBusy,
    authError,
    clearAuthError,
    dict,
    settings,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useApp();

  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    clearAuthError();
    setResetSent(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'signin') {
      await signInWithEmail(email, password);
    } else if (tab === 'signup') {
      await signUpWithEmail(email, password, displayName);
    } else {
      const ok = await sendPasswordReset(email);
      if (ok) setResetSent(true);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-6 shadow-2xl space-y-5 relative"
          >
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setAuthModalOpen(false);
              }}
              aria-label={dict.common.cancel}
              className="absolute top-4 end-4 w-9 h-9 rounded-xl bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2 pt-1">
              <Logo variant="icon" size={38} locale={settings.locale} />
              <h2 id="auth-modal-title" className="text-xl font-black text-[var(--hc-text)]">
                {dict.auth.title}
              </h2>
            <p className="text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed">
              {dict.auth.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={authBusy}
            className="w-full py-3 px-4 rounded-xl bg-white text-slate-900 font-extrabold text-sm border border-slate-200 hover:bg-slate-100 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 shadow-sm"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{dict.auth.googleBtn}</span>
          </button>

          <div className="flex items-center gap-3 text-xs text-[var(--hc-muted)]">
            <span className="h-px flex-1 bg-[var(--hc-border)]" />
            <span>{dict.auth.orDivider}</span>
            <span className="h-px flex-1 bg-[var(--hc-border)]" />
          </div>

          {/* Auth Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold">
            <button
              type="button"
              onClick={() => switchTab('signin')}
              className={`py-2 rounded-lg transition-colors ${
                tab === 'signin'
                  ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              {dict.auth.tabSignIn}
            </button>
            <button
              type="button"
              onClick={() => switchTab('signup')}
              className={`py-2 rounded-lg transition-colors ${
                tab === 'signup'
                  ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              {dict.auth.tabSignUp}
            </button>
            <button
              type="button"
              onClick={() => switchTab('reset')}
              className={`py-2 rounded-lg transition-colors ${
                tab === 'reset'
                  ? 'bg-[var(--hc-surface)] text-[var(--hc-cyan)] shadow-sm'
                  : 'text-[var(--hc-muted)]'
              }`}
            >
              {dict.auth.tabReset}
            </button>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-400"
            >
              {authError}
            </div>
          )}

          {resetSent && (
            <div
              role="status"
              className="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
            >
              {dict.auth.resetSuccess}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            {tab === 'signup' && (
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.auth.nameLabel}
                </span>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[var(--hc-muted)] absolute top-3 start-3" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                  />
                </div>
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-bold text-[var(--hc-muted)]">
                {dict.auth.emailLabel}
              </span>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--hc-muted)] absolute top-3 start-3" />
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                />
              </div>
            </label>

            {tab !== 'reset' && (
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.auth.passwordLabel}
                </span>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--hc-muted)] absolute top-3 start-3" />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                  />
                </div>
              </label>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3 rounded-xl text-sm font-extrabold hc-gradient-bg hover:brightness-105 disabled:opacity-60 transition-all"
            >
              {authBusy
                ? dict.common.loading
                : tab === 'signin'
                ? dict.auth.signInBtn
                : tab === 'signup'
                ? dict.auth.signUpBtn
                : dict.auth.resetBtn}
            </button>
          </form>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
}
