import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Code2,
  Database,
  FileCode2,
  Globe,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  EGYPTIAN_TECH_UNIVERSITIES,
  FACULTY_OPTIONS,
  STUDY_YEAR_OPTIONS,
} from '../../config/universities';
import { useApp } from '../../context/AppContext';
import { formatMsg } from '../../i18n';
import { isLanguageComingSoon } from '../../lib/curriculumLoader';
import { createInitialLanguageProgress } from '../../lib/progressUtils';
import { LanguageId } from '../../types/user';
import { CharacterAvatar } from '../brand/CharacterAvatar';
import { UserAvatar } from '../brand/UserAvatar';
import { NotifyTrackButton } from '../tracks/NotifyTrackButton';

const ONBOARDING_LANGUAGES: Array<{
  id: LanguageId;
  nameAr: string;
  nameEn: string;
  badgeAr: string;
  badgeEn: string;
  placementSupported: boolean;
  icon: typeof Terminal;
}> = [
  {
    id: 'python',
    nameAr: 'Python — بايثون',
    nameEn: 'Python',
    badgeAr: 'مسار كامل + ساحة تحديات',
    badgeEn: 'Full Track + Arena',
    placementSupported: true,
    icon: Terminal,
  },
  {
    id: 'javascript',
    nameAr: 'JavaScript — جافاسكريبت',
    nameEn: 'JavaScript',
    badgeAr: 'مسار تفاعلي',
    badgeEn: 'Interactive Track',
    placementSupported: true,
    icon: Code2,
  },
  {
    id: 'htmlcss',
    nameAr: 'HTML & CSS — تصميم الويب',
    nameEn: 'HTML & CSS',
    badgeAr: 'معاينة حية',
    badgeEn: 'Live Preview',
    placementSupported: true,
    icon: Globe,
  },
  {
    id: 'sql',
    nameAr: 'SQL — قواعد البيانات',
    nameEn: 'SQL',
    badgeAr: 'استعلامات فعلية',
    badgeEn: 'Real SQLite Queries',
    placementSupported: true,
    icon: Database,
  },
  {
    id: 'cpp',
    nameAr: 'C++ — أساسيات الأنظمة',
    nameEn: 'C++',
    badgeAr: 'منهج مجدول',
    badgeEn: 'Curriculum Preview',
    placementSupported: false,
    icon: FileCode2,
  },
  {
    id: 'java',
    nameAr: 'Java — البرمجة الكائنية',
    nameEn: 'Java',
    badgeAr: 'منهج مجدول',
    badgeEn: 'Curriculum Preview',
    placementSupported: false,
    icon: FileCode2,
  },
  {
    id: 'csharp',
    nameAr: 'C# — منصة .NET',
    nameEn: 'C#',
    badgeAr: 'منهج مجدول',
    badgeEn: 'Curriculum Preview',
    placementSupported: false,
    icon: FileCode2,
  },
];

