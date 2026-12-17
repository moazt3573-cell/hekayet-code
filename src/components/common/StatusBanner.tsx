import { AnimatePresence, motion } from 'motion/react';
import { WifiOff, AlertCircle, X, ExternalLink } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function StatusBanner() {
  const {
    isOffline,
    syncError,
    authError,
    quotaExceeded,
    quotaUpgradeUrl,
    dismissSyncError,
    settings,
  } = useApp();

  const isEn = settings.locale === 'en';
  const show = Boolean(isOffline || syncError || authError);
  const message =
    authError ||
    syncError ||
    (isEn ? 'You are currently offline — working locally.' : 'أنت غير متصل بالإنترنت حالياً — يتم العمل محلياً.');
  const isOfflineState = isOffline && !authError;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          role="status"
          aria-live="polite"
          className="border-b border-amber-500/25 bg-amber-500/10 text-[var(--hc-text)] px-4 py-2.5"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-2.5">
              {isOfflineState ? (
                <WifiOff className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <span>{message}</span>
              {quotaExceeded && (
                <a
                  href={quotaUpgradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[var(--hc-cyan)] hover:underline whitespace-nowrap"
                >
                  <span>{isEn ? 'Firestore Plan Details' : 'تفاصيل خطة Firestore'}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
            {syncError && (
              <button
                type="button"
                onClick={dismissSyncError}
                aria-label={isEn ? 'Dismiss alert' : 'إغلاق التنبيه'}
                className="p-1 rounded-lg hover:bg-black/10 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
