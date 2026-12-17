import { motion } from 'motion/react';
import { Logo } from '../brand/Logo';
import { useApp } from '../../context/AppContext';

export function SplashScreen() {
  const { settings, dict } = useApp();

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--hc-bg)] px-6 overflow-hidden"
      role="status"
      aria-label={dict.brand.loading}
    >
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0.35, scale: 0.85 }}
        animate={{ opacity: 0.75, scale: 1.05 }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
        className="pointer-events-none absolute w-80 h-80 rounded-full blur-3xl opacity-30"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--hc-cyan) 40%, transparent), color-mix(in srgb, var(--hc-violet) 25%, transparent), transparent 70%)',
        }}
      />
      <div className="relative flex flex-col items-center gap-6">
        <Logo variant="full" size={76} animated locale={settings.locale} />
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="text-sm sm:text-base font-semibold text-[var(--hc-muted)]"
        >
          {dict.brand.tagline}
        </motion.p>
      </div>
    </motion.div>
  );
}
