import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getLanguageMeta } from '../../lib/curriculumLoader';
import {
  fetchStudentClassesAndAssignments,
  joinClassWithConsent,
  leaveClass,
  lookupClassInviteByCode,
} from '../../lib/teacherService';
import { ClassInviteDoc, ClassRoomDoc } from '../../types/academic';
import { CharacterAvatar } from '../../components/brand/CharacterAvatar';
import { LanguageIcon } from '../../components/tracks/LanguageIcon';

export function JoinClassPage() {
  const { code: codeParam = '' } = useParams();
  const { user, progress, settings, setAuthModalOpen } = useApp();
  const isEn = settings.locale === 'en';

  const [codeInput, setCodeInput] = useState(codeParam.toUpperCase());
  const [invite, setInvite] = useState<ClassInviteDoc | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [consentChecked, setConsentChecked] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinedDone, setJoinedDone] = useState(false);

  const [myClasses, setMyClasses] = useState<ClassRoomDoc[]>([]);
  const [leavingId, setLeavingId] = useState<string | null>(null);

  const loadEnrolled = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    const res = await fetchStudentClassesAndAssignments(user.uid);
    setMyClasses(res.classes);
  }, [user]);

  useEffect(() => {
    void loadEnrolled();
  }, [loadEnrolled]);

  const handleLookup = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (clean.length < 4) {
        setLookupError(isEn ? 'Enter a valid join code (4+ characters).' : 'أدخل كود فصل صحيح.');
        return;
      }
      setLookingUp(true);
      setLookupError(null);
      setInvite(null);
      setConsentChecked(false);
      setJoinedDone(false);
      try {
        const found = await lookupClassInviteByCode(clean);
        if (!found || !found.active) {
          setLookupError(
            isEn
              ? 'No active class found with this code. Ask your instructor to check or regenerate the code.'
              : 'مفيش فصل نشط بالكود ده. تأكد من الدكتور أو اطلب الكود الجديد.',
          );
        } else {
          setInvite(found);
        }
      } catch {
        setLookupError(isEn ? 'Could not verify code right now.' : 'تعذر التحقق من الكود حالياً.');
      } finally {
        setLookingUp(false);
      }
    },
    [isEn],
  );

  useEffect(() => {
    if (codeParam && user?.emailVerified) {
      setCodeInput(codeParam.toUpperCase());
      void handleLookup(codeParam);
    }
  }, [codeParam, user?.emailVerified, handleLookup]);

  const handleJoin = async () => {
    if (!user || !user.emailVerified) {
      setAuthModalOpen(true);
      return;
    }
    if (!invite || !consentChecked) return;
    setJoining(true);
    try {
      await joinClassWithConsent({
        invite,
        uid: user.uid,
        progress,
        displayNameFallback: user.displayName || user.email?.split('@')[0] || 'Student',
      });
      setJoinedDone(true);
      await loadEnrolled();
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Failed to join class');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async (classId: string) => {
    if (!user) return;
    setLeavingId(classId);
    try {
      await leaveClass(classId, user.uid);
      setMyClasses((prev) => prev.filter((c) => c.id !== classId));
    } finally {
      setLeavingId(null);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center space-y-4">
        <CharacterAvatar who="student" mood="happy" size={70} className="mx-auto" />
        <h1 className="text-2xl font-black text-[var(--hc-text)]">
          {isEn ? 'Join a University Class' : 'انضم لفصل جامعي'}
        </h1>
        <p className="text-sm text-[var(--hc-muted)]">
          {isEn
            ? 'Sign in first to enter your class join code and review the privacy consent screen.'
            : 'سجّل دخولك أولاً لإدخال كود الفصل والموافقة على مشاركة التقدم في المادة.'}
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm"
        >
          {isEn ? 'Sign In' : 'تسجيل الدخول'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Join Form */}
      <section className="rounded-2xl p-6 hc-glass hc-gradient-border space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl hc-gradient-bg flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--hc-text)]">
              {isEn ? 'Join a Class' : 'انضم لفصل'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--hc-muted)]">
              {isEn
                ? 'Enter the class join code provided by your professor or TA.'
                : 'أدخل كود الانضمام اللي شاركه معاك الدكتور أو المعيد.'}
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLookup(codeInput);
          }}
          className="flex flex-wrap gap-2.5"
        >
          <input
            type="text"
            dir="ltr"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            placeholder="HC7X9K2M"
            aria-label={isEn ? 'Class join code' : 'كود الانضمام للفصل'}
            className="flex-1 min-w-[200px] px-4 py-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] font-mono text-sm font-bold tracking-wider uppercase text-left text-[var(--hc-text)] min-h-[44px]"
          />
          <button
            type="submit"
            disabled={lookingUp}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl hc-gradient-bg font-extrabold text-xs sm:text-sm min-h-[44px]"
          >
            <Search className="w-4 h-4" />
            <span>{lookingUp ? (isEn ? 'Checking...' : 'جاري البحث...') : isEn ? 'Find Class' : 'بحث عن الفصل'}</span>
          </button>
        </form>

        {lookupError && (
          <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{lookupError}</p>
        )}
      </section>

      {/* Explicit Consent Preview Card */}
      {invite && !joinedDone && (
        <section className="rounded-2xl p-6 bg-[var(--hc-surface)] border border-cyan-500/40 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-bold text-[var(--hc-cyan)]">
                {invite.course} · {getLanguageMeta(invite.language)[isEn ? 'nameEn' : 'nameAr']}
              </span>
              <h2 className="text-xl font-black text-[var(--hc-text)]">{invite.name}</h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {invite.ownerName ? `${invite.ownerName} · ` : ''}
                {invite.university || ''} {invite.semester ? `(${invite.semester})` : ''}
              </p>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-[var(--hc-surface-2)] text-[var(--hc-cyan)]">
              {invite.joinCode}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-amber-500/12 border border-amber-500/35 space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {isEn ? 'Data Visibility & Consent Notice' : 'تنبيه الخصوصية والموافقة الصريحة'}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-bold text-[var(--hc-text)] leading-relaxed">
              {isEn
                ? 'Your instructor will be able to see your progress and scores inside this class (lessons completed, assignment submissions, and anonymized error summary). Your email and private settings stay hidden, and you can leave this class anytime to revoke access.'
                : 'الدكتور هيقدر يشوف تقدمك ونتايجك في هذا الفصل (نسبة الإنجاز في الدروس، تسليمات الواجبات، وملخص الأخطاء الشائعة بدون كشف بريدك الخاص). تقدر تخرج من الفصل في أي وقت فيتوقف وصوله فوراً.'}
            </p>
            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="w-4 h-4 accent-cyan-500"
              />
              <span className="text-xs font-extrabold text-[var(--hc-text)]">
                {isEn
                  ? 'I understand and agree to share my progress with this class instructor.'
                  : 'أوافق على مشاركة تقدمي ونتايجي داخل هذا الفصل مع الدكتور/المعيد.'}
              </span>
            </label>
          </div>

          <button
            type="button"
            disabled={!consentChecked || joining}
            onClick={() => void handleJoin()}
            className="w-full sm:w-auto px-6 py-3 rounded-xl hc-gradient-bg font-extrabold text-sm disabled:opacity-45 min-h-[44px]"
          >
            {joining
              ? isEn
                ? 'Joining...'
                : 'جاري الانضمام...'
              : isEn
                ? 'Confirm & Join Class'
                : 'تأكيد والانضمام للفصل'}
          </button>
        </section>
      )}

      {joinedDone && invite && (
        <div className="rounded-2xl p-6 bg-emerald-500/12 border border-emerald-500/35 space-y-3">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-extrabold">
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {isEn
                ? `Successfully joined "${invite.name}"!`
                : `انضممت بنجاح إلى "${invite.name}"!`}
            </span>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/assignments"
              className="px-4 py-2.5 rounded-xl hc-gradient-bg font-bold text-xs"
            >
              {isEn ? 'View My Assignments' : 'عرض واجباتي'}
            </Link>
            <Link
              to="/my-course"
              className="px-4 py-2.5 rounded-xl bg-[var(--hc-surface-2)] font-bold text-xs text-[var(--hc-text)]"
            >
              {isEn ? 'Open Course Plan' : 'فتح مقرري'}
            </Link>
          </div>
        </div>
      )}

      {/* Enrolled Classes List with Leave Anytime */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-4">
        <h2 className="text-base font-black text-[var(--hc-text)] flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--hc-cyan)]" />
          <span>
            {isEn ? 'My Enrolled Classes' : 'الفصول المنضم إليها'} ({myClasses.length})
          </span>
        </h2>

        {myClasses.length === 0 ? (
          <p className="text-xs text-[var(--hc-muted)] py-4 text-center">
            {isEn ? 'You have not joined any classes yet.' : 'لم تنضم إلى أي فصل بعد.'}
          </p>
        ) : (
          <div className="space-y-3">
            {myClasses.map((cls) => {
              const meta = getLanguageMeta(cls.language);
              return (
                <div
                  key={cls.id}
                  className="rounded-xl p-4 bg-[var(--hc-surface-2)]/60 border border-[var(--hc-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span style={{ color: meta.color }}>
                      <LanguageIcon iconName={meta.icon} className="w-5 h-5" />
                    </span>
                    <div>
                      <p className="text-sm font-black text-[var(--hc-text)]">{cls.name}</p>
                      <p className="text-xs text-[var(--hc-muted)]">
                        {cls.course} · {cls.ownerName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={leavingId === cls.id}
                    onClick={() => void handleLeave(cls.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-500/20 min-h-[40px] self-start sm:self-auto"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Leave Class' : 'مغادرة الفصل'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