export function OnboardingWizard() {
  const { user, isEmailVerified, progress, progressLoading, settings, dict, saveProgress } = useApp();
  const navigate = useNavigate();

  const isEn = settings.locale === 'en';
  const [step, setStep] = useState(1);

  const [displayName, setDisplayName] = useState(
    () => progress?.displayName || user?.displayName || '',
  );
  const [avatarChoice, setAvatarChoice] = useState(
    () => progress?.avatarChoice || (user?.photoURL ? 'google' : 'koko'),
  );
  const [uniQuery, setUniQuery] = useState('');
  const [universityId, setUniversityId] = useState(() => progress?.university || 'nctu');
  const [otherUniversity, setOtherUniversity] = useState('');
  const [faculty, setFaculty] = useState(() => progress?.faculty || FACULTY_OPTIONS[0].id);
  const [year, setYear] = useState(() => progress?.year || '1');
  const [studentCode, setStudentCode] = useState(() => progress?.studentCode || '');
  const [codeError, setCodeError] = useState('');
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(
    () => progress?.showOnLeaderboard ?? true,
  );
  const [selectedLangs, setSelectedLangs] = useState<LanguageId[]>(
    () => (progress?.selectedLanguages?.length ? progress.selectedLanguages : ['python']),
  );
  const [experienceMap, setExperienceMap] = useState<Record<string, 'beginner' | 'experienced'>>({
    python: 'beginner',
  });
  const [dailyGoal, setDailyGoal] = useState<10 | 20 | 40>(settings.dailyGoal || 20);

  const filteredUniversities = useMemo(() => {
    const q = uniQuery.trim().toLowerCase();
    if (!q) return EGYPTIAN_TECH_UNIVERSITIES;
    return EGYPTIAN_TECH_UNIVERSITIES.filter(
      (u) => u.nameAr.toLowerCase().includes(q) || u.nameEn.toLowerCase().includes(q),
    );
  }, [uniQuery]);

  // Only show when signed in, verified, loaded, and onboarding not yet completed
  if (!user || !isEmailVerified || progressLoading || !progress || progress.onboardingCompleted) {
    return null;
  }

  const avatarOptions = [
    ...(user.photoURL ? [{ id: 'google', label: 'Google' }] : []),
    { id: 'koko', label: isEn ? 'Koko' : 'كوكو' },
    { id: 'siraj', label: isEn ? 'Siraj' : 'سراج' },
    { id: 'koko_celebrating', label: isEn ? 'Happy Koko' : 'كوكو متحمس' },
    { id: 'siraj_proud', label: isEn ? 'Wise Siraj' : 'سراج فخور' },
    { id: 'initials', label: isEn ? 'Initials' : 'الحرف الأول' },
  ];

  const toggleLanguage = (id: LanguageId) => {
    setSelectedLangs((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least 1 language
        return prev.filter((l) => l !== id);
      }
      return [...prev, id];
    });
  };

  const resolveUniversityName = (): string => {
    if (universityId === 'other') {
      return otherUniversity.trim().slice(0, 160);
    }
    const found = EGYPTIAN_TECH_UNIVERSITIES.find((u) => u.id === universityId);
    return found ? (isEn ? found.nameEn : found.nameAr) : '';
  };

  const handleNext = () => {
    if (step === 1 && !displayName.trim()) {
      return;
    }
    if (step === 2) {
      const cleaned = studentCode.trim();
      if (cleaned && !/^[A-Za-z0-9-]+$/.test(cleaned)) {
        setCodeError(
          isEn
            ? 'Student code may contain letters, digits, and hyphens only.'
            : 'كود الطالب يجب أن يحتوي على حروف إنجليزية وأرقام فقط.',
        );
        return;
      }
      setCodeError('');
    }
    if (step < 5) {
      setStep((s) => s + 1);
    }
  };

  const completeOnboarding = (skipRemaining = false) => {
    const finalName = (
      displayName.trim() ||
      user.displayName ||
      (isEn ? 'Hekayet Coder' : 'متعلم حكاية كود')
    ).slice(0, 120);
    const chosenLangs: LanguageId[] = selectedLangs.length > 0 ? selectedLangs : ['python'];
    const primaryLang =
      chosenLangs.find((l) => !isLanguageComingSoon(l)) ?? chosenLangs[0] ?? 'python';
    const resolvedUni = skipRemaining ? '' : resolveUniversityName();

    saveProgress((prev) => {
      const nextLanguages = { ...prev.languages };
      for (const l of chosenLangs) {
        const existing = nextLanguages[l] ?? createInitialLanguageProgress(l);
        const exp = experienceMap[l] ?? 'beginner';
        nextLanguages[l] = {
          ...existing,
          placement:
            !skipRemaining && exp === 'experienced'
              ? existing.placement
              : { ...existing.placement, status: 'beginner_skipped' },
        };
      }

      return {
        ...prev,
        displayName: finalName,
        avatarChoice,
        university: skipRemaining ? '' : universityId,
        universityName: resolvedUni,
        faculty: skipRemaining ? '' : faculty,
        year: skipRemaining ? '' : year,
        studentCode: skipRemaining ? '' : studentCode.trim().replace(/[^a-zA-Z0-9-]/g, ''),
        showOnLeaderboard: skipRemaining ? false : showOnLeaderboard,
        onboardingCompleted: true,
        activeLanguage: primaryLang,
        selectedLanguages: chosenLangs,
        settings: {
          ...prev.settings,
          dailyGoal,
        },
        languages: nextLanguages,
      };
    }, true);

    if (!skipRemaining) {
      const firstExperienced = chosenLangs.find((l) => {
        const meta = ONBOARDING_LANGUAGES.find((item) => item.id === l);
        return experienceMap[l] === 'experienced' && meta?.placementSupported;
      });
      if (firstExperienced) {
        navigate(`/placement/${firstExperienced}`);
        return;
      }
    }
    navigate('/map');
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--hc-bg)]/95 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] hc-gradient-border p-6 sm:p-8 shadow-2xl space-y-6 my-8">
        {/* Progress Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CharacterAvatar who="teacher" mood="happy" size={44} />
            <div>
              <p className="text-xs font-bold text-[var(--hc-cyan)]">
                {formatMsg(dict.onboarding.stepOf, { current: step, total: 5 })}
              </p>
              <h1 id="onboarding-title" className="text-lg sm:text-xl font-black text-[var(--hc-text)]">
                {dict.onboarding.title}
              </h1>
            </div>
          </div>

          {step >= 2 && (
            <button
              type="button"
              onClick={() => completeOnboarding(true)}
              className="text-xs font-bold text-[var(--hc-muted)] hover:text-[var(--hc-text)] underline shrink-0"
            >
              {dict.onboarding.skip}
            </button>
          )}
        </div>

        {/* 5-segment progress bar */}
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-all ${
                n <= step ? 'hc-gradient-bg' : 'bg-[var(--hc-surface-2)]'
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-5"
            >
              <h2 className="text-base font-extrabold text-[var(--hc-text)]">
                {dict.onboarding.step1Title}
              </h2>

              <label className="block space-y-1.5">
                <span className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.onboarding.displayNameLabel}
                </span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm font-bold text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                />
              </label>

              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.onboarding.avatarChoice}
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {avatarOptions.map((opt) => {
                    const selected = avatarChoice === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarChoice(opt.id)}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-2 transition-all ${
                          selected
                            ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                            : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/60 hover:border-[var(--hc-cyan)]/40'
                        }`}
                      >
                        <UserAvatar
                          displayName={displayName || 'H'}
                          photoURL={user.photoURL || ''}
                          avatarChoice={opt.id}
                          size={44}
                        />
                        <span className="text-[11px] font-bold text-[var(--hc-text)] truncate w-full text-center">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              <h2 className="text-base font-extrabold text-[var(--hc-text)]">
                {dict.onboarding.step2Title}
              </h2>

              {/* Searchable university select */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--hc-muted)] block">
                  {dict.onboarding.universityLabel}
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--hc-muted)] absolute top-3 start-3" />
                  <input
                    type="text"
                    value={uniQuery}
                    onChange={(e) => setUniQuery(e.target.value)}
                    placeholder={dict.onboarding.searchUniversity}
                    className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                  />
                </div>
                <select
                  value={universityId}
                  onChange={(e) => setUniversityId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)] focus:border-[var(--hc-cyan)] focus:outline-none"
                >
                  {filteredUniversities.map((u) => (
                    <option key={u.id} value={u.id}>
                      {isEn ? u.nameEn : u.nameAr}
                    </option>
                  ))}
                  {filteredUniversities.length === 0 && (
                    <option value="other">{isEn ? 'Other University' : 'جامعة أو معهد آخر'}</option>
                  )}
                </select>
              </div>

              {universityId === 'other' && (
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--hc-muted)]">
                    {dict.onboarding.otherUniversityLabel}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={otherUniversity}
                    onChange={(e) => setOtherUniversity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-sm text-[var(--hc-text)]"
                  />
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--hc-muted)]">
                    {dict.onboarding.facultyLabel}
                  </span>
                  <select
                    value={faculty}
                    onChange={(e) => setFaculty(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)]"
                  >
                    {FACULTY_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {isEn ? f.nameEn : f.nameAr}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-[var(--hc-muted)]">
                    {dict.onboarding.yearLabel}
                  </span>
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs sm:text-sm text-[var(--hc-text)]"
                  >
                    {STUDY_YEAR_OPTIONS.map((y) => (
                      <option key={y.id} value={y.id}>
                        {isEn ? y.nameEn : y.nameAr}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--hc-muted)]">
                  {dict.onboarding.studentCodeLabel}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={24}
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder={dict.onboarding.studentCodePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-xs text-[var(--hc-text)]"
                />
                {codeError && <p className="text-xs text-rose-700 dark:text-rose-400 font-semibold">{codeError}</p>}
              </label>

              <div className="rounded-xl p-3 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex items-start gap-2.5 text-xs text-[var(--hc-muted)] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[var(--hc-cyan)] shrink-0 mt-0.5" />
                <span>{dict.onboarding.studentCodePrivacy}</span>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--hc-surface-2)]/50 border border-[var(--hc-border)] cursor-pointer">
                <span className="text-xs sm:text-sm font-bold text-[var(--hc-text)]">
                  {dict.onboarding.leaderboardOptIn}
                </span>
                <input
                  type="checkbox"
                  checked={showOnLeaderboard}
                  onChange={(e) => setShowOnLeaderboard(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              <div>
                <h2 className="text-base font-extrabold text-[var(--hc-text)]">
                  {dict.onboarding.step3Title}
                </h2>
                <p className="text-xs text-[var(--hc-muted)] mt-0.5">{dict.onboarding.step3Hint}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ONBOARDING_LANGUAGES.map((lang) => {
                  const Icon = lang.icon;
                  const active = selectedLangs.includes(lang.id);
                  const comingSoon = isLanguageComingSoon(lang.id);
                  return (
                    <div
                      key={lang.id}
                      onClick={() => toggleLanguage(lang.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleLanguage(lang.id);
                        }
                      }}
                      className={`p-4 rounded-2xl border text-start flex flex-col gap-2.5 transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--hc-cyan)] bg-cyan-500/10'
                          : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 hover:border-[var(--hc-cyan)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-[var(--hc-cyan)] text-[var(--hc-on-gradient)]'
                                : 'bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-extrabold text-[var(--hc-text)] truncate">
                                {isEn ? lang.nameEn : lang.nameAr}
                              </p>
                              {comingSoon && (
                                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 whitespace-nowrap">
                                  {dict.common.comingSoon}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--hc-muted)] truncate">
                              {isEn ? lang.badgeEn : lang.badgeAr}
                            </p>
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 text-[var(--hc-cyan)] shrink-0" />}
                      </div>
                      {comingSoon && (
                        <div className="pt-1 flex justify-end">
                          <NotifyTrackButton langId={lang.id} size="sm" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              <h2 className="text-base font-extrabold text-[var(--hc-text)]">
                {dict.onboarding.step4Title}
              </h2>

              <div className="space-y-3 max-h-[46vh] overflow-y-auto pe-1">
                {selectedLangs.map((langId) => {
                  const meta = ONBOARDING_LANGUAGES.find((l) => l.id === langId)!;
                  const choice = experienceMap[langId] ?? 'beginner';
                  return (
                    <div
                      key={langId}
                      className="rounded-2xl p-4 bg-[var(--hc-surface-2)]/55 border border-[var(--hc-border)] space-y-2.5"
                    >
                      <p className="text-sm font-extrabold text-[var(--hc-text)]">
                        {isEn ? meta.nameEn : meta.nameAr}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExperienceMap((prev) => ({ ...prev, [langId]: 'beginner' }))
                          }
                          className={`p-3 rounded-xl border text-xs font-bold text-start transition-all ${
                            choice === 'beginner'
                              ? 'border-[var(--hc-cyan)] bg-cyan-500/12 text-[var(--hc-text)]'
                              : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                          }`}
                        >
                          {dict.onboarding.beginnerChoice}
                        </button>
                        <button
                          type="button"
                          disabled={!meta.placementSupported}
                          onClick={() =>
                            setExperienceMap((prev) => ({ ...prev, [langId]: 'experienced' }))
                          }
                          className={`p-3 rounded-xl border text-xs font-bold text-start transition-all disabled:opacity-45 ${
                            choice === 'experienced'
                              ? 'border-[var(--hc-violet)] bg-violet-500/15 text-[var(--hc-text)]'
                              : 'border-[var(--hc-border)] bg-[var(--hc-surface)] text-[var(--hc-muted)]'
                          }`}
                        >
                          {meta.placementSupported
                            ? dict.onboarding.experiencedChoice
                            : isEn
                            ? 'Placement coming soon'
                            : 'تحديد المستوى قريباً'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 5 && (
            <motion.div
              key="step5"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              <h2 className="text-base font-extrabold text-[var(--hc-text)]">
                {dict.onboarding.step5Title}
              </h2>

              <div className="grid grid-cols-3 gap-3">
                {([10, 20, 40] as const).map((mins) => {
                  const selected = dailyGoal === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDailyGoal(mins)}
                      className={`p-5 rounded-2xl border flex flex-col items-center gap-2 transition-all ${
                        selected
                          ? 'border-[var(--hc-cyan)] bg-cyan-500/12'
                          : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/50 hover:border-[var(--hc-cyan)]/40'
                      }`}
                    >
                      <Clock
                        className={`w-6 h-6 ${
                          selected ? 'text-[var(--hc-cyan)]' : 'text-[var(--hc-muted)]'
                        }`}
                      />
                      <span className="text-2xl font-black text-[var(--hc-text)] tabular-nums">
                        {mins}
                      </span>
                      <span className="text-xs font-bold text-[var(--hc-muted)]">
                        {dict.onboarding.minutesPerDay}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Controls */}
        <div className="flex items-center justify-between pt-3 border-t border-[var(--hc-border)]">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] text-xs font-bold text-[var(--hc-text)]"
            >
              {isEn ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              <span>{dict.onboarding.back}</span>
            </button>
          ) : (
            <div />
          )}

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={step === 1 && !displayName.trim()}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold hc-gradient-bg hover:brightness-105 disabled:opacity-50"
            >
              <span>{dict.onboarding.next}</span>
              {isEn ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => completeOnboarding(false)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-extrabold hc-gradient-bg hover:brightness-105"
            >
              <Check className="w-4 h-4" />
              <span>{dict.onboarding.finish}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
