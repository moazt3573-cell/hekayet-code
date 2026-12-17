import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  Lock,
  MessageCircle,
  Play,
  Trophy,
} from 'lucide-react';
import { BRAND } from '../../config/brand';
import { useApp } from '../../context/AppContext';
import { getCurriculum, getLanguages, SIRAJ_LOCKED_EXECUTION_MSG } from '../../lib/curriculumLoader';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { Logo } from '../../components/brand/Logo';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';

const HeroCanvas = lazy(() =>
  import('../../components/landing/HeroCanvas').then((m) => ({ default: m.HeroCanvas })),
);

const HERO_PREVIEW_MESSAGES_AR = [
  {
    who: 'student' as const,
    mood: 'shocked' as const,
    text: 'يا أستاذ أنا كتبت print(Hello) وطلعلي Error! 😭',
    code: 'print(Hello)',
  },
  {
    who: 'teacher' as const,
    mood: 'happy' as const,
    text: 'ههه ولا يهمك يا كوكو، بايثون بتفهم النص بس لما يبقى بين علامتي تنصيص. جرب كده في المحرر 👇',
    code: 'print("Hello")',
  },
  {
    who: 'student' as const,
    mood: 'celebrating' as const,
    text: 'اشتغلت!! يعني "" بتعرف بايثون إن ده نص مش متغير! 🎉',
    code: null,
  },
];

const HERO_PREVIEW_MESSAGES_EN = [
  {
    who: 'student' as const,
    mood: 'shocked' as const,
    text: 'Prof. Siraj! I wrote print(Hello) and got an Error! 😭',
    code: 'print(Hello)',
  },
  {
    who: 'teacher' as const,
    mood: 'happy' as const,
    text: 'Haha no worries Koko — Python only knows it is text when you wrap it in quotes. Try this in the editor 👇',
    code: 'print("Hello")',
  },
  {
    who: 'student' as const,
    mood: 'celebrating' as const,
    text: 'It worked!! So "" tells Python this is a string, not a variable! 🎉',
    code: null,
  },
];

