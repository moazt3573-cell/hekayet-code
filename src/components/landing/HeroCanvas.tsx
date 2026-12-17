import { useEffect, useRef } from 'react';

interface HeroCanvasProps {
  disabled?: boolean;
  isDark?: boolean;
}

const SYMBOLS = ['</>', 'def', 'SELECT', '{ }', '=>', 'print()', 'JOIN', 'async'];

export function HeroCanvas({ disabled = false, isDark = true }: HeroCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (disabled) return;
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lowHardware =
      typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2;
    if (prefersReduced || lowHardware) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = Math.min(window.innerHeight, 760);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 16 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vy: -0.22 - Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.2,
      text: SYMBOLS[i % SYMBOLS.length],
      alpha: isDark ? 0.08 + Math.random() * 0.1 : 0.11 + Math.random() * 0.09,
      alt: i % 2 === 1,
    }));

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = '600 13px "JetBrains Mono", monospace';
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -24) {
          p.y = canvas.height + 24;
          p.x = Math.random() * canvas.width;
        }
        if (isDark) {
          ctx.fillStyle = p.alt
            ? `rgba(139, 92, 246, ${p.alpha})`
            : `rgba(34, 211, 238, ${p.alpha})`;
        } else {
          ctx.fillStyle = p.alt
            ? `rgba(109, 40, 217, ${p.alpha})`
            : `rgba(8, 145, 178, ${p.alpha})`;
        }
        ctx.fillText(p.text, p.x, p.y);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [disabled, isDark]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 -z-10 opacity-80"
    />
  );
}
