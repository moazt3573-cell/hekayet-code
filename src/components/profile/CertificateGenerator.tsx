import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Download, Lock, Sparkles } from 'lucide-react';
import { LanguageId } from '../../types/user';

interface CertificateGeneratorProps {
  uid: string;
  displayName: string;
  langId: LanguageId;
  langNameAr: string;
  langNameEn: string;
  completedLessonsCount: number;
  passedTestsCount: number;
  solvedArenaCount: number;
  isEn: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CertificateGenerator({
  uid,
  displayName,
  langId,
  langNameAr,
  langNameEn,
  completedLessonsCount,
  passedTestsCount,
  solvedArenaCount,
  isEn,
}: CertificateGeneratorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const eligible = passedTestsCount >= 1 || completedLessonsCount >= 3 || solvedArenaCount >= 5;
  const verificationId = `HC-${langId.toUpperCase()}-${uid.slice(0, 6).toUpperCase()}`;
  const issueDate = new Date().toLocaleDateString(isEn ? 'en-US' : 'ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const renderCertificate = useCallback(
    (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = 1200;
      const H = 850;
      canvas.width = W;
      canvas.height = H;

      // Background
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, '#0B1020');
      bgGrad.addColorStop(0.55, '#121933');
      bgGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle glow orbs
      const cyanOrb = ctx.createRadialGradient(220, 180, 20, 220, 180, 320);
      cyanOrb.addColorStop(0, 'rgba(34,211,238,0.16)');
      cyanOrb.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = cyanOrb;
      ctx.fillRect(0, 0, W, H);

      const violetOrb = ctx.createRadialGradient(980, 680, 20, 980, 680, 340);
      violetOrb.addColorStop(0, 'rgba(139,92,246,0.18)');
      violetOrb.addColorStop(1, 'rgba(139,92,246,0)');
      ctx.fillStyle = violetOrb;
      ctx.fillRect(0, 0, W, H);

      // Outer gradient border
      const frameGrad = ctx.createLinearGradient(40, 40, W - 40, H - 40);
      frameGrad.addColorStop(0, '#22D3EE');
      frameGrad.addColorStop(0.5, '#8B5CF6');
      frameGrad.addColorStop(1, '#D946EF');
      ctx.strokeStyle = frameGrad;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 28);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(232,236,255,0.12)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, 54, 54, W - 108, H - 108, 20);
      ctx.stroke();

      // Brand Emblem (</> inside interlocking speech mark style)
      ctx.save();
      ctx.translate(W / 2 - 48, 96);
      // Cyan bubble
      ctx.fillStyle = '#22D3EE';
      drawRoundedRect(ctx, 0, 10, 52, 42, 12);
      ctx.fill();
      // Violet bubble
      ctx.fillStyle = 'rgba(139,92,246,0.92)';
      drawRoundedRect(ctx, 42, 0, 52, 42, 12);
      ctx.fill();
      // </> cut-out glyph
      ctx.fillStyle = '#0B1020';
      ctx.font = 'bold 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('</>', 48, 26);
      ctx.restore();

      // Platform Wordmark
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E8ECFF';
      ctx.font = 'bold 30px "Cairo", sans-serif';
      ctx.fillText('حكاية كود  ·  Hekayet Code', W / 2, 195);

      // Certificate Heading
      ctx.fillStyle = '#22D3EE';
      ctx.font = 'bold 22px "Cairo", sans-serif';
      ctx.fillText(
        isEn ? 'CERTIFICATE OF ACHIEVEMENT' : 'شهادة إتمام وإنجاز برمجي',
        W / 2,
        245,
      );

      // Presented to
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 20px "Cairo", sans-serif';
      ctx.fillText(isEn ? 'Proudly presented to' : 'تُمنح هذه الشهادة بفخر إلى', W / 2, 315);

      // Student Name
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 54px "Cairo", sans-serif';
      ctx.fillText(displayName, W / 2, 390);

      // Divider under name
      ctx.strokeStyle = 'rgba(34,211,238,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 220, 425);
      ctx.lineTo(W / 2 + 220, 425);
      ctx.stroke();