export function LandingPage() {
  const { user, setAuthModalOpen, authBusy, settings } = useApp();
  const navigate = useNavigate();
  const isEn = settings.locale === 'en';
  const isDark = settings.theme === 'dark';
  const ArrowDir = isEn ? ArrowRight : ArrowLeft;
  const languages = getLanguages();
  const [previewLang, setPreviewLang] = useState<LanguageId>('python');
  const curriculum = getCurriculum(previewLang);
  const [visiblePreviewCount, setVisiblePreviewCount] = useState(1);
  const [spotlight, setSpotlight] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const t1 = setTimeout(() => setVisiblePreviewCount(2), 1100);
    const t2 = setTimeout(() => setVisiblePreviewCount(3), 2400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const handlePrimaryCta = () => {
    if (user) {
      navigate('/dashboard');
      return;
    }
    setAuthModalOpen(true);
  };

  const previewMessages = isEn ? HERO_PREVIEW_MESSAGES_EN : HERO_PREVIEW_MESSAGES_AR;

  const steps = isEn
    ? [
        {
          num: '01',
          icon: MessageCircle,
          title: 'Follow the story & bug',
          desc: 'Koko experiments with code and hits the classic beginner pitfalls, while Prof. Siraj unpacks every concept in fun dialogue.',
        },
        {
          num: '02',
          icon: Code2,
          title: 'Fix & run in the editor',
          desc: 'Right when the story hits a cliffhanger, the live code workspace opens inside the lesson so you run real code in the browser.',
        },
        {
          num: '03',
          icon: Trophy,
          title: 'Test & level up',
          desc: 'Smart progressive hints, end-of-level coding exams, and badges + XP synced automatically across all your devices.',
        },
      ]
    : [
        {
          num: '01',
          icon: MessageCircle,
          title: 'اسمع الحكاية والمشكلة',
          desc: 'كوكو بيجرب يكتب كود وبيقع في نفس أخطاء المبتدئين، والأستاذ سراج بيبسّط الفكرة في حوار مصري خفيف.',
        },
        {
          num: '02',
          icon: Code2,
          title: 'جرّب وصلّح في المحرر',
          desc: 'أول ما الحكاية توصل للعقدة، المحرر بيتفتح جوه الدرس عشان تصلح الكود وتشغله مباشرة في المتصفح.',
        },
        {
          num: '03',
          icon: Trophy,
          title: 'اختبر نفسك واكسب نقاط',
          desc: 'تلميحات ذكية لو احتجت مساعدة، اختبارات نهاية كل مستوى، وشارات ونقاط XP بتحفظ تقدمك على كل أجهزتك.',
        },
      ];

  return (
    <div
      className="relative overflow-hidden"
      onMouseMove={(e) => {
        if (settings.reduceMotion) return;
        setSpotlight({ x: e.clientX, y: e.clientY });
      }}
      onMouseLeave={() => setSpotlight(null)}
    >
      <Suspense fallback={null}>
        <HeroCanvas disabled={settings.reduceMotion || settings.lowDataMode} isDark={isDark} />
      </Suspense>

      {spotlight && !settings.reduceMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-300"
          style={{
            background: isDark
              ? `radial-gradient(520px circle at ${spotlight.x}px ${spotlight.y}px, rgba(34,211,238,0.09), transparent 65%)`
              : `radial-gradient(520px circle at ${spotlight.x}px ${spotlight.y}px, rgba(8,145,178,0.08), transparent 65%)`,
          }}
        />
      )}

      {/* Animated gradient mesh background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className={`hc-mesh-animate absolute -top-40 -right-32 w-[560px] h-[560px] rounded-full blur-[120px] ${
            isDark ? 'bg-cyan-500/15' : 'bg-cyan-500/10'
          }`}
        />
        <div
          className={`hc-mesh-animate absolute top-40 -left-32 w-[520px] h-[520px] rounded-full blur-[130px] ${
            isDark ? 'bg-violet-600/15' : 'bg-violet-500/10'
          }`}
        />
        <div
          className={`hc-mesh-animate absolute bottom-0 right-1/3 w-[440px] h-[440px] rounded-full blur-[130px] ${
            isDark ? 'bg-fuchsia-500/10' : 'bg-fuchsia-400/8'
          }`}
        />
      </div>

      {/* HERO SECTION */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Copy & Primary CTA */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <p className="text-sm font-bold text-[var(--hc-cyan)]">
              {isEn
                ? `${BRAND.taglineEn} · Interactive journey for tech university students`
                : `${BRAND.taglineAr} · مسار تفاعلي لطلاب الجامعات التكنولوجية`}
            </p>

            <h1
              className="text-3xl sm:text-5xl font-black leading-[1.2] tracking-tight text-[var(--hc-text)]"
              style={{ textWrap: 'balance' }}
            >
              {isEn ? (
                <>
                  Learn coding from zero through stories,{' '}
                  <span className="hc-gradient-text">not boring lectures</span>
                </>
              ) : (
                <>
                  تعلّم البرمجة من الصفر بالحكاية،{' '}
                  <span className="hc-gradient-text">مش بالمحاضرات المملة</span>
                </>
              )}
            </h1>

            <p className="text-base sm:text-lg text-[var(--hc-muted)] leading-relaxed max-w-xl">
              {isEn ? (
                <>
                  Live the story with{' '}
                  <strong className="text-[var(--hc-text)]">{BRAND.characters.teacher.nameEn}</strong>{' '}
                  and his curious student{' '}
                  <strong className="text-[var(--hc-text)]">{BRAND.characters.student.nameEn}</strong>{' '}
                  across Python, JavaScript, Web, and SQL — and write real code straight in your
                  browser.
                </>
              ) : (
                <>
                  عِش القصة مع <strong className="text-[var(--hc-text)]">الأستاذ سراج</strong> وتلميذه
                  الفضولي <strong className="text-[var(--hc-text)]">كوكو</strong> في بايثون
                  وجافاسكريبت والويب وقواعد البيانات، واكتب كودك بنفسك مباشرة داخل المتصفح.
                </>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={handlePrimaryCta}
                disabled={authBusy}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl text-sm sm:text-base font-extrabold hc-gradient-bg shadow-lg shadow-cyan-500/20 hover:brightness-110 transition-all disabled:opacity-60 whitespace-nowrap"
              >
                <span>
                  {user
                    ? isEn
                      ? 'Continue your journey'
                      : 'أكمل رحلتك الآن'
                    : authBusy
                      ? isEn
                        ? 'Signing in...'
                        : 'جاري تسجيل الدخول...'
                      : isEn
                        ? 'Start learning free'
                        : 'ابدأ رحلتك مجاناً'}
                </span>
                <ArrowDir className="w-4 h-4" aria-hidden="true" />
              </motion.button>

              <Link
                to="/lesson/python/1.1"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl text-sm font-bold text-[var(--hc-text)] bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-sm hover:bg-[var(--hc-surface-2)] transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[var(--hc-cyan)]" aria-hidden="true" />
                <span>{isEn ? 'Try without signing in' : 'جرّب من غير تسجيل'}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--hc-muted)] pt-1">
              <span>
                {isEn
                  ? 'Python · JS · HTML/CSS · SQL in-browser'
                  : 'Python · JS · HTML/CSS · SQL في المتصفح'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isEn ? 'Adaptive placement' : 'تحديد مستوى تكيفي'}</span>
              <span aria-hidden="true">·</span>
              <span>{isEn ? 'Instant grading & challenges' : 'تصحيح فوري وتحديات واقعية'}</span>
            </div>
          </motion.div>

          {/* Animated Chat Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="rounded-2xl p-5 sm:p-6 hc-glass space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--hc-border)] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <CharacterAvatar who="teacher" mood="happy" size={34} />
                  <CharacterAvatar who="student" mood="happy" size={34} />
                  <div>
                    <p className="text-sm font-bold text-[var(--hc-text)]">
                      {isEn ? 'Lesson 1.2 · The Quotes Mix-up' : 'الدرس 1.2 · غلطة علامات التنصيص'}
                    </p>
                    <p className="text-xs text-[var(--hc-muted)]">
                      {isEn
                        ? 'Live preview of Prof. Siraj & Koko chat'
                        : 'معاينة حية لحوار الأستاذ سراج وكوكو'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVisiblePreviewCount((c) => (c >= 3 ? 1 : c + 1))}
                  className="text-xs font-semibold text-[var(--hc-cyan)] hover:underline whitespace-nowrap"
                >
                  {visiblePreviewCount >= 3
                    ? isEn
                      ? 'Replay'
                      : 'إعادة العرض'
                    : isEn
                      ? 'Next'
                      : 'التالي'}
                </button>
              </div>

              <div className="space-y-3.5 min-h-[260px]">
                {previewMessages.slice(0, visiblePreviewCount).map((m, idx) => {
                  const isTeacher = m.who === 'teacher';
                  return (
                    <motion.div
                      key={`${settings.locale}-${idx}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className={`flex items-start gap-3 ${isTeacher ? '' : 'flex-row-reverse'}`}
                    >
                      <CharacterAvatar who={m.who} mood={m.mood} size={42} />
                      <div
                        className={`flex-1 rounded-2xl p-3.5 text-sm leading-relaxed border ${
                          isTeacher
                            ? 'bg-[var(--hc-surface-2)]/90 border-cyan-500/25 text-[var(--hc-text)]'
                            : 'bg-violet-500/10 border-violet-500/25 text-[var(--hc-text)]'
                        }`}
                      >
                        <p className="text-xs font-bold mb-1 text-[var(--hc-muted)]">
                          {isTeacher
                            ? isEn
                              ? BRAND.characters.teacher.nameEn
                              : BRAND.characters.teacher.name
                            : isEn
                              ? BRAND.characters.student.nameEn
                              : BRAND.characters.student.name}
                        </p>
                        <p>{m.text}</p>
                        {m.code && (
                          <pre
                            dir="ltr"
                            className="mt-2 px-3 py-2 rounded-xl bg-slate-950 text-cyan-300 font-mono text-xs text-left overflow-x-auto"
                          >
                            {m.code}
                          </pre>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* HOW IT WORKS IN 3 STEPS */}
      <section
        id="how-it-works"
        className="max-w-6xl mx-auto px-4 sm:px-6 py-16 border-t border-[var(--hc-border)]"
      >
        <div className="max-w-2xl mb-10 space-y-2">
          <p className="text-xs font-bold text-[var(--hc-cyan)]">
            {isEn ? 'How it works' : 'طريقة التعلّم'}
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--hc-text)]">
            {isEn ? 'How do you learn on Hekayet Code?' : 'إزاي هتتعلم في حكاية كود؟'}
          </h2>
          <p className="text-sm sm:text-base text-[var(--hc-muted)]">
            {isEn
              ? 'Instead of memorizing long slide decks, jump straight into real coding scenarios and fix them yourself in 3 steps.'
              : 'بدل ما تحفظ سلايدز طويلة، هتدخل في قلب الموقف وتحل المشكلة بإيدك في 3 خطوات.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.35, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-[var(--hc-border)] shadow-sm hc-card-hover space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-[var(--hc-surface-2)] flex items-center justify-center text-[var(--hc-cyan)]">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-sm font-bold text-[var(--hc-muted)] tabular-nums">
                    {step.num}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[var(--hc-text)]">{step.title}</h3>
                <p className="text-sm text-[var(--hc-muted)] leading-relaxed">{step.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* CURRICULUM PREVIEW (MULTI-LANGUAGE) */}
      <section
        id="curriculum"
        className="max-w-6xl mx-auto px-4 sm:px-6 py-16 border-t border-[var(--hc-border)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-bold text-[var(--hc-violet)]">
              {isEn ? 'Tracks & Curriculum' : 'مسارات ومناهج المنصة'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--hc-text)]">
              {isEn ? 'Pick a track & explore levels' : 'اختر المسار واستعرض المستويات'}
            </h2>
            <p className="text-sm sm:text-base text-[var(--hc-muted)]">
              {isEn
                ? 'Every level builds on the last with mini-projects and a hands-on assessment at the end.'
                : 'كل مستوى مبني على اللي قبله بمشاريع مصغرة وامتحان عملي في نهايته.'}
            </p>
          </div>
          <Link
            to="/tracks"
            className="inline-flex items-center gap-2 text-sm font-bold text-[var(--hc-cyan)] hover:underline whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>
              {isEn
                ? `Browse all ${languages.length} tracks`
                : `استعرض كل المسارات الـ ${languages.length}`}
            </span>
          </Link>
        </div>

        {/* Track Preview Tabs */}
        <div className="flex flex-wrap gap-2 mb-8">
          {languages.map((lang) => {
            const active = previewLang === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => setPreviewLang(lang.id)}
                className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  active
                    ? 'hc-gradient-border bg-[var(--hc-surface)] text-[var(--hc-text)]'
                    : 'bg-[var(--hc-surface)]/75 border-[var(--hc-border)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                }`}
              >
                <span style={{ color: lang.color }}>
                  <LanguageIcon iconName={lang.icon} className="w-4 h-4" />
                </span>
                <span>{isEn ? lang.nameEn : lang.nameAr}</span>
                {lang.status === 'coming_soon' && (
                  <span className="text-[10px] text-amber-700 dark:text-amber-400">
                    {isEn ? '(Soon)' : '(قريباً)'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Locked Track Notice & Notify Me */}
        {languages.find((l) => l.id === previewLang)?.status === 'coming_soon' && (
          <div className="mb-6 rounded-2xl p-4 sm:p-5 bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <CharacterAvatar who="teacher" mood="happy" size={42} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-amber-800 dark:text-amber-300">
                  {isEn ? SIRAJ_LOCKED_EXECUTION_MSG.en : SIRAJ_LOCKED_EXECUTION_MSG.ar}
                </p>
                <p className="text-xs text-[var(--hc-muted)] mt-0.5">
                  {isEn
                    ? 'You can browse all levels and preview Lesson 1.1 dialogue right now.'
                    : 'يمكنك تصفح كل المستويات ومعاينة قصة الدرس الأول 1.1 الآن.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/lesson/${previewLang}/1.1`}
                className="px-3.5 py-2 rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs font-bold text-[var(--hc-text)] hover:border-[var(--hc-cyan)] whitespace-nowrap"
              >
                {isEn ? 'Preview Story 1.1' : 'معاينة القصة 1.1'}
              </Link>
              <NotifyTrackButton langId={previewLang} size="sm" />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {curriculum.levels.map((lvl, i) => {
            const isTrackLocked =
              languages.find((l) => l.id === previewLang)?.status === 'coming_soon';
            const isAvailable = !isTrackLocked && lvl.status === 'available';
            const hasPreviewLesson = isTrackLocked && lvl.lessons.some((ls) => ls.status === 'available');
            return (
              <motion.div
                key={`${previewLang}-${lvl.level}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-2xl p-5 border hc-card-hover ${
                  isAvailable
                    ? 'bg-[var(--hc-surface)] border-[var(--hc-border)] hc-gradient-border'
                    : 'bg-[var(--hc-surface)]/70 border-[var(--hc-border)] opacity-90'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--hc-muted)] mb-2">
                  <span className="font-mono tabular-nums">
                    {isEn
                      ? `Level ${String(lvl.level).padStart(2, '0')} · ${lvl.lessons.length} lessons`
                      : `المستوى ${String(lvl.level).padStart(2, '0')} · ${lvl.lessons.length} دروس`}
                  </span>
                  {isAvailable ? (
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {isEn ? 'Available' : 'متاح الآن'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>{isEn ? 'Coming soon' : 'قريباً'}</span>
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-[var(--hc-text)]">
                  {isEn ? lvl.titleEn : lvl.titleAr}{' '}
                  {!isEn && (
                    <span dir="ltr" className="text-xs font-mono font-normal text-[var(--hc-muted)]">
                      ({lvl.titleEn})
                    </span>
                  )}
                </h3>
                <p className="text-sm text-[var(--hc-muted)] mt-1.5 leading-relaxed">
                  {lvl.description}
                </p>

                {(isAvailable || hasPreviewLesson) && (
                  <div className="mt-4 pt-3 border-t border-[var(--hc-border)] flex items-center justify-between gap-2">
                    <Link
                      to={`/lesson/${previewLang}/${lvl.lessons[0]?.id ?? '1.1'}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[var(--hc-cyan)] hover:underline whitespace-nowrap"
                    >
                      <span>
                        {isTrackLocked
                          ? isEn
                            ? 'Preview Lesson'
                            : 'معاينة الدرس'
                          : isEn
                          ? 'Start Level'
                          : 'ابدأ المستوى'}
                      </span>
                      <ArrowDir className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                    <span className="text-xs text-[var(--hc-muted)] truncate">
                      {lvl.lessons[lvl.lessons.length - 1]?.title}
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[var(--hc-border)] bg-[var(--hc-surface)]/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <Logo variant="mono" size={32} locale={settings.locale} className="text-[var(--hc-text)]" />
            <div className="text-xs text-[var(--hc-muted)]">
              <p className="font-bold text-[var(--hc-text)]">
                {isEn
                  ? `${BRAND.nameEn} — ${BRAND.taglineEn}`
                  : `${BRAND.nameAr} — ${BRAND.taglineAr}`}
              </p>
              <p className="mt-0.5">
                {isEn
                  ? 'Story-driven coding platform built for technology university students'
                  : 'منصة تعليم البرمجة بالحكاية لطلاب الجامعات التكنولوجية'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-[var(--hc-muted)]">
            <Link to="/map" className="hover:text-[var(--hc-text)]">
              {isEn ? 'Learning Map' : 'خريطة التعلم'}
            </Link>
            <Link to="/icpc" className="hover:text-[var(--hc-text)]">
              {isEn ? 'ICPC-Style Zone' : 'مسابقات على نمط ICPC'}
            </Link>
            <Link to="/privacy" className="hover:text-[var(--hc-text)]">
              {isEn ? 'Privacy' : 'الخصوصية'}
            </Link>
            <Link to="/settings" className="hover:text-[var(--hc-text)]">
              {isEn ? 'Settings' : 'الإعدادات'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
