import { motion } from 'motion/react';
import { useId } from 'react';
import { BRAND } from '../../config/brand';

export interface LogoProps {
  variant?: 'full' | 'icon' | 'mono';
  size?: number;
  animated?: boolean;
  locale?: 'ar' | 'en';
  className?: string;
}

export function Logo({
  variant = 'full',
  size = 44,
  animated = false,
  locale,
  className = '',
}: LogoProps) {
  const uid = useId().replace(/:/g, '');
  const isMono = variant === 'mono';
  const showWordmark = variant === 'full';
  const activeLocale =
    locale ??
    (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'ar');
  const isEn = activeLocale === 'en';

  const gradCyanId = `hc-cyan-${uid}`;
  const gradVioletId = `hc-violet-${uid}`;
  const maskAId = `hc-mask-a-${uid}`;
  const maskBId = `hc-mask-b-${uid}`;

  return (
    <div
      className={`inline-flex items-center gap-3 select-none shrink-0 ${className}`}
      aria-label={`${BRAND.nameAr} - ${BRAND.nameEn}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 overflow-visible"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradCyanId} x1="6" y1="8" x2="40" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
          <linearGradient id={gradVioletId} x1="24" y1="16" x2="58" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#D946EF" />
          </linearGradient>

          {/* Negative space cutout "<" on Bubble A */}
          <mask id={maskAId}>
            <rect width="64" height="64" fill="white" />
            <path
              d="M24 22.5L14.5 29L24 35.5"
              stroke="black"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </mask>

          {/* Negative space cutout ">" on Bubble B */}
          <mask id={maskBId}>
            <rect width="64" height="64" fill="white" />
            <path
              d="M40 28.5L49.5 35L40 41.5"
              stroke="black"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </mask>
        </defs>

        {/* Bubble A (Cyan-to-Teal) with "<" cutout */}
        <motion.path
          d="M9 18C9 12.477 13.477 8 19 8H33C38.523 8 43 12.477 43 18V38C43 43.523 38.523 48 33 48H20.5L11.5 55V46.6C9.9 44.8 9 42.5 9 40V18Z"
          fill={isMono ? 'currentColor' : `url(#${gradCyanId})`}
          fillOpacity={isMono ? 0.92 : 1}
          mask={`url(#${maskAId})`}
          initial={animated ? { x: -16, opacity: 0 } : false}
          animate={animated ? { x: 0, opacity: 1 } : undefined}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Bubble B (Violet-to-Magenta) with ">" cutout */}
        <motion.path
          d="M21 26C21 20.477 25.477 16 31 16H45C50.523 16 55 20.477 55 26V46C55 48.5 54.1 50.8 52.5 52.6V60L43.5 54H31C25.477 54 21 49.523 21 44V26Z"
          fill={isMono ? 'currentColor' : `url(#${gradVioletId})`}
          fillOpacity={isMono ? 0.65 : 0.9}
          mask={`url(#${maskBId})`}
          initial={animated ? { x: 16, opacity: 0 } : false}
          animate={animated ? { x: 0, opacity: 1 } : undefined}
          transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
        />

        {/* Overlapping "/" slash completing the </> mark */}
        <motion.path
          d="M36.5 19.5L27.5 44.5"
          stroke={isMono ? 'var(--hc-bg, #0B1020)' : '#FFFFFF'}
          strokeWidth="4.6"
          strokeLinecap="round"
          initial={animated ? { pathLength: 0, opacity: 0 } : false}
          animate={animated ? { pathLength: 1, opacity: 1 } : undefined}
          transition={{ duration: 0.45, delay: 0.42, ease: 'easeOut' }}
        />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-xl sm:text-2xl font-black tracking-tight text-[var(--hc-text)]">
              {isEn ? 'Hekayet' : 'حكاية'}
            </span>
            <span className="text-xl sm:text-2xl font-black tracking-tight hc-gradient-text">
              {isEn ? 'Code' : 'كود'}
            </span>
            <motion.span
              aria-hidden="true"
              className="inline-block w-[3px] h-5 rounded-full bg-[var(--hc-cyan)] align-middle"
              animate={{ opacity: [1, 1, 0, 0] }}
              transition={{
                duration: 1.05,
                repeat: Infinity,
                times: [0, 0.49, 0.5, 1],
              }}
            />
          </div>
          <span
            dir={isEn ? 'rtl' : 'ltr'}
            className="font-mono text-[10px] tracking-[0.12em] text-[var(--hc-muted)] mt-1 whitespace-nowrap"
          >
            {isEn ? BRAND.nameAr : BRAND.nameEn}
          </span>
        </div>
      )}
    </div>
  );
}
