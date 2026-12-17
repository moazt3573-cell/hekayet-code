import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Smartphone, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { settings } = useApp();
  const isEn = settings.locale === 'en';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
          compact
            ? 'px-2.5 py-1.5 border border-[var(--hc-border)] text-xs text-[var(--hc-cyan)] hover:bg-[var(--hc-surface-2)]'
            : 'px-4 py-2 hc-gradient-bg text-xs sm:text-sm hover:brightness-105'
        }`}
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{isEn ? 'Install App' : 'تثبيت التطبيق'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-cyan)] hover:bg-[var(--hc-surface-2)] whitespace-nowrap"
        >
          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? 'Install on iOS' : 'تثبيت على iOS'}</span>
        </button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
              onClick={() => setShowIOSGuide(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.18 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[var(--hc-text)]">
                    {isEn ? 'Install on iPhone / iPad' : 'تثبيت التطبيق على iPhone / iPad'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label={isEn ? 'Close' : 'إغلاق'}
                    className="text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <ol className="space-y-2 text-xs sm:text-sm text-[var(--hc-muted)] list-decimal list-inside">
                  <li>
                    {isEn
                      ? 'Tap the Share button in the Safari toolbar.'
                      : 'اضغط على زر المشاركة (Share) في شريط Safari.'}
                  </li>
                  <li>
                    {isEn
                      ? 'Scroll down and tap "Add to Home Screen".'
                      : 'مرر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'}
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)]"
                >
                  {isEn ? 'Got it' : 'حسناً'}
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
}
