import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Share2, X } from 'lucide-react';
import { getRankForXp } from '../../config/brand';

interface ShareProgressModalProps {
  open: boolean;
  onClose: () => void;
  displayName: string;
  totalXp: number;
  streak: number;
  badgesCount: number;
  activeTracksCount: number;
  isEn: boolean;
}

export function ShareProgressModal({
  open,
  onClose,
  displayName,
  totalXp,
  streak,
  badgesCount,
  activeTracksCount,
  isEn,
}: ShareProgressModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rank = getRankForXp(totalXp);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const S = 1080;
    canvas.width = S;
    canvas.height = S;

    const grad = ctx.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, '#0B1020');
    grad.addColorStop(0.5, '#121933');
    grad.addColorStop(1, '#1A2347');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    const glow = ctx.createRadialGradient(540, 260, 40, 540, 260, 460);
    glow.addColorStop(0, 'rgba(34,211,238,0.22)');
    glow.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, S, S);

    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 5;
    ctx.strokeRect(48, 48, S - 96, S - 96);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#22D3EE';
    ctx.font = 'bold 34px "Cairo", sans-serif';
    ctx.fillText('حكاية كود  ·  Hekayet Code', S / 2, 145);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 58px "Cairo", sans-serif';
    ctx.fillText(displayName, S / 2, 265);

    ctx.fillStyle = rank.color;
    ctx.font = 'bold 32px "Cairo", sans-serif';
    ctx.fillText(isEn ? rank.titleEn : `${rank.titleAr} (${rank.titleEn})`, S / 2, 330);

    const cards = [
      { label: isEn ? 'Total XP' : 'مجموع النقاط', val: `${totalXp} XP`, x: 290, y: 520 },
      { label: isEn ? 'Daily Streak' : 'سلسلة التعلم', val: `${streak}d`, x: 790, y: 520 },
      { label: isEn ? 'Badges' : 'الشارات', val: `${badgesCount}`, x: 290, y: 740 },
      { label: isEn ? 'Active Tracks' : 'المسارات', val: `${activeTracksCount}`, x: 790, y: 740 },
    ];

    for (const c of cards) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(c.x - 190, c.y - 85, 380, 170);
      ctx.strokeStyle = 'rgba(34,211,238,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x - 190, c.y - 85, 380, 170);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 24px "Cairo", sans-serif';
      ctx.fillText(c.label, c.x, c.y - 18);

      ctx.fillStyle = '#E8ECFF';
      ctx.font = '900 46px "JetBrains Mono", monospace';
      ctx.fillText(c.val, c.x, c.y + 42);
    }

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 22px "Cairo", sans-serif';
    ctx.fillText(
      isEn
        ? 'Learn coding through stories with Prof. Siraj & Koko'
        : 'اتعلم البرمجة بالحكاية مع الأستاذ سراج وكوكو',
      S / 2,
      955,
    );
  }, [open, displayName, totalXp, streak, badgesCount, activeTracksCount, rank, isEn]);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.href = canvasRef.current.toDataURL('image/png');
    link.download = 'hekayet-code-progress.png';
    link.click();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            className="w-full max-w-md rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[var(--hc-cyan)]" />
                <span>{isEn ? 'Share Progress Card' : 'مشاركة بطاقة التقدم'}</span>
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <canvas ref={canvasRef} className="w-full rounded-xl border border-[var(--hc-border)]" />

            <button
              type="button"
              onClick={handleDownload}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm hover:brightness-105"
            >
              <Download className="w-4 h-4" />
              <span>{isEn ? 'Download PNG Card' : 'تحميل البطاقة كصورة PNG'}</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
