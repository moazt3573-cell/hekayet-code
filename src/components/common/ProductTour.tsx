import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CharacterAvatar } from '../brand/CharacterAvatar';

const TOUR_STORAGE_KEY = 'hekayet_code_tour_seen_v1';

export function ProductTour() {
  const { user, progress, settings } = useApp();
  const isEn = settings.locale === 'en';
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!user || !progress?.onboardingCompleted) return;
    try {
      const seen = localStorage.getItem(TOUR_STORAGE_KEY);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      // ignore storage issues
    }
  }, [user, progress?.onboardingCompleted]);

  const finishTour = () => {
    setOpen(false);
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const steps = isEn
    ? [
        {
          title: 'Story-Driven Lessons',
          body: 'Learn with Prof. Siraj and Koko through interactive Egyptian Arabic dialogues and hands-on coding challenges.',
        },
        {
          title: 'Multi-Language In-Browser Labs',
          body: 'Switch seamlessly between Python, JavaScript, HTML/CSS live preview, and SQLite directly in your browser.',
        },
        {
          title: 'Problem-Solving Arena',
          body: 'Test your engineering skills with real workplace tickets, bug hunts, and the Daily Challenge (+100 Bonus XP).',
        },
        {
          title: 'Quick Jump Anytime (Ctrl/Cmd + K)',
          body: 'Press Ctrl+K (or Cmd+K) anywhere to jump directly to any lesson, track, or dashboard view.',
        },
      ]
    : [
        {
          title: 'تعلّم بالحكاية والتجربة',
          body: 'الأستاذ سراج وكوكو بيشرحولك كل مفهوم في حوار مصري خفيف مع تحديات برمجية عملية جوه كل درس.',
        },
        {
          title: 'تشغيل فوري في المتصفح',
          body: 'تقدر تتعلم وتشغّل كود Python و JavaScript و HTML/CSS و SQL مباشرة من متصفحك بدون أي تثبيت.',
        },
        {
          title: 'ساحة التحدي والتحدي اليومي',
          body: 'تذاكر عمل حقيقية ومشاكل إنتاجية يومية بتزود خبرتك وتديك +100 XP إضافية على تحدي اليوم.',
        },
        {
          title: 'انتقال سريع في أي وقت (Ctrl/Cmd + K)',
          body: 'اضغط Ctrl+K أو زر البحث السريع فوق للانتقال لأي درس أو صفحة في ثانية واحدة.',
        },
      ];

  const current = steps[step];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.96 }}
          transition={{ duration: 0.22 }}
          className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:end-5 z-40 max-w-sm rounded-2xl p-5 bg-[var(--hc-surface)] border border-cyan-500/40 shadow-2xl space-y-3"
        >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CharacterAvatar who="teacher" mood="happy" size={38} />
          <div>
            <p className="text-[11px] font-bold text-[var(--hc-cyan)] tabular-nums">
              {isEn ? `Quick Tour · ${step + 1}/${steps.length}` : `جولة سريعة · ${step + 1}/${steps.length}`}
            </p>
            <h3 className="text-sm font-black text-[var(--hc-text)]">{current.title}</h3>
          </div>
        </div>
        <button
          type="button"
          onClick={finishTour}
          aria-label={isEn ? 'Close tour' : 'إغلاق الجولة'}
          className="text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-[var(--hc-muted)] leading-relaxed">{current.body}</p>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={finishTour}
          className="text-[11px] font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)]"
        >
          {isEn ? 'Dismiss' : 'تخطي'}
        </button>
        <div className="flex items-center gap-2">
          {step < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl hc-gradient-bg text-xs font-extrabold hover:brightness-105"
            >
              <span>{isEn ? 'Next' : 'التالي'}</span>
              {isEn ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={finishTour}
              className="px-3.5 py-1.5 rounded-xl hc-gradient-bg text-xs font-extrabold hover:brightness-105"
            >
              {isEn ? 'Start!' : 'يلا نبدأ!'}
            </button>
          )}
        </div>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