      // Achievement summary
      ctx.fillStyle = '#E8ECFF';
      ctx.font = '700 26px "Cairo", sans-serif';
      const trackLine = isEn
        ? `For mastering foundational & hands-on skills in ${langNameEn}`
        : `لإتقان المهارات العملية والتطبيقية في مسار ${langNameAr}`;
      ctx.fillText(trackLine, W / 2, 495);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 20px "Cairo", sans-serif';
      const statsLine = isEn
        ? `${completedLessonsCount} Lessons Completed  ·  ${passedTestsCount} Level Tests Passed  ·  ${solvedArenaCount} Arena Tickets`
        : `${completedLessonsCount} دروس مكتملة  ·  ${passedTestsCount} اختبارات مستوى مجتازة  ·  ${solvedArenaCount} تذاكر ساحة`;
      ctx.fillText(statsLine, W / 2, 550);

      // Footer metadata row
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 17px "Cairo", sans-serif';
      ctx.fillText(isEn ? 'Issued On' : 'تاريخ الإصدار', 120, 690);
      ctx.fillStyle = '#E8ECFF';
      ctx.font = 'bold 20px "Cairo", sans-serif';
      ctx.fillText(issueDate, 120, 725);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#22D3EE';
      ctx.font = 'bold 20px "Cairo", sans-serif';
      ctx.fillText(isEn ? 'Prof. Siraj & Koko' : 'الأستاذ سراج & كوكو', W / 2, 705);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 15px "JetBrains Mono", monospace';
      ctx.fillText('Hekayet Code Interactive Academy', W / 2, 735);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 17px "Cairo", sans-serif';
      ctx.fillText(isEn ? 'Verification ID' : 'رمز التحقق', W - 120, 690);
      ctx.fillStyle = '#E8ECFF';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.fillText(verificationId, W - 120, 725);
    },
    [
      displayName,
      langNameAr,
      langNameEn,
      completedLessonsCount,
      passedTestsCount,
      solvedArenaCount,
      isEn,
      issueDate,
      verificationId,
    ],
  );

  useEffect(() => {
    if (previewOpen && canvasRef.current && eligible) {
      renderCertificate(canvasRef.current);
    }
  }, [previewOpen, eligible, renderCertificate]);

  const handleDownload = () => {
    const canvas = canvasRef.current || document.createElement('canvas');
    renderCertificate(canvas);
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `hekayet-code-${langId}-certificate.png`;
    a.click();
  };

  return (
    <div className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              eligible
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)]'
            }`}
          >
            {eligible ? <Award className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[var(--hc-text)]">
              {isEn ? `${langNameEn} Certificate` : `شهادة مسار ${langNameAr}`}
            </h3>
            <p className="text-xs text-[var(--hc-muted)]">
              {eligible
                ? isEn
                  ? `Verification ID: ${verificationId}`
                  : `رمز التحقق: ${verificationId}`
                : isEn
                ? 'Pass 1 level test or complete 3 lessons in this track to unlock.'
                : 'اجتز اختبار مستوى أو أكمل 3 دروس في هذا المسار لفتح الشهادة.'}
            </p>
          </div>
        </div>

        {eligible && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:text-[var(--hc-cyan)]"
            >
              {previewOpen
                ? isEn
                  ? 'Hide Preview'
                  : 'إخفاء المعاينة'
                : isEn
                ? 'Preview'
                : 'معاينة'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hc-gradient-bg text-xs font-extrabold hover:brightness-105"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Download PNG' : 'تحميل PNG'}</span>
            </button>
          </div>
        )}
      </div>

      {eligible && previewOpen && (
        <div className="rounded-xl overflow-hidden border border-[var(--hc-border)] bg-slate-950 p-2">
          <canvas ref={canvasRef} className="w-full h-auto rounded-lg" />
          <p className="text-[11px] text-[var(--hc-muted)] flex items-center gap-1.5 pt-2 px-1">
            <Sparkles className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
            <span>
              {isEn
                ? 'High-resolution 1200×850 PNG ready for LinkedIn and university portfolios.'
                : 'شهادة عالية الدقة (1200×850) جاهزة للمشاركة على LinkedIn أو ملفك الجامعي.'}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
