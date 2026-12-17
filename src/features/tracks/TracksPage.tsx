import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Compass, Lock, Play, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getAllAvailableLessonIds, getCurriculum, getLanguages, getPlacementBank } from '../../lib/curriculumLoader';
import { getLanguageProgress } from '../../lib/progressUtils';
import { LanguageId } from '../../types/user';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';
import { NotifyTrackButton } from '../../components/tracks/NotifyTrackButton';
import { ProgressRing } from '../../components/common/ProgressRing';

export function TracksPage() {
  const { progress, activeLanguage, setActiveLanguage, settings } = useApp();
  const navigate = useNavigate();
  const languages = getLanguages();
  const isEn = settings.locale === 'en';

  const handleOpenTrack = (langId: LanguageId) => {
    setActiveLanguage(langId);
    navigate(`/map/${langId}`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[var(--hc-cyan)]">
            {isEn ? `${languages.length} Engineering Tracks` : `${languages.length} مسارات برمجية متكاملة`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--hc-text)]">
            {isEn ? 'Choose Your Learning Track' : 'اختر مسارك البرمجي'}
          </h1>
          <p className="text-sm text-[var(--hc-muted)] max-w-2xl">
            {isEn
              ? 'Each track features Siraj & Koko interactive story lessons, live in-browser execution, and an adaptive placement test.'
              : 'كل مسار فيه دروس بالحكاية مع الأستاذ سراج وكوكو، تنفيذ حقيقي جوه المتصفح، واختبار تحديد مستوى تكيفي.'}
          </p>
        </div>

        <Link
          to={`/map/${activeLanguage}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:brightness-110 whitespace-nowrap self-start sm:self-auto"
        >
          <span>{isEn ? 'Open Active Map' : 'افتح خريطة المسار النشط'}</span>
          {isEn ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {languages.map((lang, idx) => {
          const isComingSoon = lang.status === 'coming_soon';
          const isActive = activeLanguage === lang.id;
          const lp = progress
            ? getLanguageProgress(progress, lang.id)
            : { level: 1, completedLessons: [], xp: 0, lastLessonId: '1.1', lastStepIndex: 0 };
          const availIds = getAllAvailableLessonIds(lang.id);
          const completedCount = (lp.completedLessons || []).filter((id) => availIds.includes(id)).length;
          const percent = availIds.length > 0 ? Math.round((completedCount / availIds.length) * 100) : 0;
          const curriculum = getCurriculum(lang.id);
          const hasPlacement = Boolean(getPlacementBank(lang.id));

          return (
            <motion.article
              key={lang.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04, duration: 0.22 }}
              className={`hc-card-hover rounded-2xl p-6 border flex flex-col justify-between gap-5 transition-all ${
                isActive
                  ? 'hc-gradient-border bg-[var(--hc-surface)] shadow-lg'
                  : isComingSoon
                  ? 'bg-[var(--hc-surface)]/55 border-[var(--hc-border)] opacity-80'
                  : 'bg-[var(--hc-surface)] border-[var(--hc-border)] hover:border-[var(--hc-cyan)]/45'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${lang.color}20`,
                        color: lang.color,
                      }}
                    >
                      <LanguageIcon iconName={lang.icon} className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="text-lg font-extrabold text-[var(--hc-text)]">
                        {isEn ? lang.nameEn : lang.nameAr}
                      </h2>
                      <p className="text-xs font-mono text-[var(--hc-muted)]">
                        {curriculum.levels.length} {isEn ? 'Levels' : 'مستويات'}
                        {' · '}
                        {availIds.length > 0
                          ? `${availIds.length} ${isEn ? 'lessons ready' : 'دروس جاهزة'}`
                          : isEn
                          ? 'Roadmap ready'
                          : 'خريطة المنهج جاهزة'}
                      </p>
                    </div>
                  </div>

                  {!isComingSoon ? (
                    <ProgressRing percent={percent} size={50} strokeWidth={4.5} label={`${percent}%`} />
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 shrink-0">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isEn ? 'Soon' : 'قريباً'}</span>
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[var(--hc-muted)] leading-relaxed">
                  {isEn ? lang.taglineEn : lang.taglineAr}
                </p>

                {!isComingSoon && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--hc-muted)]">
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--hc-cyan)] tabular-nums">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {lp.xp} XP
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {isEn ? `Level ${lp.level}` : `المستوى ${lp.level}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {completedCount}/{availIds.length} {isEn ? 'lessons' : 'دروس'}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--hc-border)]">
                <button
                  type="button"
                  onClick={() => handleOpenTrack(lang.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap ${
                    isComingSoon
                      ? 'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] hover:text-[var(--hc-text)]'
                      : 'hc-gradient-bg hover:brightness-105'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>
                    {isComingSoon
                      ? isEn
                        ? 'Preview Syllabus'
                        : 'استعرض الخطة'
                      : completedCount > 0
                      ? isEn
                        ? 'Continue Track'
                        : 'أكمل المسار'
                      : isEn
                      ? 'Start Track'
                      : 'ابدأ المسار'}
                  </span>
                </button>

                {hasPlacement && !isComingSoon && (
                  <Link
                    to={`/placement/${lang.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)] hover:brightness-110 whitespace-nowrap"
                    title={isEn ? 'Placement Test' : 'تحديد المستوى'}
                  >
                    <Compass className="w-3.5 h-3.5 text-[var(--hc-cyan)]" aria-hidden="true" />
                    <span>{isEn ? 'Placement' : 'تحديد المستوى'}</span>
                  </Link>
                )}

                {isComingSoon && <NotifyTrackButton langId={lang.id} size="md" />}
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
}
