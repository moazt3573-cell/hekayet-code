import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, MailCheck, RefreshCw, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CharacterAvatar } from '../brand/CharacterAvatar';

export function VerifyEmailGate() {
  const {
    user,
    isEmailVerified,
    dict,
    authBusy,
    authError,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useApp();

  const [resent, setResent] = useState(false);
  const [notVerifiedMsg, setNotVerifiedMsg] = useState(false);

  const visible = Boolean(user && !isEmailVerified);

  const handleResend = async () => {
    setNotVerifiedMsg(false);
    const ok = await resendVerificationEmail();
    if (ok) setResent(true);
  };

  const handleCheck = async () => {
    setNotVerifiedMsg(false);
    const verified = await refreshVerificationStatus();
    if (!verified) {
      setNotVerifiedMsg(true);
    }
  };

  return (
    <AnimatePresence>
      {visible && user && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--hc-bg)]/95 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-md w-full rounded-2xl p-7 bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-gradient-border text-center space-y-5 shadow-2xl"
          >
            <div className="flex justify-center">
              <CharacterAvatar who="teacher" mood="happy" size={76} />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-cyan-500/15 text-[var(--hc-cyan)] mx-auto">
                <MailCheck className="w-5 h-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
                {dict.auth.verifyTitle}
              </h1>
              <p className="text-sm text-[var(--hc-muted)] leading-relaxed">
                {dict.auth.verifyBody}
              </p>
              {user.email && (
                <p dir="ltr" className="text-xs font-mono text-[var(--hc-cyan)]">
                  {user.email}
                </p>
              )}
            </div>

            {authError && (
              <div className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-400">
                {authError}
              </div>
            )}

            {resent && (
              <div className="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {dict.auth.resentSuccess}
              </div>
            )}

            {notVerifiedMsg && (
              <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 text-xs font-semibold text-amber-700 dark:text-amber-400">
                {dict.auth.notVerifiedYet}
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => void handleCheck()}
                disabled={authBusy}
                className="w-full py-3 rounded-xl text-sm font-extrabold hc-gradient-bg hover:brightness-105 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${authBusy ? 'animate-spin' : ''}`} />
                <span>{dict.auth.checkVerifiedBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={authBusy}
                className="w-full py-2.5 rounded-xl text-xs font-bold bg-[var(--hc-surface-2)] text-[var(--hc-text)] hover:brightness-110 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{dict.auth.resendBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                className="w-full py-2 rounded-xl text-xs font-semibold text-[var(--hc-muted)] hover:text-rose-700 dark:hover:text-rose-400 flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{dict.auth.logout}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
