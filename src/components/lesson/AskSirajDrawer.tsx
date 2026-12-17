import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Loader2, Send, Sparkles, X } from 'lucide-react';
import { BRAND } from '../../config/brand';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../brand/CharacterAvatar';

interface AskSirajDrawerProps {
  open: boolean;
  onClose: () => void;
  lessonTitle: string;
  concepts: string[];
  language: LanguageId;
  code: string;
  locale: 'ar' | 'en';
}

interface QaExchange {
  id: string;
  question: string;
  reply: string;
  isError?: boolean;
}

export function AskSirajDrawer({
  open,
  onClose,
  lessonTitle,
  concepts,
  language,
  code,
  locale,
}: AskSirajDrawerProps) {
  const isEn = locale === 'en';
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [exchanges, setExchanges] = useState<QaExchange[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || busy) return;

    setBusy(true);
    setQuestion('');
    try {
      const resp = await fetch('/api/ask-siraj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          lessonTitle,
          concepts,
          language,
          code,
          locale,
        }),
      });
      const data = (await resp.json()) as {
        available?: boolean;
        reply?: string;
        error?: string;
      };

      if (!resp.ok || data.error) {
        setExchanges((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            question: q,
            reply:
              data.error ||
              (isEn ? 'Failed to reach Prof. Siraj right now.' : 'تعذر الوصول للأستاذ سراج حالياً.'),
            isError: true,
          },
        ]);
      } else {
        setExchanges((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            question: q,
            reply: data.reply || '',
            isError: data.available === false,
          },
        ]);
      }
    } catch {
      setExchanges((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: q,
          reply: isEn ? 'Network error while contacting server.' : 'حدث خطأ في الاتصال بالخادم.',
          isError: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="flex-1" onClick={onClose} />
          <motion.aside
            initial={{ x: isEn ? '100%' : '-100%', opacity: 0.5 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: isEn ? '100%' : '-100%', opacity: 0.5 }}
            transition={{ duration: 0.22 }}
            className="w-full max-w-md h-full bg-[var(--hc-surface)] border-s border-[var(--hc-border)] flex flex-col shadow-2xl"
            aria-label={isEn ? 'Ask Prof. Siraj' : 'اسأل الأستاذ سراج'}
          >
            {/* Header */}
            <div className="p-4 border-b border-[var(--hc-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <CharacterAvatar who="teacher" mood="happy" size={38} />
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-[var(--hc-text)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--hc-cyan)]" />
                    <span>{isEn ? 'Ask Prof. Siraj' : 'اسأل الأستاذ سراج'}</span>
                  </h2>
                  <p className="text-[11px] text-[var(--hc-muted)] truncate">
                    {lessonTitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="w-8 h-8 rounded-lg bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scope Notice + Resources Deep Links */}
            <div className="px-4 py-2.5 bg-[var(--hc-surface-2)]/60 border-b border-[var(--hc-border)] space-y-2">
              <p className="text-[11px] text-[var(--hc-muted)]">
                {isEn
                  ? `Scoped to this lesson (${language}) and your current editor code.`
                  : `مخصص للرد على أسئلة هذا الدرس (${lessonTitle}) والكود الموجود في المحرر فقط.`}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <Link
                  to={`/resources?tab=resources&q=${encodeURIComponent(`${language} ${lessonTitle}`)}&lang=${locale}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-cyan)] hover:border-[var(--hc-cyan)] transition-colors"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>{isEn ? 'Search Learning Resources' : 'ابحث في مصادر التعلم'}</span>
                </Link>
                <Link
                  to={`/resources?tab=research&q=${encodeURIComponent(`${language} ${concepts[0] || lessonTitle}`)}&lang=${locale}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] text-[var(--hc-violet)] hover:border-[var(--hc-violet)] transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isEn ? 'AI Research Brief' : 'ملخص بحث بالذكاء الاصطناعي'}</span>
                </Link>
              </div>
            </div>

            {/* Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {exchanges.length === 0 && (
                <div className="rounded-2xl p-4 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed space-y-2">
                  <p className="font-bold text-[var(--hc-cyan)]">
                    {isEn ? BRAND.characters.teacher.nameEn : BRAND.characters.teacher.name}:
                  </p>
                  <p>
                    {isEn
                      ? 'Stuck on a concept or error in this lesson? Ask me about your code and I will point you in the right direction.'
                      : 'واقف معاك سطر أو فكرة في الدرس ده؟ اسألني عن الكود اللي في المحرر وهوضّحلك الفكرة خطوة بخطوة.'}
                  </p>
                </div>
              )}

              {exchanges.map((item) => (
                <div key={item.id} className="space-y-2.5">
                  <div className="rounded-2xl p-3 bg-violet-500/12 border border-violet-500/25 text-xs sm:text-sm text-[var(--hc-text)] ms-6">
                    {item.question}
                  </div>
                  <div
                    className={`rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed border me-4 ${
                      item.isError
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                        : 'bg-[var(--hc-surface-2)]/90 border-cyan-500/25 text-[var(--hc-text)]'
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[var(--hc-cyan)] mb-1">
                      {isEn ? BRAND.characters.teacher.nameEn : BRAND.characters.teacher.name}
                    </p>
                    <p className="whitespace-pre-line">{item.reply}</p>
                  </div>
                </div>
              ))}

              {busy && (
                <div className="flex items-center gap-2 text-xs text-[var(--hc-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--hc-cyan)]" />
                  <span>{isEn ? 'Prof. Siraj is reading your code...' : 'الأستاذ سراج يراجع كودك...'}</span>
                </div>
              )}
            </div>

            {/* Form */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-3.5 border-t border-[var(--hc-border)] bg-[var(--hc-surface)] flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={500}
                placeholder={
                  isEn ? 'Ask about this lesson or your code...' : 'اكتب سؤالك عن الدرس أو الكود...'
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)] focus:outline-none focus:border-[var(--hc-cyan)]"
              />
              <button
                type="submit"
                disabled={busy || !question.trim()}
                aria-label={isEn ? 'Send question' : 'إرسال السؤال'}
                className="p-2.5 rounded-xl hc-gradient-bg disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
